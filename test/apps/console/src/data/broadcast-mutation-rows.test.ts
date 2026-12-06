import { describe, expect, test } from "vitest"
import { buildBroadcastMutationRows, buildBroadcastUpdateRows } from "../../../../../apps/console/src/data/broadcast-mutation-rows"
import type { BroadcastItem } from "@moc/types/broadcast/broadcast"

describe("buildBroadcastMutationRows", () => {
  test("preserves existing ids and assigns contiguous playlist order", () => {
    const rows = buildBroadcastMutationRows([
      {
        createdAt: "2026-09-03T10:00:00.000Z",
        durationSeconds: 42,
        fileSizeBytes: 100,
        id: "existing-id",
        mimeType: "audio/mpeg",
        publicUrl: "https://example.com/existing.mp3",
        storageBucket: "broadcast-media",
        storagePath: "workspace/existing.mp3",
        title: "Existing",
      },
      {
        durationSeconds: null,
        fileSizeBytes: 200,
        mimeType: "audio/mpeg",
        publicUrl: "https://example.com/new.mp3",
        storageBucket: "broadcast-media",
        storagePath: "workspace/user/new.mp3",
        title: "New",
      },
    ])

    expect(rows).toEqual([
      {
        createdAt: "2026-09-03T10:00:00.000Z",
        durationSeconds: 42,
        fileSizeBytes: 100,
        id: "existing-id",
        mimeType: "audio/mpeg",
        publicUrl: "https://example.com/existing.mp3",
        sortOrder: 0,
        storageBucket: "broadcast-media",
        storagePath: "workspace/existing.mp3",
        title: "Existing",
      },
      {
        createdAt: null,
        durationSeconds: null,
        fileSizeBytes: 200,
        id: null,
        mimeType: "audio/mpeg",
        publicUrl: "https://example.com/new.mp3",
        sortOrder: 1,
        storageBucket: "broadcast-media",
        storagePath: "workspace/user/new.mp3",
        title: "New",
      },
    ])
  })

  test("reuses an already appended video and applies the pending caption choice after save recovery", () => {
    const video = new File(["video"], "clip.mp4", { type: "video/mp4" })
    const replacement = new File(["WEBVTT"], "replacement.vtt", { type: "text/vtt" })
    const saved: BroadcastItem = {
      id: "appended", broadcastId: "broadcast", title: video.name, sortOrder: 0, mimeType: video.type, fileSizeBytes: video.size,
      durationSeconds: 10, storageBucket: "broadcast-media", storagePath: "clip.mp4", publicUrl: "/clip.mp4",
      createdAt: "2026-11-19T08:00:00.123456Z", captions: { storagePath: "original.vtt", publicUrl: "/original.vtt" },
    }
    const uploads = [{ ...saved, clientId: "draft", uploadId: "already-uploaded", file: video }]
    const captions = [{ file: replacement, uploadId: "replacement-upload", storagePath: "replacement.vtt" }]
    function recover(captionFile: File | null | undefined) {
      return buildBroadcastUpdateRows({
        id: saved.broadcastId, workspaceId: "workspace", expectedUpdatedAt: saved.createdAt, title: "Broadcast", description: "",
        kind: "video", currentItems: [saved],
        items: [{ source: "existing", id: saved.id }, { source: "upload", clientId: "draft", file: video, captionFile }],
      }, uploads, captions)
    }
    const [replaced] = recover(replacement)
    expect(recover(replacement)).toHaveLength(1)
    expect(replaced).toMatchObject({ id: saved.id, storagePath: saved.storagePath, captionUploadId: "replacement-upload", captionsPath: "replacement.vtt" })
    expect(recover(null)).toMatchObject([{ id: saved.id, captionUploadId: null, captionsPath: null }])
    const [retained] = recover(undefined)
    expect(retained).toMatchObject({ id: saved.id, captionsPath: "original.vtt" })
    expect(retained).not.toHaveProperty("captionUploadId")
  })
})
