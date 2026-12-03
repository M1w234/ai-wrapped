# AI Wrapped

Your year with every AI you use, told like Spotify Wrapped. Type `/ai-wrapped` in Claude Code (or ask Codex for your AI Wrapped), and it turns the history already on your computer into a story: your AI lineup, your top AI, month by month, your top model across all of them, the days you used several at once, the jobs your AIs handed each other, your AI clock, the receipts, and your AI personality, with its own music and a share card at the end.

It reads Claude Code, Codex, Antigravity, Kimi Code, Grok Bot and Muse (through T3 Code), plus claude.ai and ChatGPT exports if you have them. If you run AI work on more than one Mac, it can read those too.

An unofficial fan project, built on Nate Herk's [Claude Wrapped](https://github.com/nateherkai/claude-wrapped). Not affiliated with Anthropic, OpenAI, Google, Moonshot AI, xAI, Meta or Spotify.

![AI Wrapped slides: your lineup, top AI, month by month, crossovers, top model, personality, and the share card](docs/hero.jpg)

## What you'll get

About 30 full-screen slides you tap through like a story, with a soundtrack that builds as the reveals get bigger. These screenshots use sample data from a made-up user, so yours will show your own numbers.

| | | | |
|:---:|:---:|:---:|:---:|
| <img src="docs/cover.jpg" width="180" alt="Cover slide"> | <img src="docs/lineup.jpg" width="180" alt="Every AI you used, as cards"> | <img src="docs/top-ai.jpg" width="180" alt="Your top AI"> | <img src="docs/months.jpg" width="180" alt="Your top AI each month"> |
| Cover | Your lineup | Top AI | Month by month |
| <img src="docs/crossover.jpg" width="180" alt="Days you used two or more AIs"> | <img src="docs/model.jpg" width="180" alt="Top model across every AI"> | <img src="docs/handoffs.jpg" width="180" alt="Jobs your AIs handed each other"> | <img src="docs/clock.jpg" width="180" alt="Your AI clock"> |
| Crossovers | Top model | AIs hiring AIs | AI clock |

Along the way it also covers your first prompt of the year, days active, hours (after a quiz), prompts and words, top projects and which AIs worked on each, the apps you worked in, your machines, skills, tools, genres, languages, your biggest day, the receipts, and what your year would have cost at API prices.

At the end you get your AI personality and a 1080x1920 share card in four colors. The card leaves out your prompts and project names, so it's safe to post.

| | |
|:---:|:---:|
| <img src="docs/persona.jpg" width="180" alt="Your AI personality"> | <img src="docs/summary.jpg" width="180" alt="Share card"> |
| Your AI personality | Share card |

## What it reads

| AI | Where on your computer |
|---|---|
| Claude Code (CLI, desktop app, IDE) | `~/.claude/projects`, `~/.claude/history.jsonl` |
| Codex (CLI and app) | `~/.codex/state_5.sqlite`, `~/.codex/thread_history_1.sqlite` |
| Antigravity (IDE and CLI) | `~/.gemini/antigravity`, `~/.gemini/antigravity-cli` |
| Kimi Code | `~/.kimi-code/sessions` |
| Grok Bot | the app's local chat cache in `~/Library/Application Support/Grok Bot` (recent messages only) |
| Muse | T3 Code's `~/.t3/userdata/statev2.sqlite` |
| Claude app chats | a claude.ai export zip you point it at |
| ChatGPT | a ChatGPT export zip you point it at |

T3 Code shows up as an app, not a separate AI: its Claude and Codex chats are already in those tools' own history, so nothing is counted twice. Grok Bot keeps only about the last 200 messages of each chat on your computer, so its card says "Recent chats only" and its numbers are a floor. Apps that keep history only in their own cloud (the Grok app, ChatGPT, Perplexity) are named on the lineup slide when they're installed, with no numbers.

Jobs that a script or another AI started (for example `claude -p` from Codex, or `codex exec` from Claude) count toward tokens, tools and the "AIs hiring AIs" slide, but not toward your own prompts or hours.

## Install

You need Node 22.5 or newer (`node --version`; get it at [nodejs.org](https://nodejs.org)). Older Node works too if the `sqlite3` command is installed (it comes with macOS). Tested on macOS; Linux should work; Windows is untested.

**Easiest:** open Claude Code and paste this:

```
Install the skill from https://github.com/M1w234/ai-wrapped into my ~/.claude/skills/ai-wrapped folder
```

**Or do it yourself:**

Claude Code:

```bash
git clone https://github.com/M1w234/ai-wrapped ~/.claude/skills/ai-wrapped
```

Codex:

```bash
git clone https://github.com/M1w234/ai-wrapped ~/.codex/skills/ai-wrapped
```

## Run

Start a new Claude Code chat and type:

```
/ai-wrapped
```

In Codex, type `$ai-wrapped` or just ask for your AI Wrapped. It scans your history, builds the page, and opens it in your browser. Turn the sound on and tap through. At the end, pick a color and save your card.

You can also run it yourself:

```bash
node ~/.claude/skills/ai-wrapped/scripts/wrapped.mjs
```

Options: `--year 2025`, `--name Alex`, `--chat <claude.ai export zip>`, `--chatgpt <ChatGPT export zip>`, `--remote host=Label`, `--local-only`, `--out <folder>`, `--no-open`.

The page is saved to `~/ai-wrapped-output/ai-wrapped-<year>.html`. It's one file, so you can open it again any time.

Controls: tap right to go forward, left to go back, hold to pause. Arrow keys, space, `p` (pause) and `m` (mute) work too. Add `?demo=1` to the page address to see the sample data.

## More than one Mac?

If you send AI work to another Mac over SSH (a Mac Studio, a Mac mini), list it in `~/.ai-wrapped.json`:

```json
{ "remotes": [{ "host": "studio", "label": "Mac Studio" }] }
```

`host` is whatever you type after `ssh`. The script copies itself to `~/.cache/ai-wrapped` on that Mac, runs the scan there, and brings the results back over SSH. Nothing goes anywhere else. Sessions it already counted on this Mac are skipped there, and time on both Macs in the same minute counts once. Both Macs need Node.

## Add your Claude app or ChatGPT chats

Your app chats live in the cloud, not on your computer. To add them:

1. **Claude:** on claude.ai or Claude Desktop, go to Settings > Privacy and click "Export data". **ChatGPT:** go to Settings > Data controls and click "Export data".
2. You get an email with a download link. Download the zip right away, because the link expires.
3. Run `/ai-wrapped` and say where the zip is, for example "use my Claude export at ~/Downloads/data-2026-12-01.zip".

You don't need to unzip it.

## Share a link

The page is one HTML file you can send as is. To put it on a public link instead:

```bash
node ~/.claude/skills/ai-wrapped/scripts/share.mjs --url https://your-link.vercel.app
```

That writes a share-safe copy to `~/ai-wrapped-output/site/ai-wrapped-<year>/`. It leaves out your first prompt, project and folder names, connector names and slash commands, and tells search engines not to index it. Your skill names stay, since they're part of the story; add `--hide-skills` to drop them too. With Google Chrome installed it also draws the preview image that iMessage and social apps show. Deploy that folder anywhere static, for example with `vercel deploy --prod` from inside it. Anything you put online can be screenshotted or saved, even after you take it down.

## Privacy

Everything runs on your own computers and nothing is uploaded. The page shows your first prompt of the year, your project folder names and the apps you used. The share card leaves those out, so it's safe to post.

## How the numbers work

- **Hours** are the wall-clock minutes with any of your AI sessions active. Gaps over 10 minutes are cut, and two AIs running in the same minute count once.
- **Top model** is by time, because every AI reports time the same way.
- **API value** prices Claude at Anthropic's list prices on exact token counts, and Codex at OpenAI's list prices. Antigravity, Kimi and Grok Bot aren't priced. Prices live in `scripts/wrapped.mjs` (Claude) and `scripts/sources/codex.mjs` (Codex) if you want to update them.
- **Top %** is a rough guess at where your Claude spend per day ranks, using Claude Wrapped's original curve. It looks at Claude only.

## Want a full year next time?

Claude Code deletes sessions older than 30 days by default. To keep a whole year, add this to `~/.claude/settings.json`:

```json
{ "cleanupPeriodDays": 400 }
```

## Credits and license

Built on [Claude Wrapped](https://github.com/nateherkai/claude-wrapped) by Nate Herk: the story player, music engine, share card and Claude Code reader started there. This version adds the other AIs, other Macs, the lineup, month, crossover, handoff and machine slides, and the share link. The AIS logo from the original isn't included. The AI logos come from [LobeHub Icons](https://github.com/lobehub/lobe-icons) (MIT) and belong to their companies; see [assets/logos/NOTICE.md](assets/logos/NOTICE.md).

MIT. See [LICENSE](LICENSE).
