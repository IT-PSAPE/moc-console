import { betterAuth } from "better-auth"
import { Pool } from "pg"
import type { Pool as PoolType } from "pg"
import { databaseConnectionString } from "../database.js"
import { authPoolOptions } from "./pool-options.js"
import { getAuthConfiguration } from "./configuration.js"
import { verifiedGoogleUserInfo } from "./google.js"
import { acceptInvitations, canSignInWithEmail, hasWorkspaceMembership } from "./invitations.js"
import { hashPassword, verifyPassword } from "./password.js"

let authPool: PoolType | undefined
type InvitationIdentity = { id: string; email: string; name: string; surname: string; image: string | null }

function getAuthPool(): PoolType {
  if (authPool) return authPool
  const connectionString = databaseConnectionString(process.env.SUPABASE_AUTH_DATABASE_URL)
  authPool = new Pool(authPoolOptions(connectionString))
  return authPool
}

export async function admitGoogleSessionUser(userId: string): Promise<boolean> {
  const result = await getAuthPool().query<InvitationIdentity>(
    `SELECT u.id, u.email, u.name, u.surname, u.image FROM moc_auth."user" u
     WHERE u.id = $1::uuid AND u.email_verified
       AND EXISTS (SELECT 1 FROM moc_auth.account a WHERE a.user_id = u.id AND a.provider_id = 'google')`,
    [userId],
  )
  const user = result.rows[0]
  if (!user || !await canSignInWithEmail(user.email)) return false
  await acceptInvitations(user)
  return true
}

let currentAuth: { key: string; auth: ReturnType<typeof createAuth> } | undefined

/**
 * A new instance reads the whole database structure before its first answer, so
 * one is kept for as long as its configuration stays the same.
 */
export function getAuth() {
  const key = JSON.stringify([
    process.env.BETTER_AUTH_SECRET, process.env.NODE_ENV, process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, getAuthConfiguration(),
  ])
  if (currentAuth?.key !== key) currentAuth = { key, auth: createAuth() }
  return currentAuth.auth
}

/** A failed instance is dropped, so the next request starts clean instead of repeating a stored failure. */
export async function handleAuthRequest(request: Request): Promise<Response> {
  const auth = getAuth()
  try {
    return await auth.handler(request)
  } catch (error) {
    if (currentAuth?.auth === auth) currentAuth = undefined
    throw error
  }
}

function createAuth() {
  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret && process.env.NODE_ENV === "production") throw new Error("BETTER_AUTH_SECRET is required in production")
  const { publicBaseUrl, secureCookies, trustedOrigins } = getAuthConfiguration()
  return betterAuth({
    secret,
    database: getAuthPool(),
    baseURL: publicBaseUrl,
    trustedOrigins,
    // Every API call looks its session up here, so the default of 100 requests
    // would sign out a busy member. Sign-in keeps its own, stricter limits.
    rateLimit: { customRules: { "/get-session": false } },
    onAPIError: { errorURL: `${publicBaseUrl}/login` },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      requireEmailVerification: true,
      password: { hash: hashPassword, verify: verifyPassword },
    },
    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID ?? "",
        clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
        prompt: "select_account",
        includeGrantedScopes: false,
        getUserInfo: async (tokens) => verifiedGoogleUserInfo(tokens, process.env.GOOGLE_CLIENT_ID ?? ""),
      },
    },
    user: {
      async validateUserInfo({ user, source }, context) {
        if (source.method !== "oauth" || source.oauth?.providerId !== "google"
          || source.oauth.profile?.email_verified !== true || user.emailVerified !== true
          || typeof user.email !== "string" || !await canSignInWithEmail(user.email)) {
          return { error: "invitation_required", errorDescription: "Sign in with the Google account invited to this workspace." }
        }
        // An existing Google identity must still assert the same email. Email
        // changes require an administrator to reconcile access explicitly.
        if (source.action !== "create-user" && typeof user.id === "string") {
          const stored = await context.context.internalAdapter.findUserById(user.id)
          if (!stored || stored.email.trim().toLowerCase() !== user.email.trim().toLowerCase()) return { error: "account_email_changed" }
        }
      },
      fields: { emailVerified: "email_verified", createdAt: "created_at", updatedAt: "updated_at" },
      additionalFields: {
        surname: { type: "string", required: false, defaultValue: "", input: true, fieldName: "surname" },
      },
    },
    session: {
      fields: { expiresAt: "expires_at", createdAt: "created_at", updatedAt: "updated_at", userId: "user_id", ipAddress: "ip_address", userAgent: "user_agent" },
    },
    account: {
      accountLinking: { enabled: true, trustedProviders: ["google"], requireLocalEmailVerified: true, allowDifferentEmails: false, updateUserInfoOnLink: false },
      fields: {
        accountId: "account_id", providerId: "provider_id", userId: "user_id", accessToken: "access_token",
        refreshToken: "refresh_token", idToken: "id_token", accessTokenExpiresAt: "access_token_expires_at",
        refreshTokenExpiresAt: "refresh_token_expires_at", createdAt: "created_at", updatedAt: "updated_at",
      },
    },
    verification: { fields: { expiresAt: "expires_at", createdAt: "created_at", updatedAt: "updated_at" } },
    databaseHooks: {
      account: { create: { before: async (account) => account.providerId === "google" } },
      session: {
        create: {
          async before(session, context) {
            if (!context) return false
            // Better Auth verifies the imported credential and verified email
            // before this endpoint can create a session for that exact user.
            const allowed = context.path === "/sign-in/email"
              ? await hasWorkspaceMembership(session.userId)
              : await admitGoogleSessionUser(session.userId)
            if (!allowed) return false
          },
        },
      },
    },
    advanced: {
      ipAddress: { ipAddressHeaders: ["x-forwarded-for"] },
      database: { generateId: "uuid" },
      defaultCookieAttributes: { httpOnly: true, secure: secureCookies, sameSite: "lax", path: "/api" },
      useSecureCookies: secureCookies,
    },
  })
}
