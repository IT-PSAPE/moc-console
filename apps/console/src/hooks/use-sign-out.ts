import { useState } from 'react'
import { useFeedback } from '@moc/ui/components/feedback/feedback-provider'
import { useAuth } from '@/lib/auth-context'
import { routes } from '@/screens/console-routes'

export function useSignOut(): { state: { isSigningOut: boolean }; actions: { signOut: () => Promise<void> } } {
  const { signOut } = useAuth()
  const { toast } = useFeedback()
  const [isSigningOut, setIsSigningOut] = useState(false)

  async function signOutUser(): Promise<void> {
    if (isSigningOut) return
    setIsSigningOut(true)
    try {
      const outcome = await signOut()
      if (outcome === 'signed-out') window.location.replace(`/${routes.login}`)
      if (outcome === 'active') toast({ title: "Couldn't log out", description: "You're still signed in. Please try again.", variant: 'error' })
    } finally {
      setIsSigningOut(false)
    }
  }

  return { state: { isSigningOut }, actions: { signOut: signOutUser } }
}
