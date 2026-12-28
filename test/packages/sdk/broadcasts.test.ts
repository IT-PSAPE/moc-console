import { afterEach, describe, expect, test, vi } from "vitest"
import { createBroadcastsClient } from "../../../packages/sdk/src/broadcasts"
import type { MocTransport } from "../../../packages/sdk/src/transport"

describe("broadcasts SDK", () => {
  test("sends authoring and public reads through their named operations", async () => {
    const calls: Array<{ capability: string; operation: string; input: unknown; workspaceId?: string }> = []
    const client = createBroadcastsClient({
      async call<T>(capability: string, operation: string, input?: unknown, workspaceId?: string): Promise<T> {
        calls.push({ capability, operation, input, workspaceId })
        return null as T
      },
    } as MocTransport)
    const input = { id: "broadcast-id", workspaceId: "workspace-id", expectedUpdatedAt: "now", title: "Live", description: "", kind: "audio" as const, items: [] }

    await client.list("workspace-id")
    await client.getPublicBySlug("live")
    await client.create({ id: input.id, workspaceId: input.workspaceId, title: input.title, description: input.description, kind: input.kind, items: input.items, slug: "live" })
    await client.update(input)
    await client.delete({ id: input.id, workspaceId: input.workspaceId, expectedUpdatedAt: input.expectedUpdatedAt })

    expect(calls.map(({ capability, operation, workspaceId }) => ({ capability, operation, workspaceId }))).toEqual([
      { capability: "broadcasts", operation: "list", workspaceId: "workspace-id" },
      { capability: "broadcasts", operation: "getPublicBySlug", workspaceId: undefined },
      { capability: "broadcasts", operation: "create", workspaceId: "workspace-id" },
      { capability: "broadcasts", operation: "update", workspaceId: "workspace-id" },
      { capability: "broadcasts", operation: "delete", workspaceId: "workspace-id" },
    ])
  })

  test("opens the replayable SSE path and returns a close action", () => {
    const listeners: Record<string, EventListener> = {}
    let requestedUrl = ""
    let closed = false
    class EventSourceStub {
      constructor(url: string) { requestedUrl = url }
      addEventListener(type: string, listener: EventListener) { listeners[type] = listener }
      close() { closed = true }
    }
    const originalEventSource = globalThis.EventSource
    globalThis.EventSource = EventSourceStub as unknown as typeof EventSource
    const client = createBroadcastsClient({
      url(path: string) { return `https://api.example.test${path}` },
    } as MocTransport)
    const changes: unknown[] = []

    const unsubscribe = client.subscribe("broadcast-id", (change) => changes.push(change), "12")
    listeners.changed?.(new MessageEvent("changed", { data: JSON.stringify({ type: "changed", revision: "13" }) }))
    unsubscribe()
    globalThis.EventSource = originalEventSource

    expect(requestedUrl).toBe("https://api.example.test/api/public/broadcasts/broadcast-id/events?after=12")
    expect(changes).toEqual([{ type: "changed", revision: "13" }])
    expect(closed).toBe(true)
  })
})

describe("a stream the server refuses", () => {
  class RefusedSource {
    static opened: RefusedSource[] = []
    listeners: Record<string, EventListener> = {}
    readyState = 0
    close = vi.fn()
    url: string
    constructor(url: string) { this.url = url; RefusedSource.opened.push(this) }
    addEventListener(type: string, listener: EventListener) { this.listeners[type] = listener }
    refuse() { this.readyState = 2; this.listeners.error(new Event("error")) }
  }

  function subscribe() {
    RefusedSource.opened = []
    vi.useFakeTimers()
    vi.spyOn(Math, "random").mockReturnValue(1)
    vi.stubGlobal("EventSource", RefusedSource)
    return createBroadcastsClient({ url: (path: string) => path } as MocTransport).subscribe("id", () => {}, "12")
  }

  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

  test("is tried again from the last revision, more slowly each time", () => {
    subscribe()
    const { opened } = RefusedSource
    opened[0].listeners.changed(new MessageEvent("changed", { data: JSON.stringify({ type: "changed", revision: "14" }) }))
    opened[0].refuse()
    vi.advanceTimersByTime(4_999)
    expect(opened).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(opened.map(({ url }) => url)).toEqual(["/api/public/broadcasts/id/events?after=12", "/api/public/broadcasts/id/events?after=14"])

    opened[1].refuse()
    vi.advanceTimersByTime(9_999)
    expect(opened).toHaveLength(2)
    vi.advanceTimersByTime(1)
    opened[2].listeners.open(new Event("open"))
    opened[2].refuse()
    vi.advanceTimersByTime(5_000)
    expect(opened).toHaveLength(4)
  })

  test("is left to the browser while it is reconnecting, and dropped on unsubscribe", () => {
    const unsubscribe = subscribe()
    const { opened } = RefusedSource
    opened[0].listeners.error(new Event("error"))
    vi.advanceTimersByTime(120_000)
    expect(opened).toHaveLength(1)
    opened[0].refuse()
    unsubscribe()
    vi.advanceTimersByTime(120_000)
    expect(opened).toHaveLength(1)
    expect(opened[0].close).toHaveBeenCalledOnce()
  })
})
