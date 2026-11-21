import { expect, test, vi } from 'vitest'

const proxy = vi.fn<(params: { path: string }) => Promise<Response>>()
vi.doMock('../../../../../apps/api/server/youtube-api', () => ({ proxyYouTubeApiRequest: proxy }))
const { hydrateYouTubeBroadcasts } = await import('../../../../../apps/api/server/streams/youtube-canonical')

function playlist(id: string, itemCount: number) {
  return { id, snippet: { title: id }, contentDetails: { itemCount } }
}

function playlistItem(videoId: string) {
  return { contentDetails: { videoId } }
}

function fixture(readPlaylists: (url: URL) => unknown, readMemberships: (url: URL) => unknown) {
  let active = 0
  let peak = 0
  const membershipRequests: URL[] = []
  proxy.mockReset()
  proxy.mockImplementation(async ({ path }) => {
    const url = new URL(path, 'https://youtube.invalid')
    const ids = url.searchParams.get('id')?.split(',') ?? []
    switch (url.pathname) {
      case '/liveBroadcasts': return Response.json({ items: ids.map((id) => ({ id })) })
      case '/videos': return Response.json({ items: ids.map((id) => ({ id, snippet: { categoryId: '22', tags: [id] } })) })
      case '/playlists': return Response.json(readPlaylists(url))
      case '/playlistItems':
        membershipRequests.push(url)
        peak = Math.max(peak, ++active)
        await Promise.resolve()
        active -= 1
        return Response.json(readMemberships(url))
      default: throw new Error(`Unexpected provider request ${path}`)
    }
  })
  return { membershipRequests, peak: (): number => peak }
}

test('verifies twelve unmatched videos in twenty-five playlists with one membership page per playlist', async () => {
  const ids = Array.from({ length: 12 }, (_, index) => `video-${index}`)
  const calls = fixture(
    () => ({ items: Array.from({ length: 25 }, (_, index) => playlist(`playlist-${index}`, 1)) }),
    () => ({ items: [playlistItem('unrelated-video')] }),
  )

  const rows = await hydrateYouTubeBroadcasts(ids, 'workspace', 'generation')

  expect(proxy).toHaveBeenCalledTimes(28)
  expect(calls.membershipRequests).toHaveLength(25)
  expect(calls.membershipRequests.every((url) => !url.searchParams.has('videoId'))).toBe(true)
  expect(calls.peak()).toBe(4)
  expect(rows.map(({ playlist_id, category_id, tags }) => ({ playlist_id, category_id, tags })))
    .toEqual(ids.map((id) => ({ playlist_id: null, category_id: '22', tags: [id] })))
})

test('honors later catalog and membership pages and keeps the first sorted playlist across parallel reads', async () => {
  const calls = fixture(
    (url) => url.searchParams.has('pageToken') ? { items: [playlist('a', 1), playlist('b', 5000)] } : { items: [playlist('z', 1)], nextPageToken: 'catalog-2' },
    (url) => {
      const id = url.searchParams.get('playlistId')
      if (id === 'a') return url.searchParams.has('pageToken') ? { items: [playlistItem('also-in-z')] } : { items: [], nextPageToken: 'a-2' }
      if (id === 'z') return { items: [playlistItem('also-in-z'), playlistItem('also-in-b')] }
      return { items: url.searchParams.get('videoId') === 'also-in-b' ? [{ id: 'item' }] : [] }
    },
  )

  const rows = await hydrateYouTubeBroadcasts(['also-in-z', 'also-in-b', 'unmatched'], 'workspace', 'generation')

  expect(rows.map((row) => row.playlist_id)).toEqual(['a', 'b', null])
  expect(calls.membershipRequests.filter((url) => url.searchParams.get('playlistId') === 'b').map((url) => url.searchParams.get('videoId'))).toEqual(['also-in-b', 'unmatched'])
  expect(calls.membershipRequests.some((url) => url.searchParams.get('pageToken') === 'a-2')).toBe(true)
})

test('rejects an unresolved playlist instead of filling unknown memberships with null', async () => {
  fixture(() => ({ items: [playlist('a', 2)] }), () => ({ items: [], nextPageToken: 'repeat' }))
  await expect(hydrateYouTubeBroadcasts(['first', 'second'], 'workspace', 'generation')).rejects.toThrow('repeated resource page')
})

test('completes a large catalog using bounded parallel focused membership queries', async () => {
  const calls = fixture(
    () => ({ items: Array.from({ length: 25 }, (_, index) => playlist(`playlist-${index}`, 5000)) }),
    () => ({ items: [] }),
  )
  const ids = Array.from({ length: 12 }, (_, index) => `video-${index}`)

  const rows = await hydrateYouTubeBroadcasts(ids, 'workspace', 'generation')
  expect(rows.every((row) => row.playlist_id === null)).toBe(true)
  expect(proxy).toHaveBeenCalledTimes(303)
  expect(calls.membershipRequests.every((url) => url.searchParams.has('videoId'))).toBe(true)
  expect(calls.peak()).toBe(4)
})

test('bounds scan pages when the catalog count is stale and resolves the remainder by video', async () => {
  const calls = fixture(
    () => ({ items: [playlist('a', 1)] }),
    (url) => url.searchParams.has('videoId')
      ? { items: url.searchParams.get('videoId') === 'member' ? [{ id: 'item' }] : [] }
      : { items: [playlistItem('unrelated')], nextPageToken: url.searchParams.has('pageToken') ? 'more' : 'next' },
  )

  const rows = await hydrateYouTubeBroadcasts(['member', 'unmatched'], 'workspace', 'generation')
  expect(rows.map((row) => row.playlist_id)).toEqual(['a', null])
  expect(calls.membershipRequests.map((url) => url.searchParams.get('videoId'))).toEqual([null, null, 'member', 'unmatched'])
})
