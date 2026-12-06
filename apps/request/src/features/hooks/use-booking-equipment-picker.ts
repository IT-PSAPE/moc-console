import { useState, type ChangeEvent } from "react";

import type { PublicEquipmentKit } from "@moc/types/equipment";

type UseBookingEquipmentPickerOptions = {
  options: readonly string[];
  selected: readonly string[];
  otherEquipment: string;
  onOtherChange: (text: string) => void;
  kits?: PublicEquipmentKit[];
  onApplyKit?: (kit: PublicEquipmentKit) => void;
  onQuantityChange: (label: string, quantity: number) => void;
};

export function useBookingEquipmentPicker({ options, selected, otherEquipment, onOtherChange, onQuantityChange, kits = [], onApplyKit }: UseBookingEquipmentPickerOptions) {
  const [otherOpened, setOtherOpened] = useState(false);
  const [kitId, selectKit] = useState<string | null>(null);
  const kit = kits.find((entry) => entry.id === kitId);
  const kitOptions = kits.map((entry) => ({ label: entry.name, value: entry.id }));
  const [announcement, setAnnouncement] = useState("");
  const isOtherOpen = otherOpened || otherEquipment.trim().length > 0;
  const equipmentOptions = [...new Set([...options, ...selected])];

  function toggleOther() {
    const nextOpen = !isOtherOpen;
    setOtherOpened(nextOpen);
    if (!nextOpen) onOtherChange("");
  }

  function changeOther(event: ChangeEvent<HTMLTextAreaElement>) {
    setOtherOpened(true);
    onOtherChange(event.target.value);
  }

  // One shared live region speaks only the row that changed, instead of every row announcing itself.
  function changeQuantity(label: string, quantity: number) {
    setAnnouncement(`${label}: ${quantity}`);
    onQuantityChange(label, quantity);
  }

  function applyKit(): void {
    if (!kit || !onApplyKit) return;
    onApplyKit(kit);
    setAnnouncement(`Applied ${kit.name}. Kit quantities updated.`);
    selectKit(null);
  }

  return { state: { announcement, isOtherOpen, equipmentOptions, kitOptions, selectedKit: kit?.id ?? null }, actions: { changeOther, changeQuantity, toggleOther, selectKit, applyKit } };
}
