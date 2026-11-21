export function isWebVtt(bytes: Uint8Array): boolean {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes)
    return /^WEBVTT(?:[ \t][^\r\n]*)?(?:\r\n|\n|\r)/.test(text)
  } catch {
    return false
  }
}
