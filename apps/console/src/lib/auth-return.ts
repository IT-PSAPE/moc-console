import { matchPath } from "react-router-dom"
import { authCallbackError } from "@moc/sdk/auth"
import { routes } from "@/screens/console-routes"
import { resolveRelativeAppPath } from "./detail-return"

const returnToParam = "returnTo"
const overviewHref = `/${routes.overview}`

function validReturnPath(value: string | null, origin: string): string | null {
  const path = resolveRelativeAppPath(value)
  if (!path) return null
  const url = new URL(path, origin)
  if (url.origin !== origin || url.pathname.startsWith("//") || matchPath(routes.login, url.pathname)) return null
  if (url.pathname !== "/" && !Object.values(routes).some((route) => matchPath(route, url.pathname))) return null
  return `${url.pathname}${url.search}${url.hash}`
}

export function loginHref(returnTo: string | null, origin: string): string {
  const path = validReturnPath(returnTo, origin)
  const search = new URLSearchParams()
  if (path) search.set(returnToParam, path)
  return `/${routes.login}${path ? `?${search}` : ""}`
}

export function readAuthReturnPath(search: string, origin: string): string {
  return readReturnTo(search, origin) ?? overviewHref
}

function readReturnTo(search: string, origin: string): string | null {
  return validReturnPath(new URLSearchParams(search).get(returnToParam), origin)
}

export function googleCallbackUrls(search: string, origin: string): { callbackURL: string; errorCallbackURL: string } {
  const path = readReturnTo(search, origin)
  return {
    callbackURL: new URL(path ?? overviewHref, origin).href,
    errorCallbackURL: new URL(loginHref(path, origin), origin).href,
  }
}

export function readLoginCallbackError(url: URL): string | null {
  return matchPath(routes.login, url.pathname) ? authCallbackError(url) : null
}
