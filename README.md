# Claude Skills — @jamal_mohafil

Skills for Claude (and other AI coding agents) built from real problems I hit while building —
every rule in them is a bug that actually happened and got fixed. Each skill is used daily in my
own work.

## Skills

| Skill | What it does |
|---|---|
| [`claude-arabic`](./claude-arabic/) | Makes **Claude Code show Arabic correctly inside VS Code** (connected letters, right-to-left order) on macOS + Windows — one command installs the [Claude Arabic Terminal](https://github.com/JamalMohafil/claude-arabic-terminal) extension, then you just run `arabic claude` |
| [`security-review`](./security-review/) | Recreates Claude Code's `/security-review` in **any** agent — audits your diff/PR for real, exploitable vulnerabilities (injection, auth bypass, secrets, RCE, XSS…) with a strict two-pass false-positive filter, then optionally fixes them |
| [`youtube-chapters`](./youtube-chapters/) | Give any agent a **YouTube link or a video/audio file** and get ready-to-paste **chapter timestamps** — pulls the timed transcript (yt-dlp captions, or Whisper for files/no-caption videos), then segments it into clean chapters. Works in any language, Arabic/RTL included |
| [`video-cut`](./video-cut/) | **Edit videos by chatting with your agent** — drop raw footage in a folder and get `final.mp4` back: cuts filler words, false starts and dead space on word boundaries (30ms fades, no clipped words or pops), color grades, burns subtitles and adds animation overlays. The cutter I use for every reel. Based on [video-use](https://github.com/browser-use/video-use) by Browser Use (MIT). Needs `ffmpeg` + an ElevenLabs API key — see [`install.md`](./video-cut/install.md) |
| [`ship-complete`](./ship-complete/) | Makes your agent **finish a product or feature for real**, so you find as few problems as possible when you test it. Installs enforcement into your project (a stop hook that runs the touched packages' checks and rejects "done" without proof, a skeptical verifier agent, proof packs, a bug ledger), then runs the loop: interview → brief with "Done when" lines in your words → pick from real samples → hour-sized slices proven in a real browser on the real stack → fresh verifier → proof pack → every bug you report becomes a check first. Built from 89 real failures and the 2025–2026 research. Claude Code first; Codex, Cursor and Gemini CLI too |
| [`site-to-api`](./site-to-api/) | Turns a **website you log in to into your own API** when the company has none. Your agent maps the site's internal requests and builds a NestJS service on your account: automatic login with authenticator codes, re-login when it drops, clean reads, and writes that stay locked until you allow them, are sent once and are then checked. Comes with a tested starter project, HTTPS deployment and a guide for whoever calls the API |
| [`agent-starter-kit`](./agent-starter-kit/) | One command installs the essential starter skills + Claude Code plugins/MCPs across 70+ agents |
| [`arabic-design`](./arabic-design/) | Makes AI-generated designs render Arabic correctly — fixes the letter-spacing trap, font fallbacks, clipped diacritics, and RTL/bidi bugs |
| [`content-os-builder`](./content-os-builder/) | Builds you a **personalized content OS** — a local dashboard (Ideas · Radar · Carousels · Stories · Scripts · Calendar · Analytics · Growth) with a trend-radar, an HTML→PNG export engine, and background AI generation. Interviews you first, then generates everything around **your** brand: one machine-readable brand kit every AI surface reads, a validated + deduplicated idea store, and an approve-before-generate review queue |

*(More coming — follow to hear when a new skill drops.)*

## Install

**One skill, for all your projects (global):**
```bash
mkdir -p ~/.claude/skills/arabic-design
curl -o ~/.claude/skills/arabic-design/SKILL.md \
  https://raw.githubusercontent.com/JamalMohafil/claude-skills/main/arabic-design/SKILL.md
```

**Or with the `skills` CLI (works on Claude Code, Codex, Cursor, and 70+ agents):**
```bash
npx -y skills add JamalMohafil/claude-skills --skill arabic-design --agent claude-code
```

Then just use your agent normally — the skill activates automatically when relevant.

---

**Jamal Mohafil** — I build with AI and document everything in Arabic.
[Instagram @jamal_mohafil](https://instagram.com/jamal_mohafil) · [jamalmohafil.com](https://jamalmohafil.com/links)
