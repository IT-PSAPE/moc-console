import { admitGoogleSessionUser, handleAuthRequest } from "./index.js"
import { hasWorkspaceMembership } from "./invitations.js"

export type AuthHandler = (request: Request) => Promise<Response>

export async function dispatchAuth(
  request: Request,
  handleAuth: AuthHandler = handleAuthRequest,
  hasMembership = hasWorkspaceMembership,
  admitUser = admitGoogleSessionUser,
): Promise<Response> {
  const path = new URL(request.url).pathname
  if (path === "/api/auth/sign-in/social"
    && (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET)) {
    return Response.json({ code: "GOOGLE_UNAVAILABLE", message: "Google sign-in is not configured." }, { status: 503 })
  }

  const response = await handleAuth(request)
  if (path !== "/api/auth/get-session" || !response.ok) return response
  const result: unknown = await response.clone().json()
  if (!result || typeof result !== "object" || !("user" in result) || !result.user) return response

  const user = result.user
  if (typeof user === "object" && "id" in user && typeof user.id === "string"
      && "emailVerified" in user && user.emailVerified === true) {
    // A signed-in Google user can follow an invitation without creating a new session.
    await admitUser(user.id)
    if (await hasMembership(user.id) && "session" in result && result.session && typeof result.session === "object") {
      // Browser and service consumers identify the session without its bearer token.
      const publicSession = { ...result.session } as Record<string, unknown>
      delete publicSession.token
      const headers = new Headers(response.headers)
      headers.delete("Content-Length")
      headers.set("Cache-Control", "no-store")
      return Response.json({ session: publicSession, user }, { headers })
    }
  }
  // Removed members cannot use an otherwise valid Better Auth cookie.
  const headers = new Headers({ "Cache-Control": "no-store" })
  for (const cookie of response.headers.getSetCookie()) headers.append("Set-Cookie", cookie)
  return Response.json(null, { headers })
}

async function admitNobody(): Promise<boolean> {
  return false
}

/**
 * Session lookup for an API call. Membership is still checked every time, but
 * pending invitations are only accepted when the browser asks for its session.
 */
export function lookUpAuthSession(request: Request): Promise<Response> {
  return dispatchAuth(request, undefined, undefined, admitNobody)
}
