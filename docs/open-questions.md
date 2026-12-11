# Open questions

Points that are not decided yet and that affect the web back office. They were checked on 11 December 2026. How an open question is handled is set in [CONTRIBUTING.md, section Docs](../CONTRIBUTING.md#docs).

Questions that concern only the API or the Android apps are kept in their own repositories.

The letter in a question ID says who decides: O the owner, D the web developer, T the team. The team means the owner and the web developer together. Every change to the API goes through the owner.

## The owner decides

### O1. Which browsers must the back office support?

- **Options:**
  - Astryx tier 2 as the floor (Chrome and Edge 114+, Safari 17+, Firefox 125+), with tier 1 as the tested level.
  - Astryx tier 1 as the floor (Chrome and Edge 125+, Safari 26+, Firefox 147+).
  - The Vite 8 default target (Chrome and Edge 111, Firefox 114, Safari 16.4), which sits below what Astryx supports.
- **Recommendation:** Assessment: tier 2 as the floor and tier 1 as the tested level, so owners on an older Android phone still get a working app, with menus and tooltips not always placed beside their trigger. Confirm once the share of Indonesian users on Chrome older than 125 is known. StatCounter gives Chrome 78.1 percent in Indonesia in November 2026, all platforms, but not versions.
- **Waits on it:** Vite `build.target`. The end-to-end browser list. The phone layout checks.
- **Read more:** [stack.md](stack.md), [research/astryx-on-the-web.md](research/astryx-on-the-web.md), [research/quality-hosting-and-delivery.md](research/quality-hosting-and-delivery.md)

### O2. Which languages does the UI use at launch, which one is the default, and who writes the Indonesian text?

- **Options:**
  - Indonesian only.
  - Indonesian by default, English as a second language.
  - English by default, Indonesian as a second language.
  - Also open: whether numbers always use `id-ID` formatting or follow the UI language, who writes the Indonesian catalogue for Astryx's own strings (the web developer, the owner or a translator), and whether it is offered upstream through Crowdin.
- **Recommendation:** Assessment: Indonesian by default with English as a second language, numbers always in `id-ID`, the web developer writes the Astryx `id` catalogue for the strings the app shows and the owner reviews the wording. Offer the catalogue upstream once it is stable. Astryx ships no Indonesian file, so without a catalogue its pagination, dialogs, table menus and date pickers show in English. That is why English as a second language costs the back office little, while every Indonesian string is extra work. The same question is open for the Android apps, where the recommendation is Indonesian only, and for the desktop cashier. The owner decides them together.
- **Waits on it:** The localisation setup (layer 15), every screen text, the translation of API error codes, the validation messages, and how `DateInput` reads Indonesian dates.
- **Read more:** [stack.md](stack.md), [research/astryx-on-the-web.md](research/astryx-on-the-web.md), [research/data-auth-and-forms.md](research/data-auth-and-forms.md)

### O3. Do the web app and the API share one origin, and how are API paths told apart?

- **Options:**
  - One origin: Caddy serves the app and proxies the API. API paths get a prefix such as `/api`, or Caddy holds a fixed list of API paths.
  - Two subdomains, such as `app.` and `api.`: same site but cross-origin, with CORS and credentials.
  - Two registrable domains.
- **Recommendation:** Assessment: one origin with a path prefix on the API. It removes CORS and preflight, allows a `__Host-` session cookie and keeps the CSRF checks simple. A list of paths in Caddy must change with every new API route. Two subdomains work but need CORS with credentials, an exact origin check and care with `Sec-Fetch-Site: same-site`, which also matches sibling subdomains. Avoid two registrable domains, where the cookie becomes third party and can be blocked. It is team item 22 in `lumio-api`.
- **Waits on it:** The Caddy file (layer 21), the cookie name and CSRF checks (T5), the Vite dev proxy, the CSP `connect-src`, and the request layer of the generated client.
- **Read more:** [stack.md](stack.md), [research/data-auth-and-forms.md](research/data-auth-and-forms.md), [research/quality-hosting-and-delivery.md](research/quality-hosting-and-delivery.md), [research/framework-and-build.md](research/framework-and-build.md)

### O4. How long does a back office session last?

- **Options:**
  - An idle timeout, after which an unused session ends.
  - An absolute timeout, after which every session ends.
  - The values of both.
- **Recommendation:** Assessment: pick both values inside the OWASP ranges. OWASP gives an idle timeout of 2 to 5 minutes for high-value applications and 15 to 30 minutes for low-risk ones, and an absolute timeout of 4 to 8 hours for an office worker who uses the application all day. The back office holds sales and money data for owners and managers, so the owner decides where in the ranges it sits. The server enforces both. The timeouts are part of team item 23 in `lumio-api`.
- **Waits on it:** The session code in the API, the redirect to sign-in in the web app, and how long the saved sign-in of the end-to-end tests stays valid.
- **Read more:** [research/data-auth-and-forms.md](research/data-auth-and-forms.md)

### O5. Where do browser errors go, and who holds that data?

- **Options:**
  - A small first-party endpoint in the API that writes browser errors to the API's logs.
  - A hosted service with the Sentry React SDK.
  - Self-hosted Sentry or GlitchTip on the VM.
- **Recommendation:** Assessment: the first-party endpoint. It keeps the data on the owner's server and can also take CSP reports. It needs API work and gives no grouping. A hosted service gives grouping and source maps, but sales and customer data could leave through error context unless it is scrubbed. Do not self-host on the VM: self-hosted Sentry asks for 4 cores and 16 GB RAM, and GlitchTip recommends 512 MB.
- **Waits on it:** The error hooks on the React root (layer 23), the CSP report target (layer 22), how source maps are handled, and an API endpoint if the first option is chosen.
- **Read more:** [research/quality-hosting-and-delivery.md](research/quality-hosting-and-delivery.md)

### O6. How does the web developer get `openapi.json` and hear about changes?

- **Options:**
  - Read access to the `lumio-api` repository, with a copy of `openapi.json` committed here and refreshed by one script.
  - `openapi.json` attached to every API GitHub Release, with a committed copy here refreshed from the release.
  - A copy of the file kept here and updated by hand.
  - Fetch `GET /openapi.json` from a running API, local or on a test server.
  - The owner sends each new version of the file.
- **Recommendation:** Assessment: read access to `lumio-api` and a committed copy here, refreshed by one Node script, so builds and CI need no running API. Contract changes then show up as a diff in a pull request. Once the API makes releases, refresh the copy from the file attached to a release, so each web version names the contract version it targets. The same question is open for the API, the Android apps and the desktop cashier, and the owner decides them together. It is O8 in `lumio-api`. Today the file lists only the health routes and the spec route.
- **Waits on it:** The generator spike (D5), the generated client, the typed MSW mocks, and the end-to-end API source (T6).
- **Read more:** [research/data-auth-and-forms.md](research/data-auth-and-forms.md)

### O7. Does the back office follow the light or dark setting of the system?

- **Options:**
  - Light only.
  - Follow the system setting.
  - Follow the system setting by default, with a switch for light, dark or system that the browser remembers.
- **Recommendation:** Assessment: follow the system with a switch. Neutral draws both modes and the Astryx `Theme` follows the system by default, so the extra work is small. Screenshot checks and chart colour checks then run in both modes. The same question is open for the Android apps, where the recommendation is light only, and for the desktop cashier, where it is light first. The owner decides them together. The back office may differ, because Neutral and the Astryx `Theme` draw both modes on the web at small cost, while the Android apps and the desktop cashier re-create the theme by hand.
- **Waits on it:** The `mode` prop of `Theme`, the screenshot baselines and the chart colour checks.
- **Read more:** [research/astryx-on-the-web.md](research/astryx-on-the-web.md)

### O8. How does a tenant pay for Lumio in the back office?

- **Options:**
  - The back office sends the owner to a payment provider's page and back.
  - A payment window or form from a provider inside the back office.
  - Invoices paid outside the app, with the back office showing the plan state and the invoices.
- **Recommendation:** Assessment: decide the provider and the flow before the billing screens start. The flow sets the Cross-Origin-Opener-Policy (a popup flow may need `window.opener`), the CSP sources and the API billing endpoints. No billing provider was researched.
- **Waits on it:** The billing screens, Cross-Origin-Opener-Policy and the CSP (layer 22), and the billing endpoints in the API.
- **Read more:** [research/quality-hosting-and-delivery.md](research/quality-hosting-and-delivery.md)

### O9. Which actions need a supervisor by default in the role templates?

- **Options:**
  - Set the default list from a planned interview with the head of the bar at a cafe.
  - Ship a short generic list now (discounts above the role's ceiling, the employee discount, cash pay-outs, and a shift close with a cash difference) and tune it after the interview.
- **Recommendation:** Assessment: run the interview before the roles work. If it comes later, ship the short generic list, so release 1 has working defaults. The owner decided that release 1 ships generic role templates (Owner, Manager, Cashier) that a tenant can clone and edit, and that the defaults for a cafe are tuned after that interview. The same question is open for the API, which holds the default permissions, and for the cashiers. The owner decides it once. The role editor shows whatever list the API holds, so the web screens do not change with the answer.
- **Waits on it:** The default permissions of the three templates as the role editor shows them, and the supervisor settings of the role editor.
- **Read more:** [stack.md](stack.md)

### O10. Is the tax rule final, and is the PBJT rate set per outlet or once per tenant?

- **Options:**
  - Confirm the rule decided by the owner on 10 December 2026: the tenant enters its own PBJT rate, and there is no default cash rounding. The owner added the note "samar", meaning not yet confirmed.
  - The PBJT rate set once per tenant, or per outlet.
  - Also open: whether PBJT or a service charge is applied first.
- **Recommendation:** Assessment: confirm the rule, with the rate entered per outlet, because outlets in different regions can have different rates. The same question is open for the API, the Android apps and the desktop cashier, and the owner decides them together.
- **Waits on it:** The tax settings screen, which sets the PBJT rate per tenant or per outlet, and the tax lines of the reports.
- **Read more:** [stack.md](stack.md#what-the-web-app-needs-from-the-api)

## The web developer decides

### D1. Which developer defaults does the web developer keep?

- **Options:** Each of these can change: a Vite single page app with no server at runtime, the prebuilt Astryx CSS with CSS Modules, exact Astryx pins with app wrappers, Node 26, TanStack Query, the Astryx Table, Recharts, `Intl` with no date library, react-intl, no global state library, Vitest with jsdom, Testing Library and MSW, and Playwright.
- **Recommendation:** Assessment: keep the defaults unless the web developer has a reason to change them. They are working preferences, not constraints. The owner fixed React, Astryx and the Neutral theme on 11 December 2026. The owner did not decide the web framework, the build tool or the hosting, so they are defaults of the web developer. Astryx forces React 19 or newer, StyleX 0.19.x and, for its CLI, Node 22.13 or newer.
- **Waits on it:** The first project setup.
- **Read more:** [stack.md](stack.md), [research/framework-and-build.md](research/framework-and-build.md)

### D2. Which TypeScript line does the project use?

- **Options:**
  - TypeScript 6.0.3 for everything.
  - TypeScript 7.0.x for everything, with `typescript` aliased to `@typescript/typescript6` for lint.
  - TypeScript 6 for lint and TypeScript 7 for the type-check step only.
- **Recommendation:** Assessment: 6.0.3 now, and try 7 for the type-check step when it is quick to try. typescript-eslint accepts TypeScript below 6.1.0 only, and Astryx builds against ^6.0.3. Look again when TypeScript 7.1 ships its new API. The current Vite scaffold already uses 7.0.2.
- **Waits on it:** `tsconfig.json`, the lint setup (D7) and the type-check step in CI.
- **Read more:** [research/framework-and-build.md](research/framework-and-build.md), [research/quality-hosting-and-delivery.md](research/quality-hosting-and-delivery.md)

### D3. Which package manager?

- **Options:**
  - npm, bundled with Node.
  - pnpm, which the Astryx repository uses.
  - bun.
- **Recommendation:** Assessment: npm. It needs no extra install on Windows or Linux, `npm ci` checks the lockfile, and `actions/setup-node` caches it once `packageManager` names npm or the `cache` input is set. pnpm is a fair choice too, but its docs say Windows Defender may block it when it is installed with the standalone installer, and its symlinks on Windows were not tested. bun adds a second runtime without a need for one.
- **Waits on it:** The lockfile, the CI install and cache steps, and the setup notes in the README.
- **Read more:** [research/framework-and-build.md](research/framework-and-build.md)

### D4. Which router: TanStack Router or React Router?

- **Options:**
  - TanStack Router 1.x with file-based routes and automatic code splitting.
  - React Router 8 in data mode, with `lazy` per route.
- **Recommendation:** Assessment: TanStack Router, after a short spike that wires Astryx `LinkProvider` to its link. It pairs with TanStack Query and splits code without hand work. React Router 8 works as well and needs Node 22.22 and React 19.2.7, which the stack meets. Astryx documents `LinkProvider` only with the Next.js `Link`.
- **Waits on it:** The app shell, the protected route guard, code splitting and the folder layout.
- **Read more:** [stack.md](stack.md), [research/framework-and-build.md](research/framework-and-build.md), [research/astryx-on-the-web.md](research/astryx-on-the-web.md)

### D5. Which tool generates the API client?

- **Options:**
  - Hey API (`@hey-api/openapi-ts`) 0.99.0.
  - Orval 8.52.0.
  - openapi-typescript 7.13.0 with openapi-fetch 0.17.0.
- **Recommendation:** Assessment: run Hey API and Orval on a contract with more than the health routes, and keep the one whose output is correct. Check the `x-request-id` parameter, the `examples` arrays, nullable fields, integer formats and `ErrorBody`. Pin the version exactly and commit the output. Hey API is 0.x and has had no release since June. Orval ships a minor about every week. openapi-typescript is in maintenance mode and peers on TypeScript 5.
- **Waits on it:** Every API call and the request layer. The spike needs the file (O6) and a contract with real routes.
- **Read more:** [research/data-auth-and-forms.md](research/data-auth-and-forms.md)

### D6. Which form library and which schema library?

- **Options:**
  - TanStack Form 1.x.
  - React Hook Form 7 with `@hookform/resolvers`.
  - Valibot 1 or Zod 4 for schemas.
- **Recommendation:** Assessment: TanStack Form with Valibot. Astryx inputs pass the value first, which TanStack Form takes directly, while React Hook Form needs `Controller` for each input. Valibot is the smaller package and ships Indonesian messages, as Zod does. Switch to Zod if the chosen generator's Zod output is clearly better.
- **Waits on it:** Every form and the input adapters. The money field waits on T1 and server field errors on T2.
- **Read more:** [research/data-auth-and-forms.md](research/data-auth-and-forms.md)

### D7. ESLint and Prettier, or Biome?

- **Options:**
  - ESLint 10 with typescript-eslint and eslint-plugin-react-hooks, plus Prettier, and the StyleX plugin if app code uses StyleX.
  - Biome alone.
  - Biome, plus ESLint only for the StyleX rules.
- **Recommendation:** Assessment: ESLint and Prettier, as the Astryx repository uses. With the prebuilt CSS route there are no StyleX rules to miss, so Biome is a fair second choice with one tool and native binaries for Windows and Linux. typescript-eslint ties lint to TypeScript 6 (D2).
- **Waits on it:** The lint and format steps in the `check` job.
- **Read more:** [research/quality-hosting-and-delivery.md](research/quality-hosting-and-delivery.md)

## The team decides

### T1. How does money cross the wire?

- **Options:**
  - Integer rupiah as a JSON integer with a declared integer format.
  - A decimal string.
- **Recommendation:** Assessment: integer rupiah, typed as `number` in the client (with Hey API, `bigInt: true` on its transformers plugin). CLDR gives IDR 0 fraction digits, and totals stay far below 2^53. Check with the API design whether unit costs, such as moving-average cost from recipes, need fractions, which an integer does not hold. Agree the same answer with the Android apps. It is team item 18 in `lumio-api`.
- **Waits on it:** The money field, the `formatRupiah` helper, the generated types and the charts.
- **Read more:** [research/data-auth-and-forms.md](research/data-auth-and-forms.md)

### T2. What does a field-level error look like?

- **Options:**
  - `ErrorBody` gains a list of field errors, each with a field path and a code.
  - `ErrorBody` keeps `code` and `message` only, and forms show one error for the whole form.
- **Recommendation:** Assessment: the list of field errors with codes, plus a stable list of codes the web app translates. Today `ErrorBody` has only `code` and `message`, and `message` is English for developers. It is team item 19 in `lumio-api`.
- **Waits on it:** Every form, the error translations and the server checks of the staff PIN rules.
- **Read more:** [research/data-auth-and-forms.md](research/data-auth-and-forms.md)

### T3. Do lists use offset or cursor paging, and do they return a total?

- **Options:**
  - Offset paging with a total.
  - Cursor paging with `hasMore`.
  - Offset for some lists and cursor for others.
- **Recommendation:** Assessment: offset with a total for bounded lists such as items, staff and devices, and cursor with `hasMore` for long, growing lists such as sales. The Astryx Table supports both. It is team item 20 in `lumio-api`.
- **Waits on it:** Every list screen and its queries.
- **Read more:** [research/data-auth-and-forms.md](research/data-auth-and-forms.md), [research/astryx-on-the-web.md](research/astryx-on-the-web.md)

### T4. What do report endpoints take and return?

- **Options:**
  - They take plain business dates and the outlet, apply the business day cut-off on the server and return business dates per row.
  - They take instants and return instants.
- **Recommendation:** Assessment: the first. Owners may sit in another zone than the outlet, and the server knows the cut-off. The day-close report per outlet and business date with totals per tender, which the owner chose for till close in release 1, fits this shape. It is team item 21 in `lumio-api`.
- **Waits on it:** The report screens, the charts and the report query keys.
- **Read more:** [research/data-auth-and-forms.md](research/data-auth-and-forms.md)

### T5. What are the session cookie and the CSRF contract?

- **Options:**
  - `SameSite=Strict` or `SameSite=Lax`.
  - A synchroniser token kept in the session row, returned in the sign-in and session responses and sent back in a header. Or a double-submit cookie, which OWASP discourages in its naive form.
  - The cookie name, with the `__Host-` prefix only on one origin (O3).
- **Recommendation:** Assessment: `SameSite=Strict` with a test of every sign-in path, `Lax` as the fallback, a synchroniser token in a header, and Fetch Metadata plus an exact `Origin` check on every unsafe method. JSON only and no state change on GET. It is team item 23 in `lumio-api`.
- **Waits on it:** The session code in the API, the request layer, the security scheme in `openapi.json` and the sign-in step of the end-to-end tests.
- **Read more:** [research/data-auth-and-forms.md](research/data-auth-and-forms.md)

### T6. Where do end-to-end tests get an API?

- **Options:**
  - A mock built from `openapi.json`, with MSW or Playwright routes.
  - The real API with PostgreSQL started in a Linux CI job, which needs an API build or image in CI.
- **Recommendation:** Assessment: mocks on every pull request now, and a smoke run against the real API once the API repository publishes a build or image that CI can start. The API has no published container image or test fixtures today.
- **Waits on it:** The `e2e` job and its fixtures.
- **Read more:** [research/quality-hosting-and-delivery.md](research/quality-hosting-and-delivery.md)

### T7. Who upgrades Astryx, how often, and how is an upgrade checked?

- **Options:**
  - On every Astryx release.
  - On a fixed cadence, such as monthly.
  - Only on minor versions.
- **Recommendation:** Assessment: the web developer, monthly, as one step: move every Astryx package and the CLI to the same exact version, run `npx @astryxdesign/cli upgrade --from <old version> --apply`, read the changelog, compare screenshots of the main screens and re-test the CSP. Twenty-three 0.7.x releases came out in eight weeks, and the changelog labels no break as breaking in the part read.
- **Waits on it:** The pins in `package.json`, the screenshot baselines and the CSP checks.
- **Read more:** [research/astryx-on-the-web.md](research/astryx-on-the-web.md)

### T8. Does this repository run the Astryx `init` for agent docs?

- **Options:**
  - Run `npx @astryxdesign/cli init --features agents` once, review the changes it makes to `CLAUDE.md` and `AGENTS.md`, and commit them.
  - Do not run it, and call the CLI on demand through an npm script alias.
  - Also run `init --user`, which writes a skill outside the repository.
- **Recommendation:** Assessment: run `init` once and review the diff, because Astryx then keeps its rules current on every `upgrade`. Skip `init --user`. The owner agrees the change to `CLAUDE.md`, which every Lumio repository shapes the same way. `init --remove-agents` removes the generated files again.
- **Waits on it:** The first Astryx install and the `CLAUDE.md` of this repository.
- **Read more:** [research/astryx-on-the-web.md](research/astryx-on-the-web.md)

### T9. How does a release reach the server?

- **Options:**
  - The tag workflow builds and uploads the tarball and checksum to the Release that the `/release` steps publish.
  - The `/release` steps create a draft Release, the workflow uploads, then the Release is published.
  - The tarball is built and uploaded by hand.
  - Also open: how the server gets the tarball, copied by hand or downloaded by a deploy step with credentials.
- **Recommendation:** Assessment: the tag workflow uploads, and if immutable releases are turned on, the `/release` steps create a draft first and publish after the upload. Copy the tarball to the server by hand until a deploy step exists.
- **Waits on it:** The `release` job, the `/release` skill steps, the deploy steps and the "Releases" section of [CLAUDE.md](../CLAUDE.md).
- **Read more:** [research/quality-hosting-and-delivery.md](research/quality-hosting-and-delivery.md)

### T10. Which Content Security Policy rule for styles?

- **Options:**
  - `style-src 'self' 'unsafe-inline'`.
  - Ask Astryx upstream for nonce support, then use a nonce with a server step that rewrites the HTML per response.
  - Hash sources, which were not confirmed to cover script-created `<style>` elements.
- **Recommendation:** Assessment: `style-src 'self' 'unsafe-inline'` with a strict `script-src 'self'`, rolled out in Report-Only mode first, and an upstream request for nonce support. The Astryx `Theme` skips style injection for the built Neutral theme, but the Layer code adds a `<style>` element with no nonce for its slide rules, so a stricter rule would likely break the placement of menus and popovers (code read at 0.7.22, not run).
- **Waits on it:** The Caddy header block and the Report-Only rollout.
- **Read more:** [research/quality-hosting-and-delivery.md](research/quality-hosting-and-delivery.md)

### T11. How many wrong PINs lock a staff profile, and how is a locked profile released?

- **Options:**
  - A number of wrong PINs, then a timed lock that lifts by itself.
  - A number of wrong PINs, then a lock that a manager releases with a PIN on the same till.
  - A number of wrong PINs, then a hard lock that a manager releases online in the back office, together with a PIN reset.
  - A timed lock first and a hard lock after more failures.
- **Recommendation:** Assessment: the cashier devices check PINs offline and count the failures, and the API holds the lock state that syncs between devices and the release action. So the count and the release rule are decided once, by the team with the API and the cashiers, not in the web app. The working default of the API for the build is 5 wrong PINs, then a short timed lock, and 10 in a row, then a hard lock that a manager releases online in the back office with a PIN reset. The owner decided that repeated wrong PINs lock the profile and left the number and the release to the team. The web work is the release screen.
- **Waits on it:** The lock state and the release action on the staff screens, and the error codes for a locked profile (T2).
- **Read more:** [stack.md](stack.md)

### T12. Does back-office sign-in also offer Google, and by which flow?

- **Options:**
  - Email and password only.
  - Sign In With Google through Google's script library, which hands an ID token to the API.
  - Sign in with Google through a redirect flow that the API handles on the server.
- **Recommendation:** Assessment: decide it with the API, which holds the sign-in endpoints and plans owner and manager sign-in by password or Google. The same question is open there as team item 28. The owner decided on 10 December 2026 that identity is built in-house, and on 11 December 2026 that owners and managers sign in to the back office with an email. Neither decision covers Google. If Google is offered, the redirect flow keeps the strict `script-src 'self'` and adds no frame source, while the script library needs Google's sources in the CSP and may need a looser Cross-Origin-Opener-Policy (layer 22).
- **Waits on it:** The sign-in page and the session layer (layer 10). The CSP and Cross-Origin-Opener-Policy (layer 22).
- **Read more:** [stack.md](stack.md#22-security-headers-and-content-security-policy)
