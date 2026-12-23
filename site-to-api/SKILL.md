---
name: site-to-api
description: Turn a company website or portal that needs a login into our own backend API (NestJS), using an account the user or their client already has. Covers mapping the site's internal endpoints, automatic login with password and authenticator code, checking the login and signing in again when it drops, reading data, safe writing (create, edit, cancel), several users at once, speed, HTTPS deployment, and a guide for the API's caller. Use it whenever someone wants to connect to, sync with, pull data from, or send orders to a partner, shipping, marketplace or similar portal that has no API, says "use the site's internal endpoints" or "auto login to this site", or wants another portal connected the same way. Also for Arabic requests like "اعملي API لهالموقع", "اربط لي موقع الشركة", "بدي اسحب الطلبات من الموقع", "تسجيل دخول تلقائي للموقع". Not for public pages without a login, or for services that already give the user an API key.
---

# Site to API

The result is a NestJS service that signs in to a company's website like a person would, keeps that login alive, and offers clean endpoints to read and write the user's own data there.

The template in `assets/template` already contains the hard part: login, authenticator codes, session checks, safe parallel work, the lock on real changes, API key, deployment. It was tested against a site that expires logins silently and refuses reused codes. Build on it instead of writing these again; per company you change `src/site/adapter.ts`, and the number and date format in `src/common/parse.ts`.

## 1. Before touching the site

Settle these first, in one message, and skip whatever the user already answered:

1. The site's address, and whose account it is. Work only with an account the user or their client holds, on data that account is meant to see.
2. What to read, and what to change (create, edit, cancel).
3. Who will call the API, and which server it runs on.
4. How the login is confirmed: nothing, authenticator app, email or SMS. For fully automatic login you need the authenticator's **setup key**, not a 6-digit code. An export QR from the app contains it.

Say two things once, briefly: an official API is sturdier, so ask the company if one exists; and the site's terms may forbid automated use, so the company could suspend the account. Then follow the user's decision.

If the site shows a CAPTCHA or a bot wall, stop and tell the user. Do not work around it: the way forward is asking the company for access.

Passwords and keys go into `.env` (mode 600) and the server's settings file, never into code, notes, memory, logs or the guide. If the user pasted them in the chat, suggest changing them when the work is done.

## 2. Start the project

```bash
bash scripts/new-project.sh <folder> <app-name> <https://site-address> [port]
```

Run it from this skill's folder. It copies the template, creates `.env` with a fresh API key, installs and type-checks. Fill in the account in `.env`, keeping the quotes around the password.

## 3. Map the site, then make the login work

Read `references/recon.md`. It explains how to find the endpoints and which questions to answer about the site's behaviour. Do this before writing endpoints: nearly every serious bug in this kind of project comes from an unasked question on that list, and they fail silently. Write the findings to `docs/site-map.md` in the project.

Then write `src/site/adapter.ts`: how to sign in, how to send the code, how to recognise "signed out". Prove the login before going on:

- The first request signs in by itself, and a restart does not sign in again.
- With the session deleted, several requests at once cause exactly **one** sign-in and all get the right data.
- `GET /session` shows a clear reason when something is wrong. Do not try a wrong password or a used code on the real account: the template already handles both, and the site may count failures.

## 4. Reading

One folder per kind of data (`orders`, `invoices`), as shown in `references/patterns.md`. Validate input with zod, return clean typed JSON (ISO dates, `{ amount, currency }`), and leave out the site's internal keys and tokens.

Check against the site: same totals, same first and last rows, several kinds of record, each filter. Read one full pass to find odd records.

## 5. Writing

Read `references/writing.md` before the first write. In short: every write is locked behind `ALLOW_REAL_CHANGES`, needs `confirm: true`, checks before, is sent once, and is checked afterwards in the site's own list.

Never create, change or cancel anything real without the user's clear yes for that specific action. Until then use `dryRun`, and say plainly which writes have never run for real.

## 6. Speed and several users

If something takes more than a few seconds, or more than one person will use it, read `references/speed.md`. Measure every request separately before explaining a delay to the user.

## 7. Deploy and hand over

Read `references/deploy.md`: install on the server, HTTPS, test from outside, and the guide for the person who will call the API.

## Before saying it is done

- [ ] Login, restart, expired login and wrong API key tried on the running service
- [ ] Every endpoint called once with real data and once with bad input
- [ ] Two different slow requests at the same moment give each caller their own answer
- [ ] The lock on real changes answers `403` through the public address
- [ ] No secret in the replies, the logs, the guide or the project folder (except `.env`)
- [ ] Test files and helper processes removed, on the server too
- [ ] The user knows what was never tested for real, what is slow, and what the key gives access to
