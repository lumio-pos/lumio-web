# CLAUDE.md

The web back office of Lumio, a multi-tenant cloud point of sale for retail and counter-service F&B in Indonesia. Built by the web developer, who works with Claude Code. The backend is the `lumio-api` repository.

@CONTRIBUTING.md

## Fixed

Decided by the owner on 11 December 2026.

- The web app is part of release 1, next to the Android cashier app and the Android owner app.
- It is the full back office: reports, outlets, catalogue, staff, devices and billing are managed here. The Android owner app is read-only at launch.
- UI: React with Meta's Astryx design system and the Neutral theme, used as the library itself.
- Billing is web-only. The Android apps show no prices or purchase links.

## Not decided

- The web framework, the build tool and how the app is hosted. They are researched first. The result goes in `docs/stack.md` and the open points in `docs/open-questions.md`.
- The UI language.

## Docs

Not written yet. `docs/` follows the layout in `CONTRIBUTING.md`, section "Docs".

## API contract

The API is REST. Its contract is `openapi.json`, generated from the API code, kept in the `lumio-api` repository and served at `GET /openapi.json`. Requests and models follow that file. When the app needs something the file does not describe, ask the owner for the API change instead of guessing.

## Checks

Not set up yet. The change that creates the project adds the commands here, and the gates in `CONTRIBUTING.md` use them.

## Releases

Tags follow `CONTRIBUTING.md`, section "Releases". Where the version is set is not set up yet.

## Claude Code

- Always loaded: `.claude/rules/git-workflow.md`, `code-quality.md`, `subagents.md`.
- No path rules yet. A path rule is added when the code it governs exists.
- Agents: researcher, research-lead, implementer, designer, reviewer. When to use each is in `.claude/rules/subagents.md`.
