#!/usr/bin/env node
// Parent app initial-JS budget: ~170 KB gzipped (blueprint requirement).
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const dist = 'apps/parent/dist/assets';
const BUDGET = 170 * 1024;

let total = 0;
try {
  for (const f of readdirSync(dist)) {
    if (!f.endsWith('.js')) continue;
    total += gzipSync(readFileSync(join(dist, f))).length;
  }
} catch {
  console.log('check:bundle-budget: no parent build found, skipping');
  process.exit(0);
}
if (total > BUDGET) {
  console.error(`parent bundle ${Math.round(total / 1024)} KB gzipped exceeds ${BUDGET / 1024} KB budget`);
  process.exit(1);
}
console.log(`check:bundle-budget passed (${Math.round(total / 1024)} KB gzipped)`);
