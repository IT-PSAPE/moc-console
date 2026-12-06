import { Pool } from 'pg';
import { targetState } from './supabase-snapshot-target-state.mjs';
import { validateSnapshotTarget } from './supabase-snapshot-db-contract.mjs';
import { verifySourceFingerprints } from './supabase-snapshot-db-parity.mjs';
import { createPlan, readPlan, safeReport, writePrivateJson } from './supabase-snapshot-import-plan.mjs';
import { applyPlan } from './supabase-snapshot-import-transfer.mjs';
import { readAndValidateSnapshot } from './supabase-snapshot-validation.mjs';

function databaseUrl() {
  const explicitTarget = process.env.MOC_IMPORT_TARGET_DATABASE_URL;
  const value = explicitTarget ?? process.env.NEON_DATABASE_URL;
  if (!value) throw new Error('MOC_IMPORT_TARGET_DATABASE_URL is required');
  try {
    const parsed = new URL(value);
    if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) throw new Error();
    if (parsed.hostname.includes('jypshhgfuvwmtbbcxmhs')
      || decodeURIComponent(parsed.username).includes('jypshhgfuvwmtbbcxmhs')
      || decodeURIComponent(parsed.pathname).includes('jypshhgfuvwmtbbcxmhs')
      || parsed.searchParams.get('host')?.includes('jypshhgfuvwmtbbcxmhs')) {
      throw new Error('The live legacy project is a source only, never an import target');
    }
    if (explicitTarget && !['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)
      && parsed.searchParams.get('sslmode') !== 'verify-full') {
      throw new Error('A remote import target must use TLS with hostname verification');
    }
  } catch (error) {
    if (error instanceof Error && error.message) {
      if (error.message.startsWith('The live') || error.message.startsWith('A remote')) throw error;
    }
    throw new Error('Import target must be a PostgreSQL URL');
  }
  return { value, prepared: Boolean(explicitTarget) };
}

function optionsFromArgs(args) {
  const options = {};
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--apply') options.apply = true;
    else if (args[index] === '--confirm-replace-target') options.confirmReplace = true;
    else if (args[index] === '--snapshot') options.snapshotPath = args[++index];
    else if (args[index] === '--plan') options.planPath = args[++index];
    else throw new Error(`Unknown argument: ${args[index]}`);
  }
  if (!options.snapshotPath || !options.planPath) throw new Error('Usage: node neon/database/import-supabase-snapshot.mjs --snapshot <source-snapshot.json> --plan <target-plan.json> [--apply --confirm-replace-target]');
  if (Boolean(options.apply) !== Boolean(options.confirmReplace)) throw new Error('Applying requires both --apply and --confirm-replace-target');
  return options;
}

async function run() {
  const options = optionsFromArgs(process.argv.slice(2));
  const source = await readAndValidateSnapshot(options.snapshotPath);
  const target = databaseUrl();
  const pool = new Pool({ connectionString: target.value, max: 1, connectionTimeoutMillis: 5_000 });
  let client;
  try {
    client = await pool.connect();
    await client.query("SET TIME ZONE 'UTC'");
    if (target.prepared) {
      const gate = await client.query(
        "SELECT to_regclass('moc_import_stage.snapshot_receipt') IS NOT NULL AS prepared, to_regclass('moc_migrations.applied') IS NOT NULL AS finalized",
      );
      if (!gate.rows[0].prepared || gate.rows[0].finalized) {
        throw new Error('Select a disposable Supabase target prepared for legacy import and not finalized');
      }
    }
    if (options.apply) {
      const plan = await readPlan(options.planPath);
      if (plan.snapshotSha256 !== source.digest) throw new Error('Snapshot hash does not match the reviewed plan');
      await validateSnapshotTarget(client, source.snapshot, source.validation);
      await applyPlan(client, source.snapshot, source.validation, source.digest, plan, target.prepared);
      process.stdout.write(`Import committed for ${Object.keys(source.validation.rowCounts).length} source tables and ${source.snapshot.authUsers.length} auth users.\n`);
      return;
    }
    await validateSnapshotTarget(client, source.snapshot, source.validation);
    await verifySourceFingerprints(client, source.validation);
    const state = await targetState(client);
    const plan = createPlan(source.snapshot, source.validation, source.digest, state);
    await writePrivateJson(options.planPath, plan);
    const report = safeReport(plan);
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } finally {
    client?.release();
    await pool.end();
  }
}

run().catch((error) => {
  const code = error && typeof error === 'object' && 'code' in error && typeof error.code === 'string' ? ` (${error.code})` : '';
  const message = error instanceof Error ? error.message.replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, '[database URL redacted]') : 'unknown failure';
  process.stderr.write(`Snapshot import failed${code}: ${message}\n`);
  process.exitCode = 1;
});
