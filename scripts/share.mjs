#!/usr/bin/env node
// AI Wrapped: makes a share-safe copy of the page for a public link.
// Leaves out what could identify private work: the first prompt's text, project and folder names,
// the longest session's project, connector (MCP) names and slash commands. Adds noindex so search
// engines skip it. Writes <out>/site/ai-wrapped-<year>/ with index.html, vercel.json, and, when
// Google Chrome is installed, og.png (the iMessage/social link preview) and icon.png.
//
//   node share.mjs [--year 2026] [--out <dir>] [--url https://your-link.vercel.app] [--hide-skills] [--full]
//
// Skill names stay (they're part of the story); --hide-skills drops them.
// --url makes the preview image an absolute link, which iMessage needs. It can also live in
// ~/.ai-wrapped.json as "shareUrl". --full keeps everything (for a private link only).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOME = os.homedir();
const tilde = p => String(p).replace(/^~(?=$|\/)/, HOME);
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i === -1 ? d : argv[i + 1]; };
let CFG = {}; try { CFG = JSON.parse(fs.readFileSync(path.join(HOME, '.ai-wrapped.json'), 'utf8')); } catch {}
const YEAR = Number(arg('year', new Date().getFullYear()));
const OUT = path.resolve(tilde(arg('out', CFG.out || '~/ai-wrapped-output')));
const URL_BASE = String(arg('url', CFG.shareUrl || '')).replace(/\/+$/, '');
const FULL = argv.includes('--full');
const HIDE_SKILLS = argv.includes('--hide-skills');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const src = path.join(OUT, `ai-wrapped-${YEAR}.json`);
if (!fs.existsSync(src)) { console.error(`No ${src}. Run wrapped.mjs first.`); process.exit(2); }
const D = JSON.parse(fs.readFileSync(src, 'utf8'));

if (!FULL) {
  D.firstPrompt = null;
  D.projects = [];
  D.mcp = [];
  D.slash = [];
  if (D.longestSession) D.longestSession.project = null;
  if (D.chat?.longest) D.chat.longest.name = null;
  D.totals.projects = undefined;
  for (const m of D.machines || []) m.label = String(m.label || '').replace(/^.*@/, '');
  if (HIDE_SKILLS) D.skills = [];
}

const dir = path.join(OUT, 'site', `ai-wrapped-${YEAR}`); // the folder name becomes the Vercel project name
fs.mkdirSync(dir, { recursive: true });

// ---------- link preview: a 1200x630 image and a home-screen icon, drawn by headless Chrome ----------
const ais = D.ais || [];
const who = D.name && D.name !== 'You' ? D.name : null;
const title = who ? `${who}'s ${YEAR} AI Wrapped` : `My ${YEAR} AI Wrapped`;
const fmt = n => Math.round(n || 0).toLocaleString('en-US');
const statLine = `${ais.length > 1 ? `${ais.length} AIs · ` : ''}${fmt(D.totals?.activeHours)} hours · tap to play`;
const description = `${ais.length > 1 ? `${ais.length} AIs, ` : ''}${fmt(D.totals?.activeHours)} hours, ${fmt(D.totals?.activeDays)} days. Tap through the story.`;

function circles() {
  // Overlapping discs in each AI's color, biggest first, around the play button.
  const cx = 942, cy = 320, list = ais.slice(0, 6);
  return list.map((a, i) => {
    const n = list.length, ang = (i / n) * Math.PI * 2 - Math.PI / 2, r = n > 1 ? 78 : 0, size = 210 - i * 12;
    const x = cx + Math.cos(ang) * r - size / 2, y = cy + Math.sin(ang) * r - size / 2;
    return `<div class="c" style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px;width:${size}px;height:${size}px;background:${a.color}"></div>`;
  }).join('');
}
const og = fs.readFileSync(path.join(HERE, '..', 'assets', 'og.html'), 'utf8')
  .replaceAll('__YEAR__', () => String(YEAR))
  .replace('__KICKER__', () => esc(who ? `${who}'s year with AI` : 'My year with AI'))
  .replace('__PILLS__', () => ais.slice(0, 6).map(a => `<b><i style="background:${a.color}"></i>${esc(a.name)}</b>`).join(''))
  .replace('__STATS__', () => esc(statLine))
  .replace('__CIRCLES__', () => circles());
const icon = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;width:180px;height:180px;background:#161412;overflow:hidden}
  i{position:absolute;border-radius:50%;mix-blend-mode:screen}</style></head><body>
  ${ais.slice(0, 3).map((a, k) => `<i style="left:${[22, 70, 46][k]}px;top:${[40, 40, 78][k]}px;width:${[88, 88, 70][k]}px;height:${[88, 88, 70][k]}px;background:${a.color}"></i>`).join('')}</body></html>`;

const CHROME = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium'].find(p => fs.existsSync(p));
let hasPreview = false;
if (CHROME) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-wrapped-og-'));
  const shot = (html, w, h, out) => {
    const f = path.join(tmp, path.basename(out) + '.html'); fs.writeFileSync(f, html);
    // A throwaway profile, so this never touches the person's own Chrome.
    spawnSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', `--user-data-dir=${path.join(tmp, 'profile')}`,
      '--force-device-scale-factor=1', `--window-size=${w},${h}`, '--virtual-time-budget=6000', `--screenshot=${out}`, 'file://' + f], { stdio: 'ignore', timeout: 60000 });
    return fs.existsSync(out) && fs.statSync(out).size > 1000;
  };
  hasPreview = shot(og, 1200, 630, path.join(dir, 'og.png'));
  shot(icon, 180, 180, path.join(dir, 'icon.png'));
  fs.rmSync(tmp, { recursive: true, force: true });
}
if (!hasPreview) console.error('No link preview image (Google Chrome not found or the render failed).');
if (hasPreview && !URL_BASE) console.error('Pass --url <your link> so iMessage can find the preview image.');

// ---------- the page ----------
const abs = p => (URL_BASE ? `${URL_BASE}/${p}` : p);
const head = [
  '<meta name="robots" content="noindex, nofollow">',
  `<meta property="og:title" content="${esc(title)}">`,
  `<meta property="og:description" content="${esc(description)}">`,
  '<meta property="og:type" content="website">',
  URL_BASE ? `<meta property="og:url" content="${esc(URL_BASE)}/">` : '',
  hasPreview ? `<meta property="og:image" content="${esc(abs('og.png'))}">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:image:alt" content="${esc(title)}">` : '',
  hasPreview ? '<meta name="twitter:card" content="summary_large_image">' : '',
  fs.existsSync(path.join(dir, 'icon.png')) ? '<link rel="apple-touch-icon" href="icon.png">' : '',
].filter(Boolean).join('\n');
const tpl = fs.readFileSync(path.join(HERE, '..', 'assets', 'template.html'), 'utf8')
  .replace('<meta charset="utf-8">', () => '<meta charset="utf-8">\n' + head)
  .replace('<title>AI Wrapped</title>', () => `<title>${esc(title)}</title>`);
const html = tpl.replace('/*__WRAPPED_DATA__*/null', () => JSON.stringify(D).replace(/</g, '\\u003c'));
fs.writeFileSync(path.join(dir, 'index.html'), html);
fs.writeFileSync(path.join(dir, 'vercel.json'), JSON.stringify({ headers: [{ source: '/(.*)', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] }] }, null, 2));
console.log(path.join(dir, 'index.html'));
