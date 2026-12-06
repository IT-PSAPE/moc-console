import type { Booking, BookingItem } from "@moc/types/equipment";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQrScanner } from "@/hooks/use-qr-scanner";
import { areAllItemsScanned, findBookingItemFromScan } from "@moc/utils/equipment-scan";

type UseBookingCollectionOptions = {
  booking: Booking;
  /** Close the scanner as soon as every item is scanned; leave it open when the scan flow offers a next step. */
  closeWhenComplete?: boolean;
  onItemCollected: (item: BookingItem) => void;
  onItemAlreadyCollected: (item: BookingItem) => void;
  onUnknownCode: (rawValue: string) => void;
};

type BookingScanProgress = {
  bookingId: string;
  scannedItemIds: ReadonlySet<string>;
};

export function useBookingCollection({
  booking,
  closeWhenComplete = true,
  onItemCollected,
  onItemAlreadyCollected,
  onUnknownCode,
}: UseBookingCollectionOptions) {
  // Per-session scan progress only — never persisted. The booking is marked
  // collected explicitly via its status (see handleSelectStatus in the screens),
  // not by scanning. These ticks just help confirm every item was gathered.
  const [scanProgress, setScanProgress] = useState<BookingScanProgress>(() => ({
    bookingId: booking.id,
    scannedItemIds: new Set(),
  }));
  const [manualCode, setManualCode] = useState("");
  let scannedItemIds = scanProgress.scannedItemIds;

  if (scanProgress.bookingId !== booking.id) {
    scannedItemIds = new Set();
    setScanProgress({ bookingId: booking.id, scannedItemIds });
  }

  const bookingRef = useRef(booking);
  const scannedItemIdsRef = useRef(scannedItemIds);
  const closeScannerRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    bookingRef.current = booking;
  }, [booking]);

  useEffect(() => {
    scannedItemIdsRef.current = scannedItemIds;
  }, [scannedItemIds]);

  const handleDetected = useCallback((rawValue: string) => {
    const currentBooking = bookingRef.current;
    // Once everything is scanned the camera may still see a code; ignore it instead of reporting duplicates.
    if (!closeWhenComplete && areAllItemsScanned(currentBooking.items, scannedItemIdsRef.current)) return;
    const matchedItem = findBookingItemFromScan(currentBooking.items, rawValue);

    if (!matchedItem) {
      onUnknownCode(rawValue);
      return;
    }

    if (scannedItemIdsRef.current.has(matchedItem.id)) {
      onItemAlreadyCollected(matchedItem);
      return;
    }

    const nextScanned = new Set(scannedItemIdsRef.current);
    nextScanned.add(matchedItem.id);
    scannedItemIdsRef.current = nextScanned;
    setScanProgress({ bookingId: currentBooking.id, scannedItemIds: nextScanned });
    onItemCollected(matchedItem);

    if (closeWhenComplete && areAllItemsScanned(currentBooking.items, nextScanned)) {
      closeScannerRef.current();
    }
  }, [closeWhenComplete, onItemAlreadyCollected, onItemCollected, onUnknownCode]);

  const scanner = useQrScanner({ onDetected: handleDetected });
  const closeScanner = scanner.actions.closeScanner;
  const scannerState = scanner.state;
  const scannerMeta = scanner.meta;
  const openScannerBase = scanner.actions.openScanner;

  useEffect(() => {
    closeScannerRef.current = closeScanner;
  }, [closeScanner]);

  const scannedCount = useMemo(
    () => booking.items.filter((item) => scannedItemIds.has(item.id)).length,
    [booking.items, scannedItemIds],
  );
  const totalCount = booking.items.length;
  const isComplete = useMemo(() => areAllItemsScanned(booking.items, scannedItemIds), [booking.items, scannedItemIds]);
  const canScan = totalCount > 0 && !isComplete;

  const openScanner = useCallback(() => {
    if (!canScan) {
      return;
    }
    openScannerBase();
  }, [canScan, openScannerBase]);

  const submitManualCode = useCallback(() => {
    const value = manualCode.trim();
    if (!value) return;
    handleDetected(value);
    setManualCode("");
  }, [handleDetected, manualCode]);

  return {
    state: {
      canScan,
      scannedCount,
      isComplete,
      totalCount,
      scannedItemIds,
      manualCode,
      ...scannerState,
    },
    actions: {
      closeScanner,
      openScanner,
      setManualCode,
      submitManualCode,
    },
    meta: scannerMeta,
  };
}
