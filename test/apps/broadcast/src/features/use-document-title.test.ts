import * as React from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { createMockReactModule, HookRuntime } from "./test-hook-runtime"

vi.doMock("react", () => ({ ...React, ...createMockReactModule() }))
const { useDocumentTitle } = await import("../../../../../apps/broadcast/src/features/use-document-title")

const documentStub = { title: "MOC Broadcast" }

beforeEach(() => { vi.stubGlobal("document", documentStub); documentStub.title = "MOC Broadcast" })
afterEach(() => { vi.unstubAllGlobals() })

test("names the tab after the broadcast and restores the static title on unmount", () => {
  const runtime = new HookRuntime((props: { title: string | null }) => useDocumentTitle(props.title))

  runtime.render({ title: "Sunday service" })
  expect(documentStub.title).toBe("Sunday service")

  runtime.unmount()
  expect(documentStub.title).toBe("MOC Broadcast")
})

test("follows a renamed broadcast", () => {
  const runtime = new HookRuntime((props: { title: string | null }) => useDocumentTitle(props.title))

  runtime.render({ title: "Sunday service" })
  runtime.render({ title: "Evening service" })

  expect(documentStub.title).toBe("Evening service")
})

test("leaves the title alone while there is no broadcast", () => {
  const runtime = new HookRuntime((props: { title: string | null }) => useDocumentTitle(props.title))

  runtime.render({ title: null })

  expect(documentStub.title).toBe("MOC Broadcast")
})
