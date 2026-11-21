import * as React from "react";
import type { ChangeEvent } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { HookRuntime, createMockReactModule } from "../../../broadcast/src/features/test-hook-runtime";
import { deferred } from "../../../../helpers/async";
import type { Checklist } from "@moc/types/checklists";

const toast = vi.fn();
vi.doMock("react", () => ({ ...React, ...createMockReactModule() }));
vi.doMock("@moc/ui/components/feedback/feedback-provider", () => ({ useFeedback: () => ({ toast }) }));
vi.doMock("../../../../../apps/console/src/lib/workspace-context", () => ({ useWorkspace: () => ({ currentWorkspaceId: "workspace" }) }));
const { useCreateChecklistRun } = await import("../../../../../apps/console/src/features/checklists/use-create-checklist-run");
const template: Checklist = { id: "template", kind: "template", name: "Service", description: "Template notes", items: [], sections: [], createdAt: "created", updatedAt: "updated" };

function event(value: string): ChangeEvent<HTMLInputElement> { return { target: { value } } as ChangeEvent<HTMLInputElement>; }

function form(onSubmit: (input: { id: string; name: string; description: string }) => Promise<void>, fromTemplate = false) {
  let open = true;
  const onOpenChange = vi.fn((next: boolean) => { open = next; });
  const runtime = new HookRuntime(() => useCreateChecklistRun({ open, template: fromTemplate ? template : null, onOpenChange, onSubmit }));
  runtime.render();
  function fill(name: string) {
    runtime.rerender().actions.changeName(event(name));
    runtime.rerender().actions.changeDescription(event("Ready notes"));
    runtime.rerender();
  }
  function reopen() {
    runtime.rerender().actions.changeOpen(false);
    runtime.rerender();
    open = true;
    runtime.rerender();
    runtime.rerender();
  }
  return { runtime, fill, reopen, onOpenChange };
}

beforeEach(() => vi.clearAllMocks());

test.each([false, true])("%s template run retains failure details and reuses its identity through retry", async fromTemplate => {
  const submit = vi.fn().mockRejectedValueOnce(new Error("Unavailable")).mockResolvedValueOnce(undefined);
  const { runtime, fill, onOpenChange } = form(submit, fromTemplate);
  fill("My run");
  await runtime.rerender().actions.submit();
  expect(runtime.rerender().state).toMatchObject({ name: "My run", description: "Ready notes", canSubmit: true, error: { title: "Failed to create checklist run", description: "Unavailable" } });
  expect(onOpenChange).not.toHaveBeenCalled();
  await runtime.rerender().actions.submit();
  expect(submit.mock.calls[0][0].id).toBeTruthy();
  expect(submit.mock.calls[1][0]).toEqual(submit.mock.calls[0][0]);
  expect(submit.mock.calls[0][0].kind).toBe(fromTemplate ? "template" : "blank");
  expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  expect(toast).toHaveBeenCalledExactlyOnceWith({ title: "Checklist run created", variant: "success" });
  runtime.unmount();
});

test.each(["success", "failure"] as const)("pending run guards duplicates and canceled late %s preserves the newer form", async result => {
  const gate = deferred<void>();
  const submit = vi.fn().mockImplementationOnce(async () => { await gate.promise; if (result === "failure") throw new Error("Late failure"); }).mockResolvedValueOnce(undefined);
  const { runtime, fill, reopen, onOpenChange } = form(submit);
  fill("Earlier run");
  const actions = runtime.rerender().actions;
  const first = actions.submit();
  await actions.submit();
  expect(submit).toHaveBeenCalledOnce();
  expect(runtime.rerender().state).toMatchObject({ isSubmitting: true, canSubmit: false });
  reopen();
  fill("New run");
  onOpenChange.mockClear();
  gate.resolve();
  await first;
  expect(runtime.rerender().state).toMatchObject({ name: "New run", description: "Ready notes", canSubmit: true, error: null });
  expect(onOpenChange).not.toHaveBeenCalled();
  expect(toast).not.toHaveBeenCalled();
  await runtime.rerender().actions.submit();
  expect(submit.mock.calls[1][0].id).not.toBe(submit.mock.calls[0][0].id);
  runtime.unmount();
});

test("opening a selected template seeds its defaults while collection refresh preserves a dirty run draft", () => {
  let open = false;
  let selected: Checklist | null = null;
  const runtime = new HookRuntime(() => useCreateChecklistRun({ open, template: selected, onOpenChange: () => undefined, onSubmit: async () => undefined }));
  runtime.render();
  selected = template;
  open = true;
  runtime.rerender();
  expect(runtime.rerender().state).toMatchObject({ name: "Service Run", description: "Template notes" });
  runtime.rerender().actions.changeName(event("My dirty run name"));
  runtime.rerender().actions.changeDescription(event("My dirty notes"));
  selected = { ...template, name: "Refreshed template", description: "Refreshed template notes" };
  expect(runtime.rerender().state).toMatchObject({ name: "My dirty run name", description: "My dirty notes" });
  runtime.unmount();
});
