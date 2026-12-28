import { describe, expect, test } from "vitest"
import { publicOperationRateLimitSubject } from "../../../../../apps/api/server/platform/rate-limit"
import type { ApiRequest } from "../../../../../apps/api/server/http"

const request: ApiRequest = { headers: { "x-forwarded-for": "203.0.113.42" } }

describe("platform public operation rate limits", () => {
  test("does not create a fresh submission bucket for each caller-supplied workspace", () => {
    const first = publicOperationRateLimitSubject(request, "publicSubmissions", "submitRequest")
    const second = publicOperationRateLimitSubject(request, "publicSubmissions", "submitChecklist")

    expect(first).toBe(second)
  })

  test("keeps lookups and mutations in separate buckets", () => {
    expect(publicOperationRateLimitSubject(request, "publicSubmissions", "submitRequest"))
      .not.toBe(publicOperationRateLimitSubject(request, "publicSubmissions", "listRequestCategories"))
  })

  test("shares the Broadcast audience budget between slug and ID lookups, apart from submission lookups", () => {
    const slug = publicOperationRateLimitSubject(request, "broadcasts", "getPublicBySlug")
    expect(publicOperationRateLimitSubject(request, "broadcasts", "getPublicById")).toBe(slug)
    expect(publicOperationRateLimitSubject(request, "publicSubmissions", "listRequestCategories")).not.toBe(slug)
  })

  test("gives open Broadcast streams an allowance apart from reads", () => {
    expect(publicOperationRateLimitSubject(request, "broadcasts", "events"))
      .not.toBe(publicOperationRateLimitSubject(request, "broadcasts", "getPublicBySlug"))
  })
})
