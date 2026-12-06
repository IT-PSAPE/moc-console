import { beforeEach, describe, expect, test, vi } from 'vitest'
import { MocApiError } from '@moc/sdk'
import type { BroadcastDraftItem } from '@moc/sdk/broadcasts'
import type { Broadcast } from '@moc/types/broadcast/broadcast'

const saved: Broadcast = {
  id: 'broadcast', workspaceId: 'workspace', createdBy: 'user', kind: 'audio', slug: 'welcome',
  title: 'Welcome', description: '', createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-20T00:00:01Z', items: [],
}
const create = vi.fn<(input: { id: string; slug: string; items: BroadcastDraftItem[] }) => Promise<Broadcast>>(async () => saved)
const update = vi.fn(async () => saved)
const getById = vi.fn(async (): Promise<Broadcast | null> => { throw new Error('Read unavailable after commit') })
const upload = vi.fn(async () => ({ url: '/media/new.mp3', path: 'new.mp3', bucket: 'broadcast-media' }))
const remove = vi.fn(async () => undefined)
vi.doMock('../../../../../apps/console/src/lib/moc-client', () => ({ moc: { broadcasts: { create, update, getById }, storage: { upload, remove } } }))
vi.doMock('@moc/utils/probe-media-file', () => ({ probeMediaFile: async () => ({ isDecodable: true, durationSeconds: 1 }) }))
const { BroadcastWriteSizeError } = await import('../../../../../apps/console/src/data/broadcast-save')
const { createBroadcast, createBroadcastAttempt, discardBroadcastAttempt, updateBroadcast } = await import('../../../../../apps/console/src/data/mutate-broadcasts')

beforeEach(() => { vi.clearAllMocks() })

const audioFile = new File(['audio'], 'new.mp3', { type: 'audio/mpeg' })
const uploaded = {
  id: 'new-item', broadcastId: saved.id, title: 'new.mp3', storageBucket: 'broadcast-media', storagePath: 'new.mp3',
  fileSizeBytes: audioFile.size, mimeType: audioFile.type, durationSeconds: 1, sortOrder: 0, publicUrl: '/media/new.mp3', createdAt: saved.updatedAt,
}

describe('broadcast mutation completion', () => {
  test('returns the committed upload update directly without a fallible second read', async () => {
    const result = await updateBroadcast({
      id: saved.id, workspaceId: saved.workspaceId, expectedUpdatedAt: '2026-10-20T00:00:00Z',
      title: saved.title, description: saved.description, kind: saved.kind, currentItems: [],
      items: [{ source: 'upload', clientId: 'new', file: new File(['audio'], 'new.mp3', { type: 'audio/mpeg' }) }],
    })
    expect(result).toBe(saved)
    expect(upload).toHaveBeenCalledTimes(1)
    expect(update).toHaveBeenCalledTimes(1)
    expect(getById).not.toHaveBeenCalled()
    expect(remove).not.toHaveBeenCalled()
  })

  test('returns the committed creation directly without reloading it', async () => {
    expect(await createBroadcast({ workspaceId: saved.workspaceId, title: saved.title, description: '', kind: 'audio', files: [] })).toBe(saved)
    expect(create).toHaveBeenCalledTimes(1)
    expect(getById).not.toHaveBeenCalled()
  })

  test.each(['audio/flac', 'audio/x-flac', 'application/octet-stream', ''])('uploads a FLAC picked as %j with the playback MIME type', async (type) => {
    const file = new File(['FLAC fixture'], 'Welcome.FLAC', { type, lastModified: 123 })
    await createBroadcast({ workspaceId: saved.workspaceId, title: saved.title, description: '', kind: 'audio', files: [{ clientId: 'flac', file }] })

    expect(upload).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      purpose: 'broadcast-audio',
      file: expect.objectContaining({ name: file.name, type: 'audio/flac', lastModified: file.lastModified, size: file.size }),
    }))
  })

  test('checks the UTF-8 command size before starting a new playlist upload', async () => {
    await expect(createBroadcast({
      workspaceId: saved.workspaceId, title: saved.title, description: '楽'.repeat(22_000), kind: 'audio',
      files: [{ clientId: 'new', file: audioFile }],
    })).rejects.toBeInstanceOf(BroadcastWriteSizeError)
    expect(upload).not.toHaveBeenCalled()
    expect(create).not.toHaveBeenCalled()
  })

  test('keeps new uploads for a retained form after the version check rejects the save', async () => {
    update.mockRejectedValueOnce(new MocApiError('This broadcast changed', { status: 409, code: 'conflict' }))
    await expect(updateBroadcast({
      id: saved.id, workspaceId: saved.workspaceId, expectedUpdatedAt: 'stale',
      title: saved.title, description: '', kind: 'audio', currentItems: [],
      items: [{ source: 'upload', clientId: 'new', file: new File(['audio'], 'new.mp3', { type: 'audio/mpeg' }) }],
    })).rejects.toThrow('This broadcast changed')
    expect(remove).not.toHaveBeenCalled()
    expect(getById).toHaveBeenCalledWith(saved.id, saved.workspaceId)
  })

  test('reconciles a lost create response by the original id and ordered playlist', async () => {
    create.mockImplementationOnce(async (input) => {
      getById.mockResolvedValueOnce({ ...saved, id: input.id, slug: input.slug, items: [{ ...uploaded, broadcastId: input.id }] })
      throw new TypeError('Lost response after commit')
    })
    const result = await createBroadcast({
      workspaceId: saved.workspaceId, title: saved.title, description: '', kind: 'audio',
      files: [{ clientId: 'new', file: audioFile }],
    })
    expect(getById).toHaveBeenCalledWith(result.id, saved.workspaceId)
    expect(result.items).toEqual([{ ...uploaded, broadcastId: result.id }])
    expect(create).toHaveBeenCalledOnce()
    expect(remove).not.toHaveBeenCalled()
  })

  test('changing video to audio after a pre-write failure removes both staged media and captions with their own purposes', async () => {
    const attempt = createBroadcastAttempt()
    const previousId = attempt.id
    const video = new File(['video'], 'video.webm', { type: 'video/webm' })
    const captions = new File(['WEBVTT\n\n00:00.000 --> 00:01.000\nCaption'], 'video.vtt', { type: 'text/vtt' })
    const params = { attempt, workspaceId: saved.workspaceId, title: saved.title, description: 'Retained draft' }
    upload.mockResolvedValueOnce({ url: '/media/captions.vtt', path: 'captions.vtt', bucket: 'broadcast-media' })
      .mockResolvedValueOnce({ url: '/media/video.webm', path: 'video.webm', bucket: 'broadcast-media' })
      .mockRejectedValueOnce(new MocApiError('Upload failed', { status: 503, code: 'unavailable' }))
    await expect(createBroadcast({
      ...params, kind: 'video', files: [{ clientId: 'video', file: video, captionFile: captions }, { clientId: 'other', file: video }],
    })).rejects.toThrow('Upload failed')
    const previousSlug = attempt.slug
    expect(create).not.toHaveBeenCalled()
    create.mockImplementationOnce(async (input) => ({ ...saved, id: input.id, slug: input.slug, items: [uploaded] }))
    await createBroadcast({ ...params, kind: 'audio', files: [{ clientId: 'audio', file: audioFile }] })
    expect(create).toHaveBeenCalledOnce()
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ id: attempt.id, slug: attempt.slug, kind: 'audio', description: params.description }), expect.anything())
    expect(attempt.id).not.toBe(previousId)
    expect(attempt.slug).not.toBe(previousSlug)
    await discardBroadcastAttempt(attempt, { workspaceId: params.workspaceId, kind: 'audio' })
    expect(remove.mock.calls).toEqual([
      [{ purpose: 'broadcast-video', workspaceId: params.workspaceId, paths: ['video.webm'] }],
      [{ purpose: 'broadcast-captions', workspaceId: params.workspaceId, paths: ['captions.vtt'] }],
    ])
  })

  test('an edited draft cannot replay an unconfirmed original create', async () => {
    const attempt = createBroadcastAttempt()
    const video = new File(['video'], 'video.webm', { type: 'video/webm' })
    const params = { attempt, workspaceId: saved.workspaceId, title: saved.title, description: '' }
    create.mockRejectedValueOnce(new TypeError('Lost response after commit'))
      .mockRejectedValueOnce(new MocApiError('Forbidden', { status: 403, code: 'forbidden' }))
      .mockImplementationOnce(async (input) => ({ ...saved, id: input.id, slug: input.slug, items: [{ ...uploaded, broadcastId: input.id }] }))
    const original = { ...params, kind: 'audio' as const, files: [{ clientId: 'audio', file: audioFile }] }
    await expect(createBroadcast(original)).rejects.toMatchObject({ name: 'BroadcastCreationPendingError' })
    const changed = { ...params, kind: 'video' as const, files: [{ clientId: 'video', file: video }] }
    await expect(createBroadcast(changed)).rejects.toMatchObject({ name: 'BroadcastCreationPendingError' })
    expect(create).toHaveBeenCalledOnce()
    await expect(createBroadcast(original)).rejects.toMatchObject({ name: 'BroadcastCreationPendingError', cause: { status: 403 } })
    await expect(createBroadcast(original)).resolves.toMatchObject({ id: attempt.id, kind: 'audio' })
    await expect(createBroadcast(changed)).rejects.toMatchObject({ name: 'CreatedRecordReviewError', reviewHref: `/broadcasts?selected=${attempt.id}` })
    expect(create).toHaveBeenCalledTimes(3)
    expect(create.mock.calls[1]).toEqual(create.mock.calls[0])
    expect(create.mock.calls[2]).toEqual(create.mock.calls[0])
    expect(upload).toHaveBeenCalledTimes(1)
    expect(remove).not.toHaveBeenCalled()
  })

  test('a proven rejection restores the ability to switch media when replacement uploads fail', async () => {
    const attempt = createBroadcastAttempt()
    const audio = { attempt, workspaceId: saved.workspaceId, title: saved.title, description: '', kind: 'audio' as const, files: [{ clientId: 'audio', file: audioFile }] }
    const originalId = attempt.id
    create.mockRejectedValueOnce(new TypeError('Lost request'))
      .mockRejectedValueOnce(new MocApiError('Uploaded media could not be verified', { status: 409, code: 'upload_unavailable' }))
    await expect(createBroadcast(audio)).rejects.toMatchObject({ name: 'BroadcastCreationPendingError' })
    upload.mockRejectedValueOnce(new Error('Replacement upload failed'))
    await expect(createBroadcast(audio)).rejects.toThrow('Replacement upload failed')
    const video = new File(['video'], 'video.webm', { type: 'video/webm' })
    await createBroadcast({ ...audio, kind: 'video', files: [{ clientId: 'video', file: video }] })
    expect(attempt.id).not.toBe(originalId)
    expect(create).toHaveBeenLastCalledWith(expect.objectContaining({ id: attempt.id, kind: 'video' }), expect.anything())
  })

  test('reconciles an ambiguous update and cleans only the previous unlinked uploads', async () => {
    const current = { ...saved, items: [uploaded] }
    update.mockRejectedValueOnce(new MocApiError('Gateway timed out', { status: 504, code: 'unavailable' }))
    getById.mockResolvedValueOnce(current)
    const result = await updateBroadcast({
      id: saved.id, workspaceId: saved.workspaceId, expectedUpdatedAt: '2026-10-20T00:00:00Z',
      title: saved.title, description: '', kind: saved.kind,
      currentItems: [{ ...uploaded, id: 'old', storagePath: 'old.mp3' }],
      items: [{ source: 'upload', clientId: 'new', file: audioFile }],
    })
    expect(result).toBe(current)
    expect(getById).toHaveBeenCalledWith(saved.id, saved.workspaceId)
    expect(remove).toHaveBeenCalledExactlyOnceWith({ purpose: 'broadcast-audio', workspaceId: saved.workspaceId, paths: ['old.mp3'] })
  })

  test.each(['unavailable', 'different playlist'] as const)('preserves uploads when ambiguous save readback is %s', async (readback) => {
    update.mockRejectedValueOnce(new TypeError('Lost save response'))
    if (readback === 'different playlist') getById.mockResolvedValueOnce({ ...saved, items: [{ ...uploaded, storagePath: 'different.mp3' }] })
    await expect(updateBroadcast({
      id: saved.id, workspaceId: saved.workspaceId, expectedUpdatedAt: saved.updatedAt,
      title: saved.title, description: '', kind: saved.kind, currentItems: [],
      items: [{ source: 'upload', clientId: 'new', file: audioFile }],
    })).rejects.toThrow('The save could not be confirmed')
    expect(getById).toHaveBeenCalledWith(saved.id, saved.workspaceId)
    expect(remove).not.toHaveBeenCalled()
  })

  test('canceled upload resolution cannot create a broadcast, report completion, or start cleanup writes', async () => {
    let resolve: (value: { url: string; path: string; bucket: string }) => void = () => undefined
    upload.mockReturnValueOnce(new Promise((next) => { resolve = next }))
    const controller = new AbortController()
    const onUploadStatusChange = vi.fn()
    const pending = createBroadcast({ workspaceId: saved.workspaceId, title: saved.title, description: '', kind: 'audio',
      files: [{ clientId: 'file', file: new File(['audio'], 'new.mp3', { type: 'audio/mpeg' }) }], signal: controller.signal, onUploadStatusChange })
    const rejected = expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    for (let tick = 0; tick < 6; tick += 1) await Promise.resolve()
    expect(upload).toHaveBeenCalledWith(expect.objectContaining({ workspaceId: saved.workspaceId, signal: controller.signal }))
    controller.abort()
    resolve({ url: '/media/new.mp3', path: 'new.mp3', bucket: 'media' })
    await rejected
    expect(create).not.toHaveBeenCalled()
    expect(remove).not.toHaveBeenCalled()
    expect(onUploadStatusChange.mock.calls.map((call) => call[1])).toEqual(['uploading'])
  })

  test('cancellation while the playlist commit is in flight skips later storage cleanup', async () => {
    let resolve: (value: Broadcast) => void = () => undefined
    update.mockReturnValueOnce(new Promise((next) => { resolve = next }))
    const controller = new AbortController()
    const pending = updateBroadcast({ id: saved.id, workspaceId: saved.workspaceId, expectedUpdatedAt: saved.updatedAt,
      title: saved.title, description: '', kind: 'audio', currentItems: [{ storagePath: 'old.mp3', id: 'old' } as Broadcast['items'][number]],
      items: [], signal: controller.signal })
    const rejected = expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    for (let tick = 0; tick < 6; tick += 1) await Promise.resolve()
    expect(update).toHaveBeenCalledOnce()
    controller.abort()
    resolve(saved)
    await rejected
    expect(remove).not.toHaveBeenCalled()
  })
})
