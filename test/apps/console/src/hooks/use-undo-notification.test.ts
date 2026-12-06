import * as React from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'

const notify = vi.fn()
const dismissNotification = vi.fn()
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ notify, dismissNotification }) }))
const { useUndoNotification } = await import('../../../../../apps/console/src/hooks/use-undo-notification')

beforeEach(() => { vi.useFakeTimers(); notify.mockReset().mockReturnValue('toast-1'); dismissNotification.mockReset() })
afterEach(() => vi.useRealTimers())

test('Undo runs the restore once and closes the notification', () => {
  const onUndo = vi.fn()
  const runtime = new HookRuntime(useUndoNotification)
  runtime.render()('Item deleted', onUndo)
  const { title, action } = notify.mock.calls[0][0]
  expect(title).toBe('Item deleted')
  action.onClick()
  expect(onUndo).toHaveBeenCalledTimes(1)
  expect(dismissNotification).toHaveBeenCalledWith('toast-1')
  runtime.unmount()
})

test('the notification closes itself when the undo window passes', () => {
  const runtime = new HookRuntime(useUndoNotification)
  runtime.render()('Item deleted', vi.fn())
  expect(dismissNotification).not.toHaveBeenCalled()
  vi.advanceTimersByTime(8000)
  expect(dismissNotification).toHaveBeenCalledWith('toast-1')
  runtime.unmount()
})

test('an optional description names what the undo applies to', () => {
  const runtime = new HookRuntime(useUndoNotification)
  runtime.render()('Checked out', vi.fn(), 'Sunday camera kit')
  expect(notify.mock.calls[0][0]).toMatchObject({ title: 'Checked out', description: 'Sunday camera kit' })
  runtime.unmount()
})
