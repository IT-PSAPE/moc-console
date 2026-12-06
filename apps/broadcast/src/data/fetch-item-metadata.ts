import { parseId3Tag, readId3TagLength, type Id3Tag } from "@/features/id3-tag"
import { moc } from "@/lib/moc-client"
import { cropCoverBlob } from "./crop-cover-blob"

export type BroadcastItemMetadata = {
  artist: string | null
  coverUrl: string | null
  title: string | null
}

const EMPTY_METADATA: BroadcastItemMetadata = { artist: null, coverUrl: null, title: null }
// Enough for the header plus the text frames of a typical tag, so a file with
// no cover art costs exactly one request.
const PROBE_BYTES = 8 * 1024
const MAX_TAG_BYTES = 4 * 1024 * 1024
type MetadataEntry = {
  metadata: BroadcastItemMetadata | null
  pending: Promise<BroadcastItemMetadata | null> | null
  references: number
  releaseTimer: ReturnType<typeof setTimeout> | null
}

export type BroadcastMetadataResource = {
  read: () => Promise<BroadcastItemMetadata | null>
  release: () => void
}

const cache = new Map<string, MetadataEntry>()

async function fetchRange(url: string, lastByte: number): Promise<Uint8Array | null> {
  return moc.storage.readRange(url, 0, lastByte)
}

async function toMetadata(tag: Id3Tag): Promise<BroadcastItemMetadata> {
  if (!tag.picture) return { artist: tag.artist, coverUrl: null, title: tag.title }

  // A copy is taken because the Blob must not alias the larger tag buffer.
  const cover = new Blob([new Uint8Array(tag.picture.data)], { type: tag.picture.mimeType })
  const cropped = await cropCoverBlob(cover)

  return { artist: tag.artist, coverUrl: cropped ? URL.createObjectURL(cropped) : null, title: tag.title }
}

async function readMetadata(url: string): Promise<BroadcastItemMetadata | null> {
  try {
    const probe = await fetchRange(url, PROBE_BYTES - 1)

    if (!probe) return null

    const tagLength = readId3TagLength(probe)

    if (tagLength === null) return EMPTY_METADATA
    if (tagLength <= probe.length) return await toMetadata(parseId3Tag(probe))
    if (tagLength > MAX_TAG_BYTES) return await toMetadata(parseId3Tag(probe))

    const fullTag = await fetchRange(url, tagLength - 1)

    return fullTag ? await toMetadata(parseId3Tag(fullTag)) : null
  } catch {
    // Metadata is decoration: a blocked or malformed read falls back to the
    // stored item title and a generic cover.
    return null
  }
}

function revokeCover(entry: MetadataEntry): void {
  if (entry.metadata?.coverUrl) URL.revokeObjectURL(entry.metadata.coverUrl)
  entry.metadata = null
}

/** Share tag reads and artwork while a rendered playlist or active track retains the URL. */
export function acquireItemMetadata(url: string): BroadcastMetadataResource {
  const entry = cache.get(url) ?? { metadata: null, pending: null, references: 0, releaseTimer: null }
  if (entry.releaseTimer !== null) clearTimeout(entry.releaseTimer)
  entry.releaseTimer = null
  entry.references += 1
  cache.set(url, entry)
  let released = false

  function read(): Promise<BroadcastItemMetadata | null> {
    if (released) return Promise.resolve(null)
    if (!entry.pending) {
      entry.pending = readMetadata(url).then((metadata) => {
        entry.metadata = metadata
        if (!metadata) entry.pending = null
        if (entry.references === 0 && cache.get(url) !== entry) revokeCover(entry)
        return metadata
      })
    }
    return entry.pending
  }

  function release(): void {
    if (released) return
    released = true
    entry.references -= 1
    if (entry.references > 0) return
    // Commit cleanup runs after image refs change. The next effect may immediately
    // retain the same URL again during Strict Mode or a playlist refresh.
    entry.releaseTimer = setTimeout(() => {
      if (entry.references > 0) return
      cache.delete(url)
      revokeCover(entry)
    }, 0)
  }

  return { read, release }
}
