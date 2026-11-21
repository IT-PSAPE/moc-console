export type BroadcastShortcut = "toggle" | "seekBackward" | "seekForward" | "mute"

export const SHORTCUT_SEEK_SECONDS = 10

export type ShortcutEvent = {
  key: string
  altKey: boolean
  ctrlKey: boolean
  metaKey: boolean
  defaultPrevented: boolean
  repeat: boolean
  target: unknown
}

type ShortcutTarget = { tagName?: string; isContentEditable?: boolean; getAttribute?: (name: string) => string | null }

const EDITABLE_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"])
const ACTIVATING_TAGS = new Set(["BUTTON", "A", "SUMMARY"])
const ACTIVATING_ROLES = new Set(["button", "link", "tab", "menuitem", "switch", "checkbox", "radio"])

function isEditable(target: ShortcutTarget): boolean {
  return Boolean(target.isContentEditable) || EDITABLE_TAGS.has(target.tagName ?? "")
}

// Space activates a focused button or link itself; the other keys have no native effect there.
function activatesOnSpace(target: ShortcutTarget): boolean {
  return ACTIVATING_TAGS.has(target.tagName ?? "") || ACTIVATING_ROLES.has(target.getAttribute?.("role") ?? "")
}

/** Maps a keydown to a player shortcut, or null when the key belongs to the focused control or the browser. */
export function getBroadcastShortcut(event: ShortcutEvent): BroadcastShortcut | null {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return null
  const target = (event.target ?? {}) as ShortcutTarget
  if (isEditable(target)) return null

  switch (event.key) {
    case " ":
      return event.repeat || activatesOnSpace(target) ? null : "toggle"
    case "k":
    case "K":
      return event.repeat ? null : "toggle"
    case "ArrowLeft":
      return "seekBackward"
    case "ArrowRight":
      return "seekForward"
    case "m":
    case "M":
      return event.repeat ? null : "mute"
    default:
      return null
  }
}
