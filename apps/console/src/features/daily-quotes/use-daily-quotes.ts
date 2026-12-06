import { useWorkspaceCacheLifecycle } from '@/hooks/use-workspace-cache-lifecycle'
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import type { DailyQuote, DailyQuoteDraft, DailyQuoteSelection } from '@moc/sdk/daily-quotes'
import { MocApiError } from '@moc/sdk/error'
import type { StorageUploadResult } from '@moc/sdk/storage'
import { useFeedback } from '@moc/ui/components/feedback/feedback-provider'
import type { FilePartition } from '@moc/utils/file-constraints'
import { getErrorMessage } from '@moc/utils/get-error-message'
import { randomId } from '@moc/utils/random-id'
import { getCurrentWorkspaceGeneration } from '@/data/current-workspace'
import { useTaskLifetime } from '@/hooks/use-task-lifetime'
import { useCreateIntent } from '@/hooks/use-create-intent'
import { useWorkspaceResource } from '@/hooks/use-workspace-resource'
import { useWorkspace } from '@/lib/workspace-context'
import { captureWorkspaceCacheScope, isCurrentWorkspaceCacheScope } from '@/data/workspace-cache-scope'
import { invalidateWorkspaceScope } from '@/data/workspace-entity-cache'
import { changeDailyQuoteActive, fetchDailyQuote, fetchDailyQuotes, saveDailyQuote, setTodayDailyQuote, uploadDailyQuoteImage } from './daily-quote-service'

type QuoteImageSelection = { file: File; status: 'checking' | 'ready' | 'invalid'; uploaded?: Pick<StorageUploadResult, 'path' | 'url'> }
type QuoteCreationAttempt = { input: DailyQuoteDraft; imageFile: File | undefined; imageUrl: string | null }
type QuoteEditor = {
  scope: string
  open: boolean
  id: string | null
  creationId?: string
  creationAttempt?: QuoteCreationAttempt
  recoveredCreation?: boolean
  text: string
  attribution: string
  imageUrl: string | null
  failedImageUrl?: string
  imageRemoved: boolean
  imageSelection: QuoteImageSelection | null
  imageError: string | null
  saveError?: string
  saveAttempted?: boolean
}
const emptyQuotes: DailyQuote[] = []
const textLimit = 1000
const attributionLimit = 200

function emptyEditor(scope: string): QuoteEditor {
  return { scope, open: false, id: null, text: '', attribution: '', imageUrl: null, imageRemoved: false, imageSelection: null, imageError: null }
}

function createEditor(scope: string): QuoteEditor {
  return { ...emptyEditor(scope), open: true, creationId: randomId() }
}

function draftDetails(editor: QuoteEditor): Pick<DailyQuoteDraft, 'text' | 'attribution'> {
  return { text: editor.text.trim(), attribution: editor.attribution.trim() || null }
}

function hasUnsavedEditorChanges(editor: QuoteEditor, quotes: DailyQuote[]): boolean {
  if (!editor.open) return false
  if (editor.creationAttempt) return true
  if (!editor.id) return Boolean(editor.text.trim() || editor.attribution.trim() || editor.imageSelection)
  const savedQuote = quotes.find(quote => quote.id === editor.id)
  if (!savedQuote) return true
  return editor.text !== savedQuote.text
    || editor.attribution !== (savedQuote.attribution ?? '')
    || editor.imageRemoved
    || editor.imageSelection !== null
}

export function useDailyQuotes() {
  const { role, currentWorkspaceId } = useWorkspace()
  const { generation } = useWorkspaceCacheLifecycle()
  const scope = `${currentWorkspaceId ?? 'none'}:${generation}`
  const currentScope = useRef(scope)
  currentScope.current = scope
  const canManage = role?.can_manage_roles === true
  const resource = useWorkspaceResource({ emptyValue: emptyQuotes, fetcher: fetchDailyQuotes, resource: 'daily-quotes', workspaceId: currentWorkspaceId, enabled: canManage })
  const selection = useWorkspaceResource<DailyQuoteSelection | null>({ emptyValue: null, fetcher: fetchDailyQuote, resource: 'daily-quote', workspaceId: currentWorkspaceId, enabled: canManage })
  const { toast } = useFeedback()
  const tasks = useTaskLifetime(scope)
  const [searchState, setSearchState] = useState({ scope, value: '' })
  const [editorState, setEditorState] = useState<QuoteEditor>(() => emptyEditor(scope))
  const [discardState, setDiscardState] = useState({ scope, open: false })
  const [localPreview, setLocalPreview] = useState<{ file: File; url: string } | null>(null)
  const [pendingScope, setPendingScope] = useState<string | null>(null)
  const [uploadingScope, setUploadingScope] = useState<string | null>(null)
  const uploadTask = useRef<AbortController | null>(null)
  const busy = useRef<string | null>(null)
  const search = searchState.scope === scope ? searchState.value : ''
  const editor = editorState.scope === scope ? editorState : emptyEditor(scope)
  const discardConfirmationOpen = discardState.scope === scope && discardState.open
  const attempt = editor.creationAttempt
  const details = draftDetails(editor)
  const imageChanged = editor.imageSelection?.file !== attempt?.imageFile
  const revisedDraft = Boolean(attempt && (imageChanged || details.text !== attempt.input.text || details.attribution !== attempt.input.attribution))
  const imageFile = editor.imageSelection?.file ?? null
  const savedImage = editor.imageRemoved || editor.failedImageUrl === editor.imageUrl ? null : editor.imageUrl
  const imagePreview = imageFile ? (localPreview?.file === imageFile ? localPreview.url : null) : savedImage
  useEffect(() => {
    if (!imageFile) {
      setLocalPreview(null)
      return
    }
    const url = URL.createObjectURL(imageFile)
    setLocalPreview({ file: imageFile, url })
    return () => URL.revokeObjectURL(url)
  }, [imageFile])
  const isSaving = pendingScope === scope
  const isUploading = uploadingScope === scope
  const visibleQuotes = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return resource.data.filter(quote => `${quote.text} ${quote.attribution ?? ''}`.toLocaleLowerCase().includes(query))
  }, [resource.data, search])
  const imageReady = !editor.imageSelection || editor.imageSelection.status === 'ready'
  const validDraft = details.text.length > 0 && details.text.length <= textLimit && (details.attribution?.length ?? 0) <= attributionLimit && imageReady
  // An empty quote is reported inline on submit rather than by a silently disabled button.
  const canSave = canManage && editor.open && !isSaving && (Boolean(attempt) || (imageReady && details.text.length <= textLimit && (details.attribution?.length ?? 0) <= attributionLimit))
  const textError = editor.saveAttempted && !attempt && details.text.length === 0 ? 'Enter a quote.' : undefined
  const saveLabel = isUploading ? 'Uploading image…' : isSaving ? 'Saving…' : revisedDraft ? 'Retry original save' : editor.recoveredCreation ? 'Save changes' : 'Save quote'

  function changeSearch(event: ChangeEvent<HTMLInputElement>): void {
    setSearchState({ scope, value: event.currentTarget.value })
  }

  function openCreate(): void {
    if (canManage && !isSaving) setEditorState(createEditor(scope))
  }

  useCreateIntent({ quote: canManage ? openCreate : undefined })

  function openEdit(quote: DailyQuote): void {
    if (!canManage || isSaving) return
    setEditorState({ ...emptyEditor(scope), open: true, id: quote.id, text: quote.text, attribution: quote.attribution ?? '', imageUrl: quote.imageUrl ?? null })
  }

  function changeEditorOpen(open: boolean): void {
    if (isSaving) return
    if (open && canManage) {
      const next = createEditor(scope)
      setEditorState(current => current.scope === scope && current.open ? current : next)
      return
    }
    if (hasUnsavedEditorChanges(editor, resource.data)) {
      setDiscardState({ scope, open: true })
      return
    }
    setEditorState(emptyEditor(scope))
    setDiscardState({ scope, open: false })
  }

  function closeEditor(): void { changeEditorOpen(false) }
  function discardEditorChanges(): void {
    if (isSaving) return
    setEditorState(emptyEditor(scope))
    setDiscardState({ scope, open: false })
  }
  function changeDiscardConfirmationOpen(open: boolean): void {
    if (!open && !isSaving) setDiscardState({ scope, open: false })
  }
  function cancelUpload(): void { uploadTask.current?.abort() }
  function changeText(event: ChangeEvent<HTMLTextAreaElement>): void { setEditorState({ ...editor, text: event.currentTarget.value }) }
  function changeAttribution(event: ChangeEvent<HTMLInputElement>): void { setEditorState({ ...editor, attribution: event.currentTarget.value }) }
  function changeImage({ acceptedFiles, rejections }: FilePartition): void {
    const file = acceptedFiles[0]
    const imageError = file ? null : rejections[0]?.reason ?? null
    setEditorState({ ...editor, imageError, imageSelection: file ? { file, status: 'checking' } : editor.imageSelection })
  }
  function removeImage(): void {
    setEditorState({ ...editor, imageRemoved: editor.imageSelection ? editor.imageRemoved : Boolean(editor.imageUrl), imageSelection: null, imageError: null })
  }
  function setImageDecodeStatus(status: 'ready' | 'invalid'): void {
    setEditorState(current => {
      if (!current.open || current.scope !== scope || current.imageSelection?.file !== imageFile || !current.imageSelection) return current
      return { ...current, imageSelection: { ...current.imageSelection, status }, imageError: status === 'invalid' ? 'The image could not be opened. Choose another file.' : null }
    })
  }
  function imageLoaded(): void { setImageDecodeStatus('ready') }
  function imageFailed(): void {
    if (imageFile) setImageDecodeStatus('invalid')
    else setEditorState(current => current.scope === scope && current.open && !current.imageSelection && current.imageUrl === imagePreview
      ? { ...current, failedImageUrl: current.imageUrl ?? undefined, imageError: 'The saved image could not be loaded. You can replace or remove it.' }
      : current)
  }
  function editQuoteFor(quote: DailyQuote): () => void { return () => openEdit(quote) }
  function changeActiveFor(quote: DailyQuote): (active: boolean) => Promise<void> { return active => changeActive(quote, active) }
  function selectTodayFor(quote: DailyQuote): () => Promise<void> { return () => selectToday(quote) }
  function retry(): Promise<void> { return canManage ? resource.load(true) : Promise.resolve() }
  function retrySelection(): Promise<void> { return canManage ? selection.load(true) : Promise.resolve() }

  function canUseToday(quote: DailyQuote): boolean {
    return canManage && quote.active && !isSaving && selection.hasData && selection.data?.quote?.id !== quote.id
  }

  function isCurrent(): boolean {
    return currentScope.current === scope && generation === getCurrentWorkspaceGeneration()
  }

  function replaceQuote(updated: DailyQuote): void {
    resource.updateData(quotes => quotes.some(quote => quote.id === updated.id)
      ? quotes.map(quote => quote.id === updated.id ? updated : quote)
      : [updated, ...quotes])
  }

  function showMutationError(error: unknown): void {
    toast({ title: "Couldn't save quote", description: getErrorMessage(error, 'Please try again.'), variant: 'error' })
  }

  function showSaveError(error: unknown): void {
    const imageUnavailable = error instanceof MocApiError && error.code === 'upload_unavailable'
    const removed = error instanceof MocApiError && error.code === 'creation_removed'
    const rejected = !attempt && error instanceof MocApiError && error.status >= 400 && error.status < 500 && error.status !== 408
    if (!imageUnavailable && !removed && !rejected) {
      setEditorState(current => ({ ...current, saveError: undefined }))
      toast({ title: "Couldn't save quote", description: getErrorMessage(error, 'Please try again.'), variant: 'error' })
      return
    }
    const saveError = removed ? 'The earlier quote was removed. Select Save quote to add this draft.' : getErrorMessage(error, 'Please try again.')
    const newCreationId = removed ? randomId() : editor.creationId
    setEditorState(current => ({
      ...current,
      saveError,
      creationId: newCreationId,
      // These replies resolve the creation without consuming the draft. A failed replay otherwise stays pinned.
      creationAttempt: imageUnavailable || removed || rejected ? undefined : current.creationAttempt,
      imageSelection: imageUnavailable && current.imageSelection ? { ...current.imageSelection, uploaded: undefined } : current.imageSelection,
    }))
  }

  async function runMutation<T>(request: (workspaceId: string) => Promise<T>, applyResult: (value: T) => void, successTitle?: string, showError = showMutationError): Promise<void> {
    if (!canManage || !currentWorkspaceId || busy.current === scope) return
    const task = tasks.start()
    if (task.signal.aborted) return
    const cacheScope = captureWorkspaceCacheScope(currentWorkspaceId)
    busy.current = scope
    setPendingScope(scope)
    try {
      const saved = await request(currentWorkspaceId)
      if (!isCurrentWorkspaceCacheScope(cacheScope)) return
      if (task.signal.aborted || !isCurrent()) {
        invalidateWorkspaceScope(cacheScope, 'daily-quotes')
        invalidateWorkspaceScope(cacheScope, 'daily-quote')
        return
      }
      applyResult(saved)
      if (successTitle) toast({ title: successTitle, variant: 'success' })
    } catch (error) {
      if (!task.signal.aborted && isCurrent() && !(error instanceof DOMException && error.name === 'AbortError')) {
        showError(error)
      }
    } finally {
      if (busy.current === scope) busy.current = null
      tasks.finish(task)
      if (!task.signal.aborted && isCurrent()) setPendingScope(null)
    }
  }

  async function stageImage(image: QuoteImageSelection, workspaceId: string): Promise<NonNullable<QuoteImageSelection['uploaded']>> {
    if (image.uploaded) return image.uploaded
    const task = tasks.start()
    uploadTask.current = task
    setUploadingScope(scope)
    try {
      const uploaded = await uploadDailyQuoteImage(image.file, workspaceId, task.signal)
      task.signal.throwIfAborted()
      if (!isCurrent()) throw new DOMException('Workspace changed during upload', 'AbortError')
      setEditorState(current => current.imageSelection?.file === image.file
        ? { ...current, imageSelection: { ...current.imageSelection, uploaded } }
        : current)
      return uploaded
    } finally {
      tasks.finish(task)
      if (uploadTask.current === task) uploadTask.current = null
      setUploadingScope(current => current === scope ? null : current)
    }
  }

  async function requestSave(workspaceId: string): Promise<DailyQuote> {
    setEditorState(current => ({ ...current, saveError: undefined }))
    const { id, creationId, imageSelection } = editor
    let input = attempt?.input
    if (!input) {
      const uploaded = imageSelection ? await stageImage(imageSelection, workspaceId) : undefined
      input = { id: id ?? undefined, creationId, ...details, imagePath: uploaded?.path ?? (editor.imageRemoved ? null : undefined) }
      if (creationId) {
        // Replay the dispatched command through its receipt before sending edited details or uploading a replacement.
        const creationAttempt = { input, imageFile: imageSelection?.file, imageUrl: uploaded?.url ?? null }
        setEditorState(current => ({ ...current, creationAttempt }))
      }
    }
    return saveDailyQuote(input, workspaceId)
  }

  function finishSave(saved: DailyQuote): void {
    replaceQuote(saved)
    const bannerChangedOnServer = Boolean(attempt && saved.imageUrl !== attempt.imageUrl)
    if (attempt && (revisedDraft || bannerChangedOnServer || saved.text !== attempt.input.text || saved.attribution !== attempt.input.attribution)) {
      const keepDraftImage = imageChanged || bannerChangedOnServer
      setEditorState(current => ({
        ...current,
        id: saved.id,
        creationId: undefined,
        creationAttempt: undefined,
        recoveredCreation: true,
        imageUrl: saved.imageUrl,
        imageRemoved: keepDraftImage && !current.imageSelection && Boolean(saved.imageUrl),
        imageSelection: keepDraftImage ? current.imageSelection : null,
        saveError: undefined,
      }))
      return
    }
    setEditorState(emptyEditor(scope))
    toast({ title: editor.id ? 'Quote updated' : 'Quote added', variant: 'success' })
  }

  async function save(): Promise<void> {
    if (!canSave) return
    if (!attempt && !validDraft) {
      setEditorState({ ...editor, saveAttempted: true })
      return
    }
    await runMutation(requestSave, finishSave, undefined, showSaveError)
  }

  async function changeActive(quote: DailyQuote, active: boolean): Promise<void> {
    if (!canManage || !currentWorkspaceId || isSaving || busy.current === scope || quote.active === active) return
    function requestChange(workspaceId: string): Promise<DailyQuote> { return changeDailyQuoteActive(quote.id, active, workspaceId) }
    await runMutation(requestChange, replaceQuote, active ? 'Quote activated' : 'Quote deactivated')
  }

  async function selectToday(quote: DailyQuote): Promise<void> {
    if (!canUseToday(quote)) return
    function requestSelection(workspaceId: string): Promise<DailyQuoteSelection> { return setTodayDailyQuote(quote.id, workspaceId) }
    await runMutation(requestSelection, selection.setData, 'Quote selected for today')
  }

  async function restoreAutomaticRotation(): Promise<void> {
    if (!selection.data?.overridden || isSaving) return
    function requestAutomatic(workspaceId: string): Promise<DailyQuoteSelection> { return setTodayDailyQuote(null, workspaceId) }
    await runMutation(requestAutomatic, selection.setData, 'Daily rotation resumed')
  }

  return {
    state: { search, editorOpen: editor.open, editingId: editor.id, text: editor.text, textError, attribution: editor.attribution, imagePreview, imageName: imageFile?.name, imageError: editor.imageError, imageInvalid: editor.imageSelection?.status === 'invalid', hasImage: Boolean(imageFile || (editor.imageUrl && !editor.imageRemoved)), replacingImage: Boolean(imageFile && editor.imageUrl && !editor.imageRemoved), isSaving, isUploading, saveError: editor.saveError, saveLabel, revisedDraft, recoveredCreation: editor.recoveredCreation, visibleQuotes, todayQuoteId: selection.data?.quote?.id ?? null, isOverridden: selection.data?.overridden === true },
    actions: { changeSearch, openCreate, editQuoteFor, changeEditorOpen, closeEditor, discardEditorChanges, changeDiscardConfirmationOpen, cancelUpload, changeText, changeAttribution, changeImage, removeImage, imageLoaded, imageFailed, changeActiveFor, selectTodayFor, restoreAutomaticRotation, save, retry, retrySelection },
    meta: { canManage, canSave, canUseToday, discardConfirmationOpen, textLimit, attributionLimit, isInitialLoading: resource.isInitialLoading, error: resource.error, refreshError: resource.refreshError, selectionError: selection.error ?? selection.refreshError },
  }
}
