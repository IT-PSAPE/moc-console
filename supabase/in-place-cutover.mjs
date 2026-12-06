import { execFileSync } from 'node:child_process';
import { tables } from '../neon/database/domain-import-tables.mjs';

const phase = (arg) => execFileSync(process.execPath, [new URL('./platform-schema.mjs', import.meta.url).pathname, arg],
  { encoding: 'utf8', maxBuffer: 2 ** 22 }).replace(/^SET (?:statement_timeout|lock_timeout|idle_in_transaction_session_timeout) = 0;$/gm, '');
const scope = `ARRAY[${tables.map(({sourceSchema,name})=>`'${sourceSchema}.${name}'`).join(',')}]::text[]`;
const option = process.argv[2] ?? '--rehearse';
if (option !== '--rehearse' || process.argv.length > 3) throw Error('This in-place generator currently supports --rehearse only');

const preflight = `
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='45s';
SET LOCAL timezone='UTC';
SELECT pg_catalog.pg_advisory_xact_lock(443780912,1);
DO $source$
DECLARE actual text[];
BEGIN
  SELECT array_agg(n.nspname||'.'||c.relname ORDER BY n.nspname||'.'||c.relname) INTO actual
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname IN ('public','private') AND c.relkind IN ('r','p','f')
    AND n.nspname||'.'||c.relname NOT IN ('public.schema_migrations','public.broadcast_revision_counters','public.broadcast_revisions');
  IF actual IS DISTINCT FROM ARRAY(SELECT unnest(${scope}) ORDER BY 1)
    OR EXISTS (SELECT 1 FROM pg_namespace WHERE nspname IN ('moc_legacy_public','moc_legacy_private','moc_auth','moc_private','moc_import_stage','moc_migrations'))
    OR EXISTS (SELECT 1 FROM pg_extension e JOIN pg_namespace n ON e.extnamespace=n.oid WHERE n.nspname IN ('public','private'))
    THEN RAISE EXCEPTION 'Database does not match the reviewed legacy MoC layout'; END IF;
  EXECUTE 'LOCK TABLE '||(SELECT string_agg(format('%I.%I',split_part(n,'.',1),split_part(n,'.',2)),', ' ORDER BY n) FROM unnest(${scope}) n)||' IN ACCESS EXCLUSIVE MODE';
  LOCK TABLE auth.users IN SHARE MODE;
  IF EXISTS (
    SELECT 1 FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid
    WHERE t.tgrelid='auth.users'::regclass AND NOT t.tgisinternal
      AND p.pronamespace='public'::regnamespace
      AND p.proname NOT IN ('handle_auth_user_created','handle_auth_user_updated')
  ) THEN RAISE EXCEPTION 'Unreviewed application trigger on auth.users'; END IF;
  IF EXISTS (
    SELECT FROM public.users p LEFT JOIN auth.users u USING(id)
    WHERE u.id IS NULL OR lower(p.email) IS DISTINCT FROM lower(u.email)
      OR u.email_confirmed_at IS NULL OR u.banned_until IS NOT NULL OR u.deleted_at IS NOT NULL
      OR u.encrypted_password IS NULL OR u.encrypted_password !~ '^[$]2[aby][$][0-9]{2}[$][./A-Za-z0-9]{53}$'
  ) THEN RAISE EXCEPTION 'Unsupported legacy identity'; END IF;
END;
$source$;
ALTER SCHEMA public RENAME TO moc_legacy_public;
ALTER SCHEMA private RENAME TO moc_legacy_private;
CREATE SCHEMA public;
-- Existing Supabase Auth hooks remain linked by OID. Keep them out of new app tables.
DO $legacy_auth$
DECLARE f record; definition text;
BEGIN
  FOR f IN
    SELECT DISTINCT p.oid FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid
    WHERE t.tgrelid='auth.users'::regclass AND NOT t.tgisinternal
      AND p.pronamespace='moc_legacy_public'::regnamespace
  LOOP
    definition:=pg_get_functiondef(f.oid);
    definition:=replace(definition,'public.users','moc_legacy_public.users');
    definition:=replace(definition,'public.workspaces','moc_legacy_public.workspaces');
    definition:=replace(definition,'public.workspace_join_requests','moc_legacy_public.workspace_join_requests');
    IF replace(definition,'moc_legacy_public.','') LIKE '%public.%' THEN
      RAISE EXCEPTION 'Unreviewed reference in the legacy Supabase Auth trigger';
    END IF;
    EXECUTE replace(definition,'SET search_path TO ''public''','SET search_path TO ''moc_legacy_public''');
  END LOOP;
END;
$legacy_auth$;
REVOKE ALL ON SCHEMA moc_legacy_public,moc_legacy_private FROM PUBLIC,anon,authenticated,service_role,authenticator;
`;

const transfer = `
SET LOCAL search_path=pg_catalog,extensions;
CREATE TEMPORARY TABLE moc_restore_fk ON COMMIT DROP AS
  SELECT n.nspname,c.relname,k.conname,pg_get_constraintdef(k.oid) definition
  FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE k.contype='f' AND n.nspname IN ('public','moc_private');
DO $transfer$
DECLARE item text; tab text; ns text; old_name text; new_name text;
        col record; fk record; names text; expr text; verified boolean;
BEGIN
  FOR fk IN SELECT * FROM pg_temp.moc_restore_fk LOOP
    EXECUTE format('ALTER TABLE %I.%I DROP CONSTRAINT %I',fk.nspname,fk.relname,fk.conname);
  END LOOP;
  FOR item IN SELECT unnest(${scope}) LOOP
    tab:=split_part(item,'.',2);
    ns:=CASE WHEN split_part(item,'.',1)='public' THEN 'public' ELSE 'moc_private' END;
    old_name:=format('%I.%I',CASE WHEN ns='public' THEN 'moc_legacy_public' ELSE 'moc_legacy_private' END,tab);
    new_name:=format('%I.%I',ns,tab);
    EXECUTE 'ALTER TABLE '||new_name||' DISABLE TRIGGER USER';
    EXECUTE 'TRUNCATE TABLE '||new_name;
    SELECT string_agg(format('%I',attname),', ' ORDER BY attnum) INTO names
    FROM pg_attribute WHERE attrelid=old_name::regclass AND attnum>0 AND NOT attisdropped;
    IF names IS NULL OR EXISTS (
      SELECT 1 FROM pg_attribute a LEFT JOIN pg_attribute b
        ON b.attrelid=new_name::regclass AND b.attname=a.attname AND NOT b.attisdropped
        WHERE a.attrelid=old_name::regclass AND a.attnum>0 AND NOT a.attisdropped
          AND b.attname IS NULL
    ) THEN RAISE EXCEPTION 'Unmapped source columns: %',item; END IF;
    EXECUTE format('INSERT INTO %s (%s) OVERRIDING SYSTEM VALUE SELECT %s FROM %s AS r CROSS JOIN LATERAL jsonb_populate_record(NULL::%s,to_jsonb(r)) AS converted',
      new_name,names,(SELECT string_agg(format('converted.%I',attname),', ' ORDER BY attnum)
        FROM pg_attribute WHERE attrelid=old_name::regclass AND attnum>0 AND NOT attisdropped),old_name,new_name);
    SELECT string_agg(CASE WHEN tab='scheduled_message_occurrences' AND attname='send_on' AND atttypid='date'::regtype
      THEN 'send_on::date AS send_on' ELSE format('%I',attname) END,', ' ORDER BY attnum) INTO expr
      FROM pg_attribute WHERE attrelid=old_name::regclass AND attnum>0 AND NOT attisdropped;
    EXECUTE format('WITH s AS (SELECT to_jsonb(x) r FROM (SELECT %s FROM %s) x), t AS (SELECT to_jsonb(x) r FROM (SELECT %s FROM %s) x) SELECT NOT EXISTS((SELECT r FROM s EXCEPT ALL SELECT r FROM t) UNION ALL (SELECT r FROM t EXCEPT ALL SELECT r FROM s))',names,old_name,expr,new_name) INTO verified;
    IF NOT verified THEN RAISE EXCEPTION 'Row parity failed: %',item; END IF;
    EXECUTE 'ALTER TABLE '||new_name||' ENABLE TRIGGER USER';
  END LOOP;
  INSERT INTO moc_auth."user" (id,name,email,email_verified,surname,workspace_slug,created_at,updated_at)
    SELECT u.id,trim(concat(p.name,' ',p.surname)),u.email,true,p.surname,
      (SELECT min(w.slug) FROM public.workspace_users m JOIN public.workspaces w ON w.id=m.workspace_id WHERE m.user_id=u.id HAVING count(DISTINCT m.workspace_id)=1),
      u.created_at,u.updated_at FROM auth.users u JOIN public.users p USING(id);
  INSERT INTO moc_auth.account (id,account_id,provider_id,user_id,password,created_at,updated_at)
    SELECT u.id,u.id::text,'credential',u.id,u.encrypted_password,u.created_at,u.updated_at
    FROM auth.users u JOIN public.users p USING(id);
  IF (SELECT count(*) FROM moc_auth.account)<>(SELECT count(*) FROM moc_legacy_public.users)
     OR EXISTS (SELECT FROM moc_auth.account a JOIN auth.users u ON u.id=a.user_id WHERE a.password IS DISTINCT FROM u.encrypted_password)
     THEN RAISE EXCEPTION 'Identity parity failed'; END IF;
  FOR fk IN SELECT * FROM pg_temp.moc_restore_fk LOOP
    EXECUTE format('ALTER TABLE %I.%I ADD CONSTRAINT %I %s',fk.nspname,fk.relname,fk.conname,fk.definition);
    EXECUTE format('ALTER TABLE %I.%I VALIDATE CONSTRAINT %I',fk.nspname,fk.relname,fk.conname);
  END LOOP;
  FOR col IN SELECT table_schema,table_name,column_name,
      pg_get_serial_sequence(format('%I.%I',table_schema,table_name),column_name) seq
      FROM information_schema.columns WHERE table_schema IN ('public','moc_private')
      AND (is_identity='YES' OR column_default LIKE 'nextval(%')
  LOOP
    IF col.seq IS NOT NULL THEN
      EXECUTE format('SELECT setval(%L::regclass,coalesce(max(%I),1),count(%I)>0) FROM %I.%I',col.seq,col.column_name,col.column_name,col.table_schema,col.table_name);
    END IF;
  END LOOP;
END;
$transfer$;
INSERT INTO moc_import_stage.snapshot_receipt(singleton,digest) VALUES(true,encode(sha256('moc-verified-in-place'::bytea),'hex'));
`;

process.stdout.write([preflight,phase('--prepare-legacy'),transfer,phase('--finalize-legacy'),
  "SELECT 'moc_cutover_validated' AS result;",'ROLLBACK;'].join('\n'));
