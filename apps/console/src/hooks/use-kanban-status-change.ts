import { useWorkspaceCacheLifecycle } from '@/hooks/use-workspace-cache-lifecycle'
import { useEffect, useRef, useState } from 'react'
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core'
import { useFeedback } from '@moc/ui/components/feedback/feedback-provider'
import { getErrorMessage } from '@moc/utils/get-error-message'
import { getCurrentWorkspaceGeneration } from '@/data/current-workspace'
import { invalidateWorkspaceResource } from '@/data/workspace-resource-cache'
import { useWorkspace } from '@/lib/workspace-context'
import { useTaskLifetime } from './use-task-lifetime'

type KanbanStatusItem = { id: string; updatedAt?: string }

type KanbanStatusOptions<Item extends KanbanStatusItem, Status extends string> = {
  dataKey: string
  resources: readonly string[]
  getStatus: (item: Item) => Status
  setStatus: (item: Item, status: Status) => Item
  sync: (item: Item) => void
  requiresVersion?: true
  persist: (id: string, status: Status, expectedUpdatedAt?: string) => Promise<Item>
  read: (id: string) => Promise<Item | undefined>
  remove: (id: string) => void
  onPersist?: () => Promise<void>
  statusLabel: (status: Status) => string
  errorMessage: string
}

type PendingChange<Item, Status> = {
  confirmed: Item
  status: Status
  version: number
  failed?: boolean
  deleted?: boolean
  reportError: (error: unknown) => void
}

// Keep writes ordered even when a board unmounts and remounts before a write settles.
const pendingWrites = new Map<string, Promise<void>>()
const pendingChanges = new Map<string, PendingChange<KanbanStatusItem, string>>()

export function useKanbanStatusChange<Item extends KanbanStatusItem, Status extends string>(options: KanbanStatusOptions<Item, Status>) {
  const { toast } = useFeedback()
  const { currentWorkspaceId } = useWorkspace()
  const { generation } = useWorkspaceCacheLifecycle()
  const scope = `${generation}:${options.dataKey}`
  const lifetime = useTaskLifetime(scope)
  const [activeItem, setActiveItem] = useState<Item | null>(null)
  const observedDrag = useRef<{ scope: string; item: Item } | null>(null)

  useEffect(() => { setActiveItem(null) }, [scope])

  function getEventItem(event: DragStartEvent | DragEndEvent): Item | null {
    return (event.active.data.current?.[options.dataKey] as Item | undefined) ?? null
  }

  function canHandleDrag(): boolean {
    if (generation !== getCurrentWorkspaceGeneration()) return false
    const controller = lifetime.start()
    lifetime.finish(controller)
    return !controller.signal.aborted
  }

  function handleDragStart(event: DragStartEvent): void {
    if (!canHandleDrag()) return
    const item = getEventItem(event)
    observedDrag.current = options.requiresVersion && item ? { scope, item } : null
    setActiveItem(item)
  }

  async function handleDragEnd(event: DragEndEvent): Promise<void> {
    if (!canHandleDrag()) return
    setActiveItem(null)
    const eventItem = getEventItem(event)
    const observed = observedDrag.current
    observedDrag.current = null
    const item = observed?.scope === scope && observed.item.id === eventItem?.id ? observed.item : eventItem
    if (!item || !event.over) return
    const id = item.id
    const status = event.over.id as Status
    const key = JSON.stringify([generation, options.dataKey, id])
    const previousChange = pendingChanges.get(key) as PendingChange<Item, Status> | undefined
    if (previousChange?.deleted || previousChange?.failed) return
    if ((previousChange?.status ?? options.getStatus(item)) === status) return
    const controller = lifetime.start()
    if (controller.signal.aborted) return
    const change = previousChange ?? { confirmed: item, status, version: 0, reportError }
    change.status = status
    change.reportError = reportError
    const version = ++change.version
    pendingChanges.set(key, change)
    options.sync(options.setStatus(item, status))

    function isCurrentScope(): boolean {
      return generation === getCurrentWorkspaceGeneration()
    }

    function canNotify(): boolean {
      return isCurrentScope() && !controller.signal.aborted
    }

    function reportError(error: unknown): void {
      if (canNotify()) toast({ title: 'Failed to update status', description: getErrorMessage(error, options.errorMessage), variant: 'error' })
    }

    async function persistChange(): Promise<void> {
      try {
        if (!isCurrentScope() || change.deleted || change.failed) return
        const saved = options.requiresVersion
          ? await options.persist(id, status, change.confirmed.updatedAt)
          : await options.persist(id, status)
        if (!isCurrentScope()) return
        change.confirmed = saved
        options.sync(version === change.version ? saved : options.setStatus(saved, change.status))
        void options.onPersist?.().catch(() => undefined)
        if (version === change.version && canNotify()) toast({ title: `Moved to ${options.statusLabel(status)}`, variant: 'success' })
      } catch (error) {
        if (!isCurrentScope()) return
        // A failed versioned write cannot establish the revision for a move made on its optimistic card.
        const versioned = options.requiresVersion === true
        if (!versioned && version !== change.version) return
        change.failed = versioned
        // Settle the captured cache even after the board leaves; only feedback belongs to its lifetime.
        const recovery = await options.read(id).then(value => ({ found: true, value }), () => ({ found: false, value: undefined }))
        if (!isCurrentScope()) return
        if (recovery.found && !recovery.value) {
          change.deleted = true
          options.remove(id)
        } else {
          if (recovery.value) change.confirmed = recovery.value
          options.sync(versioned || version === change.version ? change.confirmed : options.setStatus(change.confirmed, change.status))
        }
        if (versioned) {
          if (!recovery.found && currentWorkspaceId) {
            for (const resource of options.resources) invalidateWorkspaceResource(currentWorkspaceId, resource)
          }
          void options.onPersist?.().catch(() => undefined)
        }
        if (versioned || version === change.version) change.reportError(error)
      } finally {
        if (!isCurrentScope() && currentWorkspaceId) {
          for (const resource of options.resources) invalidateWorkspaceResource(currentWorkspaceId, resource)
        }
        lifetime.finish(controller)
        if (version === change.version) pendingChanges.delete(key)
      }
    }

    const work = (pendingWrites.get(key) ?? Promise.resolve()).then(persistChange)
    const settled = work.then(() => undefined, () => undefined)
    pendingWrites.set(key, settled)
    void settled.then(() => {
      if (pendingWrites.get(key) === settled) pendingWrites.delete(key)
    })
    await work
  }

  return { state: { activeItem }, actions: { handleDragStart, handleDragEnd } }
}
