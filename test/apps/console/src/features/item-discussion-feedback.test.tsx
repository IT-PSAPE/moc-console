import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, test, vi } from 'vitest'

const retryNotification = vi.fn()
let comments = 0
let activityGroups = 0
let fetching = false

vi.mock('../../../../../apps/console/src/features/item-discussion/item-discussion-context', () => ({
    useItemDiscussionContext: () => ({
        state: {
            comments: Array.from({ length: comments }, (_, index) => ({ id: String(index) })),
            activityGroups: Array.from({ length: activityGroups }, (_, index) => ({ key: String(index), items: [] })),
            commentsLoading: false, activityLoading: false,
            commentsError: 'Service unavailable', activityError: 'Service unavailable',
            commentsFetching: fetching, activityFetching: fetching,
            hasOlderComments: false, hasMoreActivity: false,
        },
        actions: { refreshComments: vi.fn(), refreshActivity: vi.fn() },
        meta: { canComment: false, commentsScrollRef: null },
    }),
}))
vi.mock('@moc/ui/components/feedback/retry-notification', () => ({ RetryNotification: () => { retryNotification(); return null } }))
vi.mock('../../../../../apps/console/src/features/item-discussion/item-comment-row', () => ({ ItemCommentRow: () => <p>Retained comment</p> }))
vi.mock('../../../../../apps/console/src/features/item-discussion/item-comment-composer', () => ({ ItemCommentComposer: () => null }))
vi.mock('../../../../../apps/console/src/features/item-discussion/item-activity-row', () => ({ ItemActivityRow: () => null }))
vi.mock('@moc/ui/components/display/timeline', () => ({ Timeline: { Root: ({ children }: { children: ReactNode }) => <>{children}</> } }))

import { ItemComments } from '../../../../../apps/console/src/features/item-discussion/item-comments'
import { ItemActivityList } from '../../../../../apps/console/src/features/item-discussion/item-activity-list'

beforeEach(() => { comments = 0; activityGroups = 0; fetching = false; retryNotification.mockClear() })

describe('discussion load errors', () => {
    test('shows one contextual retry for initial comments failure', () => {
        const markup = renderToStaticMarkup(<ItemComments />)
        expect(markup).toContain("Comments couldn&#x27;t be loaded")
        expect(markup.match(/>Retry</g)).toHaveLength(1)
        expect(retryNotification).not.toHaveBeenCalled()
    })

    test('shows one contextual retry with busy feedback for initial activity failure', () => {
        fetching = true
        const markup = renderToStaticMarkup(<ItemActivityList />)
        expect(markup).toContain("Activity couldn&#x27;t be loaded")
        expect(markup).toContain('Retrying…')
        expect(markup).toMatch(/<button[^>]*disabled=""/)
        expect(retryNotification).not.toHaveBeenCalled()
    })

    test('keeps the refresh notice when previously loaded comments remain available', () => {
        comments = 1
        const markup = renderToStaticMarkup(<ItemComments />)
        expect(markup).toContain('Retained comment')
        expect(markup).not.toContain("Comments couldn&#x27;t be loaded")
        expect(retryNotification).toHaveBeenCalledOnce()
    })

    test('keeps the refresh notice when previously loaded activity remains available', () => {
        activityGroups = 1
        const markup = renderToStaticMarkup(<ItemActivityList />)
        expect(markup).not.toContain("Activity couldn&#x27;t be loaded")
        expect(retryNotification).toHaveBeenCalledOnce()
    })
})
