import assert from "node:assert/strict"
import { describe, it } from "vitest"

import { requireZoomMeetingReadGrant, resolveZoomRedirectUri, ZoomReauthRequiredError, ZoomRedirectUriError } from "../../../../apps/api/server/zoom-oauth.js"

describe("resolveZoomRedirectUri", () => {
  it("uses the exact HTTPS callback configured on the API deployment", () => {
    const redirectUri = "https://console.example.com/account/settings"
    assert.equal(resolveZoomRedirectUri({ ZOOM_REDIRECT_URI: redirectUri }), redirectUri)
  })

  it("rejects missing or non-HTTPS callback configuration", () => {
    assert.throws(() => resolveZoomRedirectUri({}), ZoomRedirectUriError)
    assert.throws(() => resolveZoomRedirectUri({ ZOOM_REDIRECT_URI: "http://localhost:5173" }), ZoomRedirectUriError)
  })
})

describe("Zoom meeting read grants", () => {
  it("requires the individual meeting read grant instead of accepting list permission alone", () => {
    assert.throws(() => requireZoomMeetingReadGrant("meeting:read:list_meetings user:read:user"), ZoomReauthRequiredError)
    assert.throws(() => requireZoomMeetingReadGrant(undefined), ZoomReauthRequiredError)
    assert.doesNotThrow(() => requireZoomMeetingReadGrant("meeting:read:list_meetings meeting:read:meeting"))
    assert.doesNotThrow(() => requireZoomMeetingReadGrant("meeting:read:admin"))
  })
})
