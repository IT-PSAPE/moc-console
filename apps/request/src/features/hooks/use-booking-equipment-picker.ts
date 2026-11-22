import { useState, type ChangeEvent } from "react";

type UseBookingEquipmentPickerOptions = {
  options: readonly string[];
  selected: readonly string[];
  otherEquipment: string;
  onOtherChange: (text: string) => void;
  onQuantityChange: (label: string, quantity: number) => void;
};

export function useBookingEquipmentPicker({ options, selected, otherEquipment, onOtherChange, onQuantityChange }: UseBookingEquipmentPickerOptions) {
  const [otherOpened, setOtherOpened] = useState(false);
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

  return { state: { announcement, isOtherOpen, equipmentOptions }, actions: { changeOther, changeQuantity, toggleOther } };
}
