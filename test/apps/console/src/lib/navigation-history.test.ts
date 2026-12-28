import { describe, expect, it } from 'vitest'
import { createNavigationHistory } from '../../../../../apps/console/src/lib/navigation-history'

describe('navigation history', () => {
    it('returns to the place that was left in a list', () => {
        const history = createNavigationHistory()
        history.enter(0, '/requests?view=list', false)
        history.rememberScroll(480)
        history.enter(1, '/requests/7', true)
        history.rememberScroll(20)

        expect(history.stepsBackTo('/requests?view=list')).toBe(-1)
        expect(history.readScroll(0)).toBe(480)
        history.enter(0, '/requests?view=list', false)
        expect(history.readScroll(0)).toBe(480)
        expect(history.readScroll(1)).toBe(20)
    })

    it('skips pages in between and never looks ahead', () => {
        const history = createNavigationHistory()
        history.enter(0, '/work', false)
        history.enter(1, '/requests/7', true)
        history.enter(2, '/bookings/3', true)
        expect(history.stepsBackTo('/work')).toBe(-2)
        history.enter(1, '/requests/7', false)
        expect(history.stepsBackTo('/bookings/3')).toBeNull()
    })

    it('forgets pages that a new page replaced, and knows nothing after a reload', () => {
        const history = createNavigationHistory()
        history.enter(4, '/requests/7', false)
        expect(history.stepsBackTo('/requests')).toBeNull()
        history.rememberScroll(300)
        history.enter(4, '/bookings/3', true)
        expect(history.readScroll(4)).toBe(0)
    })

    it('stays where it is when a pane opens over the same page', () => {
        const history = createNavigationHistory()
        history.enter(0, '/requests', false)
        history.rememberScroll(480)
        history.enter(1, '/requests?selected=7', true, true)
        history.enter(2, '/requests/7', true)
        expect(history.readScroll(1)).toBe(480)
        expect(history.readScroll(2)).toBe(0)
    })
})
