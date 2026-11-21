import * as React from "react";
import { afterEach, expect, test, vi } from "vitest";
import type { MiniAppChecklistDetail, MiniAppResponse } from "@moc/notifications";
import { HookRuntime, createMockReactModule } from "../../../../broadcast/src/features/test-hook-runtime";
import { deferred, settle } from "../../../../../helpers/async";

const post = vi.fn<(input: unknown) => Promise<MiniAppResponse>>();
vi.doMock("react", () => ({ ...React, ...createMockReactModule() }));
vi.doMock("../../../../../../apps/request/src/data/telegram-mini-app", () => ({ postTelegramMiniApp: post }));
const { useChecklistToggle } = await import("../../../../../../apps/request/src/features/telegram/use-checklist-toggle");
const original: MiniAppChecklistDetail = { kind: "checklist", id: "run", name: "Service", description: "Notes", sections: [{ id: "section", name: "Before", items: ["a", "b"].map(id => ({ id, label: id, checked: false, canToggle: true, assigneeNames: [] })) }] };
function checked(detail: MiniAppChecklistDetail): boolean[] { return detail.sections[0].items.map(item => item.checked); }
function response(detail: MiniAppChecklistDetail): MiniAppResponse { return { ok: true, detail, viewer: { userId: "user", name: "Tester", canUpdate: true } }; }
function completed(id: string): MiniAppChecklistDetail { return { ...original, sections: original.sections.map(section => ({ ...section, items: section.items.map(item => ({ ...item, checked: item.id === id })) })) }; }
function createToggle() {
  let detail = original;
  const setDetail = vi.fn(value => { detail = value as MiniAppChecklistDetail; });
  const runtime = new HookRuntime(() => useChecklistToggle({ initData: "signed", detail, setDetail }));
  runtime.render();
  return { runtime, current: () => detail, setDetail };
}
afterEach(() => post.mockReset());

test.each(["a", "b"])("rapid %s-first toggles retain the other item's success when the first fails and authority refreshes", async firstId => {
  const secondId = firstId === "a" ? "b" : "a";
  const first = deferred<MiniAppResponse>();
  const second = deferred<MiniAppResponse>();
  post.mockReturnValueOnce(first.promise).mockResolvedValueOnce(response({ ...original, description: "Refreshed notes" })).mockReturnValueOnce(second.promise);
  const { runtime, current } = createToggle();
  const firstSave = runtime.rerender().actions.toggle(firstId, true);
  const secondSave = runtime.rerender().actions.toggle(secondId, true);
  void runtime.rerender().actions.toggle(firstId, false);
  expect(checked(current())).toEqual([true, true]);
  await settle();
  expect(post).toHaveBeenCalledOnce();
  first.resolve({ ok: false, error: "invalid", message: "First toggle failed" });
  await settle();
  expect(post.mock.calls[1][0]).toEqual({ op: "view", initData: "signed", target: { kind: "checklist", id: "run" } });
  expect(post.mock.calls[2][0]).toEqual({ op: "checklist.toggle", initData: "signed", checklistId: "run", itemId: secondId, checked: true });
  expect(checked(current())).toEqual(checked(completed(secondId)));
  expect(current().description).toBe("Refreshed notes");
  expect(runtime.rerender().state.pendingItemIds).toEqual(new Set([secondId]));
  second.resolve(response(completed(secondId)));
  await Promise.all([firstSave, secondSave]);
  expect(checked(current())).toEqual(checked(completed(secondId)));
  expect(runtime.rerender().state.lastError).toBe("First toggle failed");
  expect(runtime.rerender().state.pendingItemIds.size).toBe(0);
  runtime.unmount();
});

test("a successful first item stays checked when the second fails and the reconciliation read also fails", async () => {
  post.mockResolvedValueOnce(response(completed("a"))).mockResolvedValueOnce({ ok: false, error: "invalid", message: "B failed" }).mockResolvedValueOnce({ ok: false, error: "invalid", message: "Read unavailable" });
  const { runtime, current } = createToggle();
  const first = runtime.rerender().actions.toggle("a", true);
  const second = runtime.rerender().actions.toggle("b", true);
  await Promise.all([first, second]);
  expect(checked(current())).toEqual([true, false]);
  expect(runtime.rerender().state.lastError).toBe("B failed");
  post.mockResolvedValueOnce(response({ ...completed("a"), sections: original.sections.map(section => ({ ...section, items: section.items.map(item => ({ ...item, checked: true })) })) }));
  await runtime.rerender().actions.toggle("b", true);
  expect(checked(current())).toEqual([true, true]);
  expect(runtime.rerender().state.lastError).toBeNull();
  runtime.unmount();
});

test("a failed response after commit reconciles actual authority rather than toggling the item back", async () => {
  post.mockResolvedValueOnce({ ok: false, error: "invalid", message: "Response lost" }).mockResolvedValueOnce(response(completed("a")));
  const { runtime, current } = createToggle();
  await runtime.rerender().actions.toggle("a", true);
  expect(checked(current())).toEqual([true, false]);
  runtime.unmount();
});

test("unmount ignores a late reply and does not send another queued item's write", async () => {
  const first = deferred<MiniAppResponse>();
  post.mockReturnValueOnce(first.promise);
  const { runtime, setDetail } = createToggle();
  const saving = runtime.rerender().actions.toggle("a", true);
  void runtime.rerender().actions.toggle("b", true);
  await settle();
  runtime.unmount();
  setDetail.mockClear();
  first.resolve(response(completed("a")));
  await saving;
  expect(post).toHaveBeenCalledOnce();
  expect(setDetail).not.toHaveBeenCalled();
});
