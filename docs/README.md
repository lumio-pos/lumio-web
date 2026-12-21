# Docs

## Start here

- [stack.md](stack.md): the stack of the web back office, layer by layer. Each pick has its version as checked, a status (Fixed, Default or Open, or Constraint when a Fixed pick forces it), risks and sources. The file also lists what the web app needs from the API and what is not established.
- [open-questions.md](open-questions.md): every point not decided yet, grouped by who decides it (the owner, the web developer, the team). Each question has options, a recommendation and the work that waits on it.

## First steps

Assessment: the order below starts with the work that no open question holds back.

1. Read the Fixed list in [CLAUDE.md](../CLAUDE.md). It holds the decisions of the owner.
2. Ask the owner O11 (what "no outside library" covers) and O12 (an unstyled accessibility library). The libraries of the setup depend on the answer.
3. Add the Lumio tokens as CSS variables, the text styles, Plus Jakarta Sans and Phosphor icons (layers 5 to 7). The tokens are a CSS file copied from Figma by hand (layer 6). Dark mode waits on O7.
4. Add TanStack Router (layer 4) and the unit tests (layer 17), with a test step in the CI `check` job. Both wait on O11.
5. Build each Lumio component when the first screen needs it. Components the design system lacks wait on T13.

Work that waits on an open question:

- The generated API client waits on O6 (getting `openapi.json`) and then on the generator spike (D5). The spike also needs a contract with more than the health routes.
- Sign-in and the session wait on O3 (one origin or two), O4 (timeouts), T5 (cookie and CSRF contract), T12 (Google sign-in) and the session routes in the API.
- Forms wait on D6, money fields on T1 and T13, and server field errors on T2.
- The release screen for a locked profile waits on T11, and the role editor defaults on O9.
- List screens wait on T3 and T13. Reports and charts wait on T4, T1 and T13.
- Screen text waits on O2.
- The Caddy file, the headers and the deploy wait on O3, T10 and T9. Error reporting waits on O5.
- The build target and the end-to-end browser list wait on O1. The end-to-end API source waits on T6.
- The billing screens wait on O8.
- The tax settings screen waits on O10 (PBJT per tenant or per outlet).

These docs do not cover the device enrolment flow between the back office and the cashier devices. Ask the owner before building the device screens.

## Research

- [research/astryx-on-the-web.md](research/astryx-on-the-web.md): Astryx research, superseded by the Lumio Design System. Reference only.
- [research/framework-and-build.md](research/framework-and-build.md): a Vite single page app, React Router framework mode, Next.js and TanStack Start compared, routers, StyleX with each option, React 19 and TypeScript 7, Node and package managers, Windows and Linux, and serving on the shared 1 GB host.
- [research/data-auth-and-forms.md](research/data-auth-and-forms.md): the contract today, client generators, TanStack Query, cookie sessions, CSRF and CORS, forms and validation with Astryx inputs, tables, charts, rupiah, dates and time zones, and localisation in Indonesian and English.
- [research/project-structure.md](research/project-structure.md): a feature-based `src/` layout with TanStack Router file routes, compared with bulletproof-react, and import boundaries enforced with `bun lint`. Checked on 21 December 2026.
- [research/component-base.md](research/component-base.md): shadcn/ui with Tailwind compared with React Aria Components, Base UI and Radix styled with CSS Modules, as the base of the Lumio components. Waits on O11 and O12. Checked on 21 December 2026.
- [research/quality-hosting-and-delivery.md](research/quality-hosting-and-delivery.md): unit, component and end-to-end testing, lint and format, type checking, GitHub Actions, serving the built app with Caddy, axum or nginx, the Content Security Policy and StyleX, other security headers, browser targets, error reporting and the release artefact.

## How to read

- Research files date from 11 December 2026, except those that name a later date. Where they differ from [stack.md](stack.md) or [open-questions.md](open-questions.md), those two files take precedence.

- A sentence marked "assessment" is a judgement, not a sourced fact.
- The stack and its sources were checked on 11 December 2026. Items marked "not checked" or "not established" were not confirmed. Package sizes were not checked again that day, and the facts about the API and the virtual machine were not checked against a web page or the API code.
- In [open-questions.md](open-questions.md), the team means the owner and the web developer together. Every change to the API goes through the owner.
- Windows and Linux are read in these docs as developer machines, CI runners and desktop browsers. Which browsers the web app supports is O1. The owner decided that the desktop cashier for Windows and Linux is a separate app built with GPUI, a Rust UI framework, so it does not run this web app.
