import { describe, expect, test } from "vitest"
import { getCaptionCrossOrigin } from "../../../../../apps/broadcast/src/features/caption-track"

describe("getCaptionCrossOrigin", () => {
  test("leaves same-origin captions untouched", () => {
    expect(getCaptionCrossOrigin("/api/storage/a.vtt", "https://broadcast.example/page")).toBeUndefined()
    expect(getCaptionCrossOrigin("https://broadcast.example/a.vtt", "https://broadcast.example/page")).toBeUndefined()
  })

  test("asks for CORS on another origin", () => {
    expect(getCaptionCrossOrigin("https://cdn.example/a.vtt", "https://broadcast.example/page")).toBe("anonymous")
  })
})
