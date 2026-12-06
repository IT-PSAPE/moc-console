import { captureOAuthRedirect } from './oauth-attempt'

// Each provider consumes only its own server-bound state.
captureOAuthRedirect()
