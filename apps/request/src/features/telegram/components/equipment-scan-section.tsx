import { QrCode as ScanQrCode } from '@phosphor-icons/react'
import { Button } from "@moc/ui/components/controls/button"
import { Section } from "@moc/ui/components/display/section"
import { RetryNotification } from "@moc/ui/components/feedback/retry-notification"
import { EquipmentList } from "./equipment-list"
import { useEquipmentScan } from "@/features/telegram/use-equipment-scan"
import { useAutoStartScan } from "@/features/telegram/use-auto-start-scan"
import { useMiniAppContext } from "@/features/telegram/mini-app-context"
import type { MiniAppEquipmentItem, MiniAppScanMode } from "@moc/notifications"

type EquipmentScanSectionProps = {
  bookingId: string
  items: MiniAppEquipmentItem[]
  scanMode: MiniAppScanMode | null
  autoStart: boolean
}

export function EquipmentScanSection({ bookingId, items, scanMode, autoStart }: EquipmentScanSectionProps) {
  const { state, meta, actions } = useMiniAppContext()
  const mutationPending = state.pendingMutation !== null
  const scan = useEquipmentScan({
    bookingId,
    items,
    scanMode,
    webApp: meta.webApp,
    onSubmit: actions.completeBookingScan,
  })
  useAutoStartScan({ autoStart, canStart: !mutationPending && scanMode !== null && items.length > 0, start: scan.actions.start })

  const progress = scanMode ? `${scan.state.scannedCount}/${scan.state.totalCount} scanned` : undefined

  return (
    <Section>
      <Section.Header title={`Equipment (${items.length})`} description={progress} />
      <Section.Body className="gap-4" aria-busy={state.pendingMutation === "booking.scan_complete" || undefined}>
        <EquipmentList items={items} scannedItemIds={scan.state.scannedItemIds} />
        {scan.state.submitError && state.pendingMutation !== "action" && (
          <RetryNotification
            title="Couldn't submit scan"
            description={scan.state.submitError}
            onRetry={scan.actions.retrySubmission}
            isRetrying={mutationPending}
          />
        )}
        {scanMode && (
          <div className="flex gap-2">
            <Button variant="secondary" icon={<ScanQrCode />} disabled={mutationPending} onClick={scan.actions.start}>
              Scan items
            </Button>
            {scan.state.isScanning && (
              <Button disabled={mutationPending} onClick={scan.actions.finish}>
                Done
              </Button>
            )}
          </div>
        )}
      </Section.Body>
    </Section>
  )
}
