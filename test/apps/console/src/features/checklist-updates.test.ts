import * as React from "react";
import { afterEach, expect, test, vi } from "vitest";
import type { Checklist } from "@moc/types/checklists";
import { HookRuntime, createMockReactModule } from "../../../broadcast/src/features/test-hook-runtime";
import { deferred, settle } from "../../../../helpers/async";
import { compareEntityVersions } from "../../../../../apps/console/src/data/entity-cache-version";
import { advanceWorkspaceCacheSession, isCurrentWorkspaceCacheScope, type WorkspaceCacheScope } from "../../../../../apps/console/src/data/workspace-cache-scope";

vi.doMock("react", () => ({ ...React, ...createMockReactModule() }));
const saveChecklist = vi.fn<(checklist: Checklist, workspaceId?: string, expectedUpdatedAt?: string, activitySessionId?: string) => Promise<Checklist>>();
vi.doMock("../../../../../apps/console/src/data/mutate-checklists", () => ({ saveChecklist }));

const unloadWarning = vi.fn();
vi.doMock("@moc/ui/hooks/use-before-unload-warning", () => ({ useBeforeUnloadWarning: unloadWarning }));
const { useChecklistUpdates } = await import("../../../../../apps/console/src/features/checklists/use-checklist-updates");

const original: Checklist = {
  id: "checklist", kind: "instance", name: "Prepare service", description: "",
  items: [{ id: "a", label: "Batteries", checked: false }, { id: "b", label: "Audio", checked: false }],
  sections: [], createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:10.000000Z",
};

function createUpdates() {
  const cache = new Map<string, Checklist[]>([["workspace", [original]], ["other", []]]);
  let workspaceId = "workspace";
  const publish = vi.fn((scope: WorkspaceCacheScope, saved: Checklist) => {
    if (!isCurrentWorkspaceCacheScope(scope)) return undefined;
    const current = cache.get(scope.workspaceId)?.find(value => value.id === saved.id);
    const canonical = current && compareEntityVersions(current, saved) > 0 ? current : saved;
    cache.set(scope.workspaceId, [canonical]);
    return canonical;
  });
  const reload = vi.fn(async () => undefined);
  const runtime = new HookRuntime(() => useChecklistUpdates({ checklists: cache.get(workspaceId) ?? [], workspaceId, settle: publish, reload }));
  return { runtime, publish, reload, refresh: (value: Checklist) => { cache.set(workspaceId, [value]); }, switchWorkspace: (id = "other") => { workspaceId = id; }, clearSession: () => { cache.clear(); advanceWorkspaceCacheSession(); } };
}

function toggleItem(id: string): (checklist: Checklist) => Checklist {
  return current => ({ ...current, items: current.items.map(item => item.id === id ? { ...item, checked: !item.checked } : item) });
}

afterEach(() => { saveChecklist.mockReset(); unloadWarning.mockClear(); });

test("rapid completions use the latest draft and ordered saves without reverting optimistic checks", async () => {
  const first = deferred<Checklist>();
  const second = deferred<Checklist>();
  saveChecklist.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const { runtime } = createUpdates();
  const actions = runtime.render(undefined).actions;
  const saving = actions.updateChecklist(original.id, toggleItem("a"), "open-session");
  void actions.updateChecklist(original.id, toggleItem("b"), "open-session");
  await settle();
  expect(saveChecklist).toHaveBeenCalledOnce();
  expect(saveChecklist.mock.calls[0][0].items.map(item => item.checked)).toEqual([true, false]);
  expect(runtime.rerender().state.checklists[0].items.map(item => item.checked)).toEqual([true, true]);
  expect(unloadWarning).toHaveBeenLastCalledWith(true);

  const savedFirst = { ...saveChecklist.mock.calls[0][0], updatedAt: "version-1" };
  first.resolve(savedFirst);
  await settle();
  expect(saveChecklist).toHaveBeenCalledTimes(2);
  expect(saveChecklist.mock.calls[1][0].items.map(item => item.checked)).toEqual([true, true]);
  expect(saveChecklist.mock.calls[1][2]).toBe("version-1");
  expect(runtime.rerender().state.checklists[0].items.map(item => item.checked)).toEqual([true, true]);
  second.resolve({ ...saveChecklist.mock.calls[1][0], updatedAt: "version-2" });
  await saving;
  expect(runtime.rerender().state.checklists[0]).toMatchObject({ updatedAt: "version-2", items: [{ checked: true }, { checked: true }] });
  expect(unloadWarning).toHaveBeenLastCalledWith(false);
  runtime.unmount();
});

test("failed saves retain all local actions through refresh and retry their captured values", async () => {
  saveChecklist.mockRejectedValueOnce(new Error("Connection lost"));
  const { runtime, refresh } = createUpdates();
  const actions = runtime.render(undefined).actions;
  await actions.updateChecklist(original.id, toggleItem("a"), "open-session");
  await expect(actions.finishChecklistUpdates(original.id)).rejects.toThrow("Connection lost");
  refresh({ ...original, name: "Refreshed collection" });
  expect(runtime.rerender().state.checklists[0].items[0].checked).toBe(true);
  expect(runtime.rerender().state.errors.checklist.error.message).toBe("Connection lost");
  saveChecklist.mockImplementationOnce(async submitted => ({ ...submitted, updatedAt: "version-1" }));
  await runtime.rerender().actions.retryChecklist(original.id);
  expect(saveChecklist.mock.calls[1][0].items[0].checked).toBe(true);
  expect(runtime.rerender().state.errors).toEqual({});
  expect(runtime.rerender().state.checklists[0].items[0].checked).toBe(true);
  runtime.unmount();
});

test("an explicit discard reveals saved data and reloads after a conflict without silent replacement", async () => {
  saveChecklist.mockRejectedValueOnce(new Error("This checklist changed elsewhere"));
  const { runtime, refresh, reload } = createUpdates();
  await runtime.render(undefined).actions.updateChecklist(original.id, toggleItem("a"), "open-session");
  refresh({ ...original, name: "Another editor's changes", updatedAt: "remote-version" });
  expect(runtime.rerender().state.checklists[0].items[0].checked).toBe(true);
  await runtime.rerender().actions.discardChecklistChanges(original.id);
  expect(runtime.rerender().state.checklists[0]).toMatchObject({ name: "Another editor's changes", updatedAt: "remote-version" });
  expect(reload).toHaveBeenCalledWith(true);
  runtime.unmount();
});

test("late saves remain in the captured workspace and cannot publish over another workspace", async () => {
  const pending = deferred<Checklist>();
  saveChecklist.mockReturnValueOnce(pending.promise);
  const { runtime, publish, switchWorkspace } = createUpdates();
  const saving = runtime.render(undefined).actions.updateChecklist(original.id, toggleItem("a"), "open-session");
  await settle();
  switchWorkspace();
  runtime.rerender();
  pending.resolve({ ...original, updatedAt: "saved" });
  await saving;
  expect(saveChecklist.mock.calls[0][1]).toBe("workspace");
  expect(publish).toHaveBeenCalledWith(expect.objectContaining({ workspaceId: "workspace" }), expect.objectContaining({ updatedAt: "saved" }));
  expect(runtime.rerender().state.checklists).toEqual([]);
  runtime.unmount();
});

test("failed edits and their explicit recovery survive A to B to A without leaking into B", async () => {
  saveChecklist.mockRejectedValueOnce(new Error("Offline"));
  const { runtime, switchWorkspace, reload } = createUpdates();
  await runtime.render().actions.updateChecklist(original.id, toggleItem("a"), "open-session");
  switchWorkspace();
  expect(runtime.rerender().state.checklists).toEqual([]);
  expect(runtime.rerender().state.errors).toEqual({});
  expect(unloadWarning).toHaveBeenLastCalledWith(true);
  switchWorkspace("workspace");
  expect(runtime.rerender().state).toMatchObject({ errors: { checklist: { error: { message: "Offline" } } }, checklists: [{ items: [{ checked: true }, { checked: false }] }] });
  await runtime.rerender().actions.discardChecklistChanges(original.id);
  expect(runtime.rerender().state.checklists[0].items[0].checked).toBe(false);
  expect(runtime.rerender().state.errors).toEqual({});
  expect(reload).toHaveBeenCalledWith(true);
  expect(unloadWarning).toHaveBeenLastCalledWith(false);
  runtime.unmount();
});

test("a held older acknowledgement preserves newer observed authority and rebases the next item intent", async () => {
  const first = deferred<Checklist>();
  saveChecklist.mockReturnValueOnce(first.promise).mockImplementationOnce(async value => ({ ...value, updatedAt: "2026-01-01T00:00:13.000000Z" }));
  const { runtime, refresh } = createUpdates();
  const saving = runtime.render().actions.updateChecklist(original.id, toggleItem("a"), "open-session");
  void runtime.rerender().actions.updateChecklist(original.id, toggleItem("b"), "open-session");
  await settle();
  refresh({ ...original, description: "New canonical notes", updatedAt: "2026-01-01T00:00:12.000000Z", items: original.items.map(item => ({ ...item, checked: false })) });
  expect(runtime.rerender().state.checklists[0].description).toBe("New canonical notes");
  first.resolve({ ...saveChecklist.mock.calls[0][0], updatedAt: "2026-01-01T00:00:11.000000Z" });
  await saving;
  expect(saveChecklist.mock.calls[1][0]).toMatchObject({ description: "New canonical notes", items: [{ checked: false }, { checked: true }] });
  expect(saveChecklist.mock.calls[1][2]).toBe("2026-01-01T00:00:12.000000Z");
  expect(runtime.rerender().state.checklists[0]).toMatchObject({ description: "New canonical notes", items: [{ checked: false }, { checked: true }] });
  runtime.unmount();
});

test("a newer edit to the same queued field stops safely and retains the unresolved draft", async () => {
  const first = deferred<Checklist>();
  saveChecklist.mockReturnValueOnce(first.promise);
  const { runtime, refresh } = createUpdates();
  const saving = runtime.render().actions.updateChecklist(original.id, toggleItem("a"), "open-session");
  void runtime.rerender().actions.updateChecklist(original.id, value => ({ ...value, name: "My queued name" }), "open-session");
  await settle();
  refresh({ ...original, name: "Another editor's name", updatedAt: "2026-01-01T00:00:12Z" });
  first.resolve({ ...saveChecklist.mock.calls[0][0], updatedAt: "2026-01-01T00:00:11Z" });
  await saving;
  expect(saveChecklist).toHaveBeenCalledOnce();
  expect(runtime.rerender().state.checklists[0].name).toBe("My queued name");
  expect(runtime.rerender().state.errors.checklist.error.message).toContain("changed elsewhere");
  runtime.unmount();
});

test("an old authenticated session cannot settle or send remaining queued intents", async () => {
  const first = deferred<Checklist>();
  saveChecklist.mockReturnValueOnce(first.promise);
  const { runtime, publish, clearSession } = createUpdates();
  const saving = runtime.render().actions.updateChecklist(original.id, toggleItem("a"), "open-session");
  void runtime.rerender().actions.updateChecklist(original.id, toggleItem("b"), "open-session");
  await settle();
  clearSession();
  runtime.rerender();
  first.resolve({ ...original, updatedAt: "saved" });
  await saving;
  expect(saveChecklist).toHaveBeenCalledOnce();
  expect(publish).not.toHaveBeenCalled();
  expect(runtime.rerender().state.checklists).toEqual([]);
  expect(runtime.rerender().state.hasUnsavedChanges).toBe(false);
  runtime.unmount();
});

test("two queued intents finish in their captured workspace while another workspace stays isolated", async () => {
  const first = deferred<Checklist>();
  const second = deferred<Checklist>();
  saveChecklist.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const { runtime, switchWorkspace } = createUpdates();
  const saving = runtime.render().actions.updateChecklist(original.id, toggleItem("a"), "open-session");
  void runtime.rerender().actions.updateChecklist(original.id, toggleItem("b"), "open-session");
  await settle();
  switchWorkspace();
  expect(runtime.rerender().state.checklists).toEqual([]);
  first.resolve({ ...saveChecklist.mock.calls[0][0], updatedAt: "2026-01-01T00:00:11Z" });
  await settle();
  expect(saveChecklist.mock.calls[1][0].items.map(item => item.checked)).toEqual([true, true]);
  expect(saveChecklist.mock.calls[1][1]).toBe("workspace");
  expect(runtime.rerender().state.checklists).toEqual([]);
  expect(unloadWarning).toHaveBeenLastCalledWith(true);
  second.resolve({ ...saveChecklist.mock.calls[1][0], updatedAt: "2026-01-01T00:00:12Z" });
  await saving;
  switchWorkspace("workspace");
  expect(runtime.rerender().state.checklists[0].items.map(item => item.checked)).toEqual([true, true]);
  expect(unloadWarning).toHaveBeenLastCalledWith(false);
  runtime.unmount();
});

test("combines rapid edits behind a pending save without absorbing edits from a later session", async () => {
  const first = deferred<Checklist>();
  saveChecklist.mockReturnValueOnce(first.promise).mockImplementation(async submitted => submitted);
  const { runtime } = createUpdates();
  const { updateChecklist } = runtime.render().actions;
  const saving = updateChecklist(original.id, toggleItem("a"), "first");
  for (let index = 0; index < 50; index++) {
    void updateChecklist(original.id, run => ({ ...run, items: [...run.items, { id: String(index), checked: false, label: String(index) }] }), "first");
  }
  void updateChecklist(original.id, toggleItem("b"), "second");
  await settle();
  expect(saveChecklist).toHaveBeenCalledOnce();
  first.resolve(saveChecklist.mock.calls[0][0]);
  await saving;
  expect(saveChecklist.mock.calls.map(call => call[3])).toEqual(["first", "first", "second"]);
  expect(saveChecklist.mock.calls[1][0].items).toHaveLength(52);
  expect(saveChecklist.mock.calls[1][0].items[1].checked).toBe(false);
  expect(saveChecklist.mock.calls[2][0].items[1].checked).toBe(true);
  runtime.unmount();
});
