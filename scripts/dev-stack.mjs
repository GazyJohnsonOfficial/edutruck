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
import { createHash, createHmac, timingSafeEqual, randomUUID, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { sendMail, isMailConfigured } from './mail.mjs';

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
// REST shim connects as `authenticator` and SET ROLEs per request (like PostgREST).
const restPool = new pg.Pool({
  ...pgBase,
  user: 'authenticator',
  password: 'edutrack-dev-authenticator',
  max: 10,
});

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
const gotrueError = (res, status, msg, code = 'bad_json') =>
  json(res, status, { code: status, error_code: code, msg });

// ---------------------------------------------------------------------------
// Auth shim (GoTrue subset)
// ---------------------------------------------------------------------------
async function handleAuth(req, res, url) {
  const path = url.pathname.replace(/^\/auth\/v1/, '') || '/';
  const q = url.searchParams;

  if (req.method === 'OPTIONS') return json(res, 204, undefined);

  if (path === '/settings' && req.method === 'GET') return json(res, 200, {});

  if (path === '/token' && req.method === 'POST') {
    const body = await readBody(req);
    const grant = q.get('grant_type');
    if (grant === 'password') {
      const { rows } = await authDb.query(
        `select id from auth.users
          where email = $1
            and encrypted_password = crypt($2, encrypted_password)
            and email_confirmed_at is not null`,
        [body.email, body.password],
      );
      if (!rows.length) return gotrueError(res, 400, 'Invalid login credentials', 'invalid_credentials');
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
        const link = `${process.env.SITE_URL ?? 'http://localhost:5173'}/reset-password?token=${encodeURIComponent(raw)}`;
        await sendMail({
          to: u.email,
          subject: 'Reset your EduTrack password',
          text: `Reset your EduTrack staff password:\n\n${link}\n\nThis link expires in 1 hour. If you did not request this, you can ignore this email.`,
          html: `<p>Reset your EduTrack staff password:</p><p><a href="${link}">Choose a new password</a></p><p>This link expires in 1 hour. If you did not request this, you can ignore this email.</p>`,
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
    
    // Generate QR code data (simplified - in production would use a QR library)
    const qrCode = `otpauth://totp/EduTrack:${claims.sub}?secret=${secret}&issuer=EduTrack`;
    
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

  // Admin: create auth user (for invite flow) - simplified for dev
  if (path === '/admin/users' && req.method === 'POST') {
    const claims = bearer(req) ? verifyJwt(bearer(req)) : null;
    if (!claims?.sub) return gotrueError(res, 401, 'invalid JWT', 'bad_jwt');
    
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
// Gateway + boot
// ---------------------------------------------------------------------------
const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (url.pathname.startsWith('/auth/v1')) return await handleAuth(req, res, url);
    if (url.pathname.startsWith('/rest/v1')) {
      const token = bearer(req);
      const claims = token ? verifyJwt(token) : null;
      if (token && !claims) return gotrueError(res, 401, 'invalid JWT', 'bad_jwt');
      return await handleRest(req, res, url, claims);
    }
    if (url.pathname.startsWith('/storage/v1')) {
      return json(res, 501, { message: 'storage is not implemented in the dev stack' });
    }
    return json(res, 404, { message: `not found: ${url.pathname}` });
  } catch (e) {
    return pgError(res, e);
  }
});

await authDb.connect();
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

// Write env files so Vite picks up the local API (gitignored).
for (const app of ['staff', 'parent', 'platform']) {
  const dir = join(root, 'apps', app);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, '.env.local'),
    `VITE_SUPABASE_URL=http://127.0.0.1:${PORT}\nVITE_SUPABASE_ANON_KEY=${anonKey}\n`,
  );
}

server.listen(PORT, () => {
  console.log(`EduTrack dev stack listening on http://127.0.0.1:${PORT}`);
  console.log('  /auth/v1  GoTrue-compatible auth shim');
  console.log(`  mail      ${isMailConfigured() ? 'SMTP configured' : 'NOT configured (emails logged only)'}`);
  console.log('  /rest/v1  PostgREST-subset REST shim (real RLS)');
  console.log('Wrote VITE_SUPABASE_* to apps/{staff,parent,platform}/.env.local');
  console.log('Restart vite dev servers to pick up env.');
});
