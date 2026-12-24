# Deploy

Cloudflare serves the files of the web app at `https://app.lumiopos.com` from a Worker named `lumio-web`. `/api/*` on the same host goes past the Worker to Caddy on the VM of the API, which removes the prefix. The reasons are in [stack.md](stack.md), layers 21, 22 and 25.

| File | Holds |
|---|---|
| `wrangler.jsonc` | the settings of the Worker |
| `worker/not-found.ts` | the answer for a file that is not there |
| `public/_headers` | the headers of every file |
| `deploy/app.caddy` | the site for `/api/*` on the VM |
| `.github/workflows/deploy.yml` | the deploy |

## Release

Publishing a GitHub Release that is not a pre-release starts `deploy.yml`. It builds the tagged commit, deploys it and checks that the live page is the one it built. The release is done when that run is green. Publish it at a quiet hour: for a few seconds a person who opens the app can get an empty page ([stack.md](stack.md), layer 21).

## Rollback

`bunx wrangler versions list` shows the last ten versions with their release as the message, and `bunx wrangler rollback <version id>` puts one of them back, files and headers included. Give the id: without one Wrangler takes the deployment before the current one, which is the same release when a deploy ran twice. Both need `bunx wrangler login` with an account that may edit the Worker. A change of `deploy/app.caddy` is not part of it.

## First-time setup

The owner does these steps once, in this order. None of them was run yet. Do them after the release pull request is merged into `main` and before its tag, because publishing the release starts the deploy.

1. **API.** Release a `lumio-api` version after v0.1.0 that takes `turnstileToken` at sign-up (LUM-285), and install its Caddyfile, which defines the two snippets and reads `/etc/caddy/sites/` (`docs/runbook.md` there, "Deploy"). `LUMIO_WEB_ORIGIN` is `https://app.lumiopos.com`, or every sign-in answers 403.
2. **VM.** Check that the origin certificate names the host: `openssl x509 -in /etc/caddy/origin.pem -noout -ext subjectAltName`. Install `deploy/app.caddy` as `/etc/caddy/sites/app.caddy` (root, 0644), run the `caddy validate` of the runbook, then `systemctl reload caddy`.
3. **Worker.** In a checkout of `main`: `bun ci`, `bun run build`, `bunx wrangler login`, `bunx wrangler deploy`. This makes the Worker, because the token of step 7 cannot. It has no address yet.
4. **Web Analytics.** In Web Analytics, Manage site, choose Disable for the zone. Its script changes the page, the Content Security Policy blocks it, and the check of the live page fails. On 22 December 2026 it was still on (runbook of `lumio-api`).
5. **DNS.** Add the record `app` with the same target as `api`, proxied. Until step 6 every page answers 404.
6. **Routes.** In the settings of the zone, Workers Routes, first add `app.lumiopos.com/api/*` with Worker "None", then `app.lumiopos.com/*` with `lumio-web`. The more specific route wins. In the other order the Worker would take the API requests for a moment.
7. **Token.** Make an [account API token](https://developers.cloudflare.com/workers/authorization/workers/) with the role Editor on the Worker `lumio-web` only. It can deploy and roll back, and it cannot change routes or other Workers.
8. **Turnstile.** Add a widget for the hostname `app.lumiopos.com` in the mode Managed. It gives a site key, which is public, and a secret key.
9. **GitHub.** Add a tag ruleset for `v*` that lets only the repository admins create, change and delete such a tag. Then make the environment `production`, allow only the tags `v*` in it, and save the secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` and the variable `TURNSTILE_SITE_KEY` there. Without the ruleset, everyone who can push could tag a commit of their own and get the token.

Then tag and publish the release, and check in a browser:

- `/` and a page below it open after a reload, and the console shows no error.
- `/api/health/ready` answers JSON.
- Sign-in, one save and sign-out work.
- `/sign-up` shows the box of Turnstile without a red line about testing, and the code arrives.

At the end give the secret key of Turnstile to the API (`docs/runbook.md` there). From then on it refuses a sign-up without a token, so it gets the key only when this release is live. Then ask for a sign-up code once more.
