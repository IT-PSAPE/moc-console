import { vi } from "vitest"
import * as session from "../../../packages/backend/src/auth/session.js"

const AUTH_ENVIRONMENT = {
  MOC_AUTH_PUBLIC_BASE_URL: "http://localhost:5173",
  MOC_AUTH_TRUSTED_ORIGINS: "http://localhost:5173",
  MOC_CONSOLE_ORIGIN: "http://localhost:5173",
}

export const authCookieHeaders = {
  cookie: "better-auth.session_token=opaque-test-session",
  origin: "http://localhost:5173",
}

let mock: ReturnType<typeof vi.spyOn<typeof session, "lookUpAuthSession">> | undefined

export function configureAuthSessionTestEnvironment(): () => void {
  const previous = Object.fromEntries(Object.keys(AUTH_ENVIRONMENT).map((key) => [key, process.env[key]]))
  Object.assign(process.env, AUTH_ENVIRONMENT)
  mock = vi.spyOn(session, "lookUpAuthSession")
  return () => {
    mock?.mockRestore()
    mock = undefined
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
}

export function mockAuthSessionResponse(userId: string, email = "person@example.test"): void {
  if (!mock) throw new Error("Auth session test environment is not configured")
  mock.mockImplementation(async () => Response.json({
    session: { id: "auth-test-session", userId, expiresAt: new Date(Date.now() + 60_000).toISOString() },
    user: { id: userId, email },
  }))
}
