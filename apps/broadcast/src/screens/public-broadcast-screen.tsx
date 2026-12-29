import { AudioBroadcastPlayer } from "@/features/audio-broadcast-player"
import { useDocumentTitle } from "@/features/use-document-title"
import { usePublicBroadcast } from "@/features/use-public-broadcast"
import { VideoBroadcastPlayer } from "@/features/video-broadcast-player"
import type { Broadcast } from "@moc/types/broadcast/broadcast"
import { Decision } from "@moc/ui/components/display/decision"
import { Button } from "@moc/ui/components/controls/button"
import { EmptyState } from "@moc/ui/components/feedback/empty-state"
import { Spinner } from "@moc/ui/components/feedback/spinner"
import { Radio as Antenna } from '@moc/ui/icons'
import { useParams } from "react-router-dom"
import { BroadcastLayout } from "@/features/broadcast-layout"
import { BroadcastBootScreen } from "./broadcast-boot-screen"

const emptyBroadcastTitle = "Nothing is queued yet"

function renderPlayer(broadcast: Broadcast) {
  if (broadcast.items.length === 0) {
    return (
      <BroadcastLayout mainLabel={emptyBroadcastTitle}>
        <EmptyState
          headingLevel="h1"
          icon={<Antenna />}
          title={emptyBroadcastTitle}
          description="When media is added, press Play to start."
        />
      </BroadcastLayout>
    )
  }

  return broadcast.kind === "audio"
    ? <AudioBroadcastPlayer key={broadcast.id} broadcast={broadcast} />
    : <VideoBroadcastPlayer key={broadcast.id} broadcast={broadcast} />
}

export function PublicBroadcastScreen() {
  const { slug } = useParams()
  const { broadcast, error, isLoading, isRetrying, retry, releaseRetryFocus } = usePublicBroadcast(slug)
  useDocumentTitle(broadcast?.title ?? null)

  return (
    <Decision value={broadcast} loading={isLoading}>
      <Decision.Loading>
        <BroadcastBootScreen />
      </Decision.Loading>
      <Decision.Empty>
        <BroadcastLayout>
          <EmptyState
            headingLevel="h1"
            icon={<Antenna />}
            title={error ? "Broadcast unavailable" : "Broadcast not found"}
            description={error ?? "This link does not point to an available broadcast."}
            action={
              <Button variant="secondary" className="min-w-36" onClick={retry} onBlur={releaseRetryFocus} disabled={isRetrying} focusableWhenDisabled aria-busy={isRetrying || undefined}>
                {isRetrying ? <Spinner size="sm" aria-hidden="true" /> : null}
                {isRetrying ? "Retrying…" : "Try again"}
              </Button>
            }
          />
        </BroadcastLayout>
      </Decision.Empty>
      <Decision.Data>{renderPlayer}</Decision.Data>
    </Decision>
  )
}
