import type { Checklist } from "@moc/types/checklists";
import type { PlatformContext } from "./context.js";

function sameIds(current: readonly string[], next: readonly string[]): boolean {
  const incoming = new Set(next);
  return current.length === next.length && incoming.size === next.length && current.every(id => incoming.has(id));
}

/** Existing rows use UPDATE so completion and rename actions need only update permission. */
export async function updateExistingChecklistStructure(db: PlatformContext["db"], current: Checklist | undefined, next: Checklist): Promise<boolean> {
  if (!current) return false;
  const currentItems = [...current.items, ...current.sections.flatMap(section => section.items)];
  const nextItems = [...next.items, ...next.sections.flatMap(section => section.items)];
  if (!sameIds(current.sections.map(section => section.id), next.sections.map(section => section.id))
    || !sameIds(currentItems.map(item => item.id), nextItems.map(item => item.id))) return false;

  const template = next.kind === "template";
  const sectionsTable = template ? "template_sections" : "checklist_sections";
  const itemsTable = template ? "template_items" : "checklist_items";
  const parentField = template ? "checklist_template_id" : "checklist_id";
  const sectionField = template ? "template_section_id" : "section_id";
  const sections = next.sections.map((section, index) => ({ id: section.id, name: section.name, sort_order: index + 1 }));
  const items = [
    ...next.items.map((item, index) => ({ ...item, section_id: null, sort_order: index + 1 })),
    ...next.sections.flatMap(section => section.items.map((item, index) => ({ ...item, section_id: section.id, sort_order: index + 1 }))),
  ];

  await db.query(`UPDATE ${sectionsTable} section SET name=incoming.name,sort_order=incoming.sort_order
    FROM jsonb_to_recordset($2::jsonb) AS incoming(id uuid,name text,sort_order integer)
    WHERE section.${parentField}=$1 AND section.id=incoming.id
      AND (section.name,section.sort_order) IS DISTINCT FROM (incoming.name,incoming.sort_order)`,
  [next.id, JSON.stringify(sections)]);
  await db.query(`UPDATE ${itemsTable} item SET label=incoming.label,${sectionField}=incoming.section_id,sort_order=incoming.sort_order${template ? "" : ",checked=incoming.checked"}
    FROM jsonb_to_recordset($2::jsonb) AS incoming(id uuid,label text,section_id uuid,sort_order integer,checked boolean)
    WHERE item.${parentField}=$1 AND item.id=incoming.id
      AND (item.label,item.${sectionField},item.sort_order${template ? "" : ",item.checked"})
        IS DISTINCT FROM (incoming.label,incoming.section_id,incoming.sort_order${template ? "" : ",incoming.checked"})`,
  [next.id, JSON.stringify(items)]);
  return true;
}
