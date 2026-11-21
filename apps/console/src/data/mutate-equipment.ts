import type { Equipment } from "@moc/types/equipment/equipment";
import type { EquipmentDraft } from "@moc/sdk/equipment";
import { MocApiError } from "@moc/sdk/error";
import { EditableConflictError, editableFieldsMatch } from "@/utils/editable-conflict-error";
import { moc } from "@/lib/moc-client";
import { getCurrentWorkspaceId } from "./current-workspace";
import { reconcileEntityCreation } from './reconcile-entity-creation';

export async function createEquipment(equipment: EquipmentDraft): Promise<Equipment> {
  const workspaceId = await getCurrentWorkspaceId();
  return reconcileEntityCreation(
    () => moc.equipment.create(equipment, workspaceId),
    () => moc.equipment.getById(equipment.id, workspaceId),
  );
}

export async function updateEquipment(equipment: Equipment): Promise<Equipment> {
  const workspaceId = await getCurrentWorkspaceId();
  try {
    return await moc.equipment.update(equipment, workspaceId);
  } catch (error) {
    if (!(error instanceof MocApiError) || error.code !== "stale_equipment") throw error;
    const latest = await moc.equipment.getById(equipment.id, workspaceId).catch(() => null);
    if (!latest) throw error;
    if (editableFieldsMatch(equipment, latest, ["bookedBy", "updatedAt"])) return latest;
    throw new EditableConflictError("This equipment changed elsewhere. Latest details are loaded and your changes are kept.", latest);
  }
}

export async function updateEquipmentStatus(id: string, status: Equipment["status"]): Promise<Equipment> {
  const workspaceId = await getCurrentWorkspaceId();
  return moc.equipment.updateStatus(id, status, workspaceId);
}

export function deleteEquipment(id: string, expectedUpdatedAt: string, workspaceId: string): Promise<void> {
  return moc.equipment.delete(id, expectedUpdatedAt, workspaceId);
}
