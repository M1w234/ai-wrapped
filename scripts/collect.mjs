#!/usr/bin/env node
// AI Wrapped: reads every AI history on this computer into one bucket per AI.
// Run directly with --json to print the buckets (this is how the Mac Studio pass works:
// only these totals travel back over SSH, never the logs themselves).
//
//   node collect.mjs --year 2026 --json [--skip-stdin]
//
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeAgg, mapToIdx } from './common.mjs';
import { scanClaudeCode, claudeIds } from './sources/claude-code.mjs';
import { scanCodex, codexIds } from './sources/codex.mjs';
import { scanAntigravity, antigravityIds } from './sources/antigravity.mjs';
import { scanKimi, kimiIds } from './sources/kimi.mjs';
import { scanT3, t3Ids } from './sources/t3.mjs';
import { scanGrokBot, grokBotIds } from './sources/grokbot.mjs';

// Every session id on this computer, so another computer can skip sessions already counted here.
export function listIds({ home = os.homedir(), year }) {
  return [
    ...claudeIds(home, year), ...codexIds(path.join(home, '.codex'), year), ...codexIds(path.join(home, '.codex-kimi'), year),
    ...antigravityIds(home), ...kimiIds(home), ...t3Ids(home), ...grokBotIds(home),
  ];
}

export function addResult(into, r) {
  if (!r) return into;
  for (const [ai, b] of Object.entries(r.buckets || {})) {
    const t = (into.buckets[ai] ||= { agg: {}, wall: new Uint8Array(b.wall.length) });
    mergeAgg(t.agg, b.agg);
    for (let i = 0; i < b.wall.length; i++) t.wall[i] |= b.wall[i];
  }
  for (const [ai, l] of Object.entries(r.ids || {})) (into.ids[ai] ||= []).push(...l);
  for (const [k, n] of Object.entries(r.handoffs || {})) into.handoffs[k] = (into.handoffs[k] || 0) + n;
  return into;
}

export async function collectAll({ home = os.homedir(), year, skip = [], log = () => {} }) {
  const all = { buckets: {}, ids: {}, handoffs: {} };
  const step = async (name, fn) => { try { addResult(all, await fn()); } catch (e) { log(`  ${name}: skipped (${e.message})`); } };
  await step('Claude Code', () => scanClaudeCode({ home, year, skip, log }));
  await step('Codex', () => scanCodex({ codexHome: path.join(home, '.codex'), year, skip, log }));
  await step('Codex with Kimi', () => scanCodex({ codexHome: path.join(home, '.codex-kimi'), year, ai: 'kimi', skip, log, label: 'Codex with Kimi', appLabel: 'Codex (Kimi model)' }));
  await step('Antigravity', () => scanAntigravity({ home, year, skip, log }));
  await step('Kimi Code', () => scanKimi({ home, year, skip, log }));
  await step('T3 Code', () => scanT3({ home, year, skip, log }));
  await step('Grok Bot', () => scanGrokBot({ home, year, skip, log }));
  return all;
}

// ---------- CLI (used for the remote pass) ----------
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const year = Number(argv[argv.indexOf('--year') + 1]) || new Date().getFullYear();
  const log = (...a) => process.stderr.write(a.join(' ') + '\n');
  let skip = [];
  if (argv.includes('--skip-stdin')) { try { skip = JSON.parse(fs.readFileSync(0, 'utf8') || '[]'); } catch {} }
  const r = await collectAll({ year, skip, log });
  const buckets = Object.fromEntries(Object.entries(r.buckets).map(([ai, b]) => [ai, { agg: b.agg, wall: mapToIdx(b.wall) }]));
  process.stdout.write(JSON.stringify({ host: os.hostname(), year, buckets, ids: r.ids, handoffs: r.handoffs }));
}
