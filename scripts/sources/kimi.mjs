// AI Wrapped: Kimi Code desktop history (~/.kimi-code/sessions/**/wire.jsonl).
import fs from 'node:fs';
import path from 'node:path';
import { bucket, categorize, dayKey, inc, scorePrompt, scoreReply, projectName, activeFrom, looksAutomated } from '../common.mjs';

function wires(root) {
  const out = [];
  const rec = (d, depth) => { let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of es) { const p = path.join(d, e.name); if (e.isDirectory() && depth < 6 && !e.name.startsWith('.')) rec(p, depth + 1); else if (e.name === 'wire.jsonl') out.push(p); } };
  rec(root, 0);
  return out;
}
const sessionOf = f => (f.match(/(session_[0-9a-f-]+)/) || [])[1] || f;

export function kimiIds(home) { return [...new Set(wires(path.join(home, '.kimi-code', 'sessions')).map(sessionOf))]; }

const textOf = c => Array.isArray(c) ? c.filter(b => b && b.type === 'text').map(b => b.text).join('\n') : typeof c === 'string' ? c : '';

export function scanKimi({ home, year, skip = [], log }) {
  const root = path.join(home, '.kimi-code');
  const files = wires(path.join(root, 'sessions'));
  if (!files.length) return null;
  const workDirs = {};
  try { for (const l of fs.readFileSync(path.join(root, 'session_index.jsonl'), 'utf8').split('\n')) { if (!l) continue; const o = JSON.parse(l); workDirs[o.sessionId] = o.workDir; } } catch {}
  const out = bucket(year), A = out.agg, ids = [];
  const day = k => (A.days[k] ||= { prompts: 0, msgs: 0, minutes: 0, tokens: 0, sessions: 0 });
  const sk = new Set(skip);
  const bySession = {};
  for (const f of files) (bySession[sessionOf(f)] ||= []).push(f);
  for (const [id, fl] of Object.entries(bySession)) {
    if (sk.has(id)) continue;
    const S = { times: [], prompts: 0, msgs: 0, text: '', textPrompts: 0, days: new Set(), tokens: 0, models: {} };
    for (const f of fl) {
      const main = /[\\/]agents[\\/]main[\\/]/.test(f);
      for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
        if (!l) continue;
        let o; try { o = JSON.parse(l); } catch { continue; }
        const ts = o.time;
        if (!ts || new Date(ts).getFullYear() !== year) continue;
        if (main) S.times.push(ts);
        const d = new Date(ts), dk = dayKey(d);
        if (o.type === 'turn.prompt' && main && o.origin?.kind === 'user') {
          const text = textOf(o.input).trim();
          if (!text || looksAutomated(text)) continue;
          S.prompts++; S.days.add(dk);
          if (S.textPrompts < 3) { S.text += ' ' + text.slice(0, 1500); S.textPrompts++; }
          A.prompts++; day(dk).prompts++; A.hours[d.getHours()]++; A.weekdays[d.getDay()]++;
          inc(A.entrypoints, 'kimi:Kimi Code');
          const words = scorePrompt(A, text);
          if ((!A.firstPrompt || ts < A.firstPrompt.ts) && words >= 3) A.firstPrompt = { ts, text: text.replace(/\s+/g, ' ').slice(0, 160), project: projectName(workDirs[id]), ai: 'kimi' };
          if (!A.longestPrompt || words > A.longestPrompt.words) A.longestPrompt = { ts, words };
        } else if (o.type === 'usage.record' && o.usage) {
          const u = o.usage, model = String(o.model || 'kimi').replace(/^kimi-code\//, 'kimi-');
          const mm = (A.models[model] ||= { msgs: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 });
          const tok = (u.inputOther || 0) + (u.output || 0) + (u.inputCacheRead || 0) + (u.inputCacheCreation || 0);
          mm.msgs++; mm.total += tok; S.tokens += tok; A.tokensTotal += tok; day(dk).tokens += tok; inc(S.models, model);
        } else if (o.type === 'agent.message.appended' && o.message?.message?.role === 'assistant') {
          const msg = o.message.message;
          const text = textOf(msg.content);
          if (main && text) { S.msgs++; A.assistantTurns++; day(dk).msgs++; }
          if (text) scoreReply(A, text);
          for (const tc of msg.toolCalls || []) { const n = tc?.function?.name || tc?.name; if (n) inc(A.tools, /bash|shell|exec/i.test(n) ? 'Bash' : /edit|write|patch/i.test(n) ? 'Edit' : /read|grep|glob|search_files/i.test(n) ? 'Read' : /web/i.test(n) ? 'WebSearch' : n); }
        } else if (o.type === 'subagent.spawned') A.subagentsSpawned++;
      }
    }
    if (!S.times.length || !S.prompts) continue;
    S.times.sort((a, b) => a - b);
    const activeMs = activeFrom(S.times, out.wall, day);
    for (const k of S.days) day(k).sessions++;
    ids.push(id);
    A.sessions.push({ id, ai: 'kimi', app: 'Kimi Code', delegated: false, project: projectName(workDirs[id]) || 'Kimi Code',
      start: S.times[0], end: S.times.at(-1), activeMin: Math.round(activeMs / 60000), prompts: S.prompts, msgs: S.msgs, tokens: S.tokens,
      model: Object.entries(S.models).sort((a, b) => b[1] - a[1])[0]?.[0] || null, cat: categorize(S.text), weekday: new Date(S.times[0]).getDay() });
  }
  if (!ids.length) return null;
  log(`  Kimi Code: ${ids.length} sessions`);
  return { buckets: { kimi: out }, ids: { kimi: ids } };
}
