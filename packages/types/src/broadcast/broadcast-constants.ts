import type { BroadcastKind } from "./broadcast.js"

export const BROADCAST_MEDIA_BUCKET = "broadcast-media"
export const MAX_BROADCAST_COMMAND_BYTES = 64 * 1024
export const BROADCAST_CAPTIONS_MIME_TYPE = "text/vtt"
export const BROADCAST_CAPTIONS_MAX_BYTES = 1024 * 1024
export const BROADCAST_FLAC_MIME_TYPE = "audio/flac"
export const BROADCAST_FLAC_MIME_ALIAS = "audio/x-flac"
export const BROADCAST_FLAC_FILE_EXTENSION = ".flac"

export const BROADCAST_KIND_LABELS: Record<BroadcastKind, string> = {
  audio: "Audio",
  video: "Video",
}

// Browsers derive a file's type from its extension, so `audio/*` alone lets
// anything named `*.wav` through — including the macOS AppleDouble sidecars
// (`._track.wav`) that Finder writes next to real files on USB sticks and in
// zips. Allow-listing concrete types and extensions is the first gate; the
// size floor and the decode probe in `broadcast-file-check.ts` are the rest.
export const BROADCAST_MIME_TYPES: Record<BroadcastKind, string[]> = {
  audio: ["audio/mpeg", "audio/mp3", "audio/mp4", "audio/aac", "audio/ogg", "audio/wav", "audio/wave", "audio/x-wav", "audio/webm", BROADCAST_FLAC_MIME_TYPE, BROADCAST_FLAC_MIME_ALIAS],
  video: ["video/mp4", "video/webm", "video/ogg", "video/quicktime", "video/x-m4v"],
}

export const BROADCAST_FILE_EXTENSIONS: Record<BroadcastKind, string[]> = {
  audio: [".mp3", ".m4a", ".aac", ".ogg", ".oga", ".wav", ".weba", BROADCAST_FLAC_FILE_EXTENSION],
  video: [".mp4", ".webm", ".ogv", ".mov", ".m4v"],
}

export const BROADCAST_FILE_ACCEPT: Record<BroadcastKind, string> = {
  audio: [...BROADCAST_MIME_TYPES.audio, ...BROADCAST_FILE_EXTENSIONS.audio].join(","),
  video: [...BROADCAST_MIME_TYPES.video, ...BROADCAST_FILE_EXTENSIONS.video].join(","),
}

// An AppleDouble sidecar is 178 bytes; no real playable track is under 4 KB.
export const BROADCAST_MIN_FILE_BYTES = 4 * 1024

// Keep these within the application's upload limits so validation agrees
// with the API and storage service before an upload starts.
// The production Supabase Free project caps each stored object at 50 MB.
export const MOC_STORAGE_MAX_FILE_BYTES = 50_000_000

export const BROADCAST_MAX_FILE_BYTES: Record<BroadcastKind, number> = {
  audio: MOC_STORAGE_MAX_FILE_BYTES,
  video: MOC_STORAGE_MAX_FILE_BYTES,
}
