import type { SubmissionDraftKind } from '@/data/submission-draft-envelope'

export const routes = {
  publicHome: '/',
  publicRequest: '/request',
  publicBooking: '/booking',
  publicVenue: '/venue',
  publicConfirmation: '/confirmation',
  publicTrack: '/track',
  telegramMiniApp: '/tg',
}

export const submissionDraftRoutes: Record<SubmissionDraftKind, string> = {
  request: routes.publicRequest,
  booking: routes.publicBooking,
  venue: routes.publicVenue,
}
