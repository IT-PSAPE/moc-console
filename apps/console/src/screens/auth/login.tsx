import { Input } from "@moc/ui/components/form/input"
import { FormLabel } from "@moc/ui/components/form/form-label"
import { Button } from "@moc/ui/components/controls/button"
import { Notification } from "@moc/ui/components/feedback/notification"
import { Label, Paragraph } from "@moc/ui/components/display/text"
import { GoogleIcon } from "@moc/ui/components/display/google-icon"
import { Spinner } from "@moc/ui/components/feedback/spinner"
import { AuthLayout } from "./auth-layout"
import { useLogin } from "./use-login"

export function LoginScreen() {
  const { state, actions } = useLogin()

  return (
    <AuthLayout>
      <div className="flex flex-col gap-4">
        <Label.md>Sign in</Label.md>
        {state.error && <Notification variant="error" title={state.error} />}
        <Button type="button" icon={state.loading === "google" ? <Spinner size="sm" className="text-inherit" /> : <span className="rounded-sm bg-white"><GoogleIcon /></span>} disabled={state.loading !== null} className="w-full" onClick={actions.signIn}>
          {state.loading === "google" ? "Connecting to Google…" : "Continue with Google"}
        </Button>
        <Paragraph.sm className="text-center text-tertiary">Or use your existing MoC email and password.</Paragraph.sm>
        <form onSubmit={actions.submitEmail} className="flex flex-col gap-4">
          <div className="space-y-1">
            <FormLabel label="Email" required />
            <Input aria-label="Email" name="email" type="email" autoComplete="email" required />
          </div>
          <div className="space-y-1">
            <FormLabel label="Password" required />
            <Input aria-label="Password" name="password" type="password" autoComplete="current-password" required />
          </div>
          <Button type="submit" disabled={state.loading !== null} className="w-full">
            {state.loading === "email" ? "Signing in…" : "Sign in with email"}
          </Button>
        </form>
      </div>
    </AuthLayout>
  )
}
