import { readFileSync } from 'node:fs';

const legacy = new URL('../neon/database/', import.meta.url);
const platform = new URL('./platform-migrations/', import.meta.url);
const read = (directory, file) => readFileSync(new URL(file, directory), 'utf8');

function replaceRequired(source, original, replacement) {
  if (!source.includes(original) || source.indexOf(original) !== source.lastIndexOf(original)) {
    throw new Error('Upstream PostgreSQL contract changed; review its Supabase adaptation');
  }
  return source.replace(original, replacement);
}

const roleDefinition = 'CREATE ROLE moc_worker NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT BYPASSRLS;';
const workerAssertion = `  IF NOT (SELECT rolbypassrls FROM pg_roles WHERE rolname = 'moc_worker') THEN
    RAISE EXCEPTION 'moc_worker must retain its explicit internal-worker RLS bypass';
  END IF;`;

function expandLegacy(file) {
  let sql = read(legacy, file);
  if (file === '01-runtime-roles.sql') {
    sql = replaceRequired(sql, roleDefinition, roleDefinition.replace(' BYPASSRLS;', ' NOBYPASSRLS;'));
  } else if (file === '20-domain-final.sql') {
    sql = replaceRequired(sql, 'CREATE EXTENSION IF NOT EXISTS pgcrypto;',
      'CREATE SCHEMA IF NOT EXISTS extensions; CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;');
  } else if (file === 'verify-final-state.sql') {
    sql = replaceRequired(sql, workerAssertion, '  -- Supabase worker policies are asserted by verify-security.sql.');
  } else if (file === 'current-contract.sql') {
    sql = replaceRequired(sql, '\\ir booking-fulfillment.sql\n\\ir equipment-kits.sql\n', '');
    sql = replaceRequired(sql, '\\ir checklist-members.sql\n', '');
    sql = replaceRequired(sql, '\\ir team-provider-creations.sql\n', '');
  }
  return sql.replace(/^\\ir ([a-z0-9-]+\.sql)$/gm, (_, included) => expandLegacy(included));
}

const baseline = [
  '00-auth-schema.sql', '01-runtime-roles.sql', '20-domain-final.sql',
  'workspace-invitations.sql', 'user-preferences.sql', 'overview.sql',
  'scheduled-direct-messages.sql', 'storage.sql', 'daily-quote-images.sql',
  'broadcast-revisions.sql', '90-runtime-grants.sql', 'console-push.sql',
  'verify-console-push.sql', 'verify-final-state.sql',
];

const verifiers = ['verify-console-push.sql', 'verify-item-discussion.sql', 'verify-final-state.sql'];
const verify = [...verifiers.map(expandLegacy), read(platform, 'verify-security.sql')];
const foundation = [
  read(platform, '202612060001.sql'),
  ...baseline.map((file) => {
    const sql = expandLegacy(file);
    if (file !== '20-domain-final.sql') return sql;
    // Do not let a pg_dump session-level setting hide later policy failures.
    return `${sql}\nRESET row_security; RESET check_function_bodies; RESET client_min_messages;`;
  }),
];
const currentContract = [
  expandLegacy('current-contract.sql'),
  read(platform, '202612060001-security.sql'),
];
const upgrades = ['202612060002.sql', '202612080001.sql', '202612120001.sql', '202612150001.sql'].map((file) =>
  read(platform, file)
    .replace(/^\\ir \.\.\/\.\.\/neon\/database\/([a-z0-9-]+\.sql)$/gm, (_, included) => expandLegacy(included))
);
const upgradedContract = [...upgrades, ...verify];
const phases = new Map([
  ['--apply', [...foundation, ...currentContract, ...upgradedContract]],
  ['--upgrade', upgradedContract],
  ['--verify', verify],
  ['--prepare-legacy', [...foundation, read(platform, 'prepare-legacy.sql')]],
  ['--finalize-legacy', [read(platform, 'require-import.sql'), ...currentContract, ...upgradedContract]],
]);
const mode = process.argv[2] ?? '--apply';
const selected = phases.get(mode);
if (!selected) throw new Error('Expected --apply, --upgrade, --verify, --prepare-legacy, or --finalize-legacy');
process.stdout.write(`${selected.join('\n\n')}\n`);
