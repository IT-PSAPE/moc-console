import { useCallback, useEffect, useRef, type ChangeEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { formatDateTime } from '@moc/utils/date-format'
import { formatUtcIsoForDateTimeInput } from '@moc/utils/zoned-date-time'
import type { ScheduledOccurrence, ScheduledSnapshot } from '@moc/notifications'
import { useUnsavedNavigationGuard } from '@/hooks/use-unsaved-navigation-guard'
import { routes } from '@/screens/console-routes'
import type { ScheduledConfirmation } from './scheduled-confirmation'
import { createScheduledMessagePayload, followUpMinutes, preAttendanceSendOn, type NewMessageDraft } from './scheduled-message-payload'
import { scheduledMessageDraftFromOccurrence, type ScheduledMessageDraft } from './scheduled-message-drafts'
import { useScheduledAttendanceGroupEditor } from './use-scheduled-attendance-group-editor'
import type { useScheduledMessageDrafts } from './use-scheduled-message-drafts'
import { getErrorMessage } from '@moc/utils/get-error-message'

type Destination = { label: string; groupChatId: string; threadId: number | null }
type DestinationItem = Destination & { value: string }
type ComposerOptions = {
    drafts: ReturnType<typeof useScheduledMessageDrafts>
    composeOpen: boolean
    workspaceTimezone: string
    snapshot: ScheduledSnapshot
    data: ScheduledSnapshot
    destinationItems: DestinationItem[]
    destination: Destination | undefined
    canReviewDestination: boolean
    busy: boolean
    frequencyLabels: { value: string; label: string }[]
    setError: (message: string) => void
    requestConfirmation: (confirmation: ScheduledConfirmation) => void
}

function isFrequency(value: string): value is NewMessageDraft['frequency'] {
    return value === 'once' || value === 'daily' || value === 'weekly' || value === 'monthly'
}

/** Composer draft handlers, the unsaved-draft guard, and duplicating a message into the composer. */
export function useScheduledMessageComposer({ drafts, composeOpen, workspaceTimezone, snapshot, data, destinationItems, destination, canReviewDestination, busy, frequencyLabels, setError, requestConfirmation }: ComposerOptions) {
    const navigate = useNavigate()
    const { draft, hasContent } = drafts
    const updateDraft = drafts.actions.update
    const replaceDraft = drafts.actions.replace
    const resetDraft = drafts.actions.reset
    const leaving = useRef(false)
    const isDirty = composeOpen && hasContent
    const keepDraft = useCallback(() => Promise.resolve(true), [])
    const discardDraft = useCallback(() => resetDraft(workspaceTimezone), [resetDraft, workspaceTimezone])
    const guard = useUnsavedNavigationGuard({ isDirty, save: keepDraft, discard: discardDraft })
    const groupEditor = useScheduledAttendanceGroupEditor(draft.attendanceGroups, changeAttendanceGroups)

    useEffect(() => {
        if (!leaving.current || isDirty) return
        leaving.current = false
        navigate(`/${routes.scheduledMessages}`)
    }, [isDirty, navigate])

    function changeAttendanceGroups(groups: ScheduledMessageDraft['attendanceGroups']): void {
        updateDraft(current => ({ ...current, attendanceGroups: groups }))
    }

    function changeDraftType(value: string): void {
        if (value !== 'announcement' && value !== 'attendance') return
        updateDraft(current => {
            if (value !== 'attendance' || current.messageType === value || current.hasCustomStart !== false) return { ...current, messageType: value }
            try {
                const lead = followUpMinutes(current.followUpAmount, current.followUpUnit)
                const afterLead = new Date(Date.now() + (lead + 60) * 60_000).toISOString()
                return { ...current, messageType: value, startsOn: formatUtcIsoForDateTimeInput(afterLead, workspaceTimezone) }
            } catch {
                return { ...current, messageType: value }
            }
        })
    }

    function changeFollowUpAmount(event: ChangeEvent<HTMLInputElement>): void {
        const followUpAmount = event.currentTarget.value
        updateDraft(current => ({ ...current, followUpAmount }))
    }

    function changeUntilOn(event: ChangeEvent<HTMLInputElement>): void {
        const untilOn = event.currentTarget.value
        updateDraft(current => ({ ...current, untilOn }))
    }

    function changeBody(body: string): void { updateDraft(current => ({ ...current, body })) }
    function changeMemberSearch(event: ChangeEvent<HTMLInputElement>): void { updateDraft(current => ({ ...current, memberSearch: event.target.value })) }
    function setStartsOn(value: string): void { updateDraft(current => ({ ...current, startsOn: value, hasCustomStart: true })) }
    function setDeliveryMode(value: string): void { if (value === 'now' || value === 'scheduled') updateDraft(current => ({ ...current, sendMode: value })) }
    function setFrequency(value: string): void {
        if (!isFrequency(value)) return
        updateDraft(current => ({ ...current, frequency: value, untilOn: value === 'once' ? '' : current.untilOn }))
    }
    function setFollowUpUnit(value: string): void { if (value === 'hours' || value === 'days') updateDraft(current => ({ ...current, followUpUnit: value })) }

    function changeAttendee(event: ChangeEvent<HTMLInputElement>): void {
        const { value, checked } = event.currentTarget
        updateDraft(current => ({ ...current, attendeeIds: checked ? [...current.attendeeIds, value] : current.attendeeIds.filter(id => id !== value) }))
    }

    function setDestination(value: string): void {
        const next = destinationItems.find(item => item.value === value)
        if (!next) return
        updateDraft(current => ({ ...current, groupChatId: next.groupChatId, threadId: next.threadId === null ? '' : String(next.threadId) }))
    }

    function requestCreate(): void {
        if (!destination || !canReviewDestination || busy) return
        setError('')
        let payload
        try { payload = createScheduledMessagePayload(draft, workspaceTimezone, snapshot.members) }
        catch (reason) { setError(getErrorMessage(reason, 'Check message details')); return }
        const repeat = frequencyLabels.find(item => item.value === draft.frequency)?.label ?? 'Does not repeat'
        const followUp = `${draft.followUpAmount} ${draft.followUpUnit}`
        const repetition = `${repeat}${draft.frequency !== 'once' && draft.untilOn ? ` through ${draft.untilOn}` : ''}`
        let description: string
        if ('eventOn' in payload) {
            const firstPreAttendance = formatDateTime(preAttendanceSendOn(payload.eventOn, payload.followUpMinutes ?? 0), { timeZone: workspaceTimezone })
            const firstAttendance = formatDateTime(payload.eventOn, { timeZone: workspaceTimezone })
            description = `${destination.label}. Pre-attendance sends ${firstPreAttendance}. Attendance sends at the event on ${firstAttendance}. ${repetition}.`
        } else if (draft.sendMode === 'now') {
            description = `${destination.label}. The first message will be queued now${draft.messageType === 'attendance' ? `. Attendance follows ${followUp} later` : ''}.`
        } else {
            description = `${destination.label}. ${draft.startsOn} · ${repetition}${draft.messageType === 'attendance' ? ` · Attendance follows ${followUp} after each first send` : ''}.`
        }
        requestConfirmation({ op: 'schedule.create', title: draft.sendMode === 'now' ? 'Send this message now?' : 'Schedule this message?', label: draft.sendMode === 'now' ? 'Send now' : 'Schedule message', data: payload, description })
    }

    function openDraft(next: ScheduledMessageDraft): void {
        replaceDraft(next)
        navigate(`/${routes.scheduledMessageNew}`)
    }

    function duplicateOccurrence(occurrence: ScheduledOccurrence): void {
        const next = scheduledMessageDraftFromOccurrence(occurrence, data, workspaceTimezone)
        if (!hasContent) { openDraft(next); return }
        requestConfirmation({ op: 'draft.replace', data: null, draft: next, title: 'Replace your draft?', label: 'Replace draft', description: 'Your unsent message will be replaced by a copy of this one.' })
    }

    function finishCreate(): void {
        leaving.current = true
        resetDraft(workspaceTimezone)
    }

    return {
        guard,
        actions: { changeFollowUpAmount, changeUntilOn, changeDraftType, changeBody, changeMemberSearch, changeAttendee, setDestination, setStartsOn, setDeliveryMode, setFrequency, setFollowUpUnit, requestCreate, duplicateOccurrence, openDraft, finishCreate },
        groupEditor,
    }
}
