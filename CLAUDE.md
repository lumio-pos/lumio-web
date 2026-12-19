# CLAUDE.md

The web back office of Lumio, a multi-tenant cloud point of sale for retail and counter-service F&B in Indonesia. Built by the web developer, who works with Claude Code. The backend is the `lumio-api` repository.

@CONTRIBUTING.md

## Fixed

Decided by the owner on 11 December 2026, unless a line names another date.

- The web app is part of release 1, next to the Android apps.
- It is the full back office: reports, outlets, catalogue, staff, devices and billing are managed here.
- UI: React with the Lumio Design System, Lumio's own design system, built in this repository from the Figma library [Lumio Design System](https://www.figma.com/design/1uZvrveIPF9qCKn9s6m3pY/Lumio-Design-System). It replaces Astryx. Decided by the owner at the team meeting on 18 December 2026.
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

The API is REST. Its contract is `openapi.json`, generated from the API code, kept in the `lumio-api` repository and served at `GET /openapi.json`. Requests and models follow that file. When the app needs something the file does not describe, ask the owner for the API change instead of guessing. How the web developer gets the file is O6 in [docs/open-questions.md](docs/open-questions.md).

## UI language

Not decided yet. It is O2 in [docs/open-questions.md](docs/open-questions.md).

## Checks

Not set up yet. The change that creates the project adds the commands here, and the gates in `CONTRIBUTING.md` use them.

## Releases

Tags follow `CONTRIBUTING.md`, section "Releases". Where the version is set is not set up yet. Who uploads the build to the GitHub Release is T9 in [docs/open-questions.md](docs/open-questions.md).

## Claude Code

- Always loaded: `.claude/rules/git-workflow.md`, `code-quality.md`, `subagents.md`.
- No path rules yet. A path rule is added when the code it governs exists.
- Agents: researcher, research-lead, implementer, designer, reviewer. When to use each is in `.claude/rules/subagents.md`.
