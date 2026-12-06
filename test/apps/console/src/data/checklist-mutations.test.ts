import { afterEach, expect, test, vi } from "vitest";
import { MocApiError } from "@moc/sdk";
import type { Checklist } from "@moc/types/checklists";
import { EntityCreationRecoveryError } from "../../../../../apps/console/src/data/reconcile-entity-creation";

const save = vi.fn();
const getById = vi.fn();
const createFromTemplate = vi.fn();
const create = vi.fn();
vi.mock("../../../../../apps/console/src/lib/moc-client", () => ({ moc: { checklists: { save, getById, createFromTemplate, create } } }));
vi.mock("../../../../../apps/console/src/data/current-workspace", () => ({ getCurrentWorkspaceId: async () => "current-workspace" }));
const { saveChecklist, createChecklistInstance, createChecklist } = await import("../../../../../apps/console/src/data/mutate-checklists");

const submitted: Checklist = {
  id: "checklist", kind: "instance", name: "Open service", description: "",
  items: [{ id: "item", label: "Audio", checked: true }], sections: [],
  createdAt: "created", updatedAt: "version-before-save",
};

afterEach(() => { save.mockReset(); getById.mockReset(); createFromTemplate.mockReset(); create.mockReset(); });

test("a committed save with a lost response reconciles the desired completion in the captured workspace", async () => {
  const saved = { ...submitted, updatedAt: "saved-version" };
  save.mockRejectedValueOnce(new TypeError("Response connection lost"));
  getById.mockResolvedValueOnce(saved);
  await expect(saveChecklist(submitted, "captured-workspace", submitted.updatedAt)).resolves.toEqual(saved);
  expect(save).toHaveBeenCalledOnce();
  expect(getById).toHaveBeenCalledWith(submitted.id, "captured-workspace");
});

test("retrying a version conflict can confirm an earlier applied snapshot without toggling it back", async () => {
  const saved = { ...submitted, updatedAt: "saved-version" };
  save.mockRejectedValueOnce(new MocApiError("This checklist changed elsewhere", { status: 409, code: "conflict" }));
  getById.mockResolvedValueOnce(saved);
  await expect(saveChecklist(submitted, "workspace", submitted.updatedAt)).resolves.toEqual(saved);
  expect(save.mock.calls[0][0].items[0].checked).toBe(true);
});

test("a genuine remote conflict keeps the server version intact and rejects the stale save", async () => {
  const error = new MocApiError("This checklist changed elsewhere", { status: 409, code: "conflict" });
  save.mockRejectedValueOnce(error);
  getById.mockResolvedValueOnce({ ...submitted, name: "A newer remote edit", updatedAt: "remote-version" });
  await expect(saveChecklist(submitted, "workspace", submitted.updatedAt)).rejects.toBe(error);
  expect(save).toHaveBeenCalledOnce();
});

test("an unavailable template-run readback retries the same creation identity", async () => {
  const template: Checklist = { ...submitted, kind: "template" };
  const options = { id: "stable-attempt", name: "One run", description: "", requestId: "origin-request" };
  const initialReadError = new Error("Readback unavailable");
  createFromTemplate.mockResolvedValue("stable-attempt");
  getById.mockRejectedValueOnce(initialReadError).mockRejectedValueOnce(new Error("Readback still unavailable")).mockResolvedValueOnce({ ...submitted, id: "stable-attempt", name: "One run", requestId: options.requestId });
  const firstAttempt = createChecklistInstance(template, options);
  await expect(firstAttempt).rejects.toBeInstanceOf(EntityCreationRecoveryError);
  const failure = await firstAttempt.catch(caught => caught);
  if (!(failure instanceof EntityCreationRecoveryError)) throw new Error("Expected a blocking checklist recovery failure.");
  expect(failure.message).toContain("Retry this same form to check whether it was saved");
  expect(failure.feedback).toEqual({ blocking: true });
  expect(failure.cause).toBe(initialReadError);
  await expect(createChecklistInstance(template, options)).resolves.toMatchObject({ id: "stable-attempt", name: "One run", requestId: options.requestId });
  expect(createFromTemplate.mock.calls).toEqual([[template.id, options, "current-workspace"], [template.id, options, "current-workspace"]]);
});

test("a committed create with an unavailable response returns canonical state from the same workspace", async () => {
  create.mockRejectedValueOnce(new MocApiError("Response unavailable", { status: 503, code: "unavailable" }));
  getById.mockResolvedValueOnce({ ...submitted, name: "Canonical created name" });
  await expect(createChecklist(submitted)).resolves.toMatchObject({ name: "Canonical created name" });
  expect(getById).toHaveBeenCalledWith(submitted.id, "current-workspace");
  expect(create).toHaveBeenCalledOnce();
});

test("a permission-denied create cannot reconcile from a stale read", async () => {
  const error = new MocApiError("Cannot create", { status: 403, code: "forbidden" });
  create.mockRejectedValueOnce(error);
  await expect(createChecklist(submitted)).rejects.toBe(error);
  expect(getById).not.toHaveBeenCalled();
});

test("a removed checklist creation stays blocked and cannot reconcile from a stale read", async () => {
  const error = new MocApiError("Cannot create", { status: 409, code: "creation_removed" });
  create.mockRejectedValueOnce(error);
  const result = createChecklist(submitted);
  await expect(result).rejects.toBeInstanceOf(EntityCreationRecoveryError);
  const failure = await result.catch(caught => caught);
  if (!(failure instanceof EntityCreationRecoveryError)) throw new Error("Expected a blocking create-recovery failure.");
  expect(failure.message).toBe("Cannot create");
  expect(failure.feedback).toEqual({ blocking: true });
  expect(failure.cause).toBe(error);
  expect(getById).not.toHaveBeenCalled();
});
