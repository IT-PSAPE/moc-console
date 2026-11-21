import * as React from 'react'
import { expect, test, vi } from 'vitest'
import type { Stream } from '@moc/types/streams/stream'
import { HookRuntime, createMockReactModule } from '../../../../broadcast/src/features/test-hook-runtime'

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
const { useStreamScheduleEdit } = await import('../../../../../../apps/console/src/features/streams/use-stream-schedule-edit')

const stream = { id: 'stream', scheduledStartTime: '2099-01-01T12:00:00.000Z' } as Stream

function setup(save = vi.fn().mockResolvedValue(undefined)) {
  const runtime = new HookRuntime((props: { stream: Stream | null }) => useStreamScheduleEdit({ ...props, save }))
  runtime.render({ stream })
  return { runtime, save }
}

test('shows the saved start and stays clean until changed', () => {
  const { runtime } = setup()
  const { state } = runtime.rerender()
  expect(state.isDirty).toBe(false)
  expect(state.value).toMatch(/^2099-01-01T\d{2}:\d{2}$/)
  runtime.unmount()
})

test('a changed start is committed once as an absolute instant and then clears the draft', async () => {
  const { runtime, save } = setup()
  runtime.rerender().actions.change({ date: '2099-02-03', time: '10:30' })
  expect(runtime.rerender().state).toMatchObject({ isDirty: true, canCommit: true })
  await runtime.rerender().actions.commit()
  expect(save).toHaveBeenCalledOnce()
  expect(Date.parse(save.mock.calls[0][0])).toBe(new Date('2099-02-03T10:30').getTime())
  expect(runtime.rerender().state.isDirty).toBe(false)
  runtime.unmount()
})

test('half-edited or invalid values cannot be committed and cancel restores the saved start', async () => {
  const { runtime, save } = setup()
  const saved = runtime.rerender().state.value
  runtime.rerender().actions.change({ date: '2099-02-03', time: '' })
  expect(runtime.rerender().state).toMatchObject({ isDirty: true, canCommit: false })
  await runtime.rerender().actions.commit()
  expect(save).not.toHaveBeenCalled()
  runtime.rerender().actions.cancel()
  expect(runtime.rerender().state).toMatchObject({ isDirty: false, value: saved })
  runtime.unmount()
})

test('a failed save keeps the draft and reports the reason', async () => {
  const { runtime } = setup(vi.fn().mockRejectedValue(new Error('YouTube said no')))
  runtime.rerender().actions.change({ date: '2099-02-03', time: '10:30' })
  await runtime.rerender().actions.commit()
  expect(runtime.rerender().state).toMatchObject({ isDirty: true, isSaving: false, error: 'YouTube said no' })
  runtime.unmount()
})
