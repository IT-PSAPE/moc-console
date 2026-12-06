import type { CreateMeetingParams } from "@/data/mutate-zoom"
import { Label } from "@moc/ui/components/display/text"
import { Modal } from "@moc/ui/components/overlays/modal"
import { Tabs } from "@moc/ui/components/layout/tabs"
import type { StreamPreset } from "@moc/types/streams/stream"
import { MeetingForm } from "./meeting-form"
import { StreamForm } from "./stream-form"
import { CreateStreamDraftsContext, type CreateStreamTab } from "./create-stream-drafts-context"
import { StreamProviderIcon } from "./stream-provider-icon"
import { useCreateStreamDrafts } from "./use-create-stream-drafts"
import type { StreamFormData } from "./use-stream-form"

type CreateStreamModalProps = {
  initialTitle?: string
  initialScheduledAt?: string
  open: boolean
  initialTab?: CreateStreamTab
  onOpenChange: (open: boolean) => void
  youtubeAvailable: boolean
  zoomAvailable: boolean
  youtubePreset: StreamPreset | null
  onCreateYouTube: (params: StreamFormData) => Promise<void> | void
  onCreateZoom: (params: CreateMeetingParams) => Promise<void> | void
}

const hiddenPanelClassName = "contents [&[hidden]]:hidden"

export function CreateStreamModal({ open, initialTab, onOpenChange, youtubeAvailable, zoomAvailable, youtubePreset, onCreateYouTube, onCreateZoom, initialTitle, initialScheduledAt }: CreateStreamModalProps) {
  const drafts = useCreateStreamDrafts({ open, initialTab, youtubeAvailable, zoomAvailable, onOpenChange })

  return (
    <Modal open={open} onOpenChange={onOpenChange} closeOnBackdropClick={false}>
      <Modal.Portal>
        <Modal.Backdrop />
        <Modal.Positioner>
          <Modal.FullScreenPanel className="w-full !max-w-lg landscape:!max-w-none">
            <Modal.Header><Label.md>{drafts.state.title}</Label.md></Modal.Header>
            <CreateStreamDraftsContext value={drafts.context}>
              <Tabs value={drafts.state.tab} onValueChange={drafts.actions.changeTab} className="flex min-h-0 flex-1 flex-col">
                <Tabs.List className="shrink-0 px-5">
                  {youtubeAvailable ? (
                    <Tabs.Tab value="youtube" className="gap-2">
                      <StreamProviderIcon provider="youtube" decorative />
                      YouTube
                    </Tabs.Tab>
                  ) : null}
                  {zoomAvailable ? (
                    <Tabs.Tab value="zoom" className="gap-2">
                      <StreamProviderIcon provider="zoom" decorative />
                      Zoom
                    </Tabs.Tab>
                  ) : null}
                </Tabs.List>
                <Tabs.Panels className="contents">
                  {youtubeAvailable ? (
                    <Tabs.Panel value="youtube" keepMounted className={hiddenPanelClassName}>
                      <StreamForm open={open} onOpenChange={onOpenChange} onSubmit={onCreateYouTube} preset={youtubePreset} initialTitle={initialTitle} initialScheduledAt={initialScheduledAt} reviewCreateAttemptOnOpen={drafts.state.tab === "youtube"} />
                    </Tabs.Panel>
                  ) : null}
                  {zoomAvailable ? (
                    <Tabs.Panel value="zoom" keepMounted className={hiddenPanelClassName}>
                      <MeetingForm open={open} onOpenChange={onOpenChange} onSubmit={onCreateZoom} initialTitle={initialTitle} initialScheduledAt={initialScheduledAt} />
                    </Tabs.Panel>
                  ) : null}
                </Tabs.Panels>
              </Tabs>
            </CreateStreamDraftsContext>
          </Modal.FullScreenPanel>
        </Modal.Positioner>
      </Modal.Portal>
    </Modal>
  )
}
