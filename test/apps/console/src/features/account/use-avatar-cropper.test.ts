import * as React from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../../broadcast/src/features/test-hook-runtime'

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
const { useAvatarCropper } = await import('../../../../../../apps/console/src/features/account/use-avatar-cropper')
afterEach(() => vi.unstubAllGlobals())

function imageEvent(src: string | null, naturalWidth = 0, naturalHeight = 0): React.SyntheticEvent<HTMLImageElement> {
  return { currentTarget: { src, naturalWidth, naturalHeight } } as React.SyntheticEvent<HTMLImageElement>
}

function prepare(onConfirm: (blob: Blob) => Promise<void>) {
  vi.stubGlobal('Image', class { complete = true; src = '' })
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ({ imageSmoothingQuality: '', drawImage: vi.fn() }), toBlob: (complete: (blob: Blob) => void) => complete(new Blob(['photo'])) }) })
  const file = new File(['photo'], 'photo.png', { type: 'image/png' })
  const runtime = new HookRuntime((current: File | null) => useAvatarCropper(current, onConfirm))
  runtime.render(file)
  const cropper = runtime.rerender()
  cropper.actions.loadImage(imageEvent(cropper.state.objectUrl, 100, 100))
  return runtime
}

test('failed previews block confirmation and a same-name replacement starts with a fresh crop', async () => {
  const confirm = vi.fn()
  const runtime = new HookRuntime((file: File) => useAvatarCropper(file, confirm))
  runtime.render(new File(['damaged'], 'photo.jpg', { type: 'image/jpeg' }))
  const damaged = runtime.rerender()
  damaged.actions.failImage(imageEvent(damaged.state.objectUrl))
  const failed = runtime.rerender()
  expect(failed.state).toMatchObject({ natural: null, decodeError: { title: 'Could not open this photo' } })
  await failed.actions.confirm()
  expect(confirm).not.toHaveBeenCalled()

  const changing = runtime.render(new File(['photo'], 'photo.jpg', { type: 'image/jpeg' }))
  expect(changing.state).toMatchObject({ natural: null, objectUrl: null, decodeError: null })
  const replacement = runtime.rerender()
  replacement.actions.failImage(imageEvent(damaged.state.objectUrl))
  expect(runtime.rerender().state.decodeError).toBeNull()
  replacement.actions.loadImage(imageEvent(replacement.state.objectUrl, 0, 240))
  expect(runtime.rerender().state).toMatchObject({ natural: null, decodeError: { title: 'Could not open this photo' } })

  runtime.render(new File(['replacement'], 'photo.jpg', { type: 'image/jpeg' }))
  const valid = runtime.rerender()
  valid.actions.loadImage(imageEvent(valid.state.objectUrl, 320, 240))
  expect(runtime.rerender().state).toMatchObject({ decodeError: null, natural: { w: 320, h: 240 }, scale: 1.2, offset: { x: -48, y: 0 } })
  runtime.unmount()
})

test('crop export awaits upload, remains busy and blocks changed crop controls during its request', async () => {
  let release: () => void = () => undefined
  const confirm = vi.fn(() => new Promise<void>(resolve => { release = resolve }))
  const runtime = prepare(confirm)
  const original = runtime.rerender().state.scale
  const pending = runtime.rerender().actions.confirm()
  await new Promise(resolve => setImmediate(resolve))
  expect(runtime.rerender().state.isExporting).toBe(true)
  runtime.rerender().actions.changeZoom({ target: { value: '10' } } as React.ChangeEvent<HTMLInputElement>)
  expect(runtime.rerender().state.scale).toBe(original)
  release()
  await pending
  expect(runtime.rerender().state.isExporting).toBe(false)
  runtime.unmount()
})

test('decode, canvas or upload rejection becomes retryable inline feedback without an unhandled rejection', async () => {
  const runtime = prepare(vi.fn().mockRejectedValueOnce(new Error('Canvas failed')))
  await expect(runtime.rerender().actions.confirm()).resolves.toBeUndefined()
  expect(runtime.rerender().state).toMatchObject({ isExporting: false, error: { title: 'Could not prepare photo', description: 'Canvas failed' } })
  runtime.unmount()
})
