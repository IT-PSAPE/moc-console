const AUTH_PATH = /^\/api\/auth\/(?:sign-in\/(?:social|email)|callback\/google|sign-out|get-session)$/

export function isAuthPath(path: string): boolean {
  return AUTH_PATH.test(path)
}

export function isAuthMethodAllowed(path: string, method: string): boolean {
  return (method === "GET" && (path === "/api/auth/get-session" || path === "/api/auth/callback/google"))
    || (method === "POST" && (path === "/api/auth/sign-in/social" || path === "/api/auth/sign-in/email" || path === "/api/auth/sign-out"))
}

export function isGoogleSignInBody(body: string): boolean {
  try {
    const input: unknown = JSON.parse(body)
    if (!input || typeof input !== "object" || Array.isArray(input)) return false
    const record = input as Record<string, unknown>
    const keys = new Set(["provider", "callbackURL", "errorCallbackURL", "disableRedirect"])
    return record.provider === "google" && Object.keys(record).every((key) => keys.has(key))
      && typeof record.callbackURL === "string" && typeof record.errorCallbackURL === "string"
      && (record.disableRedirect === undefined || typeof record.disableRedirect === "boolean")
  } catch { return false }
}

export function parseEmailSignInBody(body: string): { email: string; password: string } | null {
  try {
    const input: unknown = JSON.parse(body)
    if (!input || typeof input !== "object" || Array.isArray(input)) return null
    const record = input as Record<string, unknown>
    if (Object.keys(record).length !== 2 || typeof record.email !== "string" || typeof record.password !== "string") return null
    const email = record.email.trim().toLowerCase()
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !record.password.length || new TextEncoder().encode(record.password).byteLength > 72) return null
    return { email, password: record.password }
  } catch { return null }
}
