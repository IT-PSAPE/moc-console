// Caption files carry no language metadata; the broadcast is published in English.
export const CAPTION_LANGUAGE = "en"

/**
 * A <track> is fetched with the media element's CORS mode, so captions served
 * from another origin need `crossorigin` on the element. Same-origin captions
 * leave the attribute off so the media request itself is unchanged.
 */
export function getCaptionCrossOrigin(source: string, baseUrl: string): "anonymous" | undefined {
  try {
    return new URL(source, baseUrl).origin === new URL(baseUrl).origin ? undefined : "anonymous"
  } catch {
    return undefined
  }
}
