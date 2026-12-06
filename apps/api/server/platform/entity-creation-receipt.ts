import type { PlatformContext } from './context.js'

type EntityCreation = { kind: 'equipment' | 'equipment-kit' | 'checklist-template' | 'checklist-run' | 'broadcast' | 'daily-quote'; id: string }

export async function withEntityCreationReceipt<T>(context: PlatformContext, { kind, id }: EntityCreation, create: () => Promise<T>, read: () => Promise<T | null | undefined>): Promise<T> {
  const { db, workspaceId, userId } = context
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [`entity-create:${workspaceId}:${kind}:${id}`])
  const receipt = await db.query<{ entity_id: string }>(
    'SELECT entity_id FROM moc_private.entity_creation_receipts WHERE workspace_id=$1 AND kind=$2 AND entity_id=$3',
    [workspaceId, kind, id],
  )
  if (receipt.rows[0]) {
    const existing = await read()
    if (!existing) throw Object.assign(new Error('This record was already created and has since been removed. Start a new form to create it again.'), { status: 409, code: 'creation_removed' })
    return existing
  }
  await db.query('INSERT INTO moc_private.entity_creation_receipts (workspace_id,kind,entity_id,actor_id) VALUES ($1,$2,$3,$4)', [workspaceId, kind, id, userId])
  return create()
}
