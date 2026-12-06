import { describe, expect, test } from "vitest"
import { createStorageClient } from "../../../packages/sdk/src/storage"
import { createMocTransport } from "../../../packages/sdk/src/transport"

describe("storage SDK", () => {
  test("uploads in binary chunks, reports progress, and waits for API finalization", async () => {
    const calls: Array<{ url: string; method: string; body: BodyInit | null | undefined }> = []
    const transport = createMocTransport("https://api.example.test", { fetchImpl: async (url, init) => {
      const requestUrl = String(url)
      calls.push({ url: requestUrl, method: init?.method ?? "GET", body: init?.body })
      if (requestUrl.endsWith("/uploads")) {
        return Response.json({ id: "upload-id", bucket: "avatars", path: "user/avatars/file.png", url: "/api/storage/avatars/user/avatars/file.png", size: 5, contentType: "image/png", chunkSize: 4, expectedChunks: 2 })
      }
      if (requestUrl.endsWith("/finalize")) return Response.json({ status: "queued" })
      if (requestUrl.endsWith("/upload-id")) {
        return Response.json({ id: "upload-id", status: "complete", errorCode: null, result: { bucket: "avatars", path: "user/avatars/file.png", url: "/api/storage/avatars/user/avatars/file.png", size: 5, contentType: "image/png" } })
      }
      return Response.json({ duplicate: false })
    } })
    const storage = createStorageClient(transport)
    const progress: number[] = []
    const file = new File([new Uint8Array([1, 2, 3, 4, 5])], "face.png", { type: "image/png" })

    await expect(storage.upload({ purpose: "avatar", file, onProgress: (event) => progress.push(event.loaded) })).resolves.toMatchObject({
      bucket: "avatars", size: 5, contentType: "image/png",
    })
    expect(calls.map(({ method }) => method)).toEqual(["POST", "PUT", "PUT", "POST", "GET"])
    expect(calls[1]?.body).toBeInstanceOf(Blob)
    expect(calls[2]?.body).toBeInstanceOf(Blob)
    expect(progress).toEqual([4, 5])
  })

  test("reads only bounded ranges from MoC API storage URLs", async () => {
    let requestUrl = ""
    let range = ""
    const transport = createMocTransport("https://api.example.test", { fetchImpl: async (url, init) => {
      requestUrl = String(url)
      range = new Headers(init?.headers).get("Range") ?? ""
      return new Response(new Uint8Array([7, 8, 9]), { status: 206, headers: { "Content-Range": "bytes 2-4/10" } })
    } })
    const storage = createStorageClient(transport)

    await expect(storage.readRange("https://api.example.test/api/storage/broadcast-media/a/b.mp3", 2, 4)).resolves.toEqual(new Uint8Array([7, 8, 9]))
    expect(requestUrl).toBe("https://api.example.test/api/storage/broadcast-media/a/b.mp3")
    expect(range).toBe("bytes=2-4")
    await expect(storage.readRange("https://storage.example.test/object", 2, 4)).rejects.toThrow("API-owned")
    await expect(storage.readRange("https://api.example.test/api/storage/avatars/x", 0, 4 * 1024 * 1024)).rejects.toThrow(RangeError)
  })

  test.each([[0, 8191, 4096], [4000, 8191, 4096], [0, 8191, 1]])("accepts a range %s-%s clipped at EOF %s", async (start, end, total) => {
    const bytes = new Uint8Array(total - start).fill(7)
    const storage = createStorageClient(createMocTransport("https://api.example.test", {
      fetchImpl: async () => new Response(bytes, { status: 206, headers: { "Content-Range": `bytes ${start}-${total - 1}/${total}` } }),
    }))

    await expect(storage.readRange("https://api.example.test/api/storage/broadcast-media/short.mp3", start, end)).resolves.toEqual(bytes)
  })

  test.each([
    ["bytes 0-4095/4097", 4096],
    ["bytes 0-8192/8193", 8193],
    ["bytes 1-4095/4096", 4095],
    ["bytes 0-4095/4095", 4096],
    ["bytes 0-4095/9007199254740992", 4096],
    ["bytes 0-4095/*", 4096],
    ["bytes 0-4095/4096", 4095],
    ["bytes 0-4095/4096", 4097],
  ])("rejects malformed, mismatched or incomplete range %s with %s bytes", async (contentRange, length) => {
    const storage = createStorageClient(createMocTransport("https://api.example.test", {
      fetchImpl: async () => new Response(new Uint8Array(length), { status: 206, headers: { "Content-Range": contentRange } }),
    }))

    await expect(storage.readRange("https://api.example.test/api/storage/broadcast-media/short.mp3", 0, 8191)).rejects.toMatchObject({ code: "invalid_range_response" })
  })
})
