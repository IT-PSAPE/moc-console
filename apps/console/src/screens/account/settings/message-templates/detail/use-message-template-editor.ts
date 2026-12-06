import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import { useSaveFeedback } from '@/hooks/use-save-feedback'
import { useTaskLifetime } from '@/hooks/use-task-lifetime'
import { useWorkspace } from '@/lib/workspace-context'
import { DEFAULT_TEMPLATES, TEMPLATE_TOKENS, validateTemplate, type MessageType } from '@moc/notifications'
import { deleteNotificationTemplate, fetchNotificationTemplates, upsertNotificationTemplate, type NotificationTemplate } from '@/data/notification-templates'
import { useWorkspaceResource } from '@/hooks/use-workspace-resource'
import { messageTypeMeta } from '../meta'
import { templateHasContent } from '@/lib/template-editor-html'
import { useTemplateBodyEditor } from '@/hooks/use-template-body-editor'

export function useMessageTemplateEditor(messageType: MessageType) {
    const { currentWorkspaceId } = useWorkspace()
    const scope = `${currentWorkspaceId}:${messageType}`
    const tasks = useTaskLifetime(scope)
    const pending = useRef<AbortController | null>(null)
    const templateMeta = messageTypeMeta(messageType)
    const defaultBody = DEFAULT_TEMPLATES[messageType]
    const resource = useWorkspaceResource({ emptyValue: [] as NotificationTemplate[], fetcher: fetchNotificationTemplates, resource: 'notification-templates', workspaceId: currentWorkspaceId })
    const updateResource = resource.updateData
    const loadResource = resource.load
    const [draft, setDraft] = useState<{ workspaceId: string | null; messageType: MessageType; body: string } | null>(null)
    const savedTemplate = resource.data.find((template) => template.messageType === messageType)
    const savedBody = savedTemplate?.body ?? null
    const hasCustom = Boolean(savedTemplate)
    const hasCurrentDraft = draft?.workspaceId === currentWorkspaceId && draft.messageType === messageType
    const body = hasCurrentDraft ? draft.body : savedBody ?? defaultBody
    const [saving, setSaving] = useState(false)
    const variables = TEMPLATE_TOKENS[messageType].map(token => token.name)
    const updateBody = useCallback((nextBody: string) => {
        if (pending.current) return
        setDraft({ workspaceId: currentWorkspaceId, messageType, body: nextBody })
    }, [currentWorkspaceId, messageType])
    const bodyEditor = useTemplateBodyEditor(body, updateBody)
    const isLoading = resource.isLoading
    const loadError = currentWorkspaceId ? (resource.hasData ? null : resource.error) : new Error('Select a workspace before editing message templates.')

    const unknown = useMemo(() => validateTemplate(messageType, body), [body, messageType])
    const { editorHtml, unsupportedTags } = bodyEditor.state
    const unknownMessage = unknown.length ? `Unknown placeholder${unknown.length > 1 ? 's' : ''} for this message: ${unknown.map(name => `{{${name}}}`).join(', ')}` : ''
    const dirty = body !== (savedBody ?? defaultBody)
    const currentLoadError = loadError
    const isReady = currentWorkspaceId !== null && currentLoadError === null && !isLoading
    const canSave = isReady && dirty && unknown.length === 0 && templateHasContent(body) && !saving
    const blocker = useBlocker(dirty)
    const feedback = useSaveFeedback({ save: persistTemplate, discard: discardAndProceed, scope, successTitle: "Template saved", errorTitle: "Couldn't save template", errorMessage: "Please try again." })
    const restoreFeedback = useSaveFeedback({ save: persistDefault, discard: discardAndProceed, scope, successTitle: "Default restored", errorTitle: "Couldn't restore default", errorMessage: "Please try again." })
    useEffect(() => { pending.current = null; setSaving(false) }, [scope])

    useEffect(() => {
        if (!dirty) return
        function preventUnload(event: BeforeUnloadEvent) {
            event.preventDefault()
        }
        window.addEventListener('beforeunload', preventUnload)
        return () => window.removeEventListener('beforeunload', preventUnload)
    }, [dirty])

    async function persistTemplate(signal: AbortSignal): Promise<void> {
        if (!currentWorkspaceId) throw new Error('Select a workspace before editing message templates.')
        const savedTemplate = await upsertNotificationTemplate({ workspaceId: currentWorkspaceId, scope: templateMeta.scope, messageType, body })
        signal.throwIfAborted()
        updateResource((rows) => [...rows.filter((template) => template.messageType !== messageType), savedTemplate])
        setDraft(null)
    }
    async function persistDefault(signal: AbortSignal): Promise<void> {
        if (!currentWorkspaceId) throw new Error('Select a workspace before editing message templates.')
        await deleteNotificationTemplate({ workspaceId: currentWorkspaceId, scope: templateMeta.scope, messageType })
        signal.throwIfAborted()
        updateResource((rows) => rows.filter((template) => template.messageType !== messageType))
        setDraft(null)
    }
    function startSave(): AbortController | null {
        if (!currentWorkspaceId || currentLoadError || isLoading || pending.current) return null
        const controller = tasks.start()
        if (controller.signal.aborted) return null
        pending.current = controller
        setSaving(true)
        return controller
    }
    function finishSave(controller: AbortController): void {
        tasks.finish(controller)
        if (pending.current === controller) { pending.current = null; if (!controller.signal.aborted) setSaving(false) }
    }
    async function save(): Promise<boolean> {
        if (!canSave) return false
        const controller = startSave()
        if (!controller) return false
        try { return await feedback.actions.save(controller.signal) }
        finally { finishSave(controller) }
    }

    async function saveAndProceed(): Promise<void> {
        if (await save() && blocker.state === 'blocked') blocker.proceed()
    }

    function discardAndProceed(): void {
        if (pending.current) return
        setDraft(null)
        if (blocker.state === 'blocked') blocker.proceed()
    }

    const cancelNavigation = useCallback(() => {
        if (blocker.state === 'blocked') blocker.reset()
    }, [blocker])

    async function restoreDefault(): Promise<void> {
        const controller = startSave()
        if (!controller) return
        try { await restoreFeedback.actions.save(controller.signal) }
        finally { finishSave(controller) }
    }

    const retryLoad = useCallback(() => loadResource(true), [loadResource])

    return {
        state: { isLoading, loadError: currentLoadError, hasCustom, body, saving, unknown, unknownMessage, editorHtml, unsupportedTags, dirty, canSave, saveError: feedback.state.error ?? restoreFeedback.state.error, navigationBlocked: blocker.state === 'blocked' },
        actions: { ...bodyEditor.actions, save, saveAndProceed, discardAndProceed, cancelNavigation, restoreDefault, retryLoad },
        templateMeta,
        textareaRef: bodyEditor.meta.textareaRef,
        variables,
    }
}
