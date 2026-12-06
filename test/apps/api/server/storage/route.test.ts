import { describe, expect, test } from "vitest"
import { parseStorageRoute } from "../../../../../apps/api/server/storage/handler"

describe("production storage URL routing", () => {
  test("accepts nested object paths passed through the Vercel rewrite", () => {
    const request = {url: "/api/storage/_proxy?storagePath=broadcast-media/legacy/project/Clip%2520One.mp4"}
    expect(parseStorageRoute(request)).toEqual(["broadcast-media", "legacy", "project", "Clip One.mp4"])
  })
  test("accepts the original URL when the proxy preserves it", () => {
    expect(parseStorageRoute({url:"/api/storage/uploads/session/chunks/0"})).toEqual(["uploads", "session", "chunks", "0"])
  })
  test("keeps root upload creation routable without a nested rewrite", () => {
    expect(parseStorageRoute({url:"/api/storage/uploads"})).toEqual(["uploads"])
  })
  test("rejects ambiguous rewrites and embedded path separators", () => {
    expect(parseStorageRoute({url:"/api/storage/_proxy?storagePath=one&storagePath=two"})).toEqual([])
    expect(() => parseStorageRoute({url:"/api/storage/_proxy?storagePath=avatars/foo%252Fbar.png"})).toThrow("Invalid Storage path")
    expect(() => parseStorageRoute({url:"/api/storage/_proxy?storagePath=avatars/foo%255Cbar.png"})).toThrow("Invalid Storage path")
    expect(() => parseStorageRoute({url:"/api/storage/_proxy?storagePath=avatars/foo%2500bar.png"})).toThrow("Invalid Storage path")
  })
})
