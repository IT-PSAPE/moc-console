import assert from "node:assert/strict"
import { describe, it } from "vitest"

import { IntegrationNotConnectedError } from "../../../../../apps/api/server/integration-access.js"
import { IntegrationStoreError } from "../../../../../apps/api/server/integration-oauth-store.js"
import { ProviderRequestTimeoutError } from "../../../../../apps/api/server/provider-config.js"
import { ProviderUpstreamError } from "../../../../../apps/api/server/provider-failure.js"
import { toZoomMeetingUpsertRow, type ZoomMeetingSyncRow, type ZoomMeetingUpsertRow } from "../../../../../apps/api/server/streams/meeting-row.js"
import type { ZoomSyncConnection } from "../../../../../apps/api/server/streams/provider-connections.js"
import { sweepProvider } from "../../../../../apps/api/server/streams/sweep-provider.js"
import type { SyncFailure } from "../../../../../apps/api/server/streams/sync-summary.js"
import { syncWorkspaceZoomMeetings } from "../../../../../apps/api/server/streams/zoom-meeting-sync.js"
import type { AdoptedMeetingRow, TrackedMeetingRow, ZoomSyncDependencies } from "../../../../../apps/api/server/streams/zoom-sync-store.js"

const connection: ZoomSyncConnection = { connectedBy: "connecting-user", workspaceId: "workspace-1", zoomConnectionId: "zoom-connection-1" }
const now = new Date("2026-08-05T12:00:00.000Z")

type Recorded = {
  announced: number[]
  deleted: string[][]
  upserted: ZoomMeetingUpsertRow[]
}

function meeting(id: number, startTime: string | null, overrides: Partial<ZoomMeetingSyncRow> = {}): ZoomMeetingSyncRow {
  return { id, topic: `Meeting ${id}`, start_time: startTime, duration: 60, timezone: "UTC", ...overrides }
}

function tracked(zoomMeetingId: number, createdBy: string): TrackedMeetingRow {
  return { id: `row-${zoomMeetingId}`, zoom_meeting_id: zoomMeetingId, recurrence_type: "none", start_time: "2026-08-05T13:00:00.000Z", created_by: createdBy }
}

function createDependencies(
  overrides: Partial<ZoomSyncDependencies>,
  recorded: Recorded = { announced: [], deleted: [], upserted: [] },
): { dependencies: ZoomSyncDependencies; recorded: Recorded } {
  let upcoming: ZoomMeetingSyncRow[] = []
  const dependencies: ZoomSyncDependencies = {
    announceMeeting: async (_workspaceId, row) => {
      recorded.announced.push(row.zoom_meeting_id)
    },
    deleteMeetings: async (_workspaceId, meetingRowIds) => {
      recorded.deleted.push(meetingRowIds)
    },
    fetchUpcomingMeetings: async () => [],
    lookUpMeeting: async (_workspace,id) => {
      const row=upcoming.find(meeting=>meeting.id===id)
      if(!row) throw new ProviderUpstreamError("failed")
      return row
    },
    now: () => now,
    readAdoptedMeetings: async (_workspaceId, zoomMeetingIds) => recorded.upserted
      .filter((row) => zoomMeetingIds.includes(row.zoom_meeting_id))
      .map((row): AdoptedMeetingRow => ({
        id: `row-${row.zoom_meeting_id}`,
        join_url: row.join_url,
        notified_at: null,
        start_time: row.start_time,
        topic: row.topic,
        zoom_meeting_id: row.zoom_meeting_id,
      })),
    readTrackedMeetings: async () => [],
    upsertMeetings: async (rows) => {
      recorded.upserted.push(...rows)
    },
    ...overrides,
    fetchUpcomingMeetings: async (workspace,generation) => {
      upcoming=await (overrides.fetchUpcomingMeetings?.(workspace,generation) ?? Promise.resolve([]))
      return upcoming
    },
  }
  return { dependencies, recorded }
}

describe("syncWorkspaceZoomMeetings", () => {
  it("maps every supported provider meeting type without losing no-fixed-time recurrence", () => {
    for (const [type, expected] of [[1, "instant"], [2, "scheduled"], [3, "recurring_no_fixed"], [8, "recurring_fixed"]] as const) {
      assert.equal(toZoomMeetingUpsertRow({ id: 101, type }, "workspace", "connection", "user").meeting_type, expected)
    }
  })

  it("anchors reconciliation to the local version before contacting the provider", async () => {
    const order: string[] = []
    const { dependencies, recorded } = createDependencies({
      readTrackedMeetings: async () => { order.push("local"); return [{ ...tracked(101, "user"), updated_at: "2026-11-18T00:00:00.123456Z" }] },
      fetchUpcomingMeetings: async () => { order.push("provider"); return [meeting(101, "2099-01-01T12:00:00Z")] },
    })
    await syncWorkspaceZoomMeetings(connection, dependencies)
    assert.deepEqual(order, ["local", "provider"])
    assert.equal(recorded.upserted[0].expected_updated_at, "2026-11-18T00:00:00.123456Z")
  })

  it("stamps the connection and hydrates canonical detail fields without host-only URLs", async () => {
    const { dependencies, recorded } = createDependencies({
      // The canonical mapper preserves a participant passcode but excludes host start URLs.
      fetchUpcomingMeetings: async () => [{
        ...meeting(1, "2026-08-05T13:00:00.000Z", { join_url: "https://zoom.us/j/1" }),
        start_url: "https://zoom.us/s/host-secret",
        type:2,agenda:"Canonical full agenda",settings:{waiting_room:false,mute_upon_entry:false,continuous_meeting_chat:{enable:true}},
        password: "secret",
      } as ZoomMeetingSyncRow],
    })

    const result = await syncWorkspaceZoomMeetings(connection, dependencies)

    assert.equal(result.adopted, 1)
    assert.deepEqual(Object.keys(recorded.upserted[0]).sort(), [
      "continuous_chat", "created_by", "description", "duration", "expected_updated_at", "generation", "join_url", "meeting_type", "mute_on_entry", "password", "provider_details_verified", "provider_occurrences", "recurrence_days", "recurrence_interval", "recurrence_rule", "recurrence_type",
      "start_time", "timezone", "topic", "waiting_room", "workspace_id", "zoom_connection_id", "zoom_meeting_id",
    ])
    assert.equal(recorded.upserted[0].password, "secret")
    assert.equal(recorded.upserted[0].zoom_connection_id, "zoom-connection-1")
    assert.equal(recorded.upserted[0].expected_updated_at, null)
    assert.equal(recorded.upserted[0].created_by, "connecting-user")
  })

  it("keeps the existing author when reconciling and does not adopt a finished meeting", async () => {
    const { dependencies, recorded } = createDependencies({
      fetchUpcomingMeetings: async () => [
        meeting(1, "2026-08-05T13:00:00.000Z"),
        meeting(2, "2026-08-05T10:00:00.000Z"),
      ],
      readTrackedMeetings: async () => [tracked(1, "original-author")],
    })

    const result = await syncWorkspaceZoomMeetings(connection, dependencies)

    assert.deepEqual(result, { adopted: 0, announced: 0, announceFailed: 0, deleted: 0, reconciled: 1 })
    assert.deepEqual(recorded.upserted.map((row) => [row.zoom_meeting_id, row.created_by]), [[1, "original-author"]])
    assert.deepEqual(recorded.announced, [])
  })

  it("deletes a local row only when Zoom itself reports the meeting as gone", async () => {
    const { dependencies, recorded } = createDependencies({
      lookUpMeeting: async (_workspaceId, zoomMeetingId) => {
        if (zoomMeetingId === 1) throw new ProviderUpstreamError("not_found")
        throw new ProviderUpstreamError(zoomMeetingId === 2 ? "forbidden" : "failed")
      },
      readTrackedMeetings: async () => [tracked(1, "author"), tracked(2, "author"), tracked(3, "author")],
    })

    const result = await syncWorkspaceZoomMeetings(connection, dependencies)

    assert.deepEqual(recorded.deleted, [["row-1"]])
    assert.equal(result.deleted, 1)
    // An inconclusive answer changes nothing: those rows are neither deleted nor rewritten.
    assert.equal(result.reconciled, 0)
    assert.deepEqual(result.detailFailures, [{ reason: "forbidden", count: 1 }, { reason: "upstream_failed", count: 1 }])
  })

  it.each([false, true])("reports an incomplete workspace with confirmed detail updates = %s", async (hasConfirmedRow) => {
    const { dependencies, recorded } = createDependencies({
      readTrackedMeetings: async () => hasConfirmedRow ? [tracked(1, "author"), tracked(2, "author")] : [tracked(1, "author")],
      lookUpMeeting: async (_workspaceId, id) => {
        if (id === 1) throw new ProviderUpstreamError("forbidden")
        return meeting(id, "2026-08-05T14:00:00.000Z")
      },
    })
    const failures: SyncFailure[] = []
    const summary = await sweepProvider("zoom", { connections: [connection], skipped: [], failures: [] }, (workspace) => syncWorkspaceZoomMeetings(workspace, dependencies), 1, () => 0, failures)

    assert.deepEqual(failures, [{ provider: "zoom", reason: "forbidden", workspaceId: connection.workspaceId }])
    assert.equal(summary.failed, 1)
    assert.equal(summary.synced, 0)
    assert.equal(summary.reconciled, hasConfirmedRow ? 1 : 0)
    assert.deepEqual(recorded.upserted.map((row) => row.zoom_meeting_id), hasConfirmedRow ? [2] : [])
  })

  it("stops this workspace's Zoom sync instead of spending the invocation on doomed lookups", async () => {
    // A connection torn down or a credential store outage mid-sweep belongs here
    // too: the remaining lookups cannot succeed, and swallowing them left the
    // upsert to fail against the deleted connection under an unrelated reason.
    const failures = [
      new ProviderUpstreamError("unauthorized"),
      new ProviderUpstreamError("rate_limited"),
      new ProviderRequestTimeoutError(),
      new IntegrationNotConnectedError("zoom"),
      new IntegrationStoreError(),
    ]
    for (const failure of failures) {
      let lookups = 0
      const { dependencies, recorded } = createDependencies({
        lookUpMeeting: async () => {
          lookups += 1
          throw failure
        },
        readTrackedMeetings: async () => [tracked(1, "author"), tracked(2, "author")],
      })

      await assert.rejects(syncWorkspaceZoomMeetings(connection, dependencies), (error) => error === failure)
      assert.equal(lookups, 1)
      assert.deepEqual(recorded.deleted, [])
      assert.deepEqual(recorded.upserted, [])
    }
  })

  it("announces exactly the meetings it adopted", async () => {
    const { dependencies, recorded } = createDependencies({
      fetchUpcomingMeetings: async () => [meeting(1, "2026-08-05T13:00:00.000Z"), meeting(2, "2026-08-05T14:00:00.000Z")],
      readTrackedMeetings: async () => [tracked(2, "original-author")],
    })

    const result = await syncWorkspaceZoomMeetings(connection, dependencies)

    assert.equal(result.announced, 1)
    assert.deepEqual(recorded.announced, [1])
  })
})
