#!/usr/bin/env node
/**
 * db-local.mjs — run EduTrack migrations against a plain local PostgreSQL.
 *
 * Usage:
 *   node scripts/db-local.mjs migrate   # create db + shim + apply migrations + seed
 *   node scripts/db-local.mjs verify    # exercise RLS as fake users (no pgTAP needed)
 *   node scripts/db-local.mjs reset     # drop and recreate the database
 *
 * Connection via env: PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE
 * (defaults: localhost 5432 postgres admin postgres)
 *
 * NOTE: local Postgres has no Supabase Auth/Realtime/Storage APIs — this only
 * verifies the database layer (schema, RLS, RPCs). The apps still target a
 * real Supabase project for auth.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATIONS = join(root, 'supabase', 'migrations');
const SEED = join(root, 'supabase', 'seed.sql');
const SHIM = join(root, 'supabase', 'local-shim.sql');
const DB = process.env.PGDATABASE ?? 'edutrack';

const base = {
  host: process.env.PGHOST ?? 'localhost',
  port: Number(process.env.PGPORT ?? 5432),
  user: process.env.PGUSER ?? 'postgres',
  password: process.env.PGPASSWORD ?? 'admin',
};

async function connect(database = 'postgres') {
  const client = new pg.Client({ ...base, database });
  await client.connect();
  return client;
}

async function ensureDatabase() {
  const admin = await connect('postgres');
  const { rows } = await admin.query('select 1 from pg_database where datname = $1', [DB]);
  if (rows.length === 0) {
    await admin.query(`create database "${DB}"`);
    console.log(`created database ${DB}`);
  }
  await admin.end();
}

async function migrate() {
  await ensureDatabase();
  const db = await connect(DB);
  try {
    await db.query(readFileSync(SHIM, 'utf8'));
    console.log('applied local-shim.sql');

    await db.query(`create table if not exists public.schema_migrations (
      name text primary key, applied_at timestamptz not null default now())`);

    const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      const { rows } = await db.query('select 1 from public.schema_migrations where name = $1', [
        file,
      ]);
      if (rows.length) {
        console.log(`skip ${file} (already applied)`);
        continue;
      }
      const sql = readFileSync(join(MIGRATIONS, file), 'utf8');
      await db.query('begin');
      try {
        await db.query(sql);
        await db.query('insert into public.schema_migrations (name) values ($1)', [file]);
        await db.query('commit');
        console.log(`applied ${file}`);
      } catch (err) {
        await db.query('rollback');
        console.error(`FAILED ${file}: ${err.message}`);
        throw err;
      }
    }

    // Seed only once — it is baseline demo data for fresh databases, not part
    // of migrations. Re-running it would resurrect wiped demo records.
    const { rows: seedMarker } = await db.query(
      `select 1 from public.schema_migrations where name = 'seed.sql'`
    );
    if (seedMarker.length) {
      console.log('skip seed.sql (already applied)');
    } else {
      const seed = readFileSync(SEED, 'utf8');
      await db.query('begin');
      try {
        await db.query(seed);
        await db.query(
          `insert into public.schema_migrations (name) values ('seed.sql')`
        );
        await db.query('commit');
        console.log('applied seed.sql');
      } catch (err) {
        await db.query('rollback');
        console.error(`FAILED seed.sql: ${err.message}`);
        throw err;
      }
    }
    console.log('migrate complete');
  } finally {
    await db.end();
  }
}

async function reset() {
  const admin = await connect('postgres');
  await admin.query(`drop database if exists "${DB}" with (force)`);
  await admin.query(`create database "${DB}"`);
  await admin.end();
  console.log(`reset ${DB}`);
}

// ---------------------------------------------------------------------------
// verify: everything runs inside ONE transaction that is rolled back at the
// end. `set local role` + `set local app.user_id` impersonate Supabase auth.
// ---------------------------------------------------------------------------
async function verify() {
  const db = await connect(DB);
  const results = [];
  const check = (name, ok, detail = '') => {
    results.push({ name, ok });
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  };

  await db.query('begin');
  try {
    // ---- fixtures as service_role (bypasses RLS, like an admin client) ----
    await db.query(`set local role service_role`);

    const schoolA = (
      await db.query(
        `insert into public.schools (name, slug) values ('Verify School A', 'verify-a') returning id`,
      )
    ).rows[0].id;
    await db.query(`select app.seed_school_defaults('${schoolA}')`);

    const mkUser = async (email) => {
      const uid = (
        await db.query(`insert into auth.users (email) values ($1) returning id`, [email])
      ).rows[0].id;
      await db.query(`insert into public.profiles (id, full_name, email, kind) values ($1,$2,$3,'staff')`, [
        uid,
        email,
        email,
      ]);
      return uid;
    };

    const director = await mkUser('director@verify-a.test');
    const adminA = await mkUser('admin@verify-a.test');
    const teacherA = await mkUser('teacher@verify-a.test');
    const outsider = await mkUser('outsider@verify-b.test');

    const roleId = async (key) =>
      (
        await db.query(`select id from public.roles where school_id = $1 and key = $2`, [
          schoolA,
          key,
        ])
      ).rows[0].id;

    const addMember = async (user, roleKey) => {
      const m = (
        await db.query(
          `insert into public.school_memberships (school_id, user_id, status) values ($1,$2,'active') returning id`,
          [schoolA, user],
        )
      ).rows[0].id;
      await db.query(
        `insert into public.membership_roles (school_id, membership_id, role_id) values ($1,$2,$3)`,
        [schoolA, m, await roleId(roleKey)],
      );
    };
    await addMember(director, 'director');
    await addMember(adminA, 'administrator');
    await addMember(teacherA, 'teacher');

    await db.query(
      `insert into public.students (school_id, admission_no, first_name, last_name, dob, gender)
       values ($1,'VSA-001','Ama','Serwaa','2015-01-01','female')`,
      [schoolA],
    );

    // ---- impersonate users ----
    const asUser = async (userId, aal, fn) => {
      await db.query(`set local app.user_id = '${userId}'`);
      await db.query(`set local app.jwt = '{"aal":"${aal}"}'`);
      await db.query(`set local role authenticated`);
      try {
        return await fn();
      } finally {
        await db.query(`set local role service_role`);
        await db.query(`set local app.user_id = ''`);
        await db.query(`set local app.jwt = '{}'`);
      }
    };

    const myPerms = async (userId, aal) =>
      asUser(userId, aal, async () => {
        const r = await db.query(`select public.my_permissions($1) as p`, [schoolA]);
        return r.rows[0].p;
      });

    const perms2 = await myPerms(director, 'aal2');
    check('director has audit.view at aal2', perms2.includes('audit.view'), perms2.join(','));

    const perms1 = await myPerms(director, 'aal1');
    check('sensitive perms hidden at aal1', !perms1.includes('audit.view'));

    const teacherPerms = await myPerms(teacherA, 'aal2');
    check('teacher lacks users.manage', !teacherPerms.includes('users.manage'));
    check('teacher has marks.enter', teacherPerms.includes('marks.enter'));

    const adminPerms = await myPerms(adminA, 'aal2');
    check(
      'administrator lacks finance execution & marks entry',
      !adminPerms.includes('payments.record') &&
        !adminPerms.includes('payments.verify') &&
        !adminPerms.includes('discounts.approve') &&
        !adminPerms.includes('refunds.approve') &&
        !adminPerms.includes('marks.enter'),
    );

    const countStudents = async (userId) =>
      asUser(userId, 'aal2', async () => {
        const r = await db.query(`select count(*)::int c from public.students`);
        return r.rows[0].c;
      });

    check('outsider sees 0 students (RLS)', (await countStudents(outsider)) === 0);
    check('teacher sees 0 students w/o assignment', (await countStudents(teacherA)) === 0);
    check('director sees school students', (await countStudents(director)) >= 1);

    // invite_user permission guard — savepoints keep expected errors from
    // aborting the whole verification transaction
    const tryInvite = async (userId, email) =>
      asUser(userId, 'aal2', async () => {
        await db.query('savepoint invite_sp');
        let msg = 'ok';
        try {
          await db.query(
            `select public.invite_user($1,$2,$3,'New User',array[$4]::uuid[])`,
            [schoolA, outsider, email, await roleId('teacher')],
          );
          await db.query('release savepoint invite_sp');
        } catch (e) {
          msg = e.message;
          await db.query('rollback to savepoint invite_sp');
        }
        return msg;
      });

    const inviteAttempt = await tryInvite(teacherA, 'new@verify-a.test');
    check('teacher cannot invite users', String(inviteAttempt).includes('users.invite'), String(inviteAttempt));

    const inviteDenied = await tryInvite(director, 'new3@verify-a.test');
    check('director cannot invite users (admin-only)', String(inviteDenied).includes('users.invite'), String(inviteDenied));

    const inviteOk = await tryInvite(adminA, 'new2@verify-a.test');
    check('administrator can invite users', inviteOk === 'ok', String(inviteOk));

    // ---- Cross-school & privilege-escalation checks on 0044 RPCs ----
    const schoolB = (
      await db.query(
        `insert into public.schools (name, slug) values ('Verify School B', 'verify-b') returning id`,
      )
    ).rows[0].id;
    await db.query(`select app.seed_school_defaults('${schoolB}')`);
    const adminB = await mkUser('admin@verify-b.test');
    const roleBId = (
      await db.query(`select id from public.roles where school_id = $1 and key = 'administrator'`, [schoolB])
    ).rows[0].id;
    const mB = (
      await db.query(
        `insert into public.school_memberships (school_id, user_id, status) values ($1,$2,'active') returning id`,
        [schoolB, adminB],
      )
    ).rows[0].id;
    await db.query(
      `insert into public.membership_roles (school_id, membership_id, role_id) values ($1,$2,$3)`,
      [schoolB, mB, roleBId],
    );
    const customRoleA = (
      await db.query(
        `insert into public.roles (school_id, key, name, is_system) values ($1,'custom_a','Custom A',false) returning id`,
        [schoolA],
      )
    ).rows[0].id;
    const teacherRoleA = await roleId('teacher');

    const tryRpc = async (userId, sql, params = []) =>
      asUser(userId, 'aal2', async () => {
        await db.query('savepoint rpc_sp');
        let msg = 'ok';
        try {
          await db.query(sql, params);
          await db.query('release savepoint rpc_sp');
        } catch (e) {
          msg = e.message;
          await db.query('rollback to savepoint rpc_sp');
        }
        return msg;
      });

    const crossRolePerm = await tryRpc(
      adminB,
      `select public.admin_set_role_permission($1, $2, 'students.view', true)`,
      [schoolB, customRoleA],
    );
    check('admin B cannot edit school A role permissions', crossRolePerm !== 'ok', crossRolePerm);

    const sysRoleEdit = await tryRpc(
      adminA,
      `select public.admin_set_role_permission($1, $2, 'students.view', true)`,
      [schoolA, teacherRoleA],
    );
    check('system roles cannot be edited directly', sysRoleEdit.includes('system roles'), sysRoleEdit);

    const crossMfaReset = await tryRpc(
      adminB,
      `select public.admin_reset_user_mfa($1, $2)`,
      [schoolB, adminA],
    );
    check('admin B cannot reset MFA of school A user', crossMfaReset !== 'ok', crossMfaReset);

    const crossAssignRole = await tryRpc(
      adminB,
      `select public.admin_assign_role($1, $2, $3)`,
      [schoolB, adminB, customRoleA],
    );
    check('admin B cannot assign school A role', crossAssignRole !== 'ok', crossAssignRole);

    const crossPwReset = await tryRpc(
      adminB,
      `select public.admin_send_password_reset($1, $2)`,
      [schoolB, adminA],
    );
    check('admin B cannot send password reset for school A user', crossPwReset !== 'ok', crossPwReset);

    // Inviter with only users.invite cannot escalate via admin_invite_user
    const inviterB = await mkUser('inviter@verify-b.test');
    const inviterRole = (
      await db.query(
        `insert into public.roles (school_id, key, name, is_system) values ($1,'inviter_only','Inviter Only',false) returning id`,
        [schoolB],
      )
    ).rows[0].id;
    await db.query(`insert into public.role_permissions (role_id, permission_key) values ($1, 'users.invite')`, [
      inviterRole,
    ]);
    const mInvB = (
      await db.query(
        `insert into public.school_memberships (school_id, user_id, status) values ($1,$2,'active') returning id`,
        [schoolB, inviterB],
      )
    ).rows[0].id;
    await db.query(
      `insert into public.membership_roles (school_id, membership_id, role_id) values ($1,$2,$3)`,
      [schoolB, mInvB, inviterRole],
    );
    const escInvite = await tryRpc(
      inviterB,
      `select public.admin_invite_user($1, 'esc@verify-b.test', 'Esc', 'director')`,
      [schoolB],
    );
    check('users.invite-only user cannot invite as director', escInvite.includes('cannot assign roles'), escInvite);
  } finally {
    await db.query('rollback');
    await db.end();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}

const cmd = process.argv[2];
if (cmd === 'migrate') await migrate();
else if (cmd === 'verify') await verify();
else if (cmd === 'reset') await reset();
else {
  console.log('usage: db-local.mjs migrate|verify|reset');
  process.exit(1);
}
