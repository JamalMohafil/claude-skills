# Mapping the site

Goal: a list of the requests the site itself makes, and an honest picture of how it misbehaves.

## Finding the requests

Use whatever browser tool the user's instructions name. Let the user sign in; do not type their password into a browser. Then do each task once by hand (list, open one, search, start a new order up to the last step) while recording network requests.

Without a browser, a small script with the account from `.env` works too:

- Fetch the pages and the site's own JavaScript, and search for `ajax`, `fetch(`, `/api/`, `.php`, `.aspx`, `action=`, `graphql`.
- Look at hidden form fields and `data-*` attributes: they hold the parameters the page adds silently.
- Prefer the JSON a page loads over reading its HTML.

For each request write down: method and path, all fields, what comes back, and **whether it changes anything**. Send every field the site's own form sends, even ones that look useless; a missing one (currency, region, language) can quietly change prices or results.

### Do no harm while looking

- A GET can act. A plain link to a "cancel" or "confirm" page may do it immediately. Never open an unknown address with cancel, delete, confirm, pay or submit in it; read the code that calls it first.
- Stop before the last step of an order. Everything you start, you undo, and you check that it is undone.
- Keep the pace of a person. A search you abort usually keeps running at their end and slows the site for real users, so let started searches finish.

## Questions to answer about this site

Find these out; do not assume. Each one has caused a wrong result that looked fine. Learn them from normal use, the site's code and its replies, never by provoking failed logins on the real account.

| Question | Why it matters |
|---|---|
| What does **each** endpoint answer when the login has ended? | Often an empty list, public data or a `200` with a login page, not an error |
| How is a code asked for, and can one be used twice? | Assume once only; the template already waits for the next one |
| Does opening another page during the code step cancel the login? | Then nothing may be requested in between |
| How long does an idle login live? | The template checks every 5 minutes |
| Can the account be signed in twice at once? | Decides if `SITE_WORKER_LOGINS` is possible, and if a person using the site gets thrown out |
| What does the site remember per login? | Current search, cart, open form: a second user overwrites the first |
| Does a new search break the results of the older one? | Opening or ordering from the older one then fails |
| Are the ids it gives out unique, also across logins? | Two searches started together can get the same id and swap results |
| Can it answer "nothing found" by mistake? | Ask again once before telling a user there is nothing |
| Are listed items really available? | Some are refused at the last step; that is normal and must be handled |
| Does it cap the page size, or leave rows out when a field is missing? | Lists look complete but are not |
| Which number, date and time zone formats? | `03/04/2027` and `1.234,50` are misread without noticing |
| How long does each request take, first time and repeated? | Decides how the endpoints must be built |

To test "can it be signed in twice", use two separate session files and check that the first is still signed in after the second logs in, that the carts are separate, and that each gets its own results.

## The adapter

`src/site/adapter.ts` needs: `checkPath` (a light address only signed-in users get), `isSignedOut`, `signIn`, `sendCode`.

- Copy the real order of requests: open the login page, keep its cookies and hidden fields, send the form, send the code. Some sites check the password in one request and open the session in another.
- `isSignedOut` must be right for redirects to the login page, `401`, any "please sign in" page that comes with status `200`, and JSON such as `{ "guest": true }`. Look at a signed-out answer of every endpoint you use. It must **not** be true for an outage, or the service would sign in again and again.
- For a site with a token: read it from the reply, set `http.headers = { authorization: ... }`, send `json` instead of `form`, and if the API has a different address, list it in `extraOrigins` and call it with the full address (`https://api.example.com/orders`), because short paths go to the main site.
- Return the site's own words as `reason`. A person reads them in `GET /session`.
- If the user sends the authenticator's **export QR**, it holds an `otpauth-migration://` link. Its `data` is base64 of a protobuf list; field 1 of the right entry is the raw key, which you turn into base32 for `SITE_TOTP_SECRET`. The QR may hold other accounts too: take only this site's key and tell the user to delete the picture.
