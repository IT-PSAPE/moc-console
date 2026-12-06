import { ZOOM_REQUIRED_SCOPES } from '@moc/types/streams/zoom-constants'
import { useProviderOAuth } from './use-provider-oauth'

const parameters = {
  client_id: import.meta.env.VITE_ZOOM_CLIENT_ID ?? '',
  redirect_uri: import.meta.env.VITE_ZOOM_REDIRECT_URI ?? '',
  response_type: 'code',
  scope: ZOOM_REQUIRED_SCOPES.join(' '),
}

export function useZoomOAuth(): ReturnType<typeof useProviderOAuth> {
  return useProviderOAuth({ provider: 'zoom', label: 'Zoom', authorizeUrl: 'https://zoom.us/oauth/authorize', parameters })
}
