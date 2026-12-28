import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import type { MoCSession, MoCUser } from "@moc/sdk/auth"
import { MocApiError } from "@moc/sdk/error"
import type { User as Profile } from "@moc/types/requests/assignee"
import { clearCurrentWorkspaceCache } from "@/data/current-workspace"
import { sessionHeadStart } from "@/data/fetch-session"
import { moc } from "@/lib/moc-client"
import { disableWebPush, reconcileWebPushOwner } from "@/data/web-push"
import { googleCallbackUrls, readLoginCallbackError } from "./auth-return"
import { subscribePlatformSessionFailure } from "./platform-session-failure"

type SignOutOutcome = "signed-out" | "active" | "unverified" | "superseded"

type AuthState = {
  session: MoCSession | null
  user: MoCUser | null
  profile: Profile | null
  callbackError: string | null
  loading: boolean
  restoreError: Error | null
  isRefreshingSession: boolean
  retrySession: () => void
  signInWithGoogle: () => Promise<{ error: Error | null }>
  signInWithEmail: (email: string, password: string) => Promise<{ error: Error | null }>
  signOut: () => Promise<SignOutOutcome>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)
const AUTH_CHANNEL = "moc-auth-session"


function cleanAuthCallbackUrl(): void {
  if (typeof window === "undefined") return
  const url = new URL(window.location.href)
  url.searchParams.delete("error")
  url.searchParams.delete("error_description")
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}`)
}

function sameSession(first: MoCSession | null, second: MoCSession | null): boolean {
  return first?.id === second?.id && first?.user.id === second?.user.id
}

async function readSession(): Promise<MoCSession | null> {
  try {
    return await (sessionHeadStart.take() ?? moc.auth.getSession())
  } catch (error) {
    if (error instanceof MocApiError && (error.status === 401 || error.status === 403)) return null
    throw error
  }
}

function sessionCheckError(error: unknown): Error {
  return error instanceof Error ? error : new Error("Couldn't check your sign-in status. Please try again.")
}

function notifyOtherTabs(): void {
  if (typeof BroadcastChannel === "undefined") return
  const channel = new BroadcastChannel(AUTH_CHANNEL)
  channel.postMessage({ type: "session-changed" })
  channel.close()
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<MoCSession | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [callbackError, setCallbackError] = useState<string | null>(() => typeof window === "undefined" ? null : readLoginCallbackError(new URL(window.location.href)))
  const [loading, setLoading] = useState(true)
  const [restoreError, setRestoreError] = useState<Error | null>(null)
  const [isRefreshingSession, setIsRefreshingSession] = useState(false)
  const sessionRef = useRef<MoCSession | null>(null)
  const sessionHeadStartRef = useRef(0)
  const unauthorizedCheckRef = useRef<number | null>(null)
  const profileRequestRef = useRef(0)
  const signingOutRef = useRef(false)
  const user = session?.user ?? null
  const userId = user?.id ?? null
  const sessionId = session?.id ?? null

  const loadProfile = useCallback(async (owner: MoCSession): Promise<void> => {
    const request = ++profileRequestRef.current
    try {
      const nextProfile = await moc.users.getProfile()
      if (request === profileRequestRef.current && sameSession(sessionRef.current, owner)) setProfile(nextProfile)
    } catch (error) {
      if (import.meta.env.DEV) console.error("Failed to fetch user profile:", error)
    }
  }, [])

  const refreshProfile = useCallback(async (): Promise<void> => {
    const owner = sessionRef.current
    if (owner && owner.id === sessionId && owner.user.id === userId) await loadProfile(owner)
  }, [sessionId, userId, loadProfile])

  const commitSession = useCallback((nextSession: MoCSession | null, reloadProfile = false): void => {
    const changed = !sameSession(sessionRef.current, nextSession)
    if (changed) {
      profileRequestRef.current += 1
      clearCurrentWorkspaceCache()
      setProfile(null)
    }
    sessionRef.current = nextSession
    setSession(nextSession)
    setRestoreError(null)
    if (nextSession && (changed || reloadProfile)) void loadProfile(nextSession)
  }, [loadProfile])

  const refreshSession = useCallback(async (source?: "operation-unauthenticated") => {
    if (signingOutRef.current) return
    if (source === "operation-unauthenticated" && (!sessionRef.current || unauthorizedCheckRef.current === sessionHeadStartRef.current)) return
    const request = ++sessionHeadStartRef.current
    if (source === "operation-unauthenticated") unauthorizedCheckRef.current = request
    setIsRefreshingSession(true)
    try {
      const nextSession = await readSession()
      if (request !== sessionHeadStartRef.current) return
      const nextUserId = nextSession?.user.id ?? null
      if (nextUserId !== sessionRef.current?.user.id || nextUserId === null) {
        void reconcileWebPushOwner(nextUserId).catch(() => undefined)
      }
      // An operation 401 can itself come from the profile endpoint.
      commitSession(nextSession, source !== "operation-unauthenticated")
    } catch (error) {
      if (request !== sessionHeadStartRef.current) return
      if (import.meta.env.DEV) console.error("Failed to restore authentication session:", error)
      // Keep mounted drafts and cached data until a successful check confirms revocation.
      setRestoreError(sessionCheckError(error))
    } finally {
      if (unauthorizedCheckRef.current === request) unauthorizedCheckRef.current = null
      if (request === sessionHeadStartRef.current) {
        setLoading(false)
        setIsRefreshingSession(false)
      }
    }
  }, [commitSession])

  const retrySession = useCallback((): void => {
    if (!sessionRef.current) setLoading(true)
    void refreshSession()
  }, [refreshSession])

  useEffect(() => {
    let active = true
    const initialize = async () => {
      const callbackFailure = readLoginCallbackError(new URL(window.location.href))
      if (callbackFailure) {
        setCallbackError(callbackFailure)
        cleanAuthCallbackUrl()
      }
      await refreshSession()
      if (!active) return
    }
    void initialize()

    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(AUTH_CHANNEL)
    if (channel) channel.onmessage = () => { void refreshSession() }
    const refreshOnFocus = () => { void refreshSession() }
    window.addEventListener("focus", refreshOnFocus)
    const unsubscribePlatformFailure = subscribePlatformSessionFailure(() => { void refreshSession("operation-unauthenticated") })

    return () => {
      active = false
      sessionHeadStartRef.current += 1
      profileRequestRef.current += 1
      channel?.close()
      window.removeEventListener("focus", refreshOnFocus)
      unsubscribePlatformFailure()
    }
  }, [refreshSession])

  async function signInWithGoogle() {
    const { origin, search } = window.location
    const { callbackURL, errorCallbackURL } = googleCallbackUrls(search, origin)
    const result = await moc.auth.signInWithGoogle(callbackURL, errorCallbackURL)
    if (result.error) return { error: result.error }
    if (!result.url) return { error: new Error("Google sign-in did not return an authorization URL") }
    window.location.assign(result.url)
    return { error: null }
  }

  async function signInWithEmail(email: string, password: string): Promise<{ error: Error | null }> {
    const result = await moc.auth.signInWithEmail(email, password)
    if (result.error) return { error: result.error }
    try {
      const request = ++sessionHeadStartRef.current
      const nextSession = await readSession()
      if (request !== sessionHeadStartRef.current) return { error: null }
      if (!nextSession) return { error: new Error("Your sign-in could not be confirmed. Please try again.") }
      commitSession(nextSession)
      setLoading(false)
      setIsRefreshingSession(false)
      void reconcileWebPushOwner(nextSession.user.id).catch(() => undefined)
      notifyOtherTabs()
      return { error: null }
    } catch (error) {
      return { error: sessionCheckError(error) }
    }
  }

  async function signOut(): Promise<SignOutOutcome> {
    if (signingOutRef.current) return "superseded"
    signingOutRef.current = true
    const request = ++sessionHeadStartRef.current
    const owner = sessionRef.current
    const isCurrent = () => request === sessionHeadStartRef.current && sameSession(sessionRef.current, owner)
    const cleanup = new AbortController()
    void disableWebPush({ signingOut: true, signal: cleanup.signal }).catch((cause) => {
      if (import.meta.env.DEV) console.error("Failed to clean up web push during sign-out:", cause)
    })
    try {
      const result = await moc.auth.signOut().catch(() => null).finally(() => cleanup.abort())
      if (!isCurrent()) return "superseded"
      if (!result || result.error) {
        let confirmed: MoCSession | null
        try {
          confirmed = await moc.auth.getSession()
        } catch (error) {
          if (!isCurrent()) return "superseded"
          void reconcileWebPushOwner(owner?.user.id ?? null).catch(() => undefined)
          setRestoreError(sessionCheckError(error))
          return "unverified"
        }
        if (!isCurrent()) return "superseded"
        if (confirmed) {
          void reconcileWebPushOwner(confirmed.user.id).catch(() => undefined)
          commitSession(confirmed)
          return sameSession(confirmed, owner) ? "active" : "superseded"
        }
      }
      commitSession(null)
      notifyOtherTabs()
      return "signed-out"
    } finally {
      signingOutRef.current = false
      if (request === sessionHeadStartRef.current) {
        setLoading(false)
        setIsRefreshingSession(false)
      }
    }
  }

  return (
    <AuthContext value={{ session, user, profile, callbackError, loading, restoreError, isRefreshingSession, retrySession, signInWithGoogle, signInWithEmail, signOut, refreshProfile }}>
      {children}
    </AuthContext>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error("useAuth must be used within an AuthProvider")
  return context
}
