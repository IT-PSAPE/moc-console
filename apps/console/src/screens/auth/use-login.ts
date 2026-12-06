import { useState } from "react"
import type { FormEvent } from "react"
import { useAuth } from "@/lib/auth-context"

function readableAuthError(error: Error): string {
  const code = "code" in error && typeof error.code === "string" ? error.code.toLowerCase() : ""
  if (code.includes("invitation") || error.message.toLowerCase().includes("invitation")) {
    return "This Google account does not have a valid invitation to MOC Console. Ask a workspace administrator to invite this email address."
  }
  return error.message || "Sign-in could not be started. Please try again."
}

export function useLogin() {
  const { signInWithGoogle, signInWithEmail, callbackError } = useAuth()
  const [error, setError] = useState(callbackError ? readableAuthError(new Error(callbackError)) : "")
  const [loading, setLoading] = useState<"google" | "email" | null>(null)

  async function completeSignIn(method: "google" | "email", signIn: () => Promise<{ error: Error | null }>): Promise<void> {
    if (loading) return
    setError("")
    setLoading(method)
    try {
      const result = await signIn()
      if (result.error) setError(readableAuthError(result.error))
    } catch (cause) {
      setError(readableAuthError(cause instanceof Error ? cause : new Error("Sign-in could not be started")))
    } finally {
      setLoading(null)
    }
  }

  function signIn(): Promise<void> {
    return completeSignIn("google", signInWithGoogle)
  }

  function submitEmail(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    if (loading) return
    const form = new FormData(event.currentTarget)
    const email = String(form.get("email") ?? "")
    const password = String(form.get("password") ?? "")
    void completeSignIn("email", () => signInWithEmail(email, password))
  }

  return { state: { error, loading }, actions: { signIn, submitEmail } }
}
