import type { PlatformOperation } from './context.js'
import { scheduledSnapshot, scheduledSnapshotView, mutateScheduledMessages } from '../scheduled-messages/handler.js'

function inputRecord(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid request')
  return input as Record<string, unknown>
}

const scheduledSnapshotOperation: PlatformOperation = {
  permission: 'can_update',
  run: async (context, input) => scheduledSnapshot(context.workspaceId,context.db,false,scheduledSnapshotView(input == null ? undefined : inputRecord(input).view),input == null ? undefined : inputRecord(input).cursor),
}

const scheduledMutateOperation: PlatformOperation = {
  permission: 'can_update',
  async run(context, input) {
    // Domain mutations commit before delivery reads their durable queue. The
    // creation receipt makes a later snapshot/readback failure safe to retry.
    await mutateScheduledMessages(context.userId, context.workspaceId, inputRecord(input))
    return scheduledSnapshot(context.workspaceId,context.db,false)
  },
}

export const operations: Record<string, PlatformOperation> = {
  'scheduled.snapshot': scheduledSnapshotOperation,
  'scheduled.mutate': scheduledMutateOperation,
}
