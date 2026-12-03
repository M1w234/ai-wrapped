// AI Wrapped: AIs that only T3 Code keeps a record of (Muse today).
// T3 Code's Claude and Codex chats are already in those tools' own logs, tagged "T3 Code", so they are
// not read here. Local-model providers (opencode, local Qwen) are private and always skipped.
import path from 'node:path';
import { bucket, categorize, dayKey, inc, scorePrompt, scoreReply, projectName, activeFrom, looksAutomated } from '../common.mjs';
import { openDb } from './sqlite.mjs';

const ONLY_HERE = { muse: 'muse' }; // T3 provider -> AI key
const textOf = p => { try { const o = JSON.parse(p); return String(o.text ?? o.content?.text ?? (Array.isArray(o.content) ? o.content.map(b => b?.text || '').join('\n') : '') ?? ''); } catch { return ''; } };
const isAgent = p => /"createdBy":"agent"/.test(p || '');

export function t3Ids(home) {
  const db = openDb(path.join(home, '.t3', 'userdata', 'statev2.sqlite'));
  if (!db) return [];
  try { return db.all(`select thread_id from orchestration_v2_projection_threads where default_provider in (${Object.keys(ONLY_HERE).map(k => `'${k}'`).join(',')})`).map(r => r.thread_id); }
  catch { return []; } finally { db.close(); }
}

export function scanT3({ home, year, skip = [], log }) {
  const db = openDb(path.join(home, '.t3', 'userdata', 'statev2.sqlite'));
  if (!db) return null;
  const sk = new Set(skip);
  const res = { buckets: {}, ids: {}, handoffs: {} };
  try {
    const provs = Object.keys(ONLY_HERE).map(k => `'${k}'`).join(',');
    const threads = db.all(`select thread_id, default_provider as prov, payload_json from orchestration_v2_projection_threads where default_provider in (${provs}) and deleted_at is null`);
    for (const t of threads) {
      if (sk.has(t.thread_id)) continue;
      const ai = ONLY_HERE[t.prov];
      const out = (res.buckets[ai] ||= bucket(year)); const A = out.agg;
      const day = k => (A.days[k] ||= { prompts: 0, msgs: 0, minutes: 0, tokens: 0, sessions: 0 });
      const delegated = isAgent(t.payload_json);
      const S = { times: [], spans: [], prompts: 0, msgs: 0, text: '', days: new Set() };
      for (const m of db.all('select role, created_at, payload_json from orchestration_v2_projection_messages where thread_id = ? order by created_at', t.thread_id)) {
        const ts = Date.parse(m.created_at); if (!ts || new Date(ts).getFullYear() !== year) continue;
        S.times.push(ts);
        const text = textOf(m.payload_json).trim(), d = new Date(ts), dk = dayKey(d);
        if (m.role === 'user') {
          S.prompts++; if (S.text.length < 3000) S.text += ' ' + text.slice(0, 1500);
          if (delegated || isAgent(m.payload_json) || !text || looksAutomated(text)) continue;
          A.prompts++; day(dk).prompts++; S.days.add(dk); A.hours[d.getHours()]++; A.weekdays[d.getDay()]++;
          scorePrompt(A, text);
          if (!A.firstPrompt || ts < A.firstPrompt.ts) A.firstPrompt = { ts, text: text.replace(/\s+/g, ' ').slice(0, 160), project: null, ai };
        } else if (m.role === 'assistant') { S.msgs++; A.assistantTurns++; if (text) scoreReply(A, text); }
      }
      for (const r of db.all('select started_at, completed_at from orchestration_v2_projection_provider_turns where thread_id = ?', t.thread_id)) {
        const s = Date.parse(r.started_at), e = Date.parse(r.completed_at) || s; if (s) S.times.push(s, e);
      }
      if (!S.times.length) continue;
      S.times.sort((a, b) => a - b);
      const activeMs = activeFrom(S.times, delegated ? null : out.wall, delegated ? null : day);
      if (!delegated) for (const k of S.days) day(k).sessions++;
      (A.models[ai] ||= { msgs: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }).msgs += S.msgs;
      (res.ids[ai] ||= []).push(t.thread_id);
      if (delegated) inc(res.handoffs, 'to_' + ai);
      A.sessions.push({ id: t.thread_id, ai, app: 'T3 Code', delegated, project: 'T3 Code', start: S.times[0], end: S.times.at(-1),
        activeMin: Math.round(activeMs / 60000), prompts: S.prompts, msgs: S.msgs, tokens: 0, model: ai, cat: categorize(S.text), weekday: new Date(S.times[0]).getDay() });
    }
  } catch (e) { log(`  T3 Code: skipped (${e.message})`); } finally { db.close(); }
  const n = Object.values(res.ids).reduce((a, l) => a + l.length, 0);
  if (!n) return null;
  log(`  T3 Code extras: ${Object.entries(res.ids).map(([k, l]) => `${l.length} ${k}`).join(', ')}`);
  return res;
}
