# Docs

## Start here

- [stack.md](stack.md): the stack of the web back office, layer by layer. Each pick has its version as checked, a status (Fixed, Default or Open, or Constraint when a Fixed pick forces it), risks and sources. The file also lists what the web app needs from the API and what is not established.
- [open-questions.md](open-questions.md): every point not decided yet, grouped by who decides it (the owner, the web developer, the team). Each question has options, a recommendation and the work that waits on it.

## First steps

Assessment: the order below starts with the work that no open question holds back.

1. Read the Fixed list in [CLAUDE.md](../CLAUDE.md). It holds the decisions of the owner.
2. Ask the owner O11 (what "no outside library" covers) and O12 (an unstyled accessibility library). The libraries of the setup depend on the answer.
3. Install Node 26 LTS (layer 1 in [stack.md](stack.md)) and bun (layer 2), and create the Vite React TypeScript project (layer 3). This waits on D2 (TypeScript line). Commit a `.gitattributes` with `eol=lf` first (layer 19). Run one install and build on Windows and on Linux, because neither was tried.
4. Add the Lumio tokens as CSS variables, the text styles, Plus Jakarta Sans and Phosphor icons (layers 5 to 7). How the tokens come from Figma is D8. Dark mode waits on O7.
5. Add routing (D4), then lint, format, type check and unit tests, then the CI `check` job (layers 17, 19 and 20). Lint waits on D7.
6. Build each Lumio component when the first screen needs it. The app shell needs a side navigation that the design system does not have yet (T13).

Work that waits on an open question:

- The generated API client waits on O6 (getting `openapi.json`) and then on the generator spike (D5). The spike also needs a contract with more than the health routes.
- Sign-in and the session wait on O3 (one origin or two), O4 (timeouts), T5 (cookie and CSRF contract), T12 (Google sign-in) and the session routes in the API.
- Forms wait on D6 and O11, money fields on T1 and T13, and server field errors on T2.
- The release screen for a locked profile waits on T11, and the role editor defaults on O9.
- List screens wait on T3 and T13. Reports and charts wait on T4, T1 and T13.
- Screen text waits on O2.
- The Caddy file, the headers and the deploy wait on O3, T10 and T9. Error reporting waits on O5.
- The build target and the end-to-end browser list wait on O1. The end-to-end API source waits on T6.
- The billing screens wait on O8.
- The tax settings screen waits on O10 (PBJT per tenant or per outlet).

These docs do not cover the device enrolment flow between the back office and the cashier devices. Ask the owner before building the device screens.

## Research

- [research/astryx-on-the-web.md](research/astryx-on-the-web.md): superseded on 19 December 2026, because the owner chose the Lumio Design System instead of Astryx on 18 December 2026. Kept for reference. It covered Astryx packages and release state, React and StyleX needs, the prebuilt and source-build routes, the Neutral theme, light and dark mode, fonts and icons, the components a back office needs, localisation, accessibility, the CLI for AI coding tools, browser support, Windows and Linux, and the risks of a beta library.
- [research/framework-and-build.md](research/framework-and-build.md): a Vite single page app, React Router framework mode, Next.js and TanStack Start compared, routers, StyleX with each option, React 19 and TypeScript 7, Node and package managers, Windows and Linux, and serving on the shared 1 GB host.
- [research/data-auth-and-forms.md](research/data-auth-and-forms.md): the contract today, client generators, TanStack Query, cookie sessions, CSRF and CORS, forms and validation with Astryx inputs, tables, charts, rupiah, dates and time zones, and localisation in Indonesian and English.
- [research/quality-hosting-and-delivery.md](research/quality-hosting-and-delivery.md): unit, component and end-to-end testing, lint and format, type checking, GitHub Actions, serving the built app with Caddy, axum or nginx, the Content Security Policy and StyleX, other security headers, browser targets, error reporting and the release artefact.

## How to read

- The research files were written on 11 December 2026, when Astryx was the UI library. Where they rely on Astryx, [stack.md](stack.md) and [open-questions.md](open-questions.md) take precedence.

- A sentence marked "assessment" is a judgement, not a sourced fact.
- The stack and its sources were checked on 11 December 2026. Items marked "not checked" or "not established" were not confirmed. Package sizes were not checked again that day, and the facts about the API and the virtual machine were not checked against a web page or the API code.
- In [open-questions.md](open-questions.md), the team means the owner and the web developer together. Every change to the API goes through the owner.
- Windows and Linux are read in these docs as developer machines, CI runners and desktop browsers. Which browsers the web app supports is O1. The owner decided that the desktop cashier for Windows and Linux is a separate app built with GPUI, a Rust UI framework, so it does not run this web app.
