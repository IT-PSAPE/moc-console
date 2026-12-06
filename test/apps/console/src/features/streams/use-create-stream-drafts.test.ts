import * as React from 'react'
import { expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../../broadcast/src/features/test-hook-runtime'

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
const { useCreateStreamDrafts } = await import('../../../../../../apps/console/src/features/streams/use-create-stream-drafts')

type Props = { open: boolean; youtubeAvailable: boolean }
function setup(props: Props = { open: true, youtubeAvailable: true }) {
  const onOpenChange = vi.fn()
  const runtime = new HookRuntime((current: Props) => useCreateStreamDrafts({ ...current, onOpenChange }))
  runtime.render(props)
  return { runtime, onOpenChange }
}

test('a clean close goes through the active form so it can reset and close', () => {
  const { runtime } = setup()
  const youtube = vi.fn()
  const zoom = vi.fn()
  const { context } = runtime.rerender()
  context.actions.report('youtube', { isDirty: false, requestClose: youtube })
  context.actions.report('zoom', { isDirty: false, requestClose: zoom })
  context.actions.requestClose()
  expect(youtube).toHaveBeenCalledOnce()
  expect(zoom).not.toHaveBeenCalled()
  runtime.unmount()
})

test('an unsaved draft on the hidden tab is brought forward and asks before closing', () => {
  const { runtime } = setup()
  const youtube = vi.fn()
  const zoom = vi.fn()
  const { context } = runtime.rerender()
  context.actions.report('youtube', { isDirty: true, requestClose: youtube })
  context.actions.report('zoom', { isDirty: false, requestClose: zoom })
  runtime.rerender().actions.changeTab('zoom')
  expect(runtime.rerender().state.tab).toBe('zoom')
  runtime.rerender().context.actions.requestClose()
  expect(youtube).toHaveBeenCalledOnce()
  expect(zoom).not.toHaveBeenCalled()
  expect(runtime.rerender().state.tab).toBe('youtube')
  runtime.unmount()
})

test('with both drafts unsaved the visible one is asked first; with no forms the modal just closes', () => {
  const { runtime, onOpenChange } = setup()
  runtime.rerender().context.actions.requestClose()
  expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
  const youtube = vi.fn()
  const zoom = vi.fn()
  const { context } = runtime.rerender()
  context.actions.report('youtube', { isDirty: true, requestClose: youtube })
  context.actions.report('zoom', { isDirty: true, requestClose: zoom })
  runtime.rerender().actions.changeTab('zoom')
  runtime.rerender()
  runtime.rerender().context.actions.requestClose()
  expect(zoom).toHaveBeenCalledOnce()
  expect(youtube).not.toHaveBeenCalled()
  runtime.unmount()
})

test('reopening returns to the first available provider and ignores unknown tabs', () => {
  const { runtime } = setup()
  runtime.rerender().actions.changeTab('zoom')
  runtime.rerender().actions.changeTab('other')
  expect(runtime.rerender().state.tab).toBe('zoom')
  runtime.render({ open: false, youtubeAvailable: true })
  runtime.render({ open: true, youtubeAvailable: true })
  expect(runtime.rerender().state.tab).toBe('youtube')
  const zoomOnly = setup({ open: true, youtubeAvailable: false })
  expect(zoomOnly.runtime.rerender().state.tab).toBe('zoom')
  runtime.unmount()
  zoomOnly.runtime.unmount()
})
