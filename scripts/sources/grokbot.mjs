// AI Wrapped: Grok Bot desktop app history.
// The app keeps a local copy of each chat's most recent entries (about 200 per chat) in
// <app data>/Grok Bot/sand-client-persistence/*.blob, one JSON file per key, with the key base32-encoded
// in the file name. Older messages live only on Grok Bot's servers, so these counts are a floor.
// Only chat files are read; the folder's secrets file is never opened.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bucket, categorize, dayKey, inc, scorePrompt, scoreReply, activeFrom, looksAutomated, GAP_CAP_MS } from '../common.mjs';

const SESSION_GAP_MS = 30 * 60 * 1000; // a new session starts after 30 quiet minutes

function dirs(home) {
  return [
    path.join(home, 'Library', 'Application Support', 'Grok Bot', 'sand-client-persistence'),
    path.join(home, '.config', 'Grok Bot', 'sand-client-persistence'),
    path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'Grok Bot', 'sand-client-persistence'),
  ].filter(d => fs.existsSync(d));
}

function b32(s) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, v = 0; const out = [];
  for (const c of s.toUpperCase()) { const i = A.indexOf(c); if (i < 0) return null; v = (v << 5) | i; bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out).toString('utf8');
}

// [{ chatId, file }] for every cached chat transcript.
function chats(home) {
  const out = [];
  for (const d of dirs(home)) {
    let names; try { names = fs.readdirSync(d); } catch { continue; }
    for (const n of names) {
      if (!n.endsWith('.blob')) continue;
      const key = b32(n.slice(0, -5)) || '';
      const m = key.match(/\.transcript\.replicas\.([^.]+)$/);
      if (m) out.push({ chatId: 'grokbot:' + m[1], file: path.join(d, n) });
    }
  }
  return out;
}

export function grokBotIds(home) { return [...new Set(chats(home).map(c => c.chatId))]; }

const replyText = e => {
  if (e.kind === 'send-message' && e.message?.type === 'text') return String(e.message.content || '');
  if (e.kind === 'message' && e.role === 'assistant') return String(e.content || '');
  return '';
};

export function scanGrokBot({ home = os.homedir(), year, skip = [], log = () => {} }) {
  const list = chats(home);
  if (!list.length) return null;
  const out = bucket(year), A = out.agg, ids = [];
  const day = k => (A.days[k] ||= { prompts: 0, msgs: 0, minutes: 0, tokens: 0, sessions: 0 });
  const sk = new Set(skip);
  for (const { chatId, file } of list) {
    if (sk.has(chatId)) continue;
    let entries; try { entries = JSON.parse(fs.readFileSync(file, 'utf8'))?.value?.entries || []; } catch { continue; }
    // Your own turns: typed messages and what you said on voice calls.
    const mine = [], replies = [];
    for (const e of entries) {
      const ts = e.timestampMs;
      if (!ts || new Date(ts).getFullYear() !== year) continue;
      if (e.kind === 'message' && e.role === 'user') {
        const text = String(e.content || '').trim();
        if (text && !looksAutomated(text)) mine.push({ ts, text });
      } else if (e.kind === 'voice-call') {
        for (const t of e.conversation?.turns || []) if (t.speaker === 'user' && t.atMs) mine.push({ ts: t.atMs, text: String(t.text || '').trim(), voice: true });
      } else if (e.kind === 'user-attachment') {
        inc(A.tools, 'Files');
      } else {
        const text = replyText(e);
        if (text) replies.push({ ts, text });
        if (e.kind === 'send-message' && e.message?.type && e.message.type !== 'text') inc(A.tools, e.message.type === 'widget' ? 'Widgets' : e.message.type === 'email-draft' ? 'Email drafts' : 'Agent actions');
        if (e.kind === 'event' && e.event?.type === 'automation-changed') inc(A.tools, 'Automations');
      }
    }
    if (!mine.length) continue;
    mine.sort((a, b) => a.ts - b.ts);
    // A reply counts toward your time only when it answers you (within 10 minutes of your last turn).
    // Replies from scheduled automations add to words, not to your hours.
    const times = mine.map(m => m.ts);
    let j = 0;
    for (const r of replies.sort((a, b) => a.ts - b.ts)) {
      while (j + 1 < mine.length && mine[j + 1].ts <= r.ts) j++;
      const prev = mine[j].ts <= r.ts ? mine[j].ts : null;
      scoreReply(A, r.text);
      A.assistantTurns++;
      if (prev && r.ts - prev <= GAP_CAP_MS) { times.push(r.ts); day(dayKey(new Date(r.ts))).msgs++; }
    }
    times.sort((a, b) => a - b);
    for (const m of mine) {
      const d = new Date(m.ts), dk = dayKey(d);
      A.prompts++; day(dk).prompts++; A.hours[d.getHours()]++; A.weekdays[d.getDay()]++;
      inc(A.entrypoints, 'grok:Grok Bot');
      if (!m.text) continue;
      const words = scorePrompt(A, m.text);
      if ((!A.firstPrompt || m.ts < A.firstPrompt.ts) && words >= 3 && !m.voice) A.firstPrompt = { ts: m.ts, text: m.text.replace(/\s+/g, ' ').slice(0, 160), project: null, ai: 'grok' };
      if (!A.longestPrompt || words > A.longestPrompt.words) A.longestPrompt = { ts: m.ts, words };
    }
    // Split the chat into sessions at 30-minute gaps, so one long-running chat isn't one giant session.
    let s = null;
    const flush = () => {
      if (!s) return;
      const act = activeFrom(s.times, out.wall, day);
      for (const k of s.days) day(k).sessions++;
      A.sessions.push({ id: `${chatId}:${s.times[0]}`, ai: 'grok', app: 'Grok Bot', delegated: false, project: 'Grok Bot',
        start: s.times[0], end: s.times.at(-1), activeMin: Math.round(act / 60000), prompts: s.prompts, msgs: s.msgs, tokens: 0,
        model: null, cat: categorize(s.text), weekday: new Date(s.times[0]).getDay() });
      s = null;
    };
    const promptAt = new Map(); for (const m of mine) promptAt.set(m.ts, (promptAt.get(m.ts) || []).concat(m));
    for (const ts of times) {
      if (s && ts - s.times.at(-1) > SESSION_GAP_MS) flush();
      s ||= { times: [], days: new Set(), prompts: 0, msgs: 0, text: '', textPrompts: 0 };
      s.times.push(ts);
      const ms = promptAt.get(ts);
      if (ms) { promptAt.delete(ts); for (const m of ms) { s.prompts++; s.days.add(dayKey(new Date(ts))); if (s.textPrompts < 3 && m.text) { s.text += ' ' + m.text.slice(0, 1500); s.textPrompts++; } } }
      else s.msgs++;
    }
    flush();
    ids.push(chatId);
  }
  if (!ids.length) return null;
  log(`  Grok Bot: ${ids.length} chats (recent messages only; older ones stay on Grok Bot's servers)`);
  return { buckets: { grok: out }, ids: { grok: ids } };
}
