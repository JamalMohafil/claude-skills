# __APP__

NestJS backend that reads and writes __SITE_URL__ through the site's own endpoints, using our account. It signs in by itself.

Every request except `GET /health` needs the header `x-api-key` (`API_KEY` in the settings).

| Endpoint | Does |
|---|---|
| `GET /health` | Is the service up (no key needed) |
| `GET /session` | Login state: `connected`, `code_required` or `blocked`, with the reason |
| `POST /session/connect` | Check the login now; also clears a stop after a failed login |
| `POST /session/verify` | `{ "code": "123456" }`, when a person has to give the code |

Anything that changes data at the site answers `403` until `ALLOW_REAL_CHANGES=on`.

## Server

- First install: `deploy/install.sh root@SERVER`. Later versions: `deploy/deploy.sh root@SERVER` (goes back if the new one is not healthy)
- Settings: `/etc/__APP__.env`. Logs: `journalctl -u __APP__ -f`
- New authenticator key or a manual code: `__APP__-login`
- It listens on `127.0.0.1:__PORT__` only. `deploy/Caddyfile` is the HTTPS entrance.
