import { lazy } from 'react'
import { ScheduledMessagesRoot } from './scheduled-messages-context'
import { ScheduledOccurrenceList } from './components/scheduled-occurrence-list'
import { ScheduledOccurrenceEditor } from './components/scheduled-occurrence-editor'
import { ScheduledOccurrenceHistory } from './components/scheduled-occurrence-history'
import { ScheduledDraftGuard } from './components/scheduled-draft-guard'

// The composer carries the rich-text editor; it loads only when a message is composed.
const ScheduledMessageComposer = lazy(() => import('./components/scheduled-message-composer').then((module) => ({ default: module.ScheduledMessageComposer })))

export const ScheduledMessages = {
    Root: ScheduledMessagesRoot,
    Composer: ScheduledMessageComposer,
    List: ScheduledOccurrenceList,
    Editor: ScheduledOccurrenceEditor,
    Activity: ScheduledOccurrenceHistory,
    DraftGuard: ScheduledDraftGuard,
}
