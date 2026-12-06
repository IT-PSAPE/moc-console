import { withActor } from "@moc/backend/database"
import { prepareScheduledMessages } from "@moc/backend/workers/scheduled-messages"
import { runWeeklyArchive } from "@moc/backend/workers/weekly-archive"
import { processBroadcastMediaCleanup } from "@moc/backend/storage/broadcast-media-cleanup"
import { cleanupExpiredUploads, cleanupOrphanMultipartUploads, cleanupOrphanStagingObjects, processUploadJobs } from "@moc/backend/storage/finalize-worker"
import { purgeApiMaintenanceData } from "./maintenance-cleanup.js"
import { processPendingDeliveries } from "./notifications/delivery-store.js"
import { processPendingOutbox } from "./notifications/outbox.js"
import { processPendingConsolePushDeliveries } from "./push/delivery-store.js"
import { syncManagementCommands } from "./scheduled-messages/commands.js"
import { runStreamSync } from "./streams/run-stream-sync.js"

export const scheduledJobs = {
  async scheduled() {
    const [messages, outbox] = await Promise.allSettled([prepareScheduledMessages(), processPendingOutbox()])
    const deliveries = await processPendingDeliveries()
    if (messages.status === "rejected") throw messages.reason
    if (outbox.status === "rejected") throw outbox.reason
    return { outbox: outbox.value, deliveries }
  },
  async notifications() {
    const outbox = await processPendingOutbox()
    const deliveries = await processPendingDeliveries()
    const commands = process.env.TELEGRAM_SYNC_COMMANDS === "false" ? null : await syncManagementCommands()
    const maintenance = await purgeApiMaintenanceData()
    return { outbox, deliveries, maintenance, commands }
  },
  async uploads() {
    const finalized = await processUploadJobs(4)
    const cleaned = await cleanupExpiredUploads(100)
    const orphaned = await cleanupOrphanStagingObjects()
    const orphanMultiparts = await cleanupOrphanMultipartUploads()
    const broadcastMedia = await processBroadcastMediaCleanup()
    return { finalized, cleaned, orphaned, orphanMultiparts, broadcastMedia }
  },
  async archive() { return runWeeklyArchive() },
  async push() { return { deliveries: await processPendingConsolePushDeliveries() } },
  async streams() {
    return withActor({ userId: null, workspaceId: null, role: "moc_worker" }, async (client) => {
      const lease = await client.query<{ locked: boolean }>(
        "SELECT pg_try_advisory_xact_lock(hashtextextended('moc-provider-stream-sync', 0)) AS locked",
      )
      return lease.rows[0]?.locked ? runStreamSync() : { skipped: true }
    })
  },
} satisfies Record<string, () => Promise<object>>
