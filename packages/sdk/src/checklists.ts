import type { Checklist } from "@moc/types/checklists"
import type { MocTransport } from "./transport"

export type CreateChecklistInstanceOverrides = { id?: string; name?: string; description?: string; scheduledAt?: string; requestId?: string }
export type RequestRelatedChecklist = { id: string; name: string; completedItems: number; totalItems: number }

type ChecklistsClient = {
  setRequest(id: string, requestId: string | null, expectedRequestId: string | null, workspaceId: string): Promise<void>
  list(workspaceId?: string): Promise<Checklist[]>
  listAssignedItemIds(workspaceId: string): Promise<string[]>
  getById(id: string, workspaceId?: string): Promise<Checklist | undefined>
  getRelatedToRequest(workspaceId: string, requestId: string): Promise<RequestRelatedChecklist[]>
  save(checklist: Checklist, workspaceId: string, expectedUpdatedAt?: string, activitySessionId?: string): Promise<Checklist>
  create(checklist: Checklist, workspaceId: string): Promise<Checklist>
  delete(id: string, kind: Checklist["kind"], expectedUpdatedAt: string, workspaceId: string): Promise<void>
  createFromTemplate(templateId: string, overrides: CreateChecklistInstanceOverrides, workspaceId: string): Promise<string>
  addAssignee(itemId: string, userId: string, workspaceId: string, activitySessionId?: string): Promise<boolean>
  removeAssignee(itemId: string, userId: string, workspaceId: string, activitySessionId?: string): Promise<void>
  addMember(checklistId: string, userId: string, workspaceId: string, activitySessionId?: string): Promise<void>
  removeMember(checklistId: string, userId: string, workspaceId: string, activitySessionId?: string): Promise<void>
  clearAssignments(checklistId: string, workspaceId: string, activitySessionId?: string): Promise<string[]>
  resetRun(checklistId: string, expectedUpdatedAt: string, workspaceId: string, activitySessionId: string): Promise<{ checklist: Checklist; userIds: string[] }>
}

function sessionInput(activitySessionId?: string): { activitySessionId?: string } {
  return activitySessionId ? { activitySessionId } : {}
}

export function createChecklistsClient(transport: MocTransport): ChecklistsClient {
  async function call<T>(operation: string, input?: unknown, workspaceId?: string): Promise<T> {
    return transport.call<T>("checklists", operation, input, workspaceId)
  }

  async function callVoid(operation: string, input?: unknown, workspaceId?: string): Promise<void> {
    await call<null>(operation, input, workspaceId)
  }

  return {
    setRequest: (id, requestId, expectedRequestId, workspaceId) => callVoid("setRequest", { id, requestId, expectedRequestId }, workspaceId),
    list: (workspaceId) => call<Checklist[]>("list", { workspaceId }, workspaceId),
    listAssignedItemIds: (workspaceId) => call<string[]>("listAssignedItemIds", undefined, workspaceId),
    getById: (id, workspaceId) => call<Checklist | undefined>("getById", { id, workspaceId }, workspaceId),
    getRelatedToRequest: (workspaceId, requestId) => call<RequestRelatedChecklist[]>("getRelatedToRequest", { workspaceId, requestId }, workspaceId),
    save: (checklist, workspaceId, expectedUpdatedAt, activitySessionId) => call<Checklist>("save", { checklist, ...(expectedUpdatedAt ? { expectedUpdatedAt } : {}), ...sessionInput(activitySessionId) }, workspaceId),
    create: (checklist, workspaceId) => call<Checklist>("create", { checklist }, workspaceId),
    delete: (id, kind, expectedUpdatedAt, workspaceId) => callVoid("delete", { id, kind, expectedUpdatedAt }, workspaceId),
    createFromTemplate: (templateId, overrides, workspaceId) => call<string>("createFromTemplate", { templateId, overrides }, workspaceId),
    addAssignee: (itemId, userId, workspaceId, activitySessionId) => call<boolean>("addAssignee", { itemId, userId, ...sessionInput(activitySessionId) }, workspaceId),
    removeAssignee: (itemId, userId, workspaceId, activitySessionId) => callVoid("removeAssignee", { itemId, userId, ...sessionInput(activitySessionId) }, workspaceId),
    addMember: (checklistId, userId, workspaceId, activitySessionId) => callVoid("addMember", { checklistId, userId, ...sessionInput(activitySessionId) }, workspaceId),
    removeMember: (checklistId, userId, workspaceId, activitySessionId) => callVoid("removeMember", { checklistId, userId, ...sessionInput(activitySessionId) }, workspaceId),
    clearAssignments: (checklistId, workspaceId, activitySessionId) => call<string[]>("clearAssignments", { checklistId, ...sessionInput(activitySessionId) }, workspaceId),
    resetRun: (checklistId, expectedUpdatedAt, workspaceId, activitySessionId) => call<{ checklist: Checklist; userIds: string[] }>("resetRun", { checklistId, expectedUpdatedAt, activitySessionId }, workspaceId),
  }
}
