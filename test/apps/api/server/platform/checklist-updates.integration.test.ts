import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { withActor } from "@moc/backend/database";
import type { Checklist } from "@moc/types/checklists";
import { operations } from "../../../../../apps/api/server/platform/checklists";
import { handleChecklistToggle } from "../../../../../apps/api/server/telegram-mini-app/checklist-toggle-op";

const databaseUrl = process.env.MOC_TEST_DATABASE_URL;
const suite = databaseUrl ? describe : describe.skip;
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null;
const workspaceId = randomUUID();
const userId = randomUUID();
const telegramUserId = `checklist-${userId}`;
const roleId = randomUUID();
const checklistId = randomUUID();
const itemIds = [randomUUID(), randomUUID()];

async function load(): Promise<Checklist> {
  return withActor({ userId, workspaceId, role: "moc_app" }, async db =>
    operations.getById.run({ db, workspaceId, userId }, { id: checklistId }) as Promise<Checklist>);
}

async function save(checklist: Checklist): Promise<Checklist> {
  return withActor({ userId, workspaceId, role: "moc_app" }, async db =>
    operations.save.run({ db, workspaceId, userId }, { checklist, expectedUpdatedAt: checklist.updatedAt }) as Promise<Checklist>);
}

suite("checklist ordered updates and concurrent editors against PostgreSQL", () => {
  beforeAll(async () => {
    if (!pool) return;
    process.env.DATABASE_URL = databaseUrl;
    const email = `checklist-${userId}@example.test`;
    await pool.query('INSERT INTO moc_auth."user" (id,name,email) VALUES ($1,\'Checklist editor\',$2)', [userId, email]);
    await pool.query("INSERT INTO public.users (id,name,surname,email,telegram_chat_id) VALUES ($1,'Checklist','Editor',$2,$3)", [userId, email, telegramUserId]);
    await pool.query("INSERT INTO public.workspaces (id,name,slug) VALUES ($1,$2,$2)", [workspaceId, `checklist-${workspaceId}`]);
    await pool.query("INSERT INTO public.roles (id,name,can_read,can_update) VALUES ($1,$2,true,true)", [roleId, `checklist-editor-${roleId}`]);
    await pool.query("INSERT INTO public.workspace_users (workspace_id,user_id,role_id) VALUES ($1,$2,$3)", [workspaceId, userId, roleId]);
    await pool.query("INSERT INTO public.checklists (id,workspace_id,name,description) VALUES ($1,$2,'Prepare service','')", [checklistId, workspaceId]);
    await pool.query("INSERT INTO public.checklist_items (id,checklist_id,label,sort_order,checked) VALUES ($1,$3,'Batteries',1,false),($2,$3,'Audio',2,false)", [itemIds[0], itemIds[1], checklistId]);
  });

  afterAll(async () => {
    if (!pool) return;
    await pool.query("DELETE FROM public.workspaces WHERE id=$1", [workspaceId]);
    await pool.query('DELETE FROM moc_auth."user" WHERE id=$1', [userId]);
    await pool.query("DELETE FROM public.roles WHERE id=$1", [roleId]);
    await pool.end();
  });

  test("an update-only member can complete and rename existing items without create or delete permission", async () => {
    const current = await load();
    const saved = await save({
      ...current,
      name: "Updated run",
      items: current.items.map((item, index) => index === 0 ? { ...item, checked: true, label: "Charged batteries" } : item),
    });
    expect(saved).toMatchObject({ name: "Updated run", items: [{ label: "Charged batteries", checked: true }, { checked: false }] });
    expect(saved.updatedAt).not.toBe(current.updatedAt);
  });

  test("a stale snapshot cannot revert another editor's completion or name", async () => {
    const first = await load();
    const stale = await load();
    const saved = await save({ ...first, name: "Another editor's name", items: first.items.map(item => ({ ...item, checked: true })) });
    await expect(save({ ...stale, description: "Stale description" })).rejects.toMatchObject({ status: 409, code: "conflict" });
    expect(await load()).toEqual(saved);
  });

  test("a Telegram toggle advances the Console version and attributes activity to the linked member", async () => {
    const stale = await load();
    const response = await handleChecklistToggle(telegramUserId, checklistId, itemIds[0], false);
    expect(response).toMatchObject({ ok: true, viewer: { userId }, detail: { kind: "checklist" } });
    await expect(save({ ...stale, description: "Stale Console draft" })).rejects.toMatchObject({ status: 409, code: "conflict" });
    expect((await load()).items[0].checked).toBe(false);
    const activity = await pool!.query(`SELECT actor_id,actor_kind,actor_name,details FROM public.item_activity
      WHERE item_kind='checklist' AND item_id=$1 AND event_type='item_reopened'`, [checklistId]);
    expect(activity.rows).toMatchObject([{ actor_id: userId, actor_kind: "member", actor_name: "Checklist Editor", details: { child_id: itemIds[0] } }]);
  });

  test.each(["instance", "template"] as const)("a versioned save cannot recreate a deleted %s", async kind => {
    const id = randomUUID();
    const table = kind === "template" ? "checklist_templates" : "checklists";
    await pool!.query(`INSERT INTO public.${table} (id,workspace_id,name,description) VALUES ($1,$2,'Deleted record','')`, [id, workspaceId]);
    const stale = await withActor({ userId, workspaceId, role: "moc_app" }, async db => operations.getById.run({ db, workspaceId, userId }, { id }) as Promise<Checklist>);
    await pool!.query(`DELETE FROM public.${table} WHERE id=$1`, [id]);
    await expect(save({ ...stale, name: "Must not return" })).rejects.toThrow("Checklist not found");
    expect((await pool!.query(`SELECT id FROM public.${table} WHERE id=$1`, [id])).rows).toEqual([]);
  });

  test("creation receipts replay canonical templates and runs, including after their source was removed", async () => {
    await pool!.query("UPDATE public.roles SET can_create=true,can_delete=true WHERE id=$1", [roleId]);
    const id = randomUUID();
    const template: Checklist = { ...await load(), id, kind: "template", name: "Source template", items: [{ id: randomUUID(), label: "Template item", checked: false }], sections: [] };
    const invoke = (operation: string, input: unknown) => withActor({ userId, workspaceId, role: "moc_app" }, async db => operations[operation].run({ db, workspaceId, userId }, input));
    const created = await invoke("create", { checklist: template }) as Checklist;
    const updated = await save({ ...created, name: "Canonical renamed template" });
    const replay = await invoke("create", { checklist: { ...template, name: "Retry must not overwrite" } }) as Checklist;
    expect(replay.name).toBe("Canonical renamed template");
    const runId = randomUUID();
    const input = { templateId: id, overrides: { id: runId, name: "One run", description: "" } };
    const [first, concurrentReplay] = await Promise.all([invoke("createFromTemplate", input), invoke("createFromTemplate", input)]);
    expect(first).toBe(runId);
    expect(concurrentReplay).toBe(runId);
    const run = await invoke("getById", { id: runId }) as Checklist;
    expect(run).toMatchObject({ id: runId, kind: "instance", name: "One run", items: [{ label: "Template item", checked: false }] });
    expect(run.items[0].id).not.toBe(template.items[0].id);
    await expect(invoke("delete", { id, kind: "template", expectedUpdatedAt: created.updatedAt })).rejects.toMatchObject({ status: 409, code: "stale_delete" });
    await invoke("delete", { id, kind: "template", expectedUpdatedAt: updated.updatedAt });
    expect(await invoke("createFromTemplate", input)).toBe(runId);
    await expect(invoke("create", { checklist: template })).rejects.toMatchObject({ status: 409, code: "creation_removed" });
    await invoke("delete", { id: runId, kind: "instance", expectedUpdatedAt: run.updatedAt });
    await expect(invoke("createFromTemplate", input)).rejects.toMatchObject({ status: 409, code: "creation_removed" });
    expect((await pool!.query("SELECT id FROM public.checklists WHERE id=$1", [runId])).rows).toEqual([]);
  });
});
