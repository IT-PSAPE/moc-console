import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import type { Checklist } from "@moc/types/checklists";
import { deferred } from "../../../../helpers/async";

const createTemplate = vi.fn<(run: Checklist, id: string) => Promise<Checklist>>();
const publish = vi.fn((_scope: unknown, _resource: string, saved: Checklist) => saved);
const noAction = async () => undefined;
vi.mock("../../../../../apps/console/src/data/mutate-checklists", () => ({ createChecklistTemplateFromRun: createTemplate }));
vi.mock("../../../../../apps/console/src/data/fetch-checklists", () => ({ fetchChecklists: noAction }));
vi.mock("../../../../../apps/console/src/lib/workspace-context", () => ({ useWorkspace: () => ({ currentWorkspaceId: "workspace" }) }));
vi.mock("../../../../../apps/console/src/hooks/use-workspace-resource", () => ({ useWorkspaceResource: () => ({ data: [], error: null, isLoading: false, isInitialLoading: false, load: noAction, updateData: publish }) }));
vi.mock("../../../../../apps/console/src/features/checklists/use-checklist-updates", () => ({ useChecklistUpdates: () => ({ state: { checklists: [], errors: {} }, actions: {} }) }));
vi.mock("../../../../../apps/console/src/data/workspace-entity-cache", () => ({ publishWorkspaceEntity: publish, removeWorkspaceEntity: vi.fn() }));
const { ChecklistsProvider, useChecklists } = await import("../../../../../apps/console/src/features/checklists/checklists-provider");
const run: Checklist = { id: "run", kind: "instance", name: "Service", description: "First snapshot", items: [{ id: "item", label: "Check audio", checked: true }], sections: [], createdAt: "created", updatedAt: "updated" };

function actions() {
  let result: ReturnType<typeof useChecklists>["actions"] | null = null;
  function Probe() { result = useChecklists().actions; return null; }
  renderToStaticMarkup(createElement(ChecklistsProvider, { children: createElement(Probe) }));
  if (!result) throw new Error("Provider did not render");
  return result as ReturnType<typeof useChecklists>["actions"];
}

test("Save as template shares a pending request and reuses its first snapshot and identity after an ambiguous failure", async () => {
  const pending = deferred<void>();
  createTemplate.mockImplementationOnce(async () => { await pending.promise; throw new Error("Response and readback unavailable"); }).mockResolvedValueOnce({ ...run, kind: "template", id: "canonical-template" });
  const current = actions();
  const first = current.createChecklistTemplateFromRun(run);
  const duplicate = current.createChecklistTemplateFromRun(run);
  expect(duplicate).toBe(first);
  expect(createTemplate).toHaveBeenCalledOnce();
  const attemptId = createTemplate.mock.calls[0][1];
  pending.resolve();
  await expect(first).rejects.toThrow("Response and readback unavailable");
  await current.createChecklistTemplateFromRun({ ...run, description: "Newer source content" });
  expect(createTemplate.mock.calls[1]).toEqual([run, attemptId]);
  expect(publish).toHaveBeenCalledOnce();
  createTemplate.mockResolvedValueOnce({ ...run, kind: "template", id: "new-template" });
  await current.createChecklistTemplateFromRun(run);
  expect(createTemplate.mock.calls[2][1]).not.toBe(attemptId);
});
