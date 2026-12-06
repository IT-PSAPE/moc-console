import * as React from 'react'
import type { ChangeEvent, KeyboardEvent } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createMockReactModule, HookRuntime } from '../../../../apps/broadcast/src/features/test-hook-runtime'

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
const { useInlineEditableText } = await import('../../../../../packages/ui/src/hooks/use-inline-editable-text')

function change(value: string): ChangeEvent<HTMLInputElement> {
  return { target: { value } } as ChangeEvent<HTMLInputElement>
}

function key(value: string): KeyboardEvent {
  return { key: value, preventDefault: vi.fn(), stopPropagation: vi.fn() } as unknown as KeyboardEvent
}

const frames = new Map<number, FrameRequestCallback>()
beforeEach(() => {
  frames.clear()
  let frame = 0
  vi.stubGlobal('requestAnimationFrame', vi.fn((callback: FrameRequestCallback) => { frames.set(++frame, callback); return frame }))
  vi.stubGlobal('cancelAnimationFrame', vi.fn((frame: number) => { frames.delete(frame) }))
})
afterEach(() => { vi.unstubAllGlobals() })

test('preserves a dirty edit across backing refreshes and commits the typed value once', () => {
  const onSave = vi.fn()
  const runtime = new HookRuntime(useInlineEditableText)
  runtime.render({ value: 'Original', onSave }).actions.startEditing()
  runtime.rerender().actions.handleChange(change('  Local title  '))
  const refreshed = runtime.render({ value: 'Renamed remotely', onSave })
  expect(refreshed.state.draft).toBe('  Local title  ')
  expect(refreshed.state.isEditing).toBe(true)
  refreshed.actions.handleKeyDown(key('Enter'))
  refreshed.actions.commit()
  expect(onSave).toHaveBeenCalledExactlyOnceWith('Local title', 'Original')
  expect(runtime.rerender().state.isEditing).toBe(false)
  runtime.unmount()
})

test('cancel adopts the current backing value rather than the original edit value', () => {
  const onSave = vi.fn()
  const runtime = new HookRuntime(useInlineEditableText)
  runtime.render({ value: 'Original', onSave }).actions.startEditing()
  runtime.rerender().actions.handleChange(change('Local edit'))
  runtime.render({ value: 'Latest server title', onSave }).actions.handleKeyDown(key('Escape'))
  const cancelled = runtime.rerender()
  expect(cancelled.state).toMatchObject({ draft: 'Latest server title', isEditing: false })
  cancelled.actions.commit()
  expect(onSave).not.toHaveBeenCalled()
  cancelled.actions.startEditing()
  expect(runtime.rerender().state.draft).toBe('Latest server title')
  runtime.unmount()
})

test('clean editing and idle values safely follow backing refreshes', () => {
  const onSave = vi.fn()
  const runtime = new HookRuntime(useInlineEditableText)
  runtime.render({ value: 'Original', onSave })
  runtime.render({ value: 'Updated while idle', onSave })
  expect(runtime.rerender().state.draft).toBe('Updated while idle')
  runtime.rerender().actions.startEditing()
  runtime.render({ value: 'Updated while clean', onSave })
  expect(runtime.rerender().state.draft).toBe('Updated while clean')
  runtime.rerender().actions.commit()
  expect(onSave).not.toHaveBeenCalled()
  runtime.unmount()
})

test('a refreshed value confirming the local edit does not trigger another save', () => {
  const onSave = vi.fn()
  const runtime = new HookRuntime(useInlineEditableText)
  runtime.render({ value: 'Original', onSave }).actions.startEditing()
  runtime.rerender().actions.handleChange(change('Confirmed title'))
  runtime.render({ value: 'Confirmed title', onSave }).actions.commit()
  expect(onSave).not.toHaveBeenCalled()
  expect(runtime.rerender().state.draft).toBe('Confirmed title')
  runtime.unmount()
})

test('empty drafts retain validation rules after a backing refresh', () => {
  const onSave = vi.fn()
  const runtime = new HookRuntime(useInlineEditableText)
  runtime.render({ value: 'Original', onSave }).actions.startEditing()
  runtime.rerender().actions.handleChange(change('  '))
  runtime.render({ value: 'Latest', onSave }).actions.commit()
  expect(runtime.rerender().state.draft).toBe('Latest')
  expect(onSave).not.toHaveBeenCalled()
  runtime.render({ value: 'Latest', onSave, allowEmpty: true }).actions.startEditing()
  runtime.rerender().actions.handleChange(change(' '))
  runtime.rerender().actions.commit()
  expect(onSave).toHaveBeenCalledExactlyOnceWith('', 'Latest')
  runtime.unmount()
})

test('auto editing preserves dirty input on refresh and disabled editors cannot start or save', () => {
  const onSave = vi.fn()
  const runtime = new HookRuntime(useInlineEditableText)
  runtime.render({ value: 'Original', onSave, autoEdit: true })
  runtime.rerender().actions.handleChange(change('Auto edit draft'))
  runtime.render({ value: 'Latest', onSave, autoEdit: true, disabled: true }).actions.commit()
  expect(onSave).not.toHaveBeenCalled()
  const stopped = runtime.rerender()
  expect(stopped.state.isEditing).toBe(false)
  stopped.actions.startEditing()
  expect(runtime.rerender().state.isEditing).toBe(false)
  runtime.unmount()
})

test('enabling auto edit after mount starts once and respects cancelled frames', () => {
  const onSave = vi.fn()
  const runtime = new HookRuntime(useInlineEditableText)
  runtime.render({ value: 'Original', onSave })
  runtime.render({ value: 'Original', onSave, autoEdit: true })
  runtime.render({ value: 'Original', onSave, autoEdit: true, disabled: true })
  expect(frames.size).toBe(0)
  runtime.render({ value: 'Original', onSave, autoEdit: true, disabled: false })
  for (const [id, callback] of frames) { frames.delete(id); callback(0) }
  expect(runtime.rerender().state.isEditing).toBe(true)
  runtime.rerender().actions.handleKeyDown(key('Escape'))
  runtime.render({ value: 'Latest', onSave, autoEdit: true })
  expect(runtime.rerender().state.isEditing).toBe(false)
  runtime.unmount()
})

async function settle(): Promise<void> {
  for (let index = 0; index < 8; index += 1) await Promise.resolve()
}

function flushFrames(): void {
  for (const [id, callback] of frames) { frames.delete(id); callback(0) }
}

test('retains a failed asynchronous draft and retries it once without an unhandled rejection', async () => {
  const onSave = vi.fn().mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(undefined)
  const runtime = new HookRuntime(useInlineEditableText)
  runtime.render({ value: 'Original', onSave }).actions.startEditing()
  runtime.rerender().actions.handleChange(change('  My attempted title  '))
  runtime.rerender().actions.handleKeyDown(key('Enter'))
  runtime.rerender().actions.commit()
  expect(onSave).toHaveBeenCalledTimes(1)
  expect(runtime.rerender().state.isSaving).toBe(true)
  await settle()
  expect(runtime.rerender().state).toMatchObject({ draft: '  My attempted title  ', isEditing: true, isSaving: false, error: 'Offline' })
  runtime.rerender().actions.retry()
  await settle()
  expect(onSave.mock.calls).toEqual([['My attempted title', 'Original'], ['My attempted title', 'Original']])
  expect(runtime.rerender().state).toMatchObject({ isEditing: false, isSaving: false, error: null })
  runtime.unmount()
})

test.each(['Enter', 'Escape'])('returns keyboard %s to its display trigger for synchronous local setters', (pressedKey) => {
  const onSave = vi.fn()
  const focus = vi.fn()
  const runtime = new HookRuntime(useInlineEditableText)
  runtime.render({ value: 'Original', onSave }).actions.startEditing()
  runtime.rerender().meta.triggerRef.current = { focus } as unknown as HTMLButtonElement
  runtime.rerender().actions.handleChange(change('Typed'))
  runtime.rerender().actions.handleKeyDown(key(pressedKey))
  runtime.rerender()
  flushFrames()
  expect(focus).toHaveBeenCalledOnce()
  expect(onSave).toHaveBeenCalledTimes(pressedKey === 'Enter' ? 1 : 0)
  runtime.unmount()
})

test('blur commits without moving focus away from its Tab or pointer destination', () => {
  const focus = vi.fn()
  const runtime = new HookRuntime(useInlineEditableText)
  runtime.render({ value: 'Original', onSave: vi.fn() }).actions.startEditing()
  runtime.rerender().meta.triggerRef.current = { focus } as unknown as HTMLButtonElement
  runtime.rerender().actions.handleChange(change('Typed'))
  runtime.rerender().actions.handleBlur({ relatedTarget: null } as React.FocusEvent<HTMLInputElement>)
  runtime.rerender()
  flushFrames()
  expect(focus).not.toHaveBeenCalled()
  runtime.unmount()
})

test.each([true, false])('async keyboard save only restores focus while the user remains in the editor: %s', async (stillInside) => {
  let resolve: () => void = () => undefined
  const onSave = vi.fn(() => new Promise<void>(complete => { resolve = complete }))
  const focus = vi.fn()
  vi.stubGlobal('document', { activeElement: {} })
  const runtime = new HookRuntime(useInlineEditableText)
  runtime.render({ value: 'Original', onSave }).actions.startEditing()
  runtime.rerender().meta.triggerRef.current = { focus } as unknown as HTMLButtonElement
  runtime.rerender().meta.editorRef.current = { contains: () => stillInside } as unknown as HTMLSpanElement
  runtime.rerender().actions.handleChange(change('Typed'))
  runtime.rerender().actions.handleKeyDown(key('Enter'))
  resolve()
  await settle()
  runtime.rerender()
  flushFrames()
  expect(focus).toHaveBeenCalledTimes(stillInside ? 1 : 0)
  runtime.unmount()
})

test('unmount ignores a late async failure and cannot restore focus into another surface', async () => {
  let reject: (error: Error) => void = () => undefined
  const onSave = vi.fn(() => new Promise<void>((_resolve, fail) => { reject = fail }))
  const focus = vi.fn()
  const runtime = new HookRuntime(useInlineEditableText)
  runtime.render({ value: 'Original', onSave }).actions.startEditing()
  runtime.rerender().meta.triggerRef.current = { focus } as unknown as HTMLButtonElement
  runtime.rerender().actions.handleChange(change('Typed'))
  runtime.rerender().actions.handleKeyDown(key('Enter'))
  runtime.unmount()
  reject(new Error('Late failure'))
  await settle()
  flushFrames()
  expect(focus).not.toHaveBeenCalled()
  expect(runtime.rerender().state.error).toBeNull()
  runtime.unmount()
})

test('keyboard focus return preserves a pointer destination selected before the render', () => {
  const body = {}
  const document = { body, activeElement: body }
  vi.stubGlobal('document', document)
  const focus = vi.fn()
  const runtime = new HookRuntime(useInlineEditableText)
  runtime.render({ value: 'Original', onSave: vi.fn() }).actions.startEditing()
  runtime.rerender().meta.triggerRef.current = { focus } as unknown as HTMLButtonElement
  runtime.rerender().actions.handleChange(change('Typed'))
  runtime.rerender().actions.handleKeyDown(key('Enter'))
  document.activeElement = {}
  runtime.rerender()
  flushFrames()
  expect(focus).not.toHaveBeenCalled()
  runtime.unmount()
})

test('restores keyboard focus after a dialog moves focus to an ancestor when the input unmounts', () => {
  const focus = vi.fn()
  const trigger = { focus } as unknown as HTMLButtonElement
  vi.stubGlobal('document', { body: {}, activeElement: { contains: (element: HTMLElement) => element === trigger } })
  const runtime = new HookRuntime(useInlineEditableText)
  runtime.render({ value: 'Original', onSave: vi.fn() }).actions.startEditing()
  runtime.rerender().meta.triggerRef.current = trigger
  runtime.rerender().actions.handleKeyDown(key('Escape'))
  runtime.rerender()
  flushFrames()
  expect(focus).toHaveBeenCalledOnce()
  runtime.unmount()
})
