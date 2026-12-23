# site-to-api: turn a website you log in to into your own API

**The problem:** a company you work with has a portal, but no API. Your data is in there, and the
only way to reach it is a person clicking. You ask your agent to automate it, and you get a script
that works once. Then the login expires, the site answers with an empty list instead of an error,
and nobody notices.

**What this does:** your agent maps the requests the site itself makes and builds a
[NestJS](https://nestjs.com) service around them, using **your own account**. Your other projects
then call clean endpoints.

- **Automatic login**, including authenticator (TOTP) codes. It checks the login, signs in again
  when it drops, and does it once even if ten requests notice at the same moment.
- **Stops after one failed login**, so a wrong password cannot lock the account.
- **Reads** that catch the quiet failures: an expired login that looks like "no results", missing
  pages, numbers and dates in the wrong format.
- **Writes with a lock.** Nothing real is created, changed or cancelled until you switch it on.
  Every write has a dry run, is sent once, and is then checked in the site's own list.
- **Several users at once** without mixing up their results, and fast answers on slow sites.
- **Deployment** with systemd, HTTPS and rollback, plus a guide for whoever will call the API.

## Install

**With the `skills` CLI (Claude Code, Codex, Cursor and others):**
```bash
npx -y skills add JamalMohafil/claude-skills --skill site-to-api --agent claude-code
```

**Or by hand, for all your projects:**
```bash
git clone --depth 1 https://github.com/JamalMohafil/claude-skills /tmp/claude-skills
mkdir -p ~/.claude/skills && cp -R /tmp/claude-skills/site-to-api ~/.claude/skills/
```

You need Node 22.12 or newer and `pnpm`. The server scripts expect Linux with systemd.

## Use

Tell your agent something like:

> Make an API from the portal at https://portal.example.com. I have an account. I want to read our
> orders and be able to cancel one. Log in automatically.

Have ready:

1. The address, and an account you are allowed to use.
2. The authenticator **setup key**, not the 6-digit code, if the site uses one.
3. What to read and what to change.
4. Who will call the API, and on which server.

Put passwords and keys in the project's `.env`, not in the chat.

## What's inside

| Path | What it is |
|---|---|
| [`SKILL.md`](SKILL.md) | The workflow, from the first questions to the hand-off |
| [`references/recon.md`](references/recon.md) | Finding the site's requests, and the questions that reveal its traps |
| [`references/patterns.md`](references/patterns.md) | A complete example: a light read, a slow read, a write |
| [`references/writing.md`](references/writing.md) | Changing real data safely |
| [`references/speed.md`](references/speed.md) | Slow sites and several users |
| [`references/deploy.md`](references/deploy.md) | Server, HTTPS, and the guide for the caller |
| [`assets/template`](assets/template) | The starter project. Per site you mainly write one file, `src/site/adapter.ts` |

## Use it responsibly

- Only with an account you or your client hold, and only for data that account is meant to see.
- Ask for an official API first. It is sturdier, and some sites forbid automated use in their terms
  and may suspend the account.
- It does not get around CAPTCHAs or bot protection. If a site has them, the skill stops and says so.

## Status

The login, session, read and write code was tested end to end against stand-in portals: silent
logouts, single-use codes, a wrong password, an outage, and a site that never answers a write. The
first-install script (`deploy/install.sh`) has not been run on a live server yet, so watch that
step the first time.

MIT license, like the rest of this repo.
