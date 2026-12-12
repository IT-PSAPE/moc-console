import { renderToStaticMarkup } from "react-dom/server"
import { createRef } from "react"
import { describe, expect, test } from "vitest"
import { YouTubeBroadcastReview } from "../../../../../apps/console/src/features/streams/youtube-broadcast-review"

const panelRef = createRef<HTMLElement>()

describe("YouTube broadcast review UI", () => {
  test("shows the verified channel, active and upcoming entries, and Studio links", () => {
    const markup = renderToStaticMarkup(<YouTubeBroadcastReview
      isOpen
      isLoading={false}
      error={null}
      channelTitle="Review channel"
      broadcasts={[{ id: "broadcast-1", title: "Unlisted rehearsal", lifecycle: "Live", scheduledAt: "12 Dec 2026, 10:00", watchHref: "https://www.youtube.com/watch?v=broadcast-1", studioHref: "https://studio.youtube.com/video/broadcast-1/edit" }]}
      studioHref="https://studio.youtube.com/channel/channel-1/videos/live"
      panelRef={panelRef}
      copiedId={null}
      onCopyLink={() => undefined}
      onRetry={() => undefined}
      onClose={() => undefined}
    />)

    expect(markup).toContain("Reviewing Review channel")
    expect(markup).toContain("Unlisted rehearsal")
    expect(markup).toContain("Live")
    expect(markup).toContain("Open in Studio")
    expect(markup).toContain("Copy link for Unlisted rehearsal")
    expect(markup).toContain("/channel/channel-1/videos/live")
    expect(markup).not.toContain("/livestreaming")
  })

  test("empty results do not claim that an earlier broadcast is absent", () => {
    const markup = renderToStaticMarkup(<YouTubeBroadcastReview
      isOpen
      isLoading={false}
      error={null}
      channelTitle="Review channel"
      broadcasts={[]}
      studioHref="https://studio.youtube.com"
      panelRef={panelRef}
      copiedId={null}
      onCopyLink={() => undefined}
      onRetry={() => undefined}
      onClose={() => undefined}
    />)

    expect(markup).toContain("cannot confirm whether an earlier broadcast was completed or removed")
  })

  test("review failures stay readable and expose an explicit retry", () => {
    const markup = renderToStaticMarkup(<YouTubeBroadcastReview
      isOpen
      isLoading={false}
      error="The YouTube connection changed after this request started. Review the original channel directly in YouTube Studio."
      channelTitle={null}
      broadcasts={[]}
      studioHref="https://studio.youtube.com"
      panelRef={panelRef}
      copiedId={null}
      onCopyLink={() => undefined}
      onRetry={() => undefined}
      onClose={() => undefined}
    />)

    expect(markup).toContain("Couldn&#x27;t review YouTube broadcasts")
    expect(markup).toContain("Retry review")
    expect(markup).toContain("https://studio.youtube.com")
  })
})
