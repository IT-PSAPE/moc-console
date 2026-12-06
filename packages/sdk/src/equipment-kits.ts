import type { EquipmentKit, PublicEquipmentKit } from "@moc/types/equipment"
import type { MocTransport } from "./transport"

export function createEquipmentKitsClient(transport: MocTransport) {
  return {
    list(workspaceId: string): Promise<EquipmentKit[]> {
      return transport.call("equipmentKits", "list", undefined, workspaceId)
    },
    create(kit: PublicEquipmentKit, workspaceId: string): Promise<EquipmentKit> {
      return transport.call("equipmentKits", "create", kit, workspaceId)
    },
    update(kit: EquipmentKit, workspaceId: string): Promise<EquipmentKit> {
      return transport.call("equipmentKits", "update", kit, workspaceId)
    },
    delete(id: string, expectedUpdatedAt: string, workspaceId: string): Promise<null> {
      return transport.call("equipmentKits", "delete", { id, expectedUpdatedAt }, workspaceId)
    },
  }
}
