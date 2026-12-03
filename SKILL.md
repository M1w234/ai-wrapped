---
name: ai-wrapped
description: Use when someone says "ai wrapped", "/ai-wrapped", "my AI Wrapped", "my year with AI", "Claude Wrapped" for all my AIs, or asks for a Spotify Wrapped style recap of how they used Claude, Codex, Antigravity, Kimi, Grok Bot, Muse or other AI tools. Reads the local history of every AI it knows on this computer (and on other Macs named in ~/.ai-wrapped.json, over SSH), plus optional claude.ai or ChatGPT exports, then builds a Wrapped-style story page with music, a quiz, an AI lineup, top AI and model reveals, an AI personality and a 1080x1920 share card. Nothing is uploaded.
argument-hint: [--year 2026] [--name Alex] [--remote host=Label] [--chat <claude.ai export>] [--chatgpt <ChatGPT export>] [--local-only]
---

# AI Wrapped

One command turns a person's AI history into a Spotify Wrapped style story: about 30 full-screen slides with a soundtrack, then a share card. Built on Nate Herk's Claude Wrapped (MIT), extended to every AI it can read.

## What it reads

| AI | Where | What it gets |
|---|---|---|
| Claude | `~/.claude/projects/**.jsonl`, `~/.claude/history.jsonl` | prompts, hours, models, tokens, tools, skills, projects |
| Codex | `~/.codex/state_5.sqlite`, `~/.codex/thread_history_1.sqlite` | the same, from Codex's own databases |
| Kimi | `~/.kimi-code/sessions/**/wire.jsonl`, `~/.codex-kimi` | prompts, hours, models, tokens |
| Antigravity | `~/.gemini/antigravity{,-cli}/conversations/*.db` | prompts, hours, Gemini/Claude model names |
| Grok Bot | `~/Library/Application Support/Grok Bot/sand-client-persistence` (the app's local cache: about the last 200 entries per chat) | prompts, hours, days; a floor, marked "Recent chats only" |
| Muse | T3 Code's `~/.t3/userdata/statev2.sqlite` | jobs other AIs sent it |
| Claude app chats | `--chat <claude.ai export zip>` | chats, artifacts |
| ChatGPT | `--chatgpt <ChatGPT export zip>` | chats, models |

T3 Code is counted as an app, not an AI: its Claude and Codex chats are already in those tools' logs, tagged "T3 Code", so nothing is counted twice. Apps whose history lives only in their own cloud (the Grok app, ChatGPT, Perplexity, the Muse app) are named on the lineup slide with no numbers.

Jobs that a script or another AI started (Claude `sdk-*` sessions, `codex exec` and MCP threads, agent-created T3 threads) add to tokens, tools and the "AIs hiring AIs" slide, but never to the person's prompts, hours or receipts.

**Private data stays out.** Local-model chats (opencode, local Qwen) are never read.

## Run it

1. Check Node 22.5 or newer: `node --version`. Older Node still works if the `sqlite3` command exists.
2. Build it. Big histories take a minute or two, so run it in the background if the harness allows and say it's scanning.

   ```bash
   node "<this skill folder>/scripts/wrapped.mjs"
   ```

   - Other Macs: `~/.ai-wrapped.json` lists them (`{"remotes":[{"host":"studio","label":"Mac Studio"}]}`), or pass `--remote host=Label`. The script copies its own scripts to `~/.cache/ai-wrapped` on that Mac, runs the scan there, and brings the results back over SSH. Sessions already counted on this Mac are skipped there. `--local-only` skips other Macs.
   - Exports: pass `--chat <claude.ai zip>` or `--chatgpt <ChatGPT zip>` only when the person gives a path. If they say they downloaded one, find the newest matching zip in Downloads and confirm before using it: it holds their private chats.
   - `--year 2025`, `--name Alex`, `--out <dir>` (default `~/ai-wrapped-output`), `--no-open` work as in Claude Wrapped.
3. Read the JSON written next to the page (`ai-wrapped-<year>.json`) and give a short teaser without spoiling the reveals: how many AIs, total hours, and that a top AI and a personality are waiting. Give the page path and tell them to turn the sound on.
4. If `coverage.partial` is true, say in one line that Claude Code deletes sessions after 30 days by default and `"cleanupPeriodDays": 400` in `~/.claude/settings.json` keeps a full year. Don't change settings for them.

## Share it

`node scripts/share.mjs [--url <public link>]` writes a share-safe copy to `<out>/site/ai-wrapped-<year>/`: no first prompt, project or folder names, connector names or slash commands (add `--hide-skills` to drop skill names too), and noindex. With Google Chrome installed it also draws `og.png` (the 1200x630 iMessage/social preview) and `icon.png`; iMessage needs `--url` (or `shareUrl` in `~/.ai-wrapped.json`) to find the image. Deploy that folder with `vercel deploy --prod --yes` only after the person OKs a public link, and tell them a deleted link can still live on in screenshots or saved copies.

## The story

Cover, intro, **your lineup** (every AI as a card, cloud-only ones named below), first prompt, days active, hours quiz, hours, prompts and words, **top AI** tease and reveal, **month by month** (top AI each month), **crossovers** (days with 2+ AIs), **top model across all AIs**, top projects (with which AIs worked on each), **where the work happened** (apps), **your machines** (when there's more than one Mac), **AIs hiring AIs**, Claude app chats (with an export), skills, toolbox, genres, languages, **AI clock** (each hour colored by the AI you called most), biggest day, receipts, Claude's API-price value, top percent of Claude Code users, AI personality (14 types, including The Conductor and The Loyalist), share card.

Controls: tap right to go forward, left to go back, hold to pause. Arrow keys, space, `p`, `m`. `?mute=1` starts muted, `?demo=1` shows sample data.

## Privacy

Everything runs on the person's own computers. The page shows their first prompt, project folder names and app names. The share card leaves out prompts, projects and chat titles, so it's safe to post.

## Estimates

- Hours are wall-clock minutes with any of your own AI sessions active, gaps over 10 minutes cut, side-by-side sessions counted once. Codex turns count in full because Codex is working the whole time.
- Model share is by session time, because every AI reports it the same way.
- Dollar value covers Claude (Anthropic list prices on exact token counts) and Codex (OpenAI list prices from developers.openai.com/api/docs/pricing, read 12/3/26, in `sources/codex.mjs`). Codex keeps one token total per chat, so the total is split into new, cached and output tokens using the split measured from the newest ~1.5 GB of Codex's detailed logs. Automatic-review tokens and models with no public price stay unpriced; Antigravity, Kimi and Grok Bot aren't priced. "Top %" is a rough guess from Claude spend per day, using Claude Wrapped's original curve.
- "Codex called Claude" counts Codex commands that start a one-shot Claude job (`claude -p`, the `claude-p` wrapper, or scripts passing `['claude','-p']`). "Claude called Codex" counts Claude's `codex exec` commands and Codex MCP calls.
- Codex re-imported some old history in bulk with an import-day timestamp; prompts in bursts over 5 a minute are dropped as imports. Usage monitors that type `/usage` or `/status` into Claude aren't counted as prompts.

## Files

- `scripts/wrapped.mjs`: runs every reader (and other Macs), merges, computes the story, writes the JSON and the page.
- `scripts/collect.mjs`: runs the readers on one computer; with `--json` it prints totals for the remote pass.
- `scripts/sources/*.mjs`: one reader per AI, plus `sqlite.mjs` (read-only SQLite) and the two export readers.
- `scripts/common.mjs`: the AI lineup and colors, genres, receipts, minute maps.
- `assets/template.html`: the story player, music engine and share card. The data is inlined, so the output is one HTML file.
- `assets/logos/`: each AI's logo (LobeHub Icons, MIT; trademarks of their owners). `assets/logos.json` is the same set as data; the template carries a copy.
