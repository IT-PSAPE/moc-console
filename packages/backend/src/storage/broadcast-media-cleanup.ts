import { randomUUID } from "node:crypto"
import { withActor } from "../database.js"
import { S3UploadObjectStore } from "./s3.js"

type Cleanup = { bucket: string; object_path: string; workspace_id: string; owner_user_id: string; purpose: string; attempt: number; lease_token: string }

type CleanupClaim = { kind: "ready"; job: Cleanup } | { kind: "skipped" }

async function claimCleanup(): Promise<CleanupClaim | null> {
  return withActor({ userId: null, workspaceId: null, role: "moc_worker" }, async (db) => {
    const candidates = await db.query<Cleanup>(
      `SELECT * FROM moc_private.broadcast_media_cleanup
       WHERE next_attempt_at<=now() AND (lease_until IS NULL OR lease_until<now())
       ORDER BY next_attempt_at,created_at LIMIT 1`,
    )
    const candidate = candidates.rows[0]
    if (!candidate) return null
    const objects = await db.query<{ workspace_id: string; owner_user_id: string; purpose: string }>(
      `SELECT workspace_id,owner_user_id,purpose FROM moc_private.storage_objects
       WHERE bucket=$1 AND object_path=$2 FOR UPDATE`, [candidate.bucket, candidate.object_path],
    )
    // Attachment/removal also locks the object first; keep that order before taking the queue lease.
    const result = await db.query<Cleanup>(
      `UPDATE moc_private.broadcast_media_cleanup SET attempt=attempt+1,lease_token=$3,lease_until=now()+interval '2 minutes'
       WHERE bucket=$1 AND object_path=$2 AND next_attempt_at<=now() AND (lease_until IS NULL OR lease_until<now())
       RETURNING *`, [candidate.bucket, candidate.object_path, randomUUID()],
    )
    const job = result.rows[0]
    if (!job) return { kind: "skipped" }
    const object = objects.rows[0]
    if (object && (object.workspace_id !== job.workspace_id || object.owner_user_id !== job.owner_user_id || object.purpose !== job.purpose)) {
      await db.query(`DELETE FROM moc_private.broadcast_media_cleanup WHERE bucket=$1 AND object_path=$2`, [job.bucket, job.object_path])
      return { kind: "skipped" }
    }
    const references = await db.query(
      `SELECT 1 FROM public.broadcast_items
       WHERE (storage_bucket=$1 AND storage_path=$2) OR ($1='broadcast-media' AND captions_path=$2) LIMIT 1`,
      [job.bucket, job.object_path],
    )
    if (references.rows.length) {
      await db.query("DELETE FROM moc_private.broadcast_media_cleanup WHERE bucket=$1 AND object_path=$2", [job.bucket, job.object_path])
      return { kind: "skipped" }
    }
    await db.query("DELETE FROM moc_private.storage_objects WHERE bucket=$1 AND object_path=$2", [job.bucket, job.object_path])
    return { kind: "ready", job }
  })
}

export async function processBroadcastMediaCleanup(limit = 100): Promise<{ removed: number; deferred: number }> {
  let removed = 0
  let deferred = 0
  for (let index = 0; index < Math.max(1, Math.min(limit, 100)); index += 1) {
    const claim = await claimCleanup()
    if (!claim) break
    if (claim.kind === "skipped") continue
    const { job } = claim
    try {
      await new S3UploadObjectStore().deleteObject(job.bucket, job.object_path)
      await withActor({ userId: null, workspaceId: null, role: "moc_worker" }, async (db) => {
        await db.query("DELETE FROM moc_private.broadcast_media_cleanup WHERE bucket=$1 AND object_path=$2 AND lease_token=$3", [job.bucket, job.object_path, job.lease_token])
      })
      removed += 1
    } catch {
      await withActor({ userId: null, workspaceId: null, role: "moc_worker" }, async (db) => {
        await db.query(
          `UPDATE moc_private.broadcast_media_cleanup SET lease_token=NULL,lease_until=NULL,last_error='object_cleanup_failed',
             next_attempt_at=now()+make_interval(secs=>least(3600,15*power(2,least(attempt,8))::int))
           WHERE bucket=$1 AND object_path=$2 AND lease_token=$3`, [job.bucket, job.object_path, job.lease_token],
        )
      })
      deferred += 1
    }
  }
  return { removed, deferred }
}
