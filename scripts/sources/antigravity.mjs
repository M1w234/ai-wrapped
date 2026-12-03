// AI Wrapped: Google Antigravity history (the IDE in ~/.gemini/antigravity and the CLI in ~/.gemini/antigravity-cli).
// Each conversation is its own SQLite file whose steps are protobuf blobs; we read only timestamps,
// step kinds, prompt text and model names out of them.
import fs from 'node:fs';
import path from 'node:path';
import { bucket, categorize, dayKey, inc, scorePrompt, scoreReply, projectName, activeFrom, looksAutomated } from '../common.mjs';
import { openDb } from './sqlite.mjs';

const USER_STEP = 14, REPLY_STEP = 15;

function varint(b, i) { let r = 0, s = 0, c; do { c = b[i++]; r += (c & 0x7f) * 2 ** s; s += 7; } while (c >= 0x80 && i < b.length); return [r, i]; }

// Walks a protobuf blob. Calls onInt(path, value) for varints and onBytes(path, buf) for length-delimited fields.
function walk(b, onInt, onBytes, p = [], depth = 0) {
  let i = 0;
  while (i < b.length) {
    let key; [key, i] = varint(b, i);
    const f = Math.floor(key / 8), wt = key & 7;
    if (!f) return false;
    if (wt === 0) { let v; [v, i] = varint(b, i); onInt?.(p.concat(f), v); }
    else if (wt === 2) {
      let l; [l, i] = varint(b, i); if (i + l > b.length) return false;
      const sub = b.subarray(i, i + l); i += l;
      onBytes?.(p.concat(f), sub);
      if (depth < 8 && sub.length > 1) { try { walk(sub, onInt, onBytes, p.concat(f), depth + 1); } catch {} }
    } else if (wt === 1) i += 8; else if (wt === 5) i += 4; else return false;
  }
  return true;
}

const stepTime = meta => { let ts = 0; try { walk(meta, (p, v) => { if (!ts && p.length === 2 && p[0] === 1 && p[1] === 1 && v > 1.6e9 && v < 2.2e9) ts = v * 1000; }); } catch {} return ts; };

// The longest run of readable text in a blob: the prompt or the reply.
function longestText(blob) {
  let best = '';
  try {
    walk(blob, null, (p, sub) => {
      if (sub.length <= best.length || sub.length < 2) return;
      const s = sub.toString('utf8');
      if (s.includes('�')) return;
      let ok = 0; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c >= 32 || c === 10 || c === 9 || c === 13) ok++; }
      if (ok / s.length < 0.97) return;
      if (/^[0-9a-f-]{20,}$/i.test(s) || /^(file|https?):\/\//.test(s)) return;
      best = s;
    });
  } catch {}
  return best;
}

const MODEL_RE = /(Gemini \d[\d.]*(?: (?:Pro|Flash|Neon|Ultra|Nano|Lite|Deep Think))?|Claude (?:Opus|Sonnet|Haiku|Fable|Mythos) \d[\d.]*|GPT-\d[\d.]*(?: (?:Sol|Astra|Terra|Luna|Mini|Codex))?|Kimi K\d[\d.]*|Grok \d[\d.]*)/g;

function readHome(dir, app, year, skip, out, ids, log) {
  const convDir = path.join(dir, 'conversations');
  if (!fs.existsSync(convDir)) return 0;
  const A = out.agg;
  const day = k => (A.days[k] ||= { prompts: 0, msgs: 0, minutes: 0, tokens: 0, sessions: 0 });
  // Workspaces come from the summary index.
  const ws = {};
  const sum = openDb(path.join(dir, 'conversation_summaries.db'));
  if (sum) { try { for (const r of sum.all('select conversation_id, workspace_uris from conversation_summaries')) ws[r.conversation_id] = r.workspace_uris; } catch {} sum.close(); }
  let n = 0;
  for (const f of fs.readdirSync(convDir)) {
    if (!f.endsWith('.db')) continue;
    const id = f.slice(0, -3);
    if (skip.has(id)) continue;
    const db = openDb(path.join(convDir, f));
    if (!db) continue;
    try {
      const S = { times: [], prompts: 0, msgs: 0, text: '', textPrompts: 0, days: new Set(), models: {} };
      for (const r of db.all('select idx, step_type, metadata, step_payload from steps order by idx')) {
        const ts = r.metadata ? stepTime(Buffer.from(r.metadata)) : 0;
        if (!ts || new Date(ts).getFullYear() !== year) continue;
        S.times.push(ts);
        const d = new Date(ts), dk = dayKey(d);
        if (r.step_type === USER_STEP) {
          const text = longestText(Buffer.from(r.step_payload || [])).trim();
          if (!text || looksAutomated(text)) continue;
          S.prompts++; S.days.add(dk);
          if (S.textPrompts < 3) { S.text += ' ' + text.slice(0, 1500); S.textPrompts++; }
          A.prompts++; day(dk).prompts++; A.hours[d.getHours()]++; A.weekdays[d.getDay()]++;
          inc(A.entrypoints, 'antigravity:' + app);
          const words = scorePrompt(A, text);
          if ((!A.firstPrompt || ts < A.firstPrompt.ts) && words >= 3) A.firstPrompt = { ts, text: text.replace(/\s+/g, ' ').slice(0, 160), project: projectName((ws[id] || '').split(/[,\s"[\]]+/).filter(Boolean)[0]), ai: 'antigravity' };
          if (!A.longestPrompt || words > A.longestPrompt.words) A.longestPrompt = { ts, words };
        } else if (r.step_type === REPLY_STEP) {
          S.msgs++; A.assistantTurns++; day(dk).msgs++;
          const text = longestText(Buffer.from(r.step_payload || []));
          if (text) scoreReply(A, text);
        } else inc(A.tools, 'Agent actions');
      }
      for (const r of db.all('select data from gen_metadata')) {
        const s = Buffer.from(r.data || []).toString('latin1');
        const m = s.match(MODEL_RE);
        if (m) { const name = m.sort((a, b) => b.length - a.length)[0].replace(/\s*\(.*$/, '').trim(); inc(S.models, name); }
      }
      if (!S.times.length || !S.prompts) continue;
      S.times.sort((a, b) => a - b);
      const activeMs = activeFrom(S.times, out.wall, day);
      for (const k of S.days) day(k).sessions++;
      // Model names also show up inside prompt text; keep only the ones that ran a real share of the steps.
      const topCount = Math.max(0, ...Object.values(S.models));
      for (const [m, c] of Object.entries(S.models)) if (c >= 2 && c >= topCount * 0.2) (A.models[m.replace(/\.$/, '')] ||= { msgs: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }).msgs += c;
      const model = Object.entries(S.models).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
      ids.push(id); n++;
      A.sessions.push({ id, ai: 'antigravity', app, delegated: false, project: projectName((ws[id] || '').split(/[,\s"[\]]+/).filter(Boolean)[0]) || 'Antigravity',
        start: S.times[0], end: S.times.at(-1), activeMin: Math.round(activeMs / 60000), prompts: S.prompts, msgs: S.msgs, tokens: 0, model,
        cat: categorize(S.text), weekday: new Date(S.times[0]).getDay() });
    } catch { /* unreadable conversation */ } finally { db.close(); }
  }
  return n;
}

export function antigravityIds(home) {
  const out = [];
  for (const d of ['antigravity', 'antigravity-cli']) { try { for (const f of fs.readdirSync(path.join(home, '.gemini', d, 'conversations'))) if (f.endsWith('.db')) out.push(f.slice(0, -3)); } catch {} }
  return out;
}

export function scanAntigravity({ home, year, skip = [], log }) {
  const out = bucket(year), ids = [];
  const sk = new Set(skip);
  const ide = readHome(path.join(home, '.gemini', 'antigravity'), 'Antigravity', year, sk, out, ids, log);
  const cli = readHome(path.join(home, '.gemini', 'antigravity-cli'), 'Antigravity CLI', year, sk, out, ids, log);
  if (!ide && !cli) return null;
  log(`  Antigravity: ${ide + cli} conversations`);
  return { buckets: { antigravity: out }, ids: { antigravity: ids } };
}
