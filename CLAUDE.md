# CLAUDE.md

The web back office of Lumio, a multi-tenant cloud point of sale for retail and counter-service F&B in Indonesia. Built by the web developer, who works with Claude Code. The backend is the `lumio-api` repository.

@CONTRIBUTING.md

## Fixed

Decided by the owner on 11 December 2026, unless a line names another date.

- The web app is part of release 1, next to the Android apps.
- It is the full back office: reports, outlets, catalogue, staff, devices and billing are managed here.
- UI: React with the Lumio Design System, built in this repository from its [Figma library](https://www.figma.com/design/1uZvrveIPF9qCKn9s6m3pY/Lumio-Design-System). It replaces Astryx. Decided by the owner on 18 December 2026.
- The design system's rule against outside libraries covers visual components only: no outside component library or theme. Libraries without a look of their own (router, data fetching, forms, validation, localisation, tests) are allowed. Decided by the owner on 22 December 2026.
- One unstyled accessibility library sits under the Lumio components: React Aria Components (`react-aria-components`). Every pixel still comes from the Lumio tokens. Decided by the owner on 22 December 2026.
- An outside chart library is allowed, as an exception to the rule on visual components. Decided by the owner on 22 December 2026.
- The web app and the API share one origin in the browser, with every API route under `/api`. The API may run on another host behind that origin. Decided by the owner on 22 December 2026.
- Cloudflare serves the files of the web app at `app.lumiopos.com`, and `/api` on that host goes to the API on the VM. Decided by the owner on 24 December 2026.
- Tenants pay the subscription by bank transfer, and Lumio staff mark the invoice paid. The back office shows the plan, the invoices and the bank account. Decided by the owner on 18 December 2026.
- No action needs a supervisor approval. An action the role lacks is refused. Decided by the owner on 17 December 2026.
- The PBJT rate is set per tenant, and an outlet can override it. Decided by the owner on 17 December 2026.
- Sign-in is by email and password only in release 1, without Google. Decided by the owner on 22 December 2026.
- Cloudflare Turnstile guards the sign-up against scripts. Decided by the owner on 24 December 2026.
- The package manager is bun, used for installs and scripts. The decision does not change the build tool: Vite stays and bun's own bundler is not used.
- Billing is web-only. The Android apps show no prices and no purchase links. Decided by the owner on 10 December 2026.
- The Android owner app is read-only at launch. Decided by the owner on 10 December 2026.
- Release 1 retail is simple: single items, one unit and one barcode per item, no customer debt (kasbon). There are no variants, multiple units or price levels.
- Stocked prep items and production batches are phase 2. Release 1 has recipes that are mixed per order only.
- Roles: release 1 ships generic templates (Owner, Manager, Cashier) that a tenant can clone and edit.
- Staff PINs have 6 digits, and easily guessed PINs such as 123456 and 000000 are rejected. An email is required only for people who sign in to the back office (owner, manager). A cashier may have no email.
- Till close in release 1 is the shift close, a day-close report per outlet and business date with totals per tender, and manual matching of non-cash tenders by reference number. A day lock and automatic matching come later.
- The payment gateway and digital receipts are phase 2. Lumio customer service switches them on for a tenant that asks, and a tenant cannot switch them on alone.
- The desktop cashier for Windows and Linux is a separate app built with GPUI, a Rust UI framework, and comes after release 1. It does not run this web app.

## Docs

The index is [docs/README.md](docs/README.md).

- [docs/stack.md](docs/stack.md): the stack of the web back office. Every pick has a status (Fixed, Default or Open, or Constraint when a Fixed pick forces it), defined in that file.
- [docs/open-questions.md](docs/open-questions.md): every point not decided yet. Open points live only there.

## API contract

The API is REST. Its contract is `openapi.json`, generated from the API code, kept in the `lumio-api` repository and served at <https://api.lumiopos.com/openapi.json>. The API serves its routes without a prefix, and the proxy of the web app strips `/api`. Requests and models follow that file. When the app needs something the file does not describe, ask the owner for the API change instead of guessing. The web developer commits the unchanged file of a `lumio-api` release here as `openapi.json`. The rules behind it are in `docs/contract/` of `lumio-api`.

## UI language

Indonesian. Decided by the owner on 22 December 2026. The writing rules are in [docs/stack.md](docs/stack.md), layer 15.

## Run

- `bun run dev`: the app on `http://localhost:5173`. It sends `/api` to an API on `http://127.0.0.1:8080`, which has to run with `LUMIO_WEB_ORIGIN=http://localhost:5173`.
- `bun run gen:api`: regenerates the API client after a change to `openapi.json` or `orval.config.ts`. Commit the result.
- `bun run test:e2e`: browser tests with a mocked API. `bun run test:e2e:real`: browser tests with the released API in Docker, on a developer machine only. Both are described in [e2e/README.md](e2e/README.md).

## Checks

CI runs the same commands on Linux and Windows, and the browser tests on Linux only (`.github/workflows/ci.yml`).

```
bun install
bun lint
bun fmt --check
bun check
bun check -p e2e
bun run test
bun run build
bun run test:e2e
```

- `bun fmt` writes the format and `bun lint --fix` applies the lint fixes. Markdown files are not formatted.
- Unit tests run with `bun run test`. `bun test` starts bun's own test runner.
- The browser tests need `bunx playwright install chromium firefox webkit` once per machine.
- Keep `lint`, `fmt` and `check` out of the `package.json` scripts: a script with that name replaces the bun command.

## Releases

Tags follow `CONTRIBUTING.md`, section "Releases". The version stands in `package.json` as `version`, without the `v`, and the reports of browser errors carry it. The GitHub Release carries no files. Publishing it deploys it to Cloudflare through `.github/workflows/deploy.yml`, and the release is done when that run is green ([docs/deploy.md](docs/deploy.md)).

## Claude Code

- Always loaded: `.claude/rules/git-workflow.md`, `code-quality.md`, `subagents.md`.
- No path rules yet. A path rule is added when the code it governs exists.
- Agents: researcher, research-lead, implementer, designer, reviewer. When to use each is in `.claude/rules/subagents.md`.
