# Writing safely

A read that goes wrong can be repeated. A write that goes wrong spends money or cancels a real order, so the design assumes the site will be unclear at the worst moment.

## Every write

1. The client sends either `"dryRun": true` (do all the checks, change nothing) or `"confirm": true`.
2. With `confirm`, `assertRealChangesAllowed(config)` comes before anything reaches the site. It answers `403` until `ALLOW_REAL_CHANGES=on`.
3. Read the record first: it exists, the site offers the action, it was not already done.
4. Send the final request **once**. `site.run()` never repeats it. Do not add a retry.
5. Read the record again from the site's list. The list decides what happened, not the reply page.
6. Log what was done (reference, amount), never the customer's personal data.

If the site does not answer the final request, the outcome is **unknown**: look the order up by reference, and if that does not settle it answer `504` with "do not send it again, check first". `cancel()` in `patterns.md` shows this.

## Creating orders

- Ask for the client's own reference and refuse one that already exists. Because that check and the order are two steps, let only one order run at a time over all logins.
- Ask for `maxPrice` and stop if the price is higher. Prices change between the search and the order.
- Offer `dryRun: true`: every step except the last one. It must leave the site's cart empty, also after an error.
- Empty the cart before starting too, but never one that belongs to an order already sent.
- Refuse what the API cannot do properly (pay by card, special declarations) with a clear `422`, instead of guessing.

## The first real one

Never run it on your own initiative. Propose the smallest reversible test, for example the smallest order that can be cancelled for free: create it, edit it, cancel it. Name the cost if it goes wrong, and wait for a clear yes from the person whose account it is. Until then say plainly that writing has not been tested for real.
