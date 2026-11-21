export type YouTubeVideoSnippet = {
  title: string
  description?: string
  categoryId: string
  tags?: string[]
  defaultLanguage?: string
}

export type YouTubeVideo = { id: string; etag: string; snippet: YouTubeVideoSnippet }
export type YouTubeVideoMetadata = { categoryId: string; tags: string[] }

/** Canonical, provider-read metadata used to establish a safe editable baseline. */
export type YouTubeStreamDetails = {
  youtube_broadcast_id: string
  youtube_stream_id: string
  stream_key: string | null
  ingestion_url: string | null
  category_id: string
  tags: string[]
  // The UI manages one membership; other provider memberships are left intact.
  playlist_id: string | null
}

export type PendingStreamMetadata = {
  categoryId?: string
  tags?: string[]
  message: string
}
