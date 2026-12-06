import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { MocApiError } from "@moc/sdk"
import { getBookingFulfillment, type Booking } from "@moc/types/equipment"
import { setBookingEquipment, setBookingSubstitution } from "@/data/mutate-booking"
import { fetchBookingById } from "@/data/fetch-equipment"
import { useTaskLifetime } from "@/hooks/use-task-lifetime"
import { useWorkspace } from "@/lib/workspace-context"
import { getErrorMessage } from "@moc/utils/get-error-message"
import { useEquipment } from "./equipment-provider"

export function useBookingAllocation(booking: Booking, disabled: boolean) {
  const { currentWorkspaceId, role } = useWorkspace()
  const { state, actions } = useEquipment()
  const { loadEquipment, retryEquipment, syncBooking, refreshEquipment } = actions
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pending = useRef<AbortController | null>(null)
  const scope = `${currentWorkspaceId ?? ""}:${booking.id}`
  const lifetime = useTaskLifetime(scope)
  const canUpdate = role?.can_update === true
  const canAllocate = canUpdate && booking.status === "booked"
  const isDisabled = disabled || isSaving || !canAllocate
  const fulfillment = useMemo(() => getBookingFulfillment(booking), [booking])
  const substitutes = fulfillment.availableSubstitutes.map(item => ({ value: item.id, label: item.serialNumber ? `${item.equipmentName} · ${item.serialNumber}` : item.equipmentName }))
  const options = useMemo(() => {
    const allocated = new Set(booking.items.map(item => item.equipmentId))
    return state.equipment.filter(item => item.status === "available" && !allocated.has(item.id))
      .map(item => ({ value: item.id, label: item.serialNumber ? `${item.name} · ${item.serialNumber}` : item.name }))
  }, [booking.items, state.equipment])

  useEffect(() => {
    if (canAllocate) void loadEquipment().catch(() => undefined)
  }, [canAllocate, loadEquipment])

  useEffect(() => {
    pending.current = null
    setIsSaving(false)
    setError(null)
  }, [scope])

  const change = useCallback(async (persist: () => Promise<Booking>): Promise<void> => {
    if (pending.current || isDisabled) return
    const controller = lifetime.start()
    if (controller.signal.aborted) return
    pending.current = controller
    setIsSaving(true)
    setError(null)
    try {
      const updated = await persist()
      if (controller.signal.aborted) return
      syncBooking(updated)
      void refreshEquipment().catch(() => undefined)
    } catch (failure) {
      if (controller.signal.aborted) return
      setError(failure instanceof MocApiError && failure.status === 409
        ? "The booking or available equipment changed. Refresh and try again."
        : getErrorMessage(failure, "Equipment could not be allocated. Try again."))
    } finally {
      lifetime.finish(controller)
      if (pending.current === controller) {
        pending.current = null
        if (!controller.signal.aborted) setIsSaving(false)
      }
    }
  }, [isDisabled, lifetime, refreshEquipment, syncBooking])

  function changeEquipment(equipmentIds: string[]): void {
    if (!currentWorkspaceId) return
    const workspaceId = currentWorkspaceId
    function persist() { return setBookingEquipment(booking.id, equipmentIds, booking.items.map(item => item.equipmentId), workspaceId) }
    void change(persist)
  }

  function add(equipmentId: string | null): void {
    if (equipmentId) changeEquipment([...booking.items.map(item => item.equipmentId), equipmentId])
  }

  function remove(equipmentId: string): void {
    changeEquipment(booking.items.filter(item => item.equipmentId !== equipmentId).map(item => item.equipmentId))
  }

  function substitute(itemId: string, target: string | null): void {
    if (!currentWorkspaceId || !booking.updatedAt) return
    const { id, updatedAt } = booking
    const workspaceId = currentWorkspaceId
    function persist() { return setBookingSubstitution(id, itemId, target, updatedAt, workspaceId) }
    void change(persist)
  }

  function clearSubstitution(itemId: string): void { substitute(itemId, null) }

  async function refresh(): Promise<void> {
    if (pending.current || disabled || !currentWorkspaceId) return
    const controller = lifetime.start()
    if (controller.signal.aborted) return
    pending.current = controller
    setIsSaving(true)
    try {
      const latest = await fetchBookingById(booking.id, currentWorkspaceId)
      if (controller.signal.aborted) return
      if (!latest) throw new Error("Booking not found")
      syncBooking(latest)
      await refreshEquipment()
      if (!controller.signal.aborted) setError(null)
    } catch (failure) {
      if (!controller.signal.aborted) setError(getErrorMessage(failure, "The booking could not be refreshed."))
    } finally {
      lifetime.finish(controller)
      if (pending.current === controller) {
        pending.current = null
        if (!controller.signal.aborted) setIsSaving(false)
      }
    }
  }

  return {
    state: { options, isSaving, error, equipmentError: state.equipmentError, isLoading: state.isInitialLoadingEquipment, fulfillment, substitutes },
    actions: { add, remove, substitute, clearSubstitution, refresh, retry: retryEquipment },
    meta: { canAllocate, isDisabled },
  }
}

export type BookingAllocation = ReturnType<typeof useBookingAllocation>
