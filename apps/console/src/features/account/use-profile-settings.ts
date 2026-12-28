import { removeUserAvatar, updateUserProfile, uploadUserAvatar } from "@/data/fetch-users"
import { useAuth } from "@/lib/auth-context"
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider"
import { useTaskLifetime } from "@/hooks/use-task-lifetime"
import { useSaveFeedback } from "@/hooks/use-save-feedback"
import { useEffect, useRef, useState, type ChangeEvent } from "react"
import { getErrorMessage } from "@moc/utils/get-error-message"

export const PROFILE_STATUS_MAX_LENGTH = 500

type UseProfileSettingsProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

function preserveEditedField(draft: string, previous: string | undefined, current: string): string {
  return previous !== undefined && draft !== previous ? draft : current
}

export function useProfileSettings({ open, onOpenChange }: UseProfileSettingsProps) {
  const { profile, refreshProfile } = useAuth()
  const { toast } = useFeedback()
  const [name, setName] = useState("")
  const [surname, setSurname] = useState("")
  const [duty, setDuty] = useState("")
  const [status, setStatus] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null)
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false)
  const [removeAvatarOpen, setRemoveAvatarOpen] = useState(false)
  const [discardChangesOpen, setDiscardChangesOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const avatarUploadRef = useRef<AbortController | null>(null)
  const avatarRemovalRef = useRef<AbortController | null>(null)
  const profileSaveRef = useRef<AbortController | null>(null)
  const previousProfileRef = useRef<typeof profile>(null)
  const profileId = profile?.id ?? null
  const tasks = useTaskLifetime(`${open}:${profileId}`)

  useEffect(() => {
    setIsSaving(false)
    setIsUploadingAvatar(false)
    setPendingAvatarFile(null)
    setRemoveAvatarOpen(false)
    setDiscardChangesOpen(false)
    return () => {
      avatarUploadRef.current = null
      avatarRemovalRef.current = null
      profileSaveRef.current = null
    }
  }, [open, profileId])

  useEffect(() => {
    // Photo and Telegram refreshes may replace untouched fields while the editor is open.
    const previous = previousProfileRef.current?.id === profile?.id ? previousProfileRef.current : null
    previousProfileRef.current = open ? profile : null
    if (!open || !profile) return
    setName((draft) => preserveEditedField(draft, previous?.name, profile.name))
    setSurname((draft) => preserveEditedField(draft, previous?.surname, profile.surname))
    setDuty((draft) => preserveEditedField(draft, previous ? previous.currentDuty ?? "" : undefined, profile.currentDuty ?? ""))
    setStatus((draft) => preserveEditedField(draft, previous ? previous.statusMessage ?? "" : undefined, profile.statusMessage ?? ""))
  }, [open, profile])

  const trimmedName = name.trim()
  const trimmedSurname = surname.trim()
  const trimmedDuty = duty.trim()
  const trimmedStatus = status.trim()
  const hasChanges = profile
    ? trimmedName !== profile.name
      || trimmedSurname !== profile.surname
      || trimmedDuty !== (profile.currentDuty ?? "")
      || trimmedStatus !== (profile.statusMessage ?? "")
    : false
  const canSave = Boolean(
    profile
    && hasChanges
    && trimmedName.length > 0
    && trimmedSurname.length > 0
    && trimmedStatus.length <= PROFILE_STATUS_MAX_LENGTH
    && !isSaving,
  )
  const saveFeedback = useSaveFeedback({ save: persistProfile, discard: closeProfile, scope: `${open}:${profileId}`, successTitle: "Profile updated", errorTitle: "Couldn't update profile", errorMessage: "Please try again." })
  const avatarFeedback = useSaveFeedback({ save: persistAvatar, discard: cancelAvatarCrop, scope: `${open}:${profileId}:${pendingAvatarFile?.name ?? ""}`, successTitle: "Photo updated", errorTitle: "Couldn't upload photo", errorMessage: "Please try again." })

  function changeName(value: string) { if (!profileSaveRef.current) setName(value) }
  function changeSurname(value: string) { if (!profileSaveRef.current) setSurname(value) }
  function changeDuty(value: string) { if (!profileSaveRef.current) setDuty(value) }
  function changeStatus(value: string) { if (!profileSaveRef.current) setStatus(value) }

  function reset() {
    if (!profile) return
    previousProfileRef.current = profile
    setName(profile.name)
    setSurname(profile.surname)
    setDuty(profile.currentDuty ?? "")
    setStatus(profile.statusMessage ?? "")
  }

  function closeProfile() {
    avatarFeedback.actions.discard()
    profileSaveRef.current?.abort()
    avatarUploadRef.current?.abort()
    avatarRemovalRef.current?.abort()
    reset()
    setDiscardChangesOpen(false)
    onOpenChange(false)
  }

  function close() {
    saveFeedback.actions.discard()
  }

  function requestClose() {
    if (hasChanges) {
      setDiscardChangesOpen(true)
      return
    }
    close()
  }

  function cancelDiscardChanges() {
    setDiscardChangesOpen(false)
  }

  async function persistProfile() {
    const controller = profileSaveRef.current
    if (!profile || !controller || controller.signal.aborted) return
    await updateUserProfile(profile.id, {
      name: trimmedName,
      surname: trimmedSurname,
      current_duty: trimmedDuty || null,
      status_message: trimmedStatus || null,
    })
    if (controller.signal.aborted) return
    await refreshProfile()
  }

  async function save() {
    if (!open || !profile || !canSave || profileSaveRef.current) return
    const controller = tasks.start()
    if (controller.signal.aborted) return
    profileSaveRef.current = controller
    setIsSaving(true)
    try {
      const saved = await saveFeedback.actions.save()
      if (!saved || controller.signal.aborted) return
      setDiscardChangesOpen(false)
      onOpenChange(false)
    } finally {
      tasks.finish(controller)
      if (profileSaveRef.current === controller) {
        profileSaveRef.current = null
        setIsSaving(false)
      }
    }
  }

  function pickAvatar() {
    if (profileSaveRef.current || avatarUploadRef.current || avatarRemovalRef.current) return
    fileInputRef.current?.click()
  }

  function selectAvatar(event: ChangeEvent<HTMLInputElement>) {
    if (profileSaveRef.current || avatarUploadRef.current || avatarRemovalRef.current) return
    const file = event.target.files?.[0] ?? null
    event.target.value = ""
    if (!file) return
    if (!file.type.startsWith("image/")) {
      toast({ title: "Pick an image file", variant: "error" })
      return
    }
    avatarFeedback.actions.discard()
    setPendingAvatarFile(file)
  }

  async function persistAvatar(blob: Blob, controller: AbortController) {
    if (!profile) return
    await uploadUserAvatar(profile.id, blob, controller.signal)
    if (controller.signal.aborted) return
    await refreshProfile()
  }

  async function uploadAvatar(blob: Blob) {
    if (!open || !profile || avatarUploadRef.current || avatarRemovalRef.current) return
    const controller = tasks.start()
    if (controller.signal.aborted) return
    avatarUploadRef.current = controller
    setIsUploadingAvatar(true)
    try {
      const saved = await avatarFeedback.actions.save(blob, controller)
      if (!saved || controller.signal.aborted) return
      setPendingAvatarFile(null)
    } finally {
      tasks.finish(controller)
      if (avatarUploadRef.current === controller) {
        avatarUploadRef.current = null
        setIsUploadingAvatar(false)
      }
    }
  }

  async function removeAvatar() {
    if (!open || !profile || avatarUploadRef.current || avatarRemovalRef.current) return
    const controller = tasks.start()
    if (controller.signal.aborted) return
    avatarRemovalRef.current = controller
    setIsUploadingAvatar(true)
    try {
      await removeUserAvatar(profile.id)
      if (controller.signal.aborted) return
      await refreshProfile()
      if (controller.signal.aborted) return
      toast({ title: "Photo removed", variant: "success" })
      setRemoveAvatarOpen(false)
    } catch (error) {
      if (controller.signal.aborted) return
      toast({
        title: "Couldn't remove photo",
        description: getErrorMessage(error, "Please try again."),
        variant: "error",
      })
    } finally {
      tasks.finish(controller)
      if (avatarRemovalRef.current === controller) {
        avatarRemovalRef.current = null
        setIsUploadingAvatar(false)
      }
    }
  }

  function openRemoveAvatar() {
    if (profileSaveRef.current || avatarUploadRef.current || avatarRemovalRef.current) return
    setRemoveAvatarOpen(true)
  }

  function closeRemoveAvatar() {
    setRemoveAvatarOpen(false)
  }

  function cancelAvatarCrop() {
    const controller = avatarUploadRef.current
    if (controller) {
      controller.abort()
      tasks.finish(controller)
      avatarUploadRef.current = null
      setIsUploadingAvatar(false)
    }
    setPendingAvatarFile(null)
  }

  return {
    state: { name, surname, duty, status, isSaving, pendingAvatarFile, isUploadingAvatar, removeAvatarOpen, discardChangesOpen, saveError: saveFeedback.state.error, avatarError: avatarFeedback.state.error },
    actions: { setName: changeName, setSurname: changeSurname, setDuty: changeDuty, setStatus: changeStatus, close, requestClose, cancelDiscardChanges, save, pickAvatar, selectAvatar, uploadAvatar, removeAvatar, openRemoveAvatar, closeRemoveAvatar, cancelAvatarCrop: avatarFeedback.actions.discard },
    fileInputRef,
    meta: {
      profile,
      canSave,
      initials: profile ? `${profile.name[0] ?? ""}${profile.surname[0] ?? ""}` : "",
      statusLength: trimmedStatus.length,
    },
  }
}
