# Speed and several users

## Measure first

The user compares with the website. Time each request to the site separately (opening the search, the results, the details), from the server, more than once, and also when something ran just before. Only then name a cause. "Their site is slow" is a guess until the numbers show it; if you do not know, say so.

Try what could really shorten it: filters the site accepts, smaller result pages, leaving out extra searches. Check that the results stay complete.

## When the site itself is slow

1. **Share answers.** `AnswerCache` joins people asking the same thing and repeats the answer for some minutes. Say in the guide how old an answer can be, and re-check the price before any order.
2. **Show something at once.** Save the last list of each category on disk. With `"quick": true` answer immediately with `ready: false` and that list, without prices (or with the last ones and their time), and let the client ask again every 3 seconds until `ready: true`. If the background work fails, the next call must report it instead of silently starting over.
3. **Do not ask for what you have.** Results often already contain the details.

## Several people at once

Light reads can share one login. Things the site keeps per login cannot: two searches at once on one login can swap results, and nothing looks wrong. So:

1. Test whether the account can be signed in several times (see `recon.md`).
2. If yes, set `SITE_WORKER_LOGINS` (2 or 3 is plenty) and give each search its own login with `pickWorker()`. If no, let them take turns with `readInTurn()`.
3. Check that every answer belongs to its question (dates, category, search text) and refuse it otherwise.
4. Prove it: different searches at the same moment, compare each result with the same search done alone. Look at contents, not only at status codes.

Each login needs its own authenticator code, one per 30 seconds, so several logins take a minute or two to come up after a long stop. They are kept signed in after that.
