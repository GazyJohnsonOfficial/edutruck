#!/usr/bin/env node
/**
 * dev-stack.mjs — minimal local Supabase-compatible API for EduTrack dev.
 *
 * Plain PostgreSQL has no Supabase Auth/PostgREST, and Docker/Supabase CLI are
 * not available on this machine. This script bridges the gap:
 *
 *   :54321/auth/v1/*  -> GoTrue-compatible auth shim (password login, JWT)
 *   :54321/rest/v1/*  -> PostgREST-subset REST shim (tables + RPCs)
 *
 * The REST shim connects to Postgres as `authenticator`, then per request runs
 * `set local role <jwt role>` + `set local app.user_id/app.jwt` — the same
 * identity model supabase/local-shim.sql and scripts/db-local.mjs verify, so
 * REAL RLS policies are enforced on every query.
 *
 * Usage: node scripts/dev-stack.mjs   (then set VITE_SUPABASE_URL=http://127.0.0.1:54321)
 */
import { createServer } from 'node:http';
import { createHash, createHmac, timingSafeEqual, randomUUID, randomBytes, randomInt } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { join, dirname, resolve, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { sendMail, isMailConfigured } from './mail.mjs';
import { sendSms, isSmsConfigured } from './sms.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
try {
  process.loadEnvFile?.(join(root, '.env'));
} catch {
  // .env optional — SMTP simply stays unconfigured
}
const PORT = Number(process.env.DEVSTACK_PORT ?? 54321);
const JWT_SECRET = 'edutrack-dev-jwt-secret-key-0123456789abcdef';
const ACCESS_TTL = 60 * 60; // 1h, refreshed automatically by supabase-js

const pgBase = {
  host: process.env.PGHOST ?? 'localhost',
  port: Number(process.env.PGPORT ?? 5432),
  user: process.env.PGUSER ?? 'postgres',
  password: process.env.PGPASSWORD ?? 'admin',
  database: process.env.PGDATABASE ?? 'edutrack',
};
// Auth shim verifies passwords as the DB owner (auth.users is not exposed).
const authDb = new pg.Client(pgBase);
const realtimeDb = new pg.Client(pgBase);
// REST shim connects as `authenticator` and SET ROLEs per request (like PostgREST).
const restPool = new pg.Pool({
  ...pgBase,
  user: 'authenticator',
  password: 'edutrack-dev-authenticator',
  max: 10,
});
const realtimeClients = new Set();

// ---------------------------------------------------------------------------
// JWT helpers (HS256, zero deps)
// ---------------------------------------------------------------------------
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const signJwt = (payload) => {
  const header = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify(payload));
  const sig = createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
};
const verifyJwt = (token) => {
  const [h, p, s] = String(token).split('.');
  if (!h || !p || !s) return null;
  const expected = createHmac('sha256', JWT_SECRET).update(`${h}.${p}`).digest();
  const actual = Buffer.from(s, 'base64url');
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
    if (payload.exp && payload.exp * 1000 < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
};
const anonKey = signJwt({
  iss: 'edutrack-dev',
  role: 'anon',
  iat: Math.floor(Date.now() / 1000),
  exp: Math.floor(Date.now() / 1000) + 10 * 365 * 24 * 3600,
});

const issueSession = async (userId) => {
  const { rows } = await authDb.query(
    `select id, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
       from auth.users where id = $1`,
    [userId],
  );
  const u = rows[0];
  if (!u) throw new Error('user not found');
  const now = Math.floor(Date.now() / 1000);
  
  // Check if user has MFA enrolled
  const { rows: factors } = await authDb.query(
    `select id from auth.mfa_factors where user_id = $1 and factor_type = 'totp'`,
    [userId],
  );
  const hasMfa = factors.length > 0;
  
  const access = signJwt({
    iss: 'edutrack-dev',
    sub: u.id,
    aud: 'authenticated',
    role: 'authenticated',
    aal: hasMfa ? 'aal1' : 'aal1', // Start with aal1, upgrade after MFA verify
    email: u.email,
    app_metadata: u.raw_app_meta_data ?? {},
    user_metadata: u.raw_user_meta_data ?? {},
    iat: now,
    exp: now + ACCESS_TTL,
  });
  const refreshRaw = b64u(JSON.stringify({ sub: u.id, exp: now + 30 * 24 * 3600 }));
  const refresh = `${refreshRaw}.${createHmac('sha256', JWT_SECRET).update(`rt.${refreshRaw}`).digest('base64url')}`;
  return {
    access_token: access,
    token_type: 'bearer',
    expires_in: ACCESS_TTL,
    expires_at: now + ACCESS_TTL,
    refresh_token: refresh,
    user: {
      id: u.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: u.email,
      email_confirmed_at: new Date().toISOString(),
      app_metadata: u.raw_app_meta_data ?? {},
      user_metadata: u.raw_user_meta_data ?? {},
      created_at: u.created_at,
      updated_at: u.updated_at,
    },
  };
};

const verifyRefresh = (token) => {
  const [raw, sig] = String(token).split('.');
  if (!raw || !sig) return null;
  const expected = createHmac('sha256', JWT_SECRET).update(`rt.${raw}`).digest();
  const actual = Buffer.from(sig, 'base64url');
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const p = JSON.parse(Buffer.from(raw, 'base64url').toString());
    if (p.exp * 1000 < Date.now()) return null;
    return p.sub;
  } catch {
    return null;
  }
};

// ---------------------------------------------------------------------------
// TOTP (Time-based One-Time Password) implementation
// ---------------------------------------------------------------------------
const base32Encode = (buffer) => {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buffer.length; i++) {
    value = (value << 8) | buffer[i];
    bits += 8;
    while (bits >= 5) {
      output += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += alphabet[(value << (5 - bits)) & 31];
  }
  return output;
};

const base32Decode = (str) => {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  const output = [];
  for (let i = 0; i < str.length; i++) {
    const idx = alphabet.indexOf(str[i].toUpperCase());
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(output);
};

const generateTotpSecret = () => {
  const buffer = randomBytes(20);
  return base32Encode(buffer);
};

const generateTotp = (secret, timeStep = 30, digits = 6) => {
  const key = base32Decode(secret);
  const time = Math.floor(Date.now() / 1000 / timeStep);
  const timeBuffer = Buffer.alloc(8);
  timeBuffer.writeBigUInt64BE(BigInt(time));
  
  const hmac = createHmac('sha1', key);
  hmac.update(timeBuffer);
  const hash = hmac.digest();
  
  const offset = hash[hash.length - 1] & 0xf;
  const code = ((hash[offset] & 0x7f) << 24 |
                (hash[offset + 1] & 0xff) << 16 |
                (hash[offset + 2] & 0xff) << 8 |
                (hash[offset + 3] & 0xff)) % Math.pow(10, digits);
  
  return code.toString().padStart(digits, '0');
};

const verifyTotp = (secret, code, timeStep = 30, digits = 6, window = 1) => {
  const currentTime = Math.floor(Date.now() / 1000 / timeStep);
  
  for (let i = -window; i <= window; i++) {
    const testTime = currentTime + i;
    const timeBuffer = Buffer.alloc(8);
    timeBuffer.writeBigUInt64BE(BigInt(testTime));
    
    const key = base32Decode(secret);
    const hmac = createHmac('sha1', key);
    hmac.update(timeBuffer);
    const hash = hmac.digest();
    
    const offset = hash[hash.length - 1] & 0xf;
    const testCode = ((hash[offset] & 0x7f) << 24 |
                      (hash[offset + 1] & 0xff) << 16 |
                      (hash[offset + 2] & 0xff) << 8 |
                      (hash[offset + 3] & 0xff)) % Math.pow(10, digits);
    
    if (testCode.toString().padStart(digits, '0') === code) {
      return true;
    }
  }
  return false;
};

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------
const json = (res, status, body, extraHeaders = {}) => {
  const payload = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    ...extraHeaders,
  });
  res.end(payload);
};
const readBody = (req) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString()));
      } catch {
        reject(new Error('invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
const bearer = (req) => {
  const h = req.headers.authorization ?? '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
};

// ---------------------------------------------------------------------------
// Branded transactional email helpers
// ---------------------------------------------------------------------------
const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

async function lookupSchoolBrand({ schoolId = null, userId = null, email = null } = {}) {
  try {
    if (schoolId) {
      const { rows } = await authDb.query(
        `select name, email from public.schools where id = $1 limit 1`,
        [schoolId],
      );
      if (rows[0]?.name) {
        return { schoolName: rows[0].name, schoolEmail: rows[0].email ?? null };
      }
    }
    if (userId) {
      const { rows } = await authDb.query(
        `select s.name, s.email
         from public.school_memberships m
         join public.schools s on s.id = m.school_id
         where m.user_id = $1 and m.status = 'active'
         order by m.created_at asc
         limit 1`,
        [userId],
      );
      if (rows[0]?.name) {
        return { schoolName: rows[0].name, schoolEmail: rows[0].email ?? null };
      }
    }
    if (email) {
      const { rows } = await authDb.query(
        `select s.name, s.email
         from auth.users u
         join public.school_memberships m on m.user_id = u.id and m.status = 'active'
         join public.schools s on s.id = m.school_id
         where lower(u.email) = lower($1)
         order by m.created_at asc
         limit 1`,
        [email],
      );
      if (rows[0]?.name) {
        return { schoolName: rows[0].name, schoolEmail: rows[0].email ?? null };
      }
    }
  } catch {
    // Fall back gracefully if school metadata cannot be queried
  }
  return { schoolName: 'EduTrack', schoolEmail: null };
}

function buildBrandedEmail({
  schoolName = 'EduTrack',
  heading,
  recipientName = '',
  paragraphs = [],
  ctaLabel = '',
  ctaUrl = '',
  securityNote = '',
}) {
  const brand = schoolName && schoolName !== 'EduTrack' ? `${schoolName} · EduTrack` : 'EduTrack';
  const greeting = recipientName ? `Hello ${recipientName},` : 'Hello,';
  const textLines = [
    brand,
    '='.repeat(Math.min(brand.length, 48)),
    '',
    greeting,
    '',
    ...paragraphs,
  ];
  if (ctaLabel && ctaUrl) {
    textLines.push('', `${ctaLabel}: ${ctaUrl}`);
  }
  if (securityNote) {
    textLines.push('', securityNote);
  }
  textLines.push('', `Sent by ${schoolName || 'EduTrack'} via EduTrack School Portal.`);

  const htmlParagraphs = paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#334155;">${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`,
    )
    .join('');

  const htmlCta =
    ctaLabel && ctaUrl
      ? `<div style="margin:24px 0;">
           <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:12px 22px;background:#0F172A;color:#FFFFFF;text-decoration:none;border-radius:8px;font-size:14px;font-weight:600;">${escapeHtml(ctaLabel)}</a>
         </div>
         <p style="margin:0 0 14px 0;font-size:12px;line-height:1.5;color:#64748B;word-break:break-all;">
           If the button above does not open, copy and paste this link into your browser:<br/>
           <a href="${escapeHtml(ctaUrl)}" style="color:#0F172A;">${escapeHtml(ctaUrl)}</a>
         </p>`
      : '';

  const htmlNote = securityNote
    ? `<div style="margin-top:18px;padding:12px 14px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;font-size:13px;line-height:1.5;color:#475569;">${escapeHtml(securityNote)}</div>`
    : '';

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px 12px;background:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;">
      <tr>
        <td style="background:#0F172A;padding:20px 28px;color:#FFFFFF;">
          <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#94A3B8;font-weight:600;">${escapeHtml(schoolName || 'EduTrack')}</div>
          <div style="margin-top:4px;font-size:18px;font-weight:700;color:#FFFFFF;">${escapeHtml(heading)}</div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <p style="margin:0 0 14px 0;font-size:15px;font-weight:600;color:#0F172A;">${escapeHtml(greeting)}</p>
          ${htmlParagraphs}
          ${htmlCta}
          ${htmlNote}
        </td>
      </tr>
      <tr>
        <td style="padding:16px 28px;background:#F8FAFC;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B;">
          Sent securely by ${escapeHtml(schoolName || 'EduTrack')} via EduTrack School Management Portal.
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return {
    fromName: brand,
    text: textLines.join('\n'),
    html,
  };
}
const gotrueError = (res, status, msg, code = 'bad_json') =>
  json(res, status, { code: status, error_code: code, msg });

// ---------------------------------------------------------------------------
// Auth shim (GoTrue subset)
// ---------------------------------------------------------------------------
const loginAttemptTracker = new Map();

async function handleAuth(req, res, url) {
  const path = url.pathname.replace(/^\/auth\/v1/, '') || '/';
  const q = url.searchParams;

  if (req.method === 'OPTIONS') return json(res, 204, undefined);

  if (path === '/settings' && req.method === 'GET') return json(res, 200, {});

  if (path === '/token' && req.method === 'POST') {
    const body = await readBody(req);
    const grant = q.get('grant_type');
    if (grant === 'password') {
      const em = String(body.email ?? '').toLowerCase().trim();
      const rec = loginAttemptTracker.get(em);
      if (rec && rec.lockedUntil > Date.now()) {
        const mins = Math.ceil((rec.lockedUntil - Date.now()) / 60000);
        return gotrueError(res, 429, `Account temporarily locked after 5 failed attempts. Try again in ${mins} minute(s).`, 'too_many_requests');
      }
      const { rows } = await authDb.query(
        `select id from auth.users
          where email = $1
            and encrypted_password = crypt($2, encrypted_password)
            and email_confirmed_at is not null`,
        [em, body.password],
      );
      if (!rows.length) {
        const nextCount = (rec?.count ?? 0) + 1;
        loginAttemptTracker.set(em, {
          count: nextCount,
          lockedUntil: nextCount >= 5 ? Date.now() + 15 * 60 * 1000 : 0,
        });
        return gotrueError(res, 400, 'Invalid login credentials', 'invalid_credentials');
      }
      loginAttemptTracker.delete(em);
      return json(res, 200, await issueSession(rows[0].id));
    }
    if (grant === 'refresh_token') {
      const sub = verifyRefresh(body.refresh_token ?? '');
      if (!sub) return gotrueError(res, 400, 'Invalid refresh token', 'invalid_grant');
      return json(res, 200, await issueSession(sub));
    }
    return gotrueError(res, 400, `unsupported grant_type: ${grant}`, 'unsupported_grant_type');
  }

  if (path === '/user') {
    const claims = bearer(req) ? verifyJwt(bearer(req)) : null;
    if (!claims?.sub) return gotrueError(res, 401, 'invalid JWT', 'bad_jwt');
    const { rows } = await authDb.query(
      `select id, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
         from auth.users where id = $1`,
      [claims.sub],
    );
    const u = rows[0];
    if (!u) return gotrueError(res, 401, 'user not found', 'user_not_found');
    return json(res, 200, {
      id: u.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: u.email,
      app_metadata: u.raw_app_meta_data ?? {},
      user_metadata: u.raw_user_meta_data ?? {},
      created_at: u.created_at,
      updated_at: u.updated_at,
    });
  }

  if (path === '/logout' && req.method === 'POST') return json(res, 204, undefined);

  if (path === '/school-brand' && req.method === 'GET') {
    const { rows } = await authDb.query(
      `select id, name,
              coalesce(settings -> 'schoolProfile' ->> 'phone', '') as phone,
              coalesce(settings -> 'schoolProfile' ->> 'email', '') as email
       from public.schools
       order by created_at asc
       limit 1`,
    );
    return json(res, 200, rows[0] ?? { id: null, name: 'EduTrack Academy', phone: '', email: '' });
  }

  // Parent SMS OTP (Ghana +233 provisioned guardians only; never discloses existence)
  if (path === '/otp' && req.method === 'POST') {
    const body = await readBody(req);
    const rawPhone = String(body.phone ?? '').replace(/[\s()-]/g, '').trim();
    const deviceKey = String(body.deviceKey ?? req.headers['user-agent'] ?? 'web').slice(0, 120);
    if (!/^\+233[235]\d{8}$/.test(rawPhone)) {
      return json(res, 400, {
        code: 'invalid_phone',
        message: 'Enter a valid Ghana +233 mobile number (9 digits after +233).',
      });
    }

    // Rate limit: 30s cooldown per phone number & max 10 requests per 15 min per phone/device
    const { rows: phoneCooldownRows } = await authDb.query(
      `select extract(epoch from (now() - max(created_at)))::int as since_last
       from auth.phone_otp_rate
       where phone_e164 = $1
         and created_at > now() - interval '15 minutes'`,
      [rawPhone],
    );
    const { rows: recentReqs } = await authDb.query(
      `select count(*)::int as cnt
       from auth.phone_otp_rate
       where (phone_e164 = $1 or device_key = $2)
         and created_at > now() - interval '15 minutes'`,
      [rawPhone, deviceKey],
    );
    const sinceLast = phoneCooldownRows[0]?.since_last ?? null;
    const cnt = recentReqs[0]?.cnt ?? 0;
    if (sinceLast !== null && sinceLast < 25) {
      const wait = Math.max(1, 30 - sinceLast);
      return json(res, 429, {
        code: 'rate_limited',
        message: `Please wait ${wait} seconds before requesting another code.`,
        waitSeconds: wait,
      });
    }
    if (cnt >= 10) {
      return json(res, 429, {
        code: 'rate_limited',
        message: 'Too many code requests right now. Please wait 15 minutes and try again.',
        waitSeconds: 900,
      });
    }

    await authDb.query(
      `insert into auth.phone_otp_rate (phone_e164, device_key) values ($1, $2)`,
      [rawPhone, deviceKey],
    );

    const { rows: gRows } = await authDb.query(
      `select g.id, g.school_id, g.full_name, s.name as school_name
       from public.guardians g
       join public.schools s on s.id = g.school_id
       where g.phone_e164 = $1
       limit 1`,
      [rawPhone],
    );

    if (gRows[0]) {
      const code = String(randomInt(100000, 999999));
      const codeHash = createHash('sha256').update(`${rawPhone}:${code}`).digest('hex');
      await authDb.query(
        `insert into auth.phone_otps (phone_e164, code_hash, expires_at)
         values ($1, $2, now() + interval '5 minutes')`,
        [rawPhone, codeHash],
      );
      await sendSms({
        to: rawPhone,
        senderName: gRows[0].school_name,
        message: `Your EduTrack parent verification code is ${code}. Valid for 5 minutes. Never share this code.`,
      }).catch((e) => console.error('[sms] parent otp error:', e.message));

      await authDb.query(
        `insert into public.outbox (school_id, channel, to_address, template_key, payload, status, provider_ref, idempotency_key)
         values ($1, 'sms', $2, 'parent_otp', jsonb_build_object('gateway_state', $3::text), 'sent', $4, $5)`,
        [
          gRows[0].school_id,
          rawPhone,
          isSmsConfigured() ? 'live_api' : 'awaiting_sms_api',
          `otp-${Date.now()}`,
          `otp:${rawPhone}:${Date.now()}:${randomBytes(4).toString('hex')}`,
        ],
      );
    }

    // Privacy rule: identical response whether the number exists or not
    return json(res, 200, { ok: true, waitSeconds: 30, expiresInSeconds: 300 });
  }

  if (path === '/verify-phone' && req.method === 'POST') {
    const body = await readBody(req);
    const rawPhone = String(body.phone ?? '').replace(/[\s()-]/g, '').trim();
    const code = String(body.code ?? '').replace(/\D/g, '').trim();
    const deviceLabel = String(body.deviceLabel ?? 'Mobile Browser').slice(0, 80);

    if (!/^\+233[235]\d{8}$/.test(rawPhone)) {
      return json(res, 400, { code: 'invalid_phone', message: 'Enter a valid Ghana +233 phone number.' });
    }
    if (!/^\d{6}$/.test(code)) {
      return json(res, 400, { code: 'invalid_code', message: 'Enter the 6-digit SMS code.' });
    }

    const { rows: gRows } = await authDb.query(
      `select g.id, g.school_id, g.full_name, g.user_id, s.name as school_name
       from public.guardians g
       join public.schools s on s.id = g.school_id
       where g.phone_e164 = $1
       order by g.created_at asc`,
      [rawPhone],
    );

    if (!gRows.length) {
      return json(res, 400, {
        code: 'number_not_recognised',
        message: 'We could not confirm this phone number with the school. Please leave your details below for the office to check.',
      });
    }

    const { rows: otpRows } = await authDb.query(
      `select id, code_hash, attempts, expires_at
       from auth.phone_otps
       where phone_e164 = $1 and used_at is null
       order by created_at desc
       limit 1`,
      [rawPhone],
    );
    const otp = otpRows[0];
    if (!otp || new Date(otp.expires_at).getTime() < Date.now()) {
      return json(res, 400, {
        code: 'code_expired',
        message: 'That verification code has expired or is invalid. Request a new code to continue.',
      });
    }
    if (otp.attempts >= 5) {
      return json(res, 429, {
        code: 'too_many_attempts',
        message: 'Too many wrong attempts on this code. Please wait 2 minutes and request a new code.',
        waitSeconds: 120,
      });
    }

    const candidateHash = createHash('sha256').update(`${rawPhone}:${code}`).digest('hex');
    if (candidateHash !== otp.code_hash) {
      const nextAttempts = otp.attempts + 1;
      await authDb.query(`update auth.phone_otps set attempts = $2 where id = $1`, [otp.id, nextAttempts]);
      const left = Math.max(0, 5 - nextAttempts);
      return json(res, 400, {
        code: 'wrong_code',
        message: left > 0
          ? `That code does not match. ${left} attempt(s) left before waiting for a new code.`
          : 'Too many wrong attempts. Wait 2 minutes and request a new code.',
      });
    }

    await authDb.query(`update auth.phone_otps set used_at = now() where id = $1`, [otp.id]);

    let userId = gRows.find((r) => r.user_id)?.user_id ?? null;
    if (!userId) {
      const { rows: existingUser } = await authDb.query(
        `select id from auth.users where phone = $1 limit 1`,
        [rawPhone],
      );
      if (existingUser[0]) {
        userId = existingUser[0].id;
      } else {
        const phoneHash = createHash('sha256').update(rawPhone).digest('hex').slice(0, 12);
        const synthEmail = `parent.${phoneHash}@parent.edutrack.local`;
        const inserted = await authDb.query(
          `insert into auth.users (instance_id, aud, role, email, phone, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
           values ('00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $1, $2, now(), '{"provider":"sms"}'::jsonb, jsonb_build_object('full_name', $3::text, 'is_parent', true))
           returning id`,
          [synthEmail, rawPhone, gRows[0].full_name],
        );
        userId = inserted.rows[0].id;
      }
    }

    await authDb.query(
      `insert into public.profiles (id, email, full_name, phone_e164)
       select id, email, coalesce($2::text, 'Parent / Guardian'), $3::text
       from auth.users where id = $1
       on conflict (id) do update set
         phone_e164 = coalesce(excluded.phone_e164, public.profiles.phone_e164),
         full_name = coalesce(nullif(public.profiles.full_name, ''), excluded.full_name)`,
      [userId, gRows[0].full_name, rawPhone],
    );

    await authDb.query(
      `update public.guardians set user_id = $1 where phone_e164 = $2 and (user_id is null or user_id = $1)`,
      [userId, rawPhone],
    );

    const { rows: devRows } = await authDb.query(
      `insert into public.parent_devices (user_id, phone_e164, device_label, user_agent, is_trusted, last_active_at)
       values ($1, $2, $3, $4, true, now())
       returning id`,
      [userId, rawPhone, deviceLabel, String(req.headers['user-agent'] ?? '').slice(0, 200)],
    );

    await authDb.query(
      `insert into public.notifications (school_id, user_id, type, title, body)
       values ($1, $2, 'security', 'New Device Signed In', $3)`,
      [gRows[0].school_id, userId, `Signed in on ${deviceLabel}. If this wasn't you, sign out all devices in Account settings.`],
    );

    const sess = await issueSession(userId);
    return json(res, 200, { ...sess, device_id: devRows[0]?.id ?? null });
  }

  if (path === '/recover' && req.method === 'POST') {
    const body = await readBody(req);
    const email = String(body.email ?? '').trim().toLowerCase();
    if (email) {
      const { rows } = await authDb.query(
        'select id, email from auth.users where lower(email) = $1',
        [email],
      );
      const u = rows[0];
      if (u) {
        const raw = randomBytes(32).toString('base64url');
        const hash = createHash('sha256').update(raw).digest('hex');
        await authDb.query(
          `insert into auth.recovery_tokens (token_hash, user_id, expires_at)
           values ($1, $2, now() + interval '1 hour')`,
          [hash, u.id],
        );
        const siteUrl = String(body.redirect_to || process.env.SITE_URL || 'http://localhost:5173').replace(/\/+$/, '');
        const resetPath = siteUrl.includes('/reset-password')
          ? `${siteUrl}${siteUrl.includes('?') ? '&' : '?'}token=${encodeURIComponent(raw)}`
          : `${siteUrl}/reset-password?token=${encodeURIComponent(raw)}`;
        const brand = await lookupSchoolBrand({ userId: u.id, email: u.email });
        const { rows: profRows } = await authDb.query(
          `select full_name from public.profiles where id = $1 limit 1`,
          [u.id],
        ).catch(() => ({ rows: [] }));
        const recipientName = profRows[0]?.full_name ?? '';
        const emailContent = buildBrandedEmail({
          schoolName: brand.schoolName,
          heading: 'Reset Your Password',
          recipientName,
          paragraphs: [
            `We received a request to reset the password for your ${brand.schoolName} staff account (${u.email}).`,
            'Use the button below to choose a new password.',
          ],
          ctaLabel: 'Choose New Password',
          ctaUrl: resetPath,
          securityNote: 'This link expires in 1 hour. If you did not request a password reset, you can safely ignore this message.',
        });
        await sendMail({
          to: u.email,
          subject: `${brand.schoolName} — Password Reset Request`,
          fromName: emailContent.fromName,
          replyTo: brand.schoolEmail,
          text: emailContent.text,
          html: emailContent.html,
        }).catch((e) => console.error('[mail] recover send failed:', e.message));
      }
    }
    // Always 200 — never reveal whether the address exists.
    return json(res, 200, {});
  }

  if (path === '/recover/confirm' && req.method === 'POST') {
    const body = await readBody(req);
    const hash = createHash('sha256')
      .update(String(body.token ?? ''))
      .digest('hex');
    const { rows } = await authDb.query(
      `update auth.recovery_tokens set used_at = now()
        where token_hash = $1 and used_at is null and expires_at > now()
        returning user_id`,
      [hash],
    );
    if (!rows.length) {
      return gotrueError(res, 400, 'Invalid or expired reset token', 'invalid_token');
    }
    return json(res, 200, await issueSession(rows[0].user_id));
  }

  if (path === '/user' && req.method === 'PUT') {
    const claims = bearer(req) ? verifyJwt(bearer(req)) : null;
    if (!claims?.sub) return gotrueError(res, 401, 'invalid JWT', 'bad_jwt');
    const body = await readBody(req);
    if (body.password) {
      await authDb.query(
        `update auth.users set encrypted_password = crypt($2, gen_salt('bf')), updated_at = now() where id = $1`,
        [claims.sub, body.password],
      );
    }
    if (body.data) {
      await authDb.query(
        `update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data,'{}'::jsonb) || $2::jsonb, updated_at = now() where id = $1`,
        [claims.sub, JSON.stringify(body.data)],
      );
    }
    const session = await issueSession(claims.sub);
    return json(res, 200, { ...session.user });
  }

  // MFA endpoints
  if (path === '/factors' && req.method === 'GET') {
    const claims = bearer(req) ? verifyJwt(bearer(req)) : null;
    if (!claims?.sub) return gotrueError(res, 401, 'invalid JWT', 'bad_jwt');
    
    const { rows } = await authDb.query(
      `select id, factor_type, friendly_name, created_at, updated_at
         from auth.mfa_factors where user_id = $1`,
      [claims.sub],
    );
    
    return json(res, 200, {
      totp: rows.map(r => ({
        id: r.id,
        friendly_name: r.friendly_name,
        factor_type: r.factor_type,
        status: 'verified',
        created_at: r.created_at,
        updated_at: r.updated_at,
      })),
    });
  }

  if (path === '/factors' && req.method === 'POST') {
    const claims = bearer(req) ? verifyJwt(bearer(req)) : null;
    if (!claims?.sub) return gotrueError(res, 401, 'invalid JWT', 'bad_jwt');
    
    const body = await readBody(req);
    const factorType = body.factor_type ?? 'totp';
    
    if (factorType !== 'totp') {
      return gotrueError(res, 400, 'Only TOTP is supported in dev stack', 'unsupported_factor_type');
    }
    
    // Check if user already has a TOTP factor
    const { rows: existing } = await authDb.query(
      `select id from auth.mfa_factors where user_id = $1 and factor_type = 'totp'`,
      [claims.sub],
    );
    
    if (existing.length > 0) {
      return gotrueError(res, 400, 'TOTP factor already exists', 'factor_exists');
    }
    
    const secret = generateTotpSecret();
    const { rows } = await authDb.query(
      `insert into auth.mfa_factors (user_id, factor_type, secret, friendly_name)
       values ($1, $2, $3, $4)
       returning id, created_at, updated_at`,
      [claims.sub, factorType, secret, body.friendly_name ?? 'Authenticator App'],
    );
    
    const accountLabel = encodeURIComponent(claims.email ?? claims.sub);
    const qrCode = `otpauth://totp/EduTrack:${accountLabel}?secret=${secret}&issuer=EduTrack`;
    
    return json(res, 200, {
      id: rows[0].id,
      type: 'totp',
      totp: {
        qr_code: qrCode,
        secret: secret,
        uri: qrCode,
      },
    });
  }

  if (path.startsWith('/factors/') && req.method === 'DELETE') {
    const claims = bearer(req) ? verifyJwt(bearer(req)) : null;
    if (!claims?.sub) return gotrueError(res, 401, 'invalid JWT', 'bad_jwt');
    
    const factorId = path.replace('/factors/', '');
    const { rowCount } = await authDb.query(
      `delete from auth.mfa_factors where id = $1 and user_id = $2`,
      [factorId, claims.sub],
    );
    
    if (rowCount === 0) {
      return gotrueError(res, 404, 'Factor not found', 'factor_not_found');
    }
    
    return json(res, 200, { id: factorId });
  }

  if (path.startsWith('/factors/') && path.endsWith('/challenge') && req.method === 'POST') {
    const claims = bearer(req) ? verifyJwt(bearer(req)) : null;
    if (!claims?.sub) return gotrueError(res, 401, 'invalid JWT', 'bad_jwt');
    
    const factorId = path.replace('/factors/', '').replace('/challenge', '');
    const { rows } = await authDb.query(
      `select id from auth.mfa_factors where id = $1 and user_id = $2`,
      [factorId, claims.sub],
    );
    
    if (rows.length === 0) {
      return gotrueError(res, 404, 'Factor not found', 'factor_not_found');
    }
    
    // Generate a challenge ID (in production would be stored and expire)
    const challengeId = randomUUID();
    
    return json(res, 200, {
      id: challengeId,
      expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(), // 5 minutes
    });
  }

  if (path.startsWith('/factors/') && path.endsWith('/verify') && req.method === 'POST') {
    const claims = bearer(req) ? verifyJwt(bearer(req)) : null;
    if (!claims?.sub) return gotrueError(res, 401, 'invalid JWT', 'bad_jwt');
    
    const factorId = path.replace('/factors/', '').replace('/verify', '');
    const body = await readBody(req);
    const code = body.code;
    
    if (!code || code.length !== 6) {
      return gotrueError(res, 400, 'Invalid code format', 'invalid_code');
    }
    
    const { rows } = await authDb.query(
      `select secret from auth.mfa_factors where id = $1 and user_id = $2`,
      [factorId, claims.sub],
    );
    
    if (rows.length === 0) {
      return gotrueError(res, 404, 'Factor not found', 'factor_not_found');
    }
    
    const isValid = verifyTotp(rows[0].secret, code);
    
    if (!isValid) {
      return gotrueError(res, 400, 'Invalid TOTP code', 'invalid_totp');
    }
    
    // Issue an aal2 session
    const session = await issueSession(claims.sub);
    // Upgrade the JWT to aal2
    const now = Math.floor(Date.now() / 1000);
    const upgradedToken = signJwt({
      iss: 'edutrack-dev',
      sub: claims.sub,
      aud: 'authenticated',
      role: 'authenticated',
      aal: 'aal2',
      email: claims.email,
      app_metadata: claims.app_metadata ?? {},
      user_metadata: claims.user_metadata ?? {},
      iat: now,
      exp: now + ACCESS_TTL,
    });
    
    return json(res, 200, {
      ...session,
      access_token: upgradedToken,
    });
  }

  // Admin: create auth user (for invite flow) - requires service_role or users.invite
  if (path === '/admin/users' && req.method === 'POST') {
    const claims = bearer(req) ? verifyJwt(bearer(req)) : null;
    if (!claims?.sub && claims?.role !== 'service_role') {
      return gotrueError(res, 401, 'invalid JWT', 'bad_jwt');
    }
    if (claims.role !== 'service_role') {
      const { rows: permRows } = await authDb.query(
        `select 1
         from public.school_memberships m
         join public.membership_roles mr on mr.membership_id = m.id and mr.school_id = m.school_id
         join public.role_permissions rp on rp.role_id = mr.role_id
         where m.user_id = $1 and m.status = 'active' and rp.permission_key = 'users.invite'
         limit 1`,
        [claims.sub],
      );
      if (!permRows.length) {
        return gotrueError(res, 403, 'missing permission: users.invite', 'not_admin');
      }
    }
    
    const body = await readBody(req);
    const { email, password, full_name } = body;
    
    if (!email || !password) {
      return gotrueError(res, 400, 'email and password are required', 'missing_fields');
    }
    
    const userId = randomUUID();
    
    // Create auth user
    await authDb.query(
      `insert into auth.users (id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
       values ($1, $2, crypt($3, gen_salt('bf')), now(), $4, $5, now(), now())`,
      [userId, email, password, JSON.stringify({ provider: 'email' }), JSON.stringify({ full_name: full_name ?? '' })],
    );
    
    return json(res, 200, { id: userId, email });
  }

  // Verify invite / recovery token_hash (used by supabase.auth.verifyOtp)
  if (path === '/verify' && req.method === 'POST') {
    const body = await readBody(req);
    const rawToken = String(body.token_hash ?? body.token ?? '');
    if (!rawToken) return gotrueError(res, 400, 'token_hash is required', 'invalid_token');
    const hash = createHash('sha256').update(rawToken).digest('hex');
    const { rows } = await authDb.query(
      `update auth.recovery_tokens set used_at = now()
        where token_hash = $1 and used_at is null and expires_at > now()
        returning user_id`,
      [hash],
    );
    if (!rows.length) {
      return gotrueError(res, 400, 'Invalid or expired verification token', 'invalid_token');
    }
    await authDb.query(
      `update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now()
        where id = $1`,
      [rows[0].user_id],
    );
    return json(res, 200, await issueSession(rows[0].user_id));
  }

  // Other auth endpoints not implemented
  return gotrueError(res, 404, `auth endpoint not implemented: ${req.method} ${path}`, 'not_found');
}

// ---------------------------------------------------------------------------
// REST shim (PostgREST subset)
// ---------------------------------------------------------------------------
const IDENT = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
const filterOps = new Set(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'in', 'is']);

const fnCache = new Map();
async function fnReturnType(name) {
  if (fnCache.has(name)) return fnCache.get(name);
  const { rows } = await restPool.query(
    `select p.proretset, pg_catalog.format_type(p.prorettype, null) as rt
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = $1
      order by p.oid limit 1`,
    [name],
  );
  const info = rows[0] ?? { proretset: false, rt: 'record' };
  fnCache.set(name, info);
  return info;
}

// Split a function signature's argument list on top-level commas.
function splitTopLevelArgs(s) {
  const parts = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      parts.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur);
  return parts;
}

const fnSigCache = new Map();
// Map of arg name -> declared type for the overload matching `nargs` args.
async function fnArgTypes(name, nargs) {
  const key = `${name}:${nargs}`;
  if (fnSigCache.has(key)) return fnSigCache.get(key);
  const { rows } = await restPool.query(
    `select pg_get_function_arguments(p.oid) as args
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = $1
      order by p.oid`,
    [name],
  );
  let map = {};
  for (const r of rows) {
    const parts = splitTopLevelArgs(r.args ?? '');
    if (parts.length !== nargs) continue;
    const m = {};
    for (const part of parts) {
      const mm = part.trim().match(/^(\w+)\s+(.+?)(?:\s+default\s+.*)?$/i);
      if (mm) m[mm[1].toLowerCase()] = mm[2].trim().toLowerCase();
    }
    map = m;
    break;
  }
  fnSigCache.set(key, map);
  return map;
}

function pgArrayLiteral(arr) {
  return `{${arr
    .map((item) => `"${String(item).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`)
    .join(',')}}`;
}

const pkCache = new Map();
async function pkColumns(client, table) {
  if (pkCache.has(table)) return pkCache.get(table);
  const { rows } = await client.query(
    `select a.attname
       from pg_index i
       join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
      where i.indrelid = ('public.' || quote_ident($1))::regclass and i.indisprimary`,
    [table],
  );
  const cols = rows.map((r) => r.attname);
  pkCache.set(table, cols);
  return cols;
}

/** Run fn inside a transaction impersonating the JWT identity (real RLS). */
async function withIdentity(claims, work) {
  const client = await restPool.connect();
  try {
    await client.query('begin');
    await client.query(`set local role ${claims?.role === 'authenticated' ? 'authenticated' : 'anon'}`);
    if (claims?.sub) {
      await client.query(`set local app.user_id = '${claims.sub}'`);
      await client.query(`set local app.jwt = '${JSON.stringify(claims).replaceAll("'", "''")}'`);
    }
    const result = await work(client);
    await client.query('commit');
    return result;
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

const pgError = (res, e) => {
  const status = e.code === '42501' ? 403 : e.code === 'PGRST' ? 400 : 400;
  json(res, status, {
    code: e.code ?? 'XX000',
    message: e.message,
    details: e.detail ?? null,
    hint: e.hint ?? null,
  });
};

function parseFilters(url) {
  // returns { where: string[], params: any[] } — params start at $1
  const clauses = [];
  const params = [];
  for (const [key, raw] of url.searchParams) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(key)) continue;
    if (!IDENT.test(key)) throw new Error(`invalid filter column: ${key}`);
    const value = decodeURIComponent(raw);
    const dot = value.indexOf('.');
    const op = dot === -1 ? 'eq' : value.slice(0, dot);
    const operand = dot === -1 ? value : value.slice(dot + 1);
    if (!filterOps.has(op)) throw new Error(`unsupported filter operator: ${op}`);
    params.push(operand === '' ? null : operand);
    const p = params.length;
    switch (op) {
      case 'eq': clauses.push(`${key} = $${p}`); break;
      case 'neq': clauses.push(`${key} <> $${p}`); break;
      case 'gt': clauses.push(`${key} > $${p}`); break;
      case 'gte': clauses.push(`${key} >= $${p}`); break;
      case 'lt': clauses.push(`${key} < $${p}`); break;
      case 'lte': clauses.push(`${key} <= $${p}`); break;
      case 'like': clauses.push(`${key} like $${p}`); break;
      case 'ilike': clauses.push(`${key} ilike $${p}`); break;
      case 'in': {
        const inner = operand.replace(/^\(|\)$/g, '');
        const items = inner === '' ? [] : inner.split(',').map((s) => s.trim().replace(/^"|"$/g, ''));
        clauses.push(`${key} = any($${p})`);
        params[p - 1] = items;
        break;
      }
      case 'is':
        if (operand === 'null') clauses.push(`${key} is null`);
        else if (operand === 'true' || operand === 'false') clauses.push(`${key} is ${operand}`);
        else clauses.push(`${key} is not distinct from $${p}`);
        break;
    }
  }
  return { clauses, params };
}

function parseOrder(url) {
  const raw = url.searchParams.get('order');
  if (!raw) return '';
  return raw
    .split(',')
    .map((part) => {
      const [col, dir] = part.trim().split('.');
      if (!IDENT.test(col)) throw new Error(`invalid order column: ${col}`);
      const d = dir === 'desc' ? 'desc' : 'asc';
      return `${col} ${d}`;
    })
    .join(', ');
}

function parseSelect(url) {
  const raw = url.searchParams.get('select');
  if (!raw || raw === '*') return '*';
  if (raw.includes('(')) throw new Error('embedded selects are not supported by the dev REST shim');
  const cols = raw.split(',').map((c) => c.trim());
  for (const c of cols) {
    if (c !== '*' && !IDENT.test(c)) throw new Error(`invalid select column: ${c}`);
  }
  return cols.join(', ');
}

async function handleRest(req, res, url, claims) {
  const path = url.pathname.replace(/^\/rest\/v1/, '') || '/';
  if (req.method === 'OPTIONS') return json(res, 204, undefined);

  try {
    // ---- RPC ----
    if (path.startsWith('/rpc/') && req.method === 'POST') {
      const fn = path.slice(5);
      if (!IDENT.test(fn)) throw new Error('invalid function name');
      const body = await readBody(req);
      const args = Object.entries(body ?? {});
      for (const [k] of args) if (!IDENT.test(k)) throw new Error(`invalid arg name: ${k}`);
      const argSql = args.map(([k], i) => `${k} => $${i + 1}`).join(', ');
      const typeMap = await fnArgTypes(fn, args.length);
      const argVals = args.map(([k, v]) => {
        const t = typeMap[k.toLowerCase()] ?? '';
        if (v !== null && typeof v === 'object') {
          if (t === 'json' || t === 'jsonb') return JSON.stringify(v);
          if (Array.isArray(v) && t.endsWith('[]')) return pgArrayLiteral(v);
          // jsonb param receiving an array, or unknown type: send as json text
          if (Array.isArray(v) && v.every((i) => i !== null && typeof i === 'object')) {
            return JSON.stringify(v);
          }
          return JSON.stringify(v);
        }
        return v;
      });
      const info = await fnReturnType(fn);
      const scalarJson = !info.proretset && (info.rt === 'json' || info.rt === 'jsonb');
      const out = await withIdentity(claims, async (client) => {
        const r = await client.query(`select * from public.${fn}(${argSql})`, argVals);
        if (!info.proretset) {
          if (scalarJson) {
            const v = r.rows[0]?.[fn];
            return { kind: 'raw', value: typeof v === 'string' ? JSON.parse(v) : v };
          }
          const col = r.fields[0]?.name ?? fn;
          return { kind: 'scalar', value: r.rows[0]?.[col] };
        }
        if (info.rt !== 'record' && r.fields.length === 1) {
          const col = r.fields[0].name;
          return { kind: 'list', value: r.rows.map((row) => row[col]) };
        }
        return { kind: 'rows', value: r.rows };
      });
      if (out.kind === 'raw') return json(res, 200, out.value);
      if (out.kind === 'scalar') return json(res, 200, out.value);
      return json(res, 200, out.value);
    }

    // ---- table endpoints ----
    const table = path.replace(/^\//, '');
    if (!IDENT.test(table)) throw new Error(`invalid table: ${table}`);

    if (req.method === 'GET') {
      const select = parseSelect(url);
      const { clauses, params } = parseFilters(url);
      const order = parseOrder(url);
      const limit = Math.min(Number(url.searchParams.get('limit') ?? 1000), 10000);
      const offset = Number(url.searchParams.get('offset') ?? 0);
      const where = clauses.length ? ` where ${clauses.join(' and ')}` : '';
      const sql = `select ${select} from public.${table}${where}${order ? ` order by ${order}` : ''} limit ${limit} offset ${offset}`;
      const wantsObject = (req.headers.accept ?? '').includes('vnd.pgrst.object+json');
      const rows = await withIdentity(claims, (client) => client.query(sql, params));
      if (wantsObject) {
        if (!rows.rows.length) return json(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' });
        return json(res, 200, rows.rows[0]);
      }
      return json(res, 200, rows.rows);
    }

    if (req.method === 'POST') {
      const body = await readBody(req);
      const rowsIn = Array.isArray(body) ? body : [body];
      if (!rowsIn.length || typeof rowsIn[0] !== 'object') throw new Error('insert body must be an object');
      const cols = [...new Set(rowsIn.flatMap((r) => Object.keys(r)))];
      for (const c of cols) if (!IDENT.test(c)) throw new Error(`invalid column: ${c}`);
      const prefer = req.headers.prefer ?? '';
      const onConflict = url.searchParams.get('on_conflict');
      const colList = cols.join(', ');
      const tuples = rowsIn
        .map((_, ri) => `(${cols.map((_, ci) => `$${ri * cols.length + ci + 1}`).join(', ')})`)
        .join(', ');
      const values = rowsIn.flatMap((r) => cols.map((c) => (r[c] !== null && typeof r[c] === 'object' ? JSON.stringify(r[c]) : r[c])));
      let sql = `insert into public.${table} (${colList}) values ${tuples}`;
      if (prefer.includes('resolution=merge-duplicates')) {
        const conflictCols = (onConflict ?? (await withIdentity(claims, (c) => pkColumns(c, table))).join(','))
          .split(',').map((s) => s.trim());
        for (const c of conflictCols) if (!IDENT.test(c)) throw new Error(`invalid conflict column: ${c}`);
        const updateCols = cols.filter((c) => !conflictCols.includes(c));
        sql += updateCols.length
          ? ` on conflict (${conflictCols.join(', ')}) do update set ${updateCols.map((c) => `${c} = excluded.${c}`).join(', ')}`
          : ` on conflict (${conflictCols.join(', ')}) do nothing`;
      }
      const returning = prefer.includes('return=representation') ? ' returning *' : '';
      const out = await withIdentity(claims, (client) => client.query(`${sql}${returning}`, values));
      if (returning) return json(res, 201, out.rows);
      return json(res, 201, '');
    }

    if (req.method === 'PATCH') {
      const body = await readBody(req);
      const cols = Object.keys(body ?? {});
      if (!cols.length) throw new Error('empty update body');
      for (const c of cols) if (!IDENT.test(c)) throw new Error(`invalid column: ${c}`);
      const { clauses, params } = parseFilters(url);
      if (!clauses.length) throw new Error('PATCH requires at least one filter');
      const setSql = cols.map((c, i) => `${c} = $${i + 1}`).join(', ');
      const values = cols.map((c) => (body[c] !== null && typeof body[c] === 'object' ? JSON.stringify(body[c]) : body[c]));
      const prefer = req.headers.prefer ?? '';
      const sql = `update public.${table} set ${setSql} where ${clauses.join(' and ')}${prefer.includes('return=representation') ? ' returning *' : ''}`;
      const out = await withIdentity(claims, (client) => client.query(sql, [...values, ...params]));
      if (prefer.includes('return=representation')) return json(res, 200, out.rows);
      return json(res, 204, undefined);
    }

    if (req.method === 'DELETE') {
      const { clauses, params } = parseFilters(url);
      if (!clauses.length) throw new Error('DELETE requires at least one filter');
      await withIdentity(claims, (client) =>
        client.query(`delete from public.${table} where ${clauses.join(' and ')}`, params),
      );
      return json(res, 204, undefined);
    }

    return json(res, 405, { message: 'method not allowed' });
  } catch (e) {
    return pgError(res, e);
  }
}

// ---------------------------------------------------------------------------
// Storage shim (local disk under .dev-storage/ with permission + signed URLs)
// ---------------------------------------------------------------------------
const STORAGE_ROOT = resolve(root, '.dev-storage');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function safeStorageTarget(bucket, relPath) {
  if (!/^[a-z0-9-]+$/.test(bucket)) throw new Error('invalid bucket');
  const clean = normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '').replace(/^[/\\]+/, '');
  const full = resolve(STORAGE_ROOT, bucket, clean);
  const bucketDir = resolve(STORAGE_ROOT, bucket);
  if (!full.startsWith(bucketDir)) throw new Error('invalid object path');
  return { full, clean };
}

function readRawBody(req) {
  return new Promise((resolveBuf, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolveBuf(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function extractMultipartFile(buf, contentType) {
  const m = String(contentType ?? '').match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  if (!m) return { data: buf, mime: contentType || 'application/octet-stream' };
  const boundary = m[1] ?? m[2];
  const sep = Buffer.from(`--${boundary}`);
  let pos = buf.indexOf(sep);
  while (pos !== -1) {
    const next = buf.indexOf(sep, pos + sep.length);
    if (next === -1) break;
    const part = buf.subarray(pos + sep.length, next);
    const hdrEnd = part.indexOf(Buffer.from('\r\n\r\n'));
    if (hdrEnd !== -1) {
      const headersText = part.subarray(0, hdrEnd).toString('utf8');
      if (/filename="/i.test(headersText) || /name=""/i.test(headersText)) {
        const ctMatch = headersText.match(/content-type:\s*([^\r\n]+)/i);
        const body = part.subarray(hdrEnd + 4);
        const trimmed = body.length >= 2 && body[body.length - 2] === 13 && body[body.length - 1] === 10
          ? body.subarray(0, body.length - 2)
          : body;
        return { data: trimmed, mime: ctMatch?.[1]?.trim() || 'application/octet-stream' };
      }
    }
    pos = next;
  }
  return { data: buf, mime: 'application/octet-stream' };
}

async function checkStoragePerm(claims, bucket, schoolId, write) {
  if (!claims?.sub) throw Object.assign(new Error('invalid JWT'), { code: '42501' });
  if (!UUID_RE.test(schoolId)) throw Object.assign(new Error('object path must start with school_id/'), { code: '42501' });
  const perm = bucket === 'exports'
    ? 'reports.export'
    : write
      ? 'students.edit'
      : 'students.documents.view';
  const ok = await withIdentity(claims, async (client) => {
    const r = await client.query(`select app.has_permission($1, $2) as ok`, [schoolId, perm]);
    if (r.rows[0]?.ok) return true;
    if (!write && bucket === 'documents') {
      const r2 = await client.query(`select app.has_permission($1, 'students.view') as ok`, [schoolId]);
      return Boolean(r2.rows[0]?.ok);
    }
    return false;
  });
  if (!ok) throw Object.assign(new Error(`missing permission: ${perm}`), { code: '42501' });
}

async function handleStorage(req, res, url, claims) {
  if (req.method === 'OPTIONS') return json(res, 204, undefined);
  const path = url.pathname.replace(/^\/storage\/v1/, '') || '/';

  // Signed download: GET /object/sign/<bucket>/<path>?token=...
  if (req.method === 'GET' && path.startsWith('/object/sign/')) {
    const rest = decodeURIComponent(path.slice('/object/sign/'.length));
    const slash = rest.indexOf('/');
    if (slash === -1) return json(res, 400, { message: 'invalid object path' });
    const bucket = rest.slice(0, slash);
    const objPath = rest.slice(slash + 1);
    const token = url.searchParams.get('token');
    const verified = token ? verifyJwt(token) : null;
    if (!verified || verified.bucket !== bucket || verified.path !== objPath) {
      return json(res, 403, { message: 'invalid or expired signed URL' });
    }
    const { full } = safeStorageTarget(bucket, objPath);
    if (!existsSync(full)) return json(res, 404, { message: 'object not found' });
    const metaPath = `${full}.meta.json`;
    const meta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, 'utf8')) : {};
    const data = readFileSync(full);
    res.writeHead(200, {
      'content-type': meta.mime || 'application/octet-stream',
      'content-length': String(data.length),
      'content-disposition': 'inline',
      'access-control-allow-origin': '*',
    });
    res.end(data);
    return;
  }

  // Create signed URL: POST /object/sign/<bucket>/<path>
  if (req.method === 'POST' && path.startsWith('/object/sign/')) {
    const rest = decodeURIComponent(path.slice('/object/sign/'.length));
    const slash = rest.indexOf('/');
    if (slash === -1) return json(res, 400, { message: 'invalid object path' });
    const bucket = rest.slice(0, slash);
    const objPath = rest.slice(slash + 1);
    const schoolId = objPath.split('/')[0] ?? '';
    await checkStoragePerm(claims, bucket, schoolId, false);
    const { full, clean } = safeStorageTarget(bucket, objPath);
    if (!existsSync(full)) return json(res, 404, { message: 'object not found' });
    const body = await readBody(req);
    const ttl = Math.min(Math.max(Number(body.expiresIn ?? 60), 10), 3600);
    const now = Math.floor(Date.now() / 1000);
    const token = signJwt({ bucket, path: clean, iat: now, exp: now + ttl });
    return json(res, 200, { signedURL: `/object/sign/${bucket}/${clean}?token=${encodeURIComponent(token)}` });
  }

  // Upload object: POST/PUT /object/<bucket>/<path>
  if ((req.method === 'POST' || req.method === 'PUT') && path.startsWith('/object/')) {
    const rest = decodeURIComponent(path.slice('/object/'.length));
    const slash = rest.indexOf('/');
    if (slash === -1) return json(res, 400, { message: 'invalid object path' });
    const bucket = rest.slice(0, slash);
    const objPath = rest.slice(slash + 1);
    const schoolId = objPath.split('/')[0] ?? '';
    await checkStoragePerm(claims, bucket, schoolId, true);
    const { full, clean } = safeStorageTarget(bucket, objPath);
    const upsert = String(req.headers['x-upsert'] ?? '').toLowerCase() === 'true';
    if (existsSync(full) && !upsert && req.method === 'POST') {
      return json(res, 409, { error: 'Duplicate', message: 'The resource already exists' });
    }
    const raw = await readRawBody(req);
    const ct = req.headers['content-type'] ?? '';
    const extracted = ct.includes('multipart/form-data')
      ? extractMultipartFile(raw, ct)
      : { data: raw, mime: ct || 'application/octet-stream' };
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, extracted.data);
    writeFileSync(`${full}.meta.json`, JSON.stringify({ mime: extracted.mime, size: extracted.data.length }));
    return json(res, 200, { Key: `${bucket}/${clean}`, Id: clean });
  }

  // Delete object(s): DELETE /object/<bucket>
  if (req.method === 'DELETE' && path.startsWith('/object/')) {
    const bucket = decodeURIComponent(path.slice('/object/'.length)).split('/')[0] ?? '';
    const body = await readBody(req);
    const prefixes = Array.isArray(body.prefixes) ? body.prefixes : [];
    for (const p of prefixes) {
      const schoolId = String(p).split('/')[0] ?? '';
      await checkStoragePerm(claims, bucket, schoolId, true);
      const { full } = safeStorageTarget(bucket, String(p));
      if (existsSync(full)) rmSync(full, { force: true });
      if (existsSync(`${full}.meta.json`)) rmSync(`${full}.meta.json`, { force: true });
    }
    return json(res, 200, prefixes.map((name) => ({ name })));
  }

  return json(res, 404, { message: `storage endpoint not implemented: ${req.method} ${path}` });
}

// ---------------------------------------------------------------------------
// Outbox dispatcher (delivers pending Email + SMS outbox rows)
// ---------------------------------------------------------------------------
let flushingOutbox = false;
let flushPendingAgain = false;
async function flushOutbox() {
  if (flushingOutbox) {
    flushPendingAgain = true;
    return;
  }
  flushingOutbox = true;
  try {
    do {
      flushPendingAgain = false;
      const { rows } = await authDb.query(
      `select o.id, o.school_id, o.channel, o.to_address, o.template_key, o.payload
       from public.outbox o
       where o.channel in ('email', 'sms') and o.status = 'pending' and o.next_attempt_at <= now()
       order by o.created_at asc
       limit 30`,
    );
    const siteUrl = process.env.SITE_URL ?? 'http://localhost:5173';
    for (const row of rows) {
      try {
        const brand = await lookupSchoolBrand({
          schoolId: row.school_id,
          userId: row.payload?.user_id ?? null,
          email: row.channel === 'email' ? row.to_address : null,
        });

        if (row.channel === 'sms') {
          const subjectPart = String(row.payload?.subject ?? '').trim();
          const bodyPart = String(row.payload?.message ?? row.payload?.body ?? '').trim();
          const rawMsg =
            bodyPart || subjectPart || `${brand.schoolName} Notification`;
          const prefixed =
            subjectPart && !rawMsg.toLowerCase().startsWith(subjectPart.toLowerCase())
              ? `[${brand.schoolName}] ${subjectPart}: ${rawMsg}`
              : `[${brand.schoolName}] ${rawMsg}`;
          const smsRes = await sendSms({
            to: row.to_address,
            message: prefixed,
            senderName: brand.schoolName,
          });
          await authDb.query(
            `update public.outbox
             set status = 'sent',
                 provider_ref = $2,
                 payload = coalesce(payload, '{}'::jsonb) || jsonb_build_object(
                   'gateway_state', $3::text,
                   'normalized_to', $4::text
                 ),
                 attempts = attempts + 1,
                 updated_at = now()
             where id = $1`,
            [row.id, smsRes.providerRef, smsRes.gatewayState, smsRes.to],
          );
          continue;
        }

        const { rows: profileLookup } = await authDb.query(
          `select full_name from public.profiles where lower(email) = lower($1) limit 1`,
          [row.to_address],
        ).catch(() => ({ rows: [] }));
        const recipientName = String(
          row.payload?.full_name ?? profileLookup[0]?.full_name ?? '',
        ).trim();

        let subject = `${brand.schoolName} Notification`;
        let emailContent = null;

        if (row.template_key === 'staff_invite') {
          const { rows: uRows } = await authDb.query(
            `select id from auth.users where lower(email) = lower($1) limit 1`,
            [row.to_address],
          );
          if (uRows[0]) {
            const raw = randomBytes(32).toString('base64url');
            const hash = createHash('sha256').update(raw).digest('hex');
            await authDb.query(
              `insert into auth.recovery_tokens (token_hash, user_id, expires_at)
               values ($1, $2, now() + interval '72 hours')`,
              [hash, uRows[0].id],
            );
            const link = `${siteUrl}/accept-invite?token_hash=${encodeURIComponent(raw)}&type=invite`;
            subject = `Invitation to join ${brand.schoolName} on EduTrack`;
            emailContent = buildBrandedEmail({
              schoolName: brand.schoolName,
              heading: 'Staff Portal Invitation',
              recipientName,
              paragraphs: [
                `You have been invited to access the ${brand.schoolName} staff workspace on EduTrack with the account ${row.to_address}.`,
                'Accept your invitation below to activate your profile and set your password.',
              ],
              ctaLabel: 'Accept Invitation',
              ctaUrl: link,
              securityNote: 'This invitation link expires in 72 hours. Contact your school administrator if you need a new link.',
            });
          }
        } else if (row.template_key === 'password_reset') {
          const userId = row.payload?.user_id;
          if (userId) {
            const raw = randomBytes(32).toString('base64url');
            const hash = createHash('sha256').update(raw).digest('hex');
            await authDb.query(
              `insert into auth.recovery_tokens (token_hash, user_id, expires_at)
               values ($1, $2, now() + interval '1 hour')`,
              [hash, userId],
            );
            const link = `${siteUrl}/reset-password?token=${encodeURIComponent(raw)}`;
            subject = `${brand.schoolName} — Password Reset`;
            emailContent = buildBrandedEmail({
              schoolName: brand.schoolName,
              heading: 'Password Reset Requested',
              recipientName,
              paragraphs: [
                `A password reset was initiated for your ${brand.schoolName} staff account (${row.to_address}).`,
                'Click the button below to choose a new password.',
              ],
              ctaLabel: 'Reset Password',
              ctaUrl: link,
              securityNote: 'This link expires in 1 hour. If you did not expect this email, contact your school administrator.',
            });
          }
        } else {
          const bodyText = String(row.payload?.body ?? '').trim();
          subject = String(row.payload?.subject ?? `${brand.schoolName} Notice`);
          if (bodyText) {
            emailContent = buildBrandedEmail({
              schoolName: brand.schoolName,
              heading: subject,
              recipientName,
              paragraphs: bodyText.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean),
            });
          }
        }

        let mailDelivered = false;
        if (isMailConfigured() && emailContent) {
          const r = await sendMail({
            to: row.to_address,
            subject,
            fromName: emailContent.fromName,
            replyTo: brand.schoolEmail,
            text: emailContent.text,
            html: emailContent.html,
          });
          mailDelivered = Boolean(r?.delivered);
        }
        await authDb.query(
          `update public.outbox
           set status = 'sent',
               provider_ref = $2,
               payload = coalesce(payload, '{}'::jsonb) || jsonb_build_object(
                 'gateway_state', $3::text
               ),
               attempts = attempts + 1,
               updated_at = now()
           where id = $1`,
          [
            row.id,
            mailDelivered ? `smtp-${Date.now()}` : `mail-sandbox-${Date.now()}`,
            mailDelivered ? 'smtp_sent' : 'mail_dev_logged',
          ],
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const permanentValidation = msg.toLowerCase().includes('invalid sms recipient');
        await authDb.query(
          `update public.outbox set status = case when $3::boolean or attempts >= 2 then 'failed' else 'pending' end,
             payload = coalesce(payload, '{}'::jsonb) || jsonb_build_object('last_error', $2::text),
             attempts = attempts + 1, next_attempt_at = now() + interval '1 minute', updated_at = now()
           where id = $1`,
          [row.id, msg.slice(0, 200), permanentValidation],
        ).catch(() => {});
        console.error('[outbox] failed row', row.id, msg);
      }
    }
    } while (flushPendingAgain);
  } finally {
    flushingOutbox = false;
  }
}

async function handleRealtimeSse(req, res, url) {
  const token = url.searchParams.get('token') ?? bearer(req);
  const claims = token ? verifyJwt(token) : null;
  if (!claims?.sub) return gotrueError(res, 401, 'valid session token required for realtime stream', 'bad_jwt');

  const { rows: memRows } = await authDb.query(
    `select school_id from public.school_memberships where user_id = $1 and status = 'active'
     union
     select distinct sg.school_id
     from public.guardians g
     join public.student_guardians sg on sg.guardian_id = g.id and sg.school_id = g.school_id
     where g.user_id = $1 and sg.verification_status = 'verified'`,
    [claims.sub],
  );
  const schoolIds = new Set(memRows.map((r) => String(r.school_id)));

  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'access-control-allow-origin': '*',
    'x-accel-buffering': 'no',
  });
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, smsGatewayReady: isSmsConfigured(), emailSmtpReady: isMailConfigured() })}\n\n`);

  const client = { res, userId: String(claims.sub), schoolIds };
  realtimeClients.add(client);

  const heartbeat = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(heartbeat);
      realtimeClients.delete(client);
    }
  }, 25000);
  heartbeat.unref?.();

  req.on('close', () => {
    clearInterval(heartbeat);
    realtimeClients.delete(client);
  });
}

// ---------------------------------------------------------------------------
// Gateway + boot
// ---------------------------------------------------------------------------
const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (req.method === 'OPTIONS') {
      return json(res, 204);
    }
    if (url.pathname === '/realtime/v1/events' && req.method === 'GET') {
      return await handleRealtimeSse(req, res, url);
    }
    if (url.pathname === '/realtime/v1/status' && req.method === 'GET') {
      return json(res, 200, {
        smsGatewayReady: isSmsConfigured(),
        emailSmtpReady: isMailConfigured(),
        connectedClients: realtimeClients.size,
      });
    }
    if (url.pathname.startsWith('/auth/v1')) return await handleAuth(req, res, url);
    if (url.pathname.startsWith('/rest/v1')) {
      const token = bearer(req);
      const claims = token ? verifyJwt(token) : null;
      if (token && !claims) return gotrueError(res, 401, 'invalid JWT', 'bad_jwt');
      const result = await handleRest(req, res, url, claims);
      if (url.pathname.startsWith('/rest/v1/rpc/')) void flushOutbox();
      return result;
    }
    if (url.pathname.startsWith('/storage/v1')) {
      const token = bearer(req);
      const claims = token ? verifyJwt(token) : null;
      if (token && !claims) return gotrueError(res, 401, 'invalid JWT', 'bad_jwt');
      return await handleStorage(req, res, url, claims);
    }
    return json(res, 404, { message: `not found: ${url.pathname}` });
  } catch (e) {
    return pgError(res, e);
  }
});

await authDb.connect();
await realtimeDb.connect();
await realtimeDb.query('listen edutrack_realtime');
realtimeDb.on('notification', (msg) => {
  if (!msg.payload) return;
  let parsed = null;
  try {
    parsed = JSON.parse(msg.payload);
  } catch {
    return;
  }
  const eventStr = `event: db_change\ndata: ${msg.payload}\n\n`;
  for (const client of realtimeClients) {
    if (parsed.table === 'notifications' && parsed.userId && parsed.userId !== client.userId) {
      continue;
    }
    if (parsed.schoolId && client.schoolIds.size > 0 && !client.schoolIds.has(String(parsed.schoolId))) {
      continue;
    }
    try {
      client.res.write(eventStr);
    } catch {
      realtimeClients.delete(client);
    }
  }
});
await restPool.query('select 1');
await authDb.query(
  `create table if not exists auth.recovery_tokens (
     token_hash text primary key,
     user_id uuid not null references auth.users (id) on delete cascade,
     expires_at timestamptz not null,
     used_at timestamptz,
     created_at timestamptz not null default now()
   )`,
);
await authDb.query(
  `create table if not exists auth.phone_otps (
     id uuid primary key default gen_random_uuid(),
     phone_e164 text not null,
     code_hash text not null,
     attempts int not null default 0,
     expires_at timestamptz not null,
     used_at timestamptz,
     created_at timestamptz not null default now()
   )`,
);
await authDb.query(
  `create table if not exists auth.phone_otp_rate (
     id uuid primary key default gen_random_uuid(),
     phone_e164 text not null,
     device_key text not null,
     created_at timestamptz not null default now()
   )`,
);

// Write env files so Vite picks up the local API (gitignored).
for (const app of ['staff', 'parent', 'platform']) {
  const dir = join(root, 'apps', app);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, '.env.local'),
    `VITE_SUPABASE_URL=http://127.0.0.1:${PORT}\nVITE_SUPABASE_ANON_KEY=${anonKey}\n`,
  );
}

setInterval(() => void flushOutbox(), 5000).unref();
void flushOutbox();

server.listen(PORT, () => {
  console.log(`EduTrack dev stack listening on http://127.0.0.1:${PORT}`);
  console.log('  /auth/v1     GoTrue-compatible auth shim (+ /verify)');
  console.log(`  mail/outbox  ${isMailConfigured() ? 'SMTP configured' : 'NOT configured (emails logged only)'}`);
  console.log(`  sms/outbox   ${isSmsConfigured() ? 'Live SMS API configured' : 'Staging mode (SMS API not ready — validated & logged)'}`);
  console.log('  /realtime/v1 Server-Sent Events live Postgres LISTEN/NOTIFY stream');
  console.log('  /rest/v1     PostgREST-subset REST shim (real RLS)');
  console.log('  /storage/v1  Local signed-URL object storage (.dev-storage/)');
  console.log('Wrote VITE_SUPABASE_* to apps/{staff,parent,platform}/.env.local');
  console.log('Restart vite dev servers to pick up env.');
});
