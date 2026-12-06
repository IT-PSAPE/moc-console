import { betterAuth } from "better-auth"
import { Pool } from "pg"
import type { Pool as PoolType } from "pg"
import { databaseConnectionString, databasePoolOptions } from "../database.js"
import { getAuthConfiguration } from "./configuration.js"
import { verifiedGoogleUserInfo } from "./google.js"
import { acceptInvitations, canSignInWithEmail, hasWorkspaceMembership } from "./invitations.js"
import { hashPassword, verifyPassword } from "./password.js"

let authPool: PoolType | undefined
type InvitationIdentity = { id: string; email: string; name: string; surname: string; image: string | null }

function getAuthPool(): PoolType {
  if (authPool) return authPool
  // Better Auth's unqualified table names require a direct or session-pool connection.
  const connectionString = databaseConnectionString(process.env.SUPABASE_AUTH_DATABASE_URL)
  const target = new URL(connectionString)
  if (target.hostname.endsWith(".pooler.supabase.com") && target.port === "6543") {
    throw new Error("Auth requires a direct or session-pooled database connection")
  }
  authPool = new Pool({
    ...databasePoolOptions(connectionString),
    onConnect: async (client) => { await client.query("SET search_path TO moc_auth, public") },
    max: 4,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 5_000,
    application_name: "moc-auth",
    allowExitOnIdle: true,
  })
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

export function getAuth() {
  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret && process.env.NODE_ENV === "production") throw new Error("BETTER_AUTH_SECRET is required in production")
  const { publicBaseUrl, secureCookies, trustedOrigins } = getAuthConfiguration()
  return betterAuth({
    secret,
    database: getAuthPool(),
    baseURL: publicBaseUrl,
    trustedOrigins,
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
      database: { generateId: "uuid" },
      defaultCookieAttributes: { httpOnly: true, secure: secureCookies, sameSite: "lax", path: "/api" },
      useSecureCookies: secureCookies,
    },
  })
}
