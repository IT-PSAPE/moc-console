import { useProviderOAuth } from './use-provider-oauth'

const parameters = {
  client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '',
  redirect_uri: import.meta.env.VITE_GOOGLE_REDIRECT_URI ?? '',
  response_type: 'code',
  scope: 'https://www.googleapis.com/auth/youtube https://www.googleapis.com/auth/youtube.force-ssl',
  access_type: 'offline',
  prompt: 'consent',
}

export function useYouTubeOAuth(): ReturnType<typeof useProviderOAuth> {
  return useProviderOAuth({ provider: 'youtube', label: 'YouTube', authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth', parameters })
}
