import { fetchChecklistById, fetchChecklists } from "@/data/fetch-checklists";
import {
  createBlankChecklist as createBlankChecklistRecord,
  createChecklistInstance as createChecklistInstanceRecord,
  createChecklistTemplateFromRun as createChecklistTemplateFromRunRecord,
  deleteChecklist,
  createChecklist as createChecklistRecord,
  type CreateBlankChecklistInput,
} from "@/data/mutate-checklists";
import type { CreateChecklistInstanceOverrides } from "@moc/sdk";
import { useWorkspaceResource } from "@/hooks/use-workspace-resource";
import { useWorkspace } from "@/lib/workspace-context";
import type { Checklist } from "@moc/types/checklists";
import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { useChecklistUpdates } from "./use-checklist-updates";
import type { ChecklistUpdate } from "./checklist-types";
import { randomId } from "@moc/utils/random-id";
import { captureWorkspaceCacheScope, type WorkspaceCacheScope } from "@/data/workspace-cache-scope";
import { publishWorkspaceEntity, removeWorkspaceEntity } from "@/data/workspace-entity-cache";

type TemplateCreation = { run: Checklist; id: string; promise: Promise<Checklist> | null };

type ChecklistsContextValue = {
  state: {
    checklists: Checklist[];
    isLoadingChecklists: boolean;
    isInitialLoadingChecklists: boolean;
    checklistsError: Error | null;
    checklistSaveErrors: Record<string, { error: Error; isSaving: boolean }>;
  };
  actions: {
    loadChecklists: () => Promise<void>;
    retryChecklists: () => Promise<void>;
    createChecklist: (checklist: Checklist) => Promise<Checklist>;
    updateChecklist: (id: string, update: ChecklistUpdate, activitySessionId: string) => Promise<void>;
    finishChecklistUpdates: (id: string) => Promise<void>;
    retryChecklist: (id: string) => Promise<void>;
    discardChecklistChanges: (id: string) => Promise<void>;
    createChecklistInstance: (template: Checklist, overrides?: CreateChecklistInstanceOverrides) => Promise<Checklist>;
    createBlankChecklist: (input: CreateBlankChecklistInput) => Promise<Checklist>;
    createChecklistTemplateFromRun: (run: Checklist) => Promise<Checklist>;
    removeChecklist: (checklist: Pick<Checklist, 'id' | 'kind'>, expectedUpdatedAt: string, signal: AbortSignal) => Promise<void>;
    refreshChecklist: (checklist: Pick<Checklist, 'id' | 'kind'>, signal: AbortSignal) => Promise<boolean>;
  };
};

const ChecklistsContext = createContext<ChecklistsContextValue | null>(null);
const emptyChecklists: Checklist[] = [];

export function ChecklistsProvider({ children }: { children: ReactNode }) {
  const { currentWorkspaceId } = useWorkspace();
  const templateCreations = useMemo(() => ({ workspaceId: currentWorkspaceId, attempts: new Map<string, TemplateCreation>() }), [currentWorkspaceId]);
  const { data: savedChecklists, error: checklistsError, isLoading: isLoadingChecklists, isInitialLoading: isInitialLoadingChecklists, load } = useWorkspaceResource({ deferInitialLoad: true, emptyValue: emptyChecklists, fetcher: fetchChecklists, resource: "checklists", workspaceId: currentWorkspaceId });
  const settleChecklist = useCallback((scope: WorkspaceCacheScope, saved: Checklist) => publishWorkspaceEntity(scope, "checklists", saved), []);
  const updates = useChecklistUpdates({ checklists: savedChecklists, workspaceId: currentWorkspaceId, settle: settleChecklist, reload: load });
  const { state: { checklists, errors: checklistSaveErrors }, actions: { updateChecklist, retryChecklist, discardChecklistChanges, finishChecklistUpdates, forgetChecklist } } = updates;

  const loadChecklists = useCallback(async () => {
    await load();
  }, [load]);

  const retryChecklists = useCallback(async () => {
    await load(true);
  }, [load]);

  const createChecklist = useCallback(async (checklist: Checklist) => {
    if (!currentWorkspaceId) throw new Error("Select a workspace");
    const scope = captureWorkspaceCacheScope(currentWorkspaceId);
    const saved = await createChecklistRecord(checklist);
    settleChecklist(scope, saved);
    return saved;
  }, [currentWorkspaceId, settleChecklist]);

  const createChecklistInstance = useCallback(async (template: Checklist, overrides?: CreateChecklistInstanceOverrides) => {
    if (!currentWorkspaceId) throw new Error("Select a workspace");
    const scope = captureWorkspaceCacheScope(currentWorkspaceId);
    const checklist = await createChecklistInstanceRecord(template, overrides);
    settleChecklist(scope, checklist);
    return checklist;
  }, [currentWorkspaceId, settleChecklist]);

  const createBlankChecklist = useCallback(async (input: CreateBlankChecklistInput) => {
    if (!currentWorkspaceId) throw new Error("Select a workspace");
    const scope = captureWorkspaceCacheScope(currentWorkspaceId);
    const checklist = await createBlankChecklistRecord(input);
    settleChecklist(scope, checklist);
    return checklist;
  }, [currentWorkspaceId, settleChecklist]);

  const createChecklistTemplateFromRun = useCallback((run: Checklist): Promise<Checklist> => {
    let attempt = templateCreations.attempts.get(run.id);
    if (!attempt) {
      attempt = { run, id: randomId(), promise: null };
      templateCreations.attempts.set(run.id, attempt);
    }
    if (attempt.promise) return attempt.promise;
    const current = attempt;
    if (!currentWorkspaceId) return Promise.reject(new Error("Select a workspace"));
    const scope = captureWorkspaceCacheScope(currentWorkspaceId);
    current.promise = createChecklistTemplateFromRunRecord(current.run, current.id).then(checklist => {
      settleChecklist(scope, checklist);
      templateCreations.attempts.delete(run.id);
      return checklist;
    }).finally(() => { current.promise = null; });
    return current.promise;
  }, [currentWorkspaceId, settleChecklist, templateCreations]);

  const removeChecklist = useCallback(async ({ id, kind }: Pick<Checklist, 'id' | 'kind'>, expectedUpdatedAt: string, signal: AbortSignal) => {
    if (!currentWorkspaceId) throw new Error("Select a workspace");
    const scope = captureWorkspaceCacheScope(currentWorkspaceId);
    await finishChecklistUpdates(id);
    signal.throwIfAborted();
    await deleteChecklist(id, kind, expectedUpdatedAt, currentWorkspaceId);
    forgetChecklist(id);
    removeWorkspaceEntity(scope, "checklists", id);
  }, [currentWorkspaceId, finishChecklistUpdates, forgetChecklist]);

  const refreshChecklist = useCallback(async ({ id, kind }: Pick<Checklist, 'id' | 'kind'>, signal: AbortSignal): Promise<boolean> => {
    if (!currentWorkspaceId) throw new Error("Select a workspace");
    const scope = captureWorkspaceCacheScope(currentWorkspaceId);
    const latest = await fetchChecklistById(id, currentWorkspaceId);
    signal.throwIfAborted();
    if (latest?.kind === kind) {
      settleChecklist(scope, latest);
      return true;
    }
    forgetChecklist(id);
    removeWorkspaceEntity(scope, "checklists", id);
    return false;
  }, [currentWorkspaceId, forgetChecklist, settleChecklist]);

  const value = useMemo<ChecklistsContextValue>(() => ({
    state: { checklists, isLoadingChecklists, isInitialLoadingChecklists, checklistsError, checklistSaveErrors },
    actions: { loadChecklists, retryChecklists, createChecklist, updateChecklist, finishChecklistUpdates, retryChecklist, discardChecklistChanges, createChecklistInstance, createBlankChecklist, createChecklistTemplateFromRun, removeChecklist, refreshChecklist },
  }), [checklists, checklistsError, checklistSaveErrors, createBlankChecklist, createChecklist, createChecklistInstance, createChecklistTemplateFromRun, discardChecklistChanges, finishChecklistUpdates, isInitialLoadingChecklists, isLoadingChecklists, loadChecklists, removeChecklist, refreshChecklist, retryChecklist, retryChecklists, updateChecklist]);

  return <ChecklistsContext.Provider value={value}>{children}</ChecklistsContext.Provider>;
}

export function useChecklists() {
  const context = useContext(ChecklistsContext);
  if (!context) throw new Error("useChecklists must be used within a ChecklistsProvider");
  return context;
}
