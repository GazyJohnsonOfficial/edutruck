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

    // ---- Teacher portal workflows, isolation, marks validation & separation of duties ----
    const lvlA = (await db.query(`insert into public.levels (school_id, name, ordinal) values ($1,'Primary',1) returning id`, [schoolA])).rows[0].id;
    const yrA = (await db.query(`insert into public.academic_years (school_id, name, starts_on, ends_on, is_current) values ($1,'2026/2027','2026-09-01','2027-07-31',true) returning id`, [schoolA])).rows[0].id;
    const termA = (await db.query(`insert into public.terms (school_id, academic_year_id, name, ordinal, starts_on, ends_on, status) values ($1,$2,'Term 1',1,'2026-09-01','2026-12-20','open') returning id`, [schoolA, yrA])).rows[0].id;
    const cls1 = (await db.query(`insert into public.classes (school_id, level_id, name) values ($1,$2,'P1A') returning id`, [schoolA, lvlA])).rows[0].id;
    const cls2 = (await db.query(`insert into public.classes (school_id, level_id, name) values ($1,$2,'P1B') returning id`, [schoolA, lvlA])).rows[0].id;
    const subjMath = (await db.query(`insert into public.subjects (school_id, code, name) values ($1,'MTH','Mathematics') returning id`, [schoolA])).rows[0].id;
    const subjEng = (await db.query(`insert into public.subjects (school_id, code, name) values ($1,'ENG','English') returning id`, [schoolA])).rows[0].id;
    const csMath = (await db.query(`insert into public.class_subjects (school_id, class_id, subject_id, academic_year_id) values ($1,$2,$3,$4) returning id`, [schoolA, cls1, subjMath, yrA])).rows[0].id;
    await db.query(`insert into public.class_subjects (school_id, class_id, subject_id, academic_year_id) values ($1,$2,$3,$4)`, [schoolA, cls1, subjEng, yrA]);
    const atExam = (await db.query(`insert into public.assessment_types (school_id, code, name) values ($1,'EX','Exam') returning id`, [schoolA])).rows[0].id;
    const assess1 = (await db.query(`insert into public.assessments (school_id, term_id, class_subject_id, type_id, name, max_score, weight) values ($1,$2,$3,$4,'Paper 1',100,40) returning id`, [schoolA, termA, csMath, atExam])).rows[0].id;
    const assess2 = (await db.query(`insert into public.assessments (school_id, term_id, class_subject_id, type_id, name, max_score, weight) values ($1,$2,$3,$4,'Paper 2',100,60) returning id`, [schoolA, termA, csMath, atExam])).rows[0].id;
    const stu1 = (await db.query(`insert into public.students (school_id, admission_no, first_name, last_name, status) values ($1,'V-01','Kofi','Mensah','active') returning id`, [schoolA])).rows[0].id;
    const stu2 = (await db.query(`insert into public.students (school_id, admission_no, first_name, last_name, status) values ($1,'V-02','Ama','Owusu','active') returning id`, [schoolA])).rows[0].id;
    await db.query(`insert into public.student_enrolments (school_id, student_id, academic_year_id, class_id, status) values ($1,$2,$3,$4,'enrolled'),($1,$5,$3,$4,'enrolled')`, [schoolA, stu1, yrA, cls1, stu2]);
    const gVer = (await db.query(`insert into public.guardians (school_id, full_name, phone_e164) values ($1,'Ver Guardian','+233240000001') returning id`, [schoolA])).rows[0].id;
    const gPend = (await db.query(`insert into public.guardians (school_id, full_name, phone_e164) values ($1,'Pend Guardian','+233240000002') returning id`, [schoolA])).rows[0].id;
    await db.query(`insert into public.student_guardians (school_id, student_id, guardian_id, relationship, is_primary, verification_status) values ($1,$2,$3,'mother',true,'verified'),($1,$2,$4,'guardian',false,'pending')`, [schoolA, stu1, gVer, gPend]);

    const formTeacher = await mkUser('form@verify-a.test');
    const mForm = (await db.query(`insert into public.school_memberships (school_id, user_id, status) values ($1,$2,'active') returning id`, [schoolA, formTeacher])).rows[0].id;
    await db.query(`insert into public.membership_roles (school_id, membership_id, role_id) values ($1,$2,$3)`, [schoolA, mForm, teacherRoleA]);
    const mSubj = (await db.query(`select id from public.school_memberships where school_id=$1 and user_id=$2`, [schoolA, teacherA])).rows[0].id;

    // teacherA = subject teacher (Math on P1A), formTeacher = class teacher (English on P1A)
    await db.query(`insert into public.teaching_assignments (school_id, membership_id, class_id, subject_id, academic_year_id, is_class_teacher) values ($1,$2,$3,$4,$5,false)`, [schoolA, mSubj, cls1, subjMath, yrA]);
    await db.query(`insert into public.teaching_assignments (school_id, membership_id, class_id, subject_id, academic_year_id, is_class_teacher) values ($1,$2,$3,$4,$5,true)`, [schoolA, mForm, cls1, subjEng, yrA]);

    const wsSubj = await asUser(teacherA, 'aal2', async () => (await db.query(`select public.teacher_workspace_feed($1) as f`, [schoolA])).rows[0].f);
    check('teacher workspace feed returns assigned subjects', wsSubj.assignments?.length === 1 && wsSubj.assignments[0].subjectName === 'Mathematics');

    const unassignedRoster = await tryRpc(teacherA, `select public.teacher_class_roster($1,$2,null)`, [schoolA, cls2]);
    check('subject teacher denied unassigned class roster', unassignedRoster !== 'ok', unassignedRoster);

    const subjRoster = await asUser(teacherA, 'aal2', async () => (await db.query(`select public.teacher_class_roster($1,$2,null) as r`, [schoolA, cls1])).rows[0].r);
    check('subject teacher sees 0 guardians by default', subjRoster.students[0].guardians.length === 0);

    const subjAttDenied = await tryRpc(teacherA, `select public.teacher_record_attendance($1,$2,current_date,'[]'::jsonb)`, [schoolA, cls1]);
    check('subject-only teacher cannot take daily register', subjAttDenied !== 'ok', subjAttDenied);

    const gridInit = await asUser(teacherA, 'aal2', async () => (await db.query(`select public.teacher_marks_grid($1,$2,$3) as g`, [schoolA, csMath, termA])).rows[0].g);
    const sheetId = gridInit.sheet.id;
    check('marks grid auto-creates draft sheet', gridInit.sheet.status === 'draft');

    const overMaxErr = await tryRpc(
      teacherA,
      `select public.teacher_save_marks($1,$2::jsonb,null)`,
      [sheetId, JSON.stringify([{ assessment_id: assess1, student_id: stu1, score: '150', status: 'entered' }])],
    );
    check('teacher_save_marks rejects score > max_score', overMaxErr.includes('between 0 and'), overMaxErr);

    await asUser(teacherA, 'aal2', async () => {
      await db.query(`select public.teacher_save_marks($1,$2::jsonb,null)`, [
        sheetId,
        JSON.stringify([
          { assessment_id: assess1, student_id: stu1, score: '65.678', status: 'entered' },
          { assessment_id: assess2, student_id: stu1, score: '80', status: 'entered' },
          { assessment_id: assess1, student_id: stu2, score: null, status: 'absent_approved', reason: 'Sick' },
        ]),
      ]);
    });

    const gridTrunc = await asUser(teacherA, 'aal2', async () => (await db.query(`select public.teacher_marks_grid($1,$2,$3) as g`, [schoolA, csMath, termA])).rows[0].g);
    const m1 = gridTrunc.marks.find((m) => m.studentId === stu1 && m.assessmentId === assess1);
    check('65.678 displays truncated as 65.67', m1?.scoreDisplay === '65.67', JSON.stringify(m1));

    const blankSubmitErr = await tryRpc(teacherA, `select public.teacher_submit_mark_sheet($1)`, [sheetId]);
    check('submit blocked while blank cells exist', blankSubmitErr.includes('blank cell'), blankSubmitErr);

    await asUser(teacherA, 'aal2', async () => {
      await db.query(`select public.teacher_save_marks($1,$2::jsonb,null)`, [
        sheetId,
        JSON.stringify([{ assessment_id: assess2, student_id: stu2, score: null, status: 'not_assessed', reason: 'Transferred in' }]),
      ]);
      await db.query(`select public.teacher_submit_mark_sheet($1)`, [sheetId]);
    });

    const perf = await asUser(teacherA, 'aal2', async () => (await db.query(`select public.teacher_performance_stats($1,$2,$3) as p`, [schoolA, csMath, termA])).rows[0].p);
    check('performance stats computes across multiple assessments', perf.assessments?.length === 2 && perf.summary?.provisional === true);

    const formRoster = await asUser(formTeacher, 'aal2', async () => (await db.query(`select public.teacher_class_roster($1,$2,null) as r`, [schoolA, cls1])).rows[0].r);
    const s1Guardians = formRoster.students.find((s) => s.id === stu1)?.guardians ?? [];
    check('class teacher sees only verified guardians', s1Guardians.length === 1 && s1Guardians[0].fullName === 'Ver Guardian');

    const attOk = await asUser(formTeacher, 'aal2', async () =>
      (await db.query(`select public.teacher_record_attendance($1,$2,current_date,$3::jsonb) as a`, [
        schoolA,
        cls1,
        JSON.stringify([{ student_id: stu1, status: 'present' }, { student_id: stu2, status: 'late', reason: 'Traffic' }]),
      ])).rows[0].a,
    );
    check('class teacher records daily attendance', attOk.recordedCount === 2);

    const attWeekly = await asUser(formTeacher, 'aal2', async () => (await db.query(`select public.teacher_attendance_data($1,$2,current_date,$3) as d`, [schoolA, cls1, termA])).rows[0].d);
    check('attendance data returns 7-day weekly summary', attWeekly.weeklySummary?.length === 7 && attWeekly.canEditDate === true);

    const revOk = await asUser(formTeacher, 'aal2', async () => (await db.query(`select public.teacher_class_review_sheet($1,'reviewed','Checked') as r`, [sheetId])).rows[0].r);
    check('class teacher can review another teacher sheet', revOk.decision === 'reviewed');

    const noteOk = await asUser(formTeacher, 'aal2', async () => (await db.query(`select public.teacher_add_behaviour_note($1,$2,'Helped classmate','positive','staff',current_date) as id`, [schoolA, stu1])).rows[0].id);
    check('class teacher records behaviour note', Boolean(noteOk));

    // ---- Pure School Administrator separation of duties & new RPCs (Section 13 & 16) ----
    const pureAdminPerms = await myPerms(adminA, 'aal2');
    const forbiddenForAdmin = [
      'marks.approve', 'marks.reopen', 'marks.correction.approve', 'results.process',
      'reportcards.publish', 'reportcards.withdraw', 'grading.edit', 'grading.configure',
      'terms.close', 'terms.unlock', 'students.status.decide', 'payments.record',
      'payments.verify', 'fees.configure', 'payroll.view', 'thresholds.edit',
    ];
    const leakedPerms = forbiddenForAdmin.filter((k) => pureAdminPerms.includes(k));
    check('administrator holds zero forbidden Headteacher/Finance/Owner permissions', leakedPerms.length === 0, leakedPerms.join(','));

    const denyMarkApprove = await tryRpc(adminA, `select public.admin_approve_mark_sheet($1,$2)`, [schoolA, sheetId]);
    check('administrator cannot approve mark sheets', denyMarkApprove.includes('missing permission'), denyMarkApprove);

    const denyLockTerm = await tryRpc(adminA, `select public.admin_lock_term($1,$2,'Attempt lock')`, [schoolA, termA]);
    check('administrator cannot lock terms (Headteacher only)', denyLockTerm.includes('missing permission'), denyLockTerm);

    const denySuspend = await tryRpc(adminA, `select public.admin_suspend_student($1,$2,'Misconduct')`, [schoolA, stu1]);
    check('administrator cannot directly suspend students (Headteacher decides)', denySuspend.includes('missing permission'), denySuspend);

    const denyGrading = await tryRpc(adminA, `select public.admin_create_grading_scheme($1,'Scheme',$2,true)`, [schoolA, yrA]);
    check('administrator cannot modify grading scheme (Headteacher only)', denyGrading.includes('missing permission'), denyGrading);

    const statusReqId = await asUser(adminA, 'aal2', async () =>
      (await db.query(`select public.admin_prepare_status_request($1,$2,'withdrawn','Transferred out of town',current_date,'transfer.pdf') as id`, [schoolA, stu1])).rows[0].id,
    );
    check('administrator can prepare status request for Headteacher', Boolean(statusReqId));

    const applyUnapproved = await tryRpc(adminA, `select public.admin_apply_status_request($1,$2)`, [schoolA, statusReqId]);
    check('administrator cannot apply unapproved status request', applyUnapproved.includes('headteacher approval'), applyUnapproved);

    const promoBatchId = await asUser(adminA, 'aal2', async () =>
      (await db.query(`select public.admin_save_promotion_batch($1,$2,'Term End Prep',$3::jsonb) as id`, [
        schoolA,
        cls1,
        JSON.stringify([{ student_id: stu1, disposition: 'repeat', note: 'Hold' }]),
      ])).rows[0].id,
    );
    check('administrator can build draft promotion list', Boolean(promoBatchId));

    const applyUnapprovedPromo = await tryRpc(adminA, `select public.admin_apply_promotion_batch($1,$2)`, [schoolA, promoBatchId]);
    check('administrator cannot apply unapproved promotion list', applyUnapprovedPromo.includes('approved by Headteacher'), applyUnapprovedPromo);

    const docReqCheck = await tryRpc(adminA, `select public.admin_apply_record_correction($1,$2,'first_name','NewName','Typo in birth cert',null,'Parent')`, [schoolA, stu1]);
    check('name/DOB record correction requires supporting document ref', docReqCheck.includes('supporting document'), docReqCheck);

    const docOkId = await asUser(adminA, 'aal2', async () =>
      (await db.query(`select public.admin_apply_record_correction($1,$2,'first_name','VerifiedFirst','Birth certificate spelling fix','birth-cert-001.pdf','Parent') as id`, [schoolA, stu1])).rows[0].id,
    );
    check('administrator can apply verified name correction with document ref', Boolean(docOkId));

    const letterRes = await asUser(adminA, 'aal2', async () =>
      (await db.query(`select public.admin_generate_letter($1,$2,'enrolment_confirmation','Ministry of Education') as res`, [schoolA, stu1])).rows[0].res,
    );
    check('administrator can generate numbered official letter', Boolean(letterRes?.referenceNo));

    const extras = await asUser(adminA, 'aal2', async () =>
      (await db.query(`select public.admin_workspace_extras($1) as ex`, [schoolA])).rows[0].ex,
    );
    check(
      'admin_workspace_extras returns persisted requests, promotions, corrections & letters',
      extras.statusRequests?.length === 1 && extras.promotionBatches?.length === 1 && extras.recordCorrections?.length === 1 && extras.generatedLetters?.length === 1,
    );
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
