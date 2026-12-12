import { moc } from "@/lib/moc-client";
import { MocApiError, type CreateChecklistInstanceOverrides } from "@moc/sdk";
import type { Checklist } from "@moc/types/checklists";
import { randomId } from "@moc/utils/random-id";
import { copyChecklist } from "@moc/utils/checklist-copy";
import { getCurrentWorkspaceId } from "./current-workspace";
import { fetchChecklistById } from "./fetch-checklists";
import { reconcileEntityCreation } from "./reconcile-entity-creation";

export type CreateBlankChecklistInput = {
  id?: string;
  requestId?: string;
  name: string;
  description: string;
  scheduledAt?: string;
};

export async function saveChecklist(checklist: Checklist, capturedWorkspaceId?: string, expectedUpdatedAt?: string, activitySessionId?: string): Promise<Checklist> {
  const workspaceId = capturedWorkspaceId ?? await getCurrentWorkspaceId();
  try {
    return await moc.checklists.save(checklist, workspaceId, expectedUpdatedAt, activitySessionId);
  } catch (error) {
    const current = await fetchChecklistById(checklist.id, workspaceId).catch(() => undefined);
    const sameContent = current?.kind === checklist.kind && current.name === checklist.name && current.description === checklist.description
      && (checklist.scheduledAt === undefined || current.scheduledAt === checklist.scheduledAt)
      && JSON.stringify(current.items) === JSON.stringify(checklist.items)
      && JSON.stringify(current.sections) === JSON.stringify(checklist.sections);
    const canReconcile = !(error instanceof MocApiError) || error.status >= 500 || error.status === 408 || error.status === 409;
    if (canReconcile && current && sameContent) return current;
    throw error;
  }
}

export function deleteChecklist(id: string, kind: Checklist["kind"], expectedUpdatedAt: string, workspaceId: string): Promise<void> {
  return moc.checklists.delete(id, kind, expectedUpdatedAt, workspaceId);
}

export async function createChecklist(checklist: Checklist): Promise<Checklist> {
  const workspaceId = await getCurrentWorkspaceId();
  return reconcileEntityCreation(() => moc.checklists.create(checklist, workspaceId), () => fetchChecklistById(checklist.id, workspaceId));
}

export async function createChecklistInstance(template: Checklist, overrides: CreateChecklistInstanceOverrides = {}): Promise<Checklist> {
  const workspaceId = await getCurrentWorkspaceId();
  const attemptId = overrides.id;
  const create = async (): Promise<Checklist> => {
    const checklistId = await moc.checklists.createFromTemplate(template.id, {
      ...(overrides.id ? { id: overrides.id } : {}),
      ...(overrides.requestId ? { requestId: overrides.requestId } : {}),
      ...(overrides.scheduledAt ? { scheduledAt: overrides.scheduledAt } : {}),
      name: overrides.name ?? `${template.name} Run`,
      description: overrides.description ?? template.description,
    }, workspaceId);

    const checklist = await fetchChecklistById(checklistId, workspaceId);
    if (!checklist) throw new Error("Created checklist instance could not be reloaded");
    return checklist;
  };
  return attemptId ? reconcileEntityCreation(create, () => fetchChecklistById(attemptId, workspaceId)) : create();
}

export async function createBlankChecklist(input: CreateBlankChecklistInput): Promise<Checklist> {
  const now = new Date().toISOString();
  return createChecklist({
    id: input.id ?? randomId(),
    kind: "instance",
    name: input.name,
    description: input.description,
    ...(input.scheduledAt ? { scheduledAt: input.scheduledAt } : {}),
    requestId: input.requestId,
    items: [],
    sections: [],
    createdAt: now,
    updatedAt: now,
  });
}

export async function createChecklistTemplateFromRun(run: Checklist, id = randomId()): Promise<Checklist> {
  if (run.kind !== "instance") throw new Error("Only checklist runs can be converted to templates");
  return createChecklist(copyChecklist(run, { id, kind: "template", name: `${run.name} Template`, description: run.description }));
}
