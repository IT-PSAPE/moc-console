import * as React from 'react'
import type { ChangeEvent, KeyboardEvent } from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.stubGlobal('requestAnimationFrame', () => 0)
vi.stubGlobal('cancelAnimationFrame', vi.fn())
const { useInlineChecklistInput } = await import('../../../../../apps/console/src/features/checklists/use-inline-checklist-input')

const onSubmit = vi.fn()
const onDismiss = vi.fn()
function type(value: string): ChangeEvent<HTMLInputElement> { return { target: { value } } as ChangeEvent<HTMLInputElement> }
function key(name: string, isComposing = false): KeyboardEvent {
  return { key: name, nativeEvent: { isComposing }, preventDefault: vi.fn(), stopPropagation: vi.fn() } as unknown as KeyboardEvent
}
function setup(keepOpen: boolean) {
  const runtime = new HookRuntime(() => useInlineChecklistInput(onSubmit, onDismiss, keepOpen))
  runtime.render()
  return runtime
}

beforeEach(() => { onSubmit.mockReset(); onDismiss.mockReset() })

test('Enter saves each entry and stays open for rapid entry', () => {
  const runtime = setup(true)
  runtime.rerender().actions.handleChange(type('First'))
  runtime.rerender().actions.handleKeyDown(key('Enter'))
  expect(onSubmit).toHaveBeenLastCalledWith('First')
  expect(runtime.rerender().state.value).toBe('')
  runtime.rerender().actions.handleChange(type('  Second  '))
  runtime.rerender().actions.handleKeyDown(key('Enter'))
  expect(onSubmit).toHaveBeenLastCalledWith('Second')
  expect(onSubmit).toHaveBeenCalledTimes(2)
  expect(onDismiss).not.toHaveBeenCalled()
  runtime.unmount()
})

test('Enter on an empty field ends the entry without saving', () => {
  const runtime = setup(true)
  runtime.rerender().actions.handleKeyDown(key('Enter'))
  expect(onSubmit).not.toHaveBeenCalled()
  expect(onDismiss).toHaveBeenCalledTimes(1)
  runtime.unmount()
})

test('Escape discards the text and a later blur does not save it', () => {
  const runtime = setup(true)
  runtime.rerender().actions.handleChange(type('Draft'))
  runtime.rerender().actions.handleKeyDown(key('Escape'))
  runtime.rerender().actions.handleBlur()
  expect(onSubmit).not.toHaveBeenCalled()
  expect(onDismiss).toHaveBeenCalledTimes(1)
  runtime.unmount()
})

test('blur with text saves it once and ends; blur when empty just ends', () => {
  const withText = setup(true)
  withText.rerender().actions.handleChange(type('Unfinished'))
  withText.rerender().actions.handleBlur()
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith('Unfinished')
  expect(onDismiss).toHaveBeenCalledTimes(1)
  withText.unmount()
  onSubmit.mockReset(); onDismiss.mockReset()
  const empty = setup(true)
  empty.rerender().actions.handleBlur()
  expect(onSubmit).not.toHaveBeenCalled()
  expect(onDismiss).toHaveBeenCalledTimes(1)
  empty.unmount()
})

test('a single-entry input saves on Enter and ends', () => {
  const runtime = setup(false)
  runtime.rerender().actions.handleChange(type('Section'))
  runtime.rerender().actions.handleKeyDown(key('Enter'))
  runtime.rerender().actions.handleBlur()
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith('Section')
  expect(onDismiss).toHaveBeenCalledTimes(1)
  runtime.unmount()
})

test('Enter during text composition does not submit or dismiss the draft', () => {
  const runtime = setup(true)
  runtime.rerender().actions.handleChange(type('Draft'))
  runtime.rerender().actions.handleKeyDown(key('Enter', true))
  expect(runtime.rerender().state.value).toBe('Draft')
  expect(onSubmit).not.toHaveBeenCalled()
  expect(onDismiss).not.toHaveBeenCalled()
  runtime.unmount()
})
