import { useState } from "react"

type ProviderRecordDeleteConfirmationProps<T> = {
  record: T | null
  onDelete?: (record: T) => Promise<void> | void
}

export function useProviderRecordDeleteConfirmation<T>({ record, onDelete }: ProviderRecordDeleteConfirmationProps<T>) {
  const [isOpen, setIsOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  function requestDelete() {
    if (onDelete) setIsOpen(true)
  }

  async function confirmDelete() {
    if (!record || !onDelete) return
    setIsDeleting(true)
    try {
      await onDelete(record)
    } finally {
      setIsDeleting(false)
      setIsOpen(false)
    }
  }

  return {
    state: { isOpen, isDeleting },
    actions: { requestDelete, confirmDelete, setOpen: setIsOpen },
  }
}
