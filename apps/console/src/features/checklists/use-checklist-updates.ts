import { useWorkspaceCacheLifecycle } from '@/hooks/use-workspace-cache-lifecycle'
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Checklist } from "@moc/types/checklists";
import { saveChecklist } from "@/data/mutate-checklists";
import { captureWorkspaceCacheScope, isCurrentWorkspaceCacheScope, type WorkspaceCacheScope } from "@/data/workspace-cache-scope";
import { compareEntityVersions } from "@/data/entity-cache-version";
import type { ChecklistUpdate } from "./checklist-types";
import { rebaseChecklistChanges } from "./rebase-checklist-changes";
import { useBeforeUnloadWarning } from "@moc/ui/hooks/use-before-unload-warning";

type CapturedUpdate = { before: Checklist; after: Checklist; activitySessionId: string };
type PendingChecklist = {
  scope: WorkspaceCacheScope;
  base: Checklist;
  draft: Checklist;
  updates: CapturedUpdate[];
  error: Error | null;
  promise: Promise<void> | null;
};
type ChecklistUpdateOptions = {
  checklists: Checklist[];
  workspaceId: string | null;
  settle: (scope: WorkspaceCacheScope, saved: Checklist) => Checklist | null | undefined;
  reload: (force?: boolean) => Promise<void>;
};

function replay(entry: PendingChecklist, base: Checklist, limit = entry.updates.length): { draft: Checklist; conflict: boolean } {
  let draft = base;
  let conflict = false;
  for (let index = 0; index < limit; index++) {
    const update = entry.updates[index];
    const result = rebaseChecklistChanges(update.before, update.after, draft);
    draft = result.checklist;
    conflict ||= result.conflict;
  }
  return { draft, conflict };
}

export function useChecklistUpdates({ checklists, workspaceId, settle, reload }: ChecklistUpdateOptions) {
  const { session } = useWorkspaceCacheLifecycle();
  const store = useMemo(() => ({ session, active: true, workspaces: new Map<string, Map<string, PendingChecklist>>() }), [session]);
  const entries = useMemo(() => {
    if (!workspaceId) return new Map<string, PendingChecklist>();
    let current = store.workspaces.get(workspaceId);
    if (!current) { current = new Map(); store.workspaces.set(workspaceId, current); }
    return current;
  }, [store, workspaceId]);
  const [, setRevision] = useState(0);
  useEffect(() => { store.active = true; return () => { store.active = false; }; }, [store]);
  const notify = useCallback(() => { if (store.active) setRevision(current => current + 1); }, [store]);

  const flush = useCallback((id: string, entry: PendingChecklist): Promise<void> => {
    if (entry.promise) return entry.promise;
    entry.error = null;
    // Capture the leading edit immediately. Later edits can join the next
    // write while this one is in flight, without delaying the first save.
    let batchSize = 1;
    const promise = Promise.resolve().then(async () => {
      try {
        while (store.active && isCurrentWorkspaceCacheScope(entry.scope) && entry.updates.length) {
          const rebased = replay(entry, entry.base);
          entry.draft = rebased.draft;
          if (rebased.conflict) throw new Error("This checklist changed elsewhere. Your changes are kept here. Discard and reload to review the saved version.");
          const { activitySessionId } = entry.updates[0];
          const submitted = batchSize === entry.updates.length ? rebased.draft : replay(entry, entry.base, batchSize).draft;
          const saved = await saveChecklist(submitted, entry.scope.workspaceId, entry.base.updatedAt, activitySessionId);
          if (!store.active || !isCurrentWorkspaceCacheScope(entry.scope)) return;
          const canonical = settle(entry.scope, saved);
          if (canonical === undefined) return;
          entry.updates.splice(0, batchSize);
          batchSize = 1;
          while (batchSize < entry.updates.length && entry.updates[batchSize].activitySessionId === entry.updates[0].activitySessionId) batchSize++;
          if (canonical === null) {
            if (entry.updates.length) throw new Error("This checklist was removed elsewhere. Your remaining changes are kept here until you discard and reload.");
            break;
          }
          entry.base = canonical;
          entry.draft = replay(entry, canonical).draft;
          notify();
        }
        if (!entry.updates.length) store.workspaces.get(entry.scope.workspaceId)?.delete(id);
      } catch (error) {
        entry.error = error instanceof Error ? error : new Error("The checklist could not be saved.");
      } finally {
        entry.promise = null;
        notify();
      }
    });
    entry.promise = promise;
    notify();
    return promise;
  }, [notify, settle, store]);

  const updateChecklist = useCallback((id: string, update: ChecklistUpdate, activitySessionId: string): Promise<void> => {
    if (!workspaceId) return Promise.resolve();
    let entry = entries.get(id);
    if (!entry) {
      const base = checklists.find(value => value.id === id);
      if (!base) return Promise.resolve();
      entry = { scope: captureWorkspaceCacheScope(workspaceId), base, draft: base, updates: [], error: null, promise: null };
      entries.set(id, entry);
    }
    const observed = checklists.find(value => value.id === id);
    const base = observed && compareEntityVersions(observed, entry.base) > 0 ? observed : entry.base;
    const before = replay(entry, base).draft;
    entry.draft = update(before);
    entry.updates.push({ before, after: entry.draft, activitySessionId });
    notify();
    return flush(id, entry);
  }, [checklists, entries, flush, notify, workspaceId]);
  const retryChecklist = useCallback((id: string): Promise<void> => {
    const entry = entries.get(id);
    if (!entry) return Promise.resolve();
    const observed = checklists.find(value => value.id === id);
    if (observed && compareEntityVersions(observed, entry.base) > 0) entry.base = observed;
    return flush(id, entry);
  }, [checklists, entries, flush]);
  const discardChecklistChanges = useCallback(async (id: string): Promise<void> => {
    if (entries.get(id)?.promise) return;
    entries.delete(id);
    notify();
    await reload(true);
  }, [entries, notify, reload]);
  const finishChecklistUpdates = useCallback(async (id: string): Promise<void> => {
    const entry = entries.get(id);
    await entry?.promise;
    if (entry?.error) throw entry.error;
  }, [entries]);
  const forgetChecklist = useCallback((id: string): void => { entries.delete(id); notify(); }, [entries, notify]);

  const errors: Record<string, { error: Error; isSaving: boolean }> = {};
  const visible = checklists.map(value => {
    const entry = entries.get(value.id);
    return entry ? replay(entry, compareEntityVersions(value, entry.base) > 0 ? value : entry.base).draft : value;
  });
  for (const [id, entry] of entries) {
    if (!visible.some(value => value.id === id)) visible.unshift(entry.draft);
    if (entry.error) errors[id] = { error: entry.error, isSaving: entry.promise !== null };
  }
  const hasUnsavedChanges = [...store.workspaces.values()].some(workspace => workspace.size > 0);
  useBeforeUnloadWarning(hasUnsavedChanges);
  return { state: { checklists: visible, errors, hasUnsavedChanges }, actions: { updateChecklist, retryChecklist, discardChecklistChanges, finishChecklistUpdates, forgetChecklist } };
}
