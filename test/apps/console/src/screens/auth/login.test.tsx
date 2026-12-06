import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, expect, test, vi } from "vitest"
import { createMockReactModule } from "../../../../broadcast/src/features/test-hook-runtime"

vi.doMock("react", () => ({ ...React, ...createMockReactModule() }))
vi.doMock("../../../../../../apps/console/src/screens/auth/use-login", () => ({
  useLogin: () => ({ state: { error: "", loading: null }, actions: { signIn: vi.fn(), submitEmail: vi.fn() } }),
}))

const { LoginScreen } = await import("../../../../../../apps/console/src/screens/auth/login")

afterEach(() => vi.restoreAllMocks())

test("login offers Google and existing MoC credentials without public signup or recovery", () => {
  const markup = renderToStaticMarkup(React.createElement(LoginScreen))
  expect(markup).toContain("Continue with Google")
  expect(markup).toContain("Or use your existing MoC email and password.")
  expect(markup).toContain("Sign in with email")
  expect(markup).toContain('type="email"')
  expect(markup).toContain('type="password"')
  expect(markup).not.toContain("Sign up")
  expect(markup).not.toContain("Forgot password")
})
