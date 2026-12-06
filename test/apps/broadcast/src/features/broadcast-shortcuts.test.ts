import { describe, expect, test } from "vitest"
import { getBroadcastShortcut, type ShortcutEvent } from "../../../../../apps/broadcast/src/features/broadcast-shortcuts"

function key(name: string, overrides: Partial<ShortcutEvent> = {}, target: unknown = { tagName: "BODY" }): ShortcutEvent {
  return { key: name, altKey: false, ctrlKey: false, metaKey: false, defaultPrevented: false, repeat: false, target, ...overrides }
}

describe("getBroadcastShortcut", () => {
  test("maps the documented keys", () => {
    expect(getBroadcastShortcut(key(" "))).toBe("toggle")
    expect(getBroadcastShortcut(key("k"))).toBe("toggle")
    expect(getBroadcastShortcut(key("K"))).toBe("toggle")
    expect(getBroadcastShortcut(key("ArrowLeft"))).toBe("seekBackward")
    expect(getBroadcastShortcut(key("ArrowRight"))).toBe("seekForward")
    expect(getBroadcastShortcut(key("m"))).toBe("mute")
    expect(getBroadcastShortcut(key("x"))).toBeNull()
  })

  test("leaves modified and already handled keys alone", () => {
    expect(getBroadcastShortcut(key("k", { metaKey: true }))).toBeNull()
    expect(getBroadcastShortcut(key("ArrowLeft", { altKey: true }))).toBeNull()
    expect(getBroadcastShortcut(key(" ", { defaultPrevented: true }))).toBeNull()
  })

  test("ignores everything while typing or on a slider", () => {
    expect(getBroadcastShortcut(key("k", {}, { tagName: "INPUT" }))).toBeNull()
    expect(getBroadcastShortcut(key("ArrowRight", {}, { tagName: "INPUT" }))).toBeNull()
    expect(getBroadcastShortcut(key("m", {}, { tagName: "TEXTAREA" }))).toBeNull()
    expect(getBroadcastShortcut(key("m", {}, { tagName: "DIV", isContentEditable: true }))).toBeNull()
  })

  test("lets a focused button keep Space but still accepts other keys", () => {
    expect(getBroadcastShortcut(key(" ", {}, { tagName: "BUTTON" }))).toBeNull()
    expect(getBroadcastShortcut(key(" ", {}, { tagName: "DIV", getAttribute: () => "button" }))).toBeNull()
    expect(getBroadcastShortcut(key("k", {}, { tagName: "BUTTON" }))).toBe("toggle")
    expect(getBroadcastShortcut(key("ArrowRight", {}, { tagName: "BUTTON" }))).toBe("seekForward")
  })

  test("does not repeat toggles but allows held seeking", () => {
    expect(getBroadcastShortcut(key(" ", { repeat: true }))).toBeNull()
    expect(getBroadcastShortcut(key("m", { repeat: true }))).toBeNull()
    expect(getBroadcastShortcut(key("ArrowRight", { repeat: true }))).toBe("seekForward")
  })
})
