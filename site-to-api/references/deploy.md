# Deploy and hand over

## Server

Look before changing anything: what else runs there, which ports are used, whether a web server exists. Tell the user what you install.

- Node 22.12 or newer. If port 3000 is taken, set `PORT` in `.env` and in `deploy/Caddyfile`.
- First time: `deploy/install.sh root@SERVER`. It creates a system user, `/etc/<app>.env` (readable by root only) and the service, then deploys.
- Later: `deploy/deploy.sh root@SERVER`. It builds here, sends only the built files, and goes back to the old version if the new one is not healthy.
- `<app>-login` on the server takes a 6-digit code or a new authenticator key.
- Several SSH commands in a row: open one connection and reuse it (`ssh -M -S /tmp/x.sock -o ControlPersist=20m -fN root@SERVER`, then `SSH_OPTS="-S /tmp/x.sock"`), and close it at the end with `ssh -S /tmp/x.sock -O exit root@SERVER`.

## Public address

The service listens on `127.0.0.1` only. If the client's project runs on the same server, that is enough.

Otherwise put HTTPS in front, because the API key travels with every request. `deploy/Caddyfile` does it with an automatic certificate and hides `/session/*`. Use the client's domain; many hosts also give each server a working hostname (`hostname -f`, then check that it points to the server). Take the current install steps from Caddy's documentation. If the server already runs nginx or another proxy, add a site there instead.

Open it only after checking on the server that the lock on real changes answers `403`; try it with a made-up record number. Then test from another machine: no key and wrong key `401`, a real read, `/session/connect` `404`, plain `http` redirected, the internal port closed.

## Guide for the caller

One Markdown file, written for someone who has never seen the project:

- Address, the `x-api-key` header, and that the key is sent separately and must stay on their server, never in a browser or app
- What is switched off for now
- Endpoints, one example request for each step, what the important fields mean
- Every error code and what to do about it
- Real timings and the timeout they need
- One complete example they can run

Run that example yourself through the public address, exactly as printed in the guide, before sending it. If something ordinary goes wrong (an item that is gone), the example should show how to handle it.

Tell the user what the key gives access to, including any personal data, and how to replace it: change `API_KEY` on the server and restart.
