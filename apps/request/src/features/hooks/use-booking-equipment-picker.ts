import { useState, type ChangeEvent } from "react";

type UseBookingEquipmentPickerOptions = {
  options: readonly string[];
  selected: readonly string[];
  otherEquipment: string;
  onOtherChange: (text: string) => void;
};

export function useBookingEquipmentPicker({ options, selected, otherEquipment, onOtherChange }: UseBookingEquipmentPickerOptions) {
  const [otherOpened, setOtherOpened] = useState(false);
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

  return { state: { isOtherOpen, equipmentOptions }, actions: { changeOther, toggleOther } };
}
