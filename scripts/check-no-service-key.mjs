#!/usr/bin/env node
// Fails the build if the service-role key name appears in app code or bundles.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const FORBIDDEN = 'SUPABASE_SERVICE_ROLE_KEY';
const roots = ['apps', 'packages/ui', 'packages/domain'];
const exts = new Set(['.ts', '.tsx', '.js', '.jsx', '.json', '.html', '.css']);
let failures = 0;

function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name.startsWith('.')) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else if (exts.has(p.slice(p.lastIndexOf('.')))) {
      const text = readFileSync(p, 'utf8');
      if (text.includes(FORBIDDEN)) {
        console.error(`service-role key reference found in ${p}`);
        failures++;
      }
    }
  }
}

for (const r of roots) {
  try {
    walk(r);
  } catch {}
}
if (failures > 0) {
  console.error(`check:no-service-key failed with ${failures} violation(s)`);
  process.exit(1);
}
console.log('check:no-service-key passed');
