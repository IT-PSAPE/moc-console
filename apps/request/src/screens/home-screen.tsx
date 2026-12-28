import { useNavigate } from 'react-router-dom'
import { Title } from '@moc/ui/components/display/text'
import { ColorSchemeImage } from '@moc/ui/components/display/color-scheme-image'
import { PublicLayout } from '@/features/components/public-layout'
import { OptionCard } from '@/features/components/option-card'
import { SubmissionDrafts } from '@/features/components/submission-drafts'
import { useSubmissionDrafts } from '@/features/hooks/use-submission-drafts'
import { publicPortalTitle, usePublicRouteHeading } from '@/features/hooks/use-public-route-heading'
import { routes } from '@/screens/console-routes'
import type { SubmissionDraftKind } from '@/data/submission-draft-storage'

type SubmissionOption = { kind: SubmissionDraftKind; icon: string; title: string; description: string; reviewTitle: string }

const submissionOptions: SubmissionOption[] = [
  { kind: 'request', icon: 'inbox', title: 'Make a request', description: 'Submit a new production or media request with full details.', reviewTitle: 'Review request draft' },
  { kind: 'booking', icon: 'toolbox', title: 'Request equipment', description: 'Tell the equipment team what you need and when.', reviewTitle: 'Review equipment request draft' },
  { kind: 'venue', icon: 'venue', title: 'Book a venue', description: 'Choose a venue and reserve a block of time.', reviewTitle: 'Review venue booking draft' },
]

export function HomeScreen() {
  const navigate = useNavigate()
  const submissionDrafts = useSubmissionDrafts()
  const headingRef = usePublicRouteHeading(publicPortalTitle)

  function handleTrack() {
    void navigate(routes.publicTrack)
  }

  function renderOption({ kind, icon, title, description, reviewTitle }: SubmissionOption) {
    const recovery = submissionDrafts.state.drafts.some((draft) => draft.kind === kind && draft.canReviewEarlierSubmission)

    function openDraft() {
      submissionDrafts.actions.openDraft(kind)
    }

    return <OptionCard
      key={kind}
      icon={<ColorSchemeImage lightSrc={`/assets/light/icon_${icon}.avif`} darkSrc={`/assets/dark/icon_${icon}.avif`} alt="" className="size-16" />}
      title={recovery ? reviewTitle : title}
      description={recovery ? 'View the earlier submission or start another with your saved changes.' : description}
      onClick={openDraft}
    />
  }

  return (
    <PublicLayout>
      <div className="py-8">
        <Title.h1 ref={headingRef} tabIndex={-1} className="title-h5 scroll-mt-20 text-center outline-none">{publicPortalTitle}</Title.h1>
      </div>

      <div className="w-full space-y-4 sequence">
        {submissionDrafts.state.drafts.length > 0 && (
          <SubmissionDrafts
            drafts={submissionDrafts.state.drafts}
            onContinue={submissionDrafts.actions.openDraft}
            discardOpen={submissionDrafts.state.isDiscardOpen}
            onDiscardOpenChange={submissionDrafts.actions.setDiscardOpen}
            onRequestDiscard={submissionDrafts.actions.requestDiscard}
            onConfirmDiscard={submissionDrafts.actions.confirmDiscard}
          />
        )}
        {submissionOptions.map(renderOption)}
        <OptionCard
          icon={<ColorSchemeImage lightSrc="/assets/light/icon_folder.avif" darkSrc="/assets/dark/icon_folder.avif" alt="" className="size-16" />}
          title="Track a submission"
          description="Look up the status of an existing request or booking."
          onClick={handleTrack}
        />
      </div>
      <ColorSchemeImage
        lightSrc="/assets/light/background-sky.avif"
        darkSrc="/assets/dark/background-sky.avif"
        alt=""
        pictureClassName="absolute inset-0 -z-1"
        className="size-full object-cover"
      />
    </PublicLayout>
  )
}
