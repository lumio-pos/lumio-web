# Testing, lint, CI, hosting and security headers for the web back office

Covers unit, component and end-to-end testing, lint and format, type checking, GitHub Actions, serving the built app next to the API, security headers, browser targets, error reporting and the release artefact, with Windows and Linux support. Everything was checked on 11 December 2026. Each fact links to the page it comes from. A sentence marked "assessment" is a judgement, not a sourced fact.

## Takeaway

- Assessment: test with Vitest and Testing Library for units and components, and Playwright for end-to-end tests. Astryx's own repository uses the same pair ([Astryx package.json](https://raw.githubusercontent.com/meta/astryx/main/package.json)).
- Assessment: start with ESLint and Prettier, not Biome. The only StyleX lint rules are in an ESLint plugin, and Biome's rule source list has no StyleX entry ([StyleX rules](https://stylexjs.com/docs/api/configuration/eslint-plugin/), [Biome rule sources](https://biomejs.dev/linter/rules-sources/)).
- TypeScript 7.0.2 ships no programmatic API, so typescript-eslint needs the TypeScript 6 compiler beside it, and its peer range stops below 6.1.0 ([TypeScript 7.0 announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/), [typescript-eslint on npm](https://registry.npmjs.org/typescript-eslint/latest)).
- Astryx core creates `<style>` elements at runtime with no nonce. `Theme` skips this for a built theme such as the built Neutral theme, but the Layer slide rules still add one, so a strict `style-src` without `'unsafe-inline'` would probably break the placement of menus and popovers (assessment). Test it in Report-Only mode first ([Theme.tsx at 0.7.22](https://raw.githubusercontent.com/meta/astryx/v0.7.22/packages/core/src/theme/Theme.tsx), [layerSlideRules.ts](https://raw.githubusercontent.com/meta/astryx/v0.7.22/packages/core/src/Layer/layerSlideRules.ts)).
- Assessment: serve the built app with Caddy, which the API stack already uses, and not with the API process. A fallback in axum would answer unknown API paths with the app shell, and the API contract says unknown paths return 404.
- The API has no path prefix today, so splitting API and app by path on one host needs either a prefix or a list of API paths in the proxy ([Caddy SPA patterns](https://caddyserver.com/docs/caddyfile/patterns)).
- Assessment: the release is a tagged tarball of the built `dist` folder with a checksum, attached to the GitHub Release by a workflow that runs on the tag.
- Assessment: do not run an error tracker on the VM. Self-hosted Sentry asks for 4 cores and 16 GB RAM ([Sentry self-hosted](https://develop.sentry.dev/self-hosted/)).

## Project inputs used

- The web app is online-only and static, the API is Rust with axum 0.8.9 and PostgreSQL 18, and everything runs on one VM with 1 vCPU and 1 GB RAM. Caddy is the planned TLS and reverse proxy layer. These facts were not checked against a web page or the API code.
- The API repository runs one CI job named `check` on `ubuntu-latest`. It pins actions by commit SHA, sets a job timeout, cancels superseded pull request runs and gives the token read-only contents access (not checked here). The web repository can use the same shape.
- [CONTRIBUTING.md](../../CONTRIBUTING.md#releases) says a release is an annotated tag plus a published GitHub Release, with tags named `vX.Y.Z`.
- The API contract today lists only `/health/live`, `/health/ready` and `/openapi.json`, with no path prefix.

## Versions checked

| Component | Latest stable | Published | Notes | Source |
|---|---|---|---|---|
| Vitest | 5.1.2 | 2026-11-25 | 5.2.0-beta.2 exists (2026-12-10). Needs Vite 6.4 or newer and Node 22.12 or newer | [GitHub releases](https://github.com/vitest-dev/vitest/releases), [migration](https://vitest.dev/guide/migration) |
| @vitest/browser-playwright | 5.1.2 | 2026-11-25 | Same version as Vitest | [npm](https://registry.npmjs.org/@vitest/browser-playwright/latest) |
| @testing-library/react | 16.3.3 | 2026-08-27 | React 18 or 19 | [npm](https://registry.npmjs.org/@testing-library/react/latest) |
| @testing-library/user-event | 14.6.15 | 2026-12-10 | Needs @testing-library/dom | [npm](https://registry.npmjs.org/@testing-library/user-event/latest) |
| @testing-library/jest-dom | 8.0.0 | 2026-11-19 | Peer vitest 5, Node 22 or newer | [npm](https://registry.npmjs.org/@testing-library/jest-dom/latest) |
| jsdom | 31.1.0 | 2026-12-10 | Node 22.22.2, 24.15.0 or 26 and newer | [npm](https://registry.npmjs.org/jsdom/latest) |
| happy-dom | 21.0.4 | 2026-10-20 | Node 20 or newer | [npm](https://registry.npmjs.org/happy-dom/latest) |
| msw | 3.0.10 | 2026-12-08 | Node 22.12 or newer | [npm](https://registry.npmjs.org/msw/latest) |
| Playwright | 1.66.0 | 2026-12-10 | Chromium 160, Firefox 162, WebKit 27.2 | [GitHub releases](https://github.com/microsoft/playwright/releases) |
| @axe-core/playwright | 4.14.1 | 2026-11-24 | MPL-2.0 licence | [npm](https://registry.npmjs.org/@axe-core/playwright/latest) |
| ESLint | 10.16.0 | 2026-11-27 | Flat config only, Node ^20.19.0, ^22.13.0 or >=24 | [GitHub releases](https://github.com/eslint/eslint/releases), [v10 post](https://eslint.org/blog/2026/02/eslint-v10.0.0-released/) |
| Prettier | 3.10.2 | 2026-12-03 | Default line ending is lf | [npm](https://registry.npmjs.org/prettier/latest) |
| Biome | 2.6.10 | 2026-12-03 | 880 rules | [GitHub releases](https://github.com/biomejs/biome/releases), [linter](https://biomejs.dev/linter/) |
| @stylexjs/eslint-plugin | 0.19.2 | 2026-11-12 | No peer ranges declared | [npm](https://registry.npmjs.org/@stylexjs/eslint-plugin/latest) |
| typescript-eslint | 8.75.0 | 2026-12-07 | TypeScript below 6.1.0, ESLint 8.57 to 10 | [npm](https://registry.npmjs.org/typescript-eslint/latest) |
| eslint-plugin-react-hooks | 7.1.1 | 2026-04-17 | ESLint up to 10 | [npm](https://registry.npmjs.org/eslint-plugin-react-hooks/latest) |
| eslint-plugin-jsx-a11y | 6.10.2 | 2024-10-26 | No release for over two years | [npm](https://registry.npmjs.org/eslint-plugin-jsx-a11y/latest) |
| TypeScript | 7.0.2 | 2026-07-08 | Native compiler, no API | [npm](https://registry.npmjs.org/typescript) |
| TypeScript 6 line | 6.0.3 | 2026-04-16 | Side-by-side package @typescript/typescript6 is at 6.0.2 | [npm](https://registry.npmjs.org/typescript), [npm](https://registry.npmjs.org/@typescript%2ftypescript6) |
| Vite | 8.4.2 | 2026-12-08 | Rolldown based | [GitHub releases](https://github.com/vitejs/vite/releases) |
| @astryxdesign/build | 0.7.22 | 2026-12-09 | Peer vite ^8.1.3 | [npm](https://registry.npmjs.org/@astryxdesign/build/latest) |
| Node.js | 24.24.0, 26.15.0, 22.24.0 | 2026-12-07 | 24 and 26 are LTS, 22 is in maintenance | [index](https://nodejs.org/dist/index.json), [schedule](https://raw.githubusercontent.com/nodejs/Release/main/schedule.json) |
| Caddy | v2.11.9 | 2026-11-05 | The release list shows 05 Nov, and the asset timestamps show 2026-11-05 | [GitHub releases](https://github.com/caddyserver/caddy/releases) |
| tower-http | 0.7.1 | 2026-08-31 | 0.7.0 is 2026-06-15 | [crates.io](https://crates.io/api/v1/crates/tower-http) |
| @sentry/react | 11.26.0 | 2026-12-10 | React 17, 18 or 19 | [npm](https://registry.npmjs.org/@sentry/react/latest) |
| actions/checkout | v7.0.1 | 2026-07-20 | | [releases](https://github.com/actions/checkout/releases) |
| actions/setup-node | v7.2.0 | 2026-12-02 | | [releases](https://github.com/actions/setup-node/releases) |
| oven-sh/setup-bun | v2.2.0 | 2026-03-14 | Installs bun, the package manager the owner chose on 11 December 2026 | [releases](https://api.github.com/repos/oven-sh/setup-bun/releases?per_page=3) |
| actions/upload-artifact | v7.0.2 | 2026-10-07 | | [releases](https://github.com/actions/upload-artifact/releases) |
| actions/cache | v6.1.0 | 2026-06-26 | | [releases](https://github.com/actions/cache/releases) |
| actions/attest | v4.2.2 | 2026-08-04 | | [releases](https://github.com/actions/attest/releases) |
| biomejs/setup-biome | v2.8.0 | 2026-12-07 | | [releases](https://github.com/biomejs/setup-biome/releases) |

## Platforms: Windows and Linux

- Playwright supports Windows 11 or later, Windows Server 2019 or later (or WSL), and Debian 12 or 13 and Ubuntu 22.04, 24.04 or 26.04 on x86-64 and arm64. The page gives the architectures for the Linux systems only. Windows 10 is not listed. It needs the latest 22.x, 24.x or 26.x Node ([Playwright intro](https://playwright.dev/docs/intro)).
- Playwright says Windows and macOS agents need no extra configuration in CI, while Linux agents need system dependencies installed ([Playwright CI](https://playwright.dev/docs/ci)).
- Biome, Rolldown, lightningcss and esbuild publish native binaries for win32-x64 and linux-x64 ([Biome on npm](https://registry.npmjs.org/@biomejs/biome/latest), [Rolldown on npm](https://registry.npmjs.org/rolldown/latest), [lightningcss on npm](https://registry.npmjs.org/lightningcss/latest), [esbuild on npm](https://registry.npmjs.org/esbuild/latest)).
- TypeScript 7.0.2 lists native packages for win32-x64 and linux-x64 ([TypeScript on npm](https://registry.npmjs.org/typescript/latest)).
- Prettier says Windows users can change line endings by accident and suggests `* text=auto eol=lf` in `.gitattributes`. Prettier has defaulted to lf since 2.0 ([Prettier options](https://prettier.io/docs/options)).
- Biome's `formatter.lineEnding` defaults to lf, and its `auto` value means CRLF on Windows ([Biome configuration](https://biomejs.dev/reference/configuration/)).
- On GitHub Actions, the default shell on Windows runners is pwsh, and on Linux it is bash ([workflow syntax](https://docs.github.com/en/actions/using-workflows/workflow-syntax-for-github-actions)).
- Service containers need a Linux runner ([service containers](https://docs.github.com/en/actions/using-containerized-services/about-service-containers)).
- Playwright names snapshots with the `{platform}` token, which is `win32` or `linux`, so screenshot files differ per operating system ([snapshot path template](https://playwright.dev/docs/api/class-testconfig#test-config-snapshot-path-template)).
- Assessment: keep `package.json` scripts free of shell syntax such as `&&` chains with env assignments, use Node scripts for anything longer, and add a `.gitattributes` with `eol=lf` before the first commit. Developers on Windows and Linux then see the same format results.
- Assessment: run the fast checks (lint, type check, unit tests, build) on both ubuntu-latest and windows-latest. Run end-to-end tests and screenshots on Linux only. The reason is that service containers and stable fonts are Linux-only concerns.

## Unit and component testing

What it is for: fast tests of formatting helpers (rupiah, dates), form logic and components, without a real browser.

- Vitest 5.1.2 is the latest stable. It needs Vite 6.4.0 or newer (peer range 6.4, 7 or 8) and Node 22.12.0 or newer ([migration to 5.0](https://vitest.dev/guide/migration)).
- Vitest 5.0 changes defaults: `clearMocks` is true, `vi.mock` must be top level, unawaited async assertions fail, and glob coverage thresholds no longer inherit `perFile` ([migration to 5.0](https://vitest.dev/guide/migration)).
- The default environment is `node`. jsdom or happy-dom must be installed and set with the `environment` option ([environment](https://vitest.dev/config/environment)).
- Vitest says jsdom and happy-dom only simulate a browser, so results can differ from a real one ([Why Browser Mode](https://vitest.dev/guide/browser/why)).
- Browser Mode lost its experimental tag in Vitest 4. A provider package such as `@vitest/browser-playwright` is needed. The docs say it does not replace a standalone end-to-end runner and starts slower ([Vitest 4 post](https://vitest.dev/blog/vitest-4), [Why Browser Mode](https://vitest.dev/guide/browser/why)).
- `vitest-browser-react` 2.3.0 renders React components in Browser Mode and supports Vitest 4 and 5 ([npm](https://registry.npmjs.org/vitest-browser-react/latest)).
- Testing Library React 16.3.3 accepts React 18 and 19. jest-dom 8.0.0 needs Vitest 5 and Testing Library DOM 10 ([react](https://registry.npmjs.org/@testing-library/react/latest), [jest-dom](https://registry.npmjs.org/@testing-library/jest-dom/latest)).
- Vitest runs in run mode, not watch mode, when `CI` is set. It adds a `github-actions` reporter by itself when `GITHUB_ACTIONS` is `true` ([watch](https://vitest.dev/config/watch), [reporters](https://vitest.dev/guide/reporters)).
- Coverage thresholds exist for the v8 provider, globally and per glob ([coverage](https://vitest.dev/config/coverage)).
- The Astryx repository tests with Vitest 4.1.12 and jsdom 27. Its Vite config runs the StyleX Babel plugin through `@vitejs/plugin-react`, and points StyleX runtime injection at a test helper ([vitest.config.ts](https://raw.githubusercontent.com/meta/astryx/main/vitest.config.ts), [package.json](https://raw.githubusercontent.com/meta/astryx/main/package.json)).
- MSW 3.0.10 needs Node 22.12 or newer and TypeScript 5.9 or newer ([npm](https://registry.npmjs.org/msw/latest)).

Concerns:
- Whether `astryxStylex()` works unchanged under Vitest was not tested. Astryx's own tests use a different StyleX setup.
- jsdom does not render layout. Anchor positioning, `light-dark()` and `@layer` effects cannot be checked in it.

Assessment: use Vitest with jsdom and Testing Library for most tests, as Astryx does. Keep a few Browser Mode or Playwright tests for overlays, menus and theming. Mock the API with MSW or with Playwright routes, using responses typed from `openapi.json`.

Alternatives: happy-dom (faster, less complete) and full Browser Mode for components.

## End-to-end testing

What it is for: a real browser against the built app, covering login, navigation and the main forms.

- Playwright 1.66.0 was published on 2026-12-10 and bundles Chromium 160.0.8195.19, Firefox 162.0 and WebKit 27.2 ([release](https://github.com/microsoft/playwright/releases/tag/v1.66.0)).
- 1.66.0 breaking changes: `waitForFunction()` now waits for async predicates, aria snapshots include `[required]`, and cookies set by `url` use the RFC 6265 default path ([release](https://github.com/microsoft/playwright/releases/tag/v1.66.0)).
- The docs recommend `workers` of 1 on CI for stability, and a `retries` count with `trace: 'on-first-retry'` ([Playwright CI](https://playwright.dev/docs/ci), [trace viewer](https://playwright.dev/docs/trace-viewer-intro)).
- The docs do not recommend caching browser binaries, because restoring can take as long as downloading ([Playwright CI](https://playwright.dev/docs/ci)).
- The CI guide installs with `npx playwright install --with-deps`, runs the tests, and uploads `playwright-report` with `if: ${{ !cancelled() }}` ([CI intro](https://playwright.dev/docs/ci-intro)).
- The CI guide shows `actions/checkout@v6`, `actions/setup-node@v6` and `actions/upload-artifact@v5`. The latest releases are v7.0.1, v7.2.0 and v7.0.2, so the guide is behind ([CI intro](https://playwright.dev/docs/ci-intro), [checkout](https://github.com/actions/checkout/releases)).
- `forbidOnly` and `globalTimeout` are supported. The guide prefers `globalTimeout` over a job timeout so a report is still written ([CI intro](https://playwright.dev/docs/ci-intro), [test configuration](https://playwright.dev/docs/test-configuration)).
- The `github` reporter writes annotations, and the docs say it is not recommended with a matrix because stack traces multiply ([reporters](https://playwright.dev/docs/test-reporters)).
- `webServer` can start the app. It waits for a URL, has a 60 000 ms default timeout, and accepts an array of servers for app and API together. On Windows, `gracefulShutdown` signals are ignored ([webServer](https://playwright.dev/docs/test-webserver)).
- A setup project can log in once and save the signed-in state with `storageState`, which other projects reuse ([authentication](https://playwright.dev/docs/auth)).
- A container job is documented as a way to get the same fonts and rendering for screenshots across operating systems ([Playwright CI](https://playwright.dev/docs/ci)).
- `@axe-core/playwright` 4.14.1 adds accessibility checks to Playwright tests ([npm](https://registry.npmjs.org/@axe-core/playwright/latest)).

Concerns:
- The API has no published container image or test fixtures in the sources read. How end-to-end tests get an API is open (see Open points below).

Assessment: run Chromium on every pull request, and Firefox and WebKit on the main branches, because the Neutral theme relies on newer CSS. Test the production build (`vite preview` or the Caddy config), not the dev server.

## Lint and format

What it is for: one agreed style, and catching invalid StyleX before the build.

- ESLint 10.16.0 uses flat config only. The old eslintrc system was removed in 10.0 ([v10 post](https://eslint.org/blog/2026/02/eslint-v10.0.0-released/)). Its npm `engines` field asks for Node ^20.19.0, ^22.13.0 or >=24 ([npm](https://registry.npmjs.org/eslint/10.16.0)).
- `@stylexjs/eslint-plugin` 0.19.2 has the rules `valid-styles`, `sort-keys`, `valid-shorthands`, `enforce-extension`, `no-unused`, `no-conflicting-props` and `no-legacy-contextual-styles` ([StyleX docs](https://stylexjs.com/docs/api/configuration/eslint-plugin/)).
- `valid-styles` checks that styles are statically analysable and gives basic type checks of values. It has `propLimits` to ban or restrict properties and values ([plugin README](https://raw.githubusercontent.com/facebook/stylex/main/packages/@stylexjs/eslint-plugin/README.md), [StyleX docs](https://stylexjs.com/docs/api/configuration/eslint-plugin/)).
- The README and docs show only the eslintrc style (`plugins: ["@stylexjs"]`). The package is CommonJS with no `exports` map and no types ([README](https://raw.githubusercontent.com/facebook/stylex/main/packages/@stylexjs/eslint-plugin/README.md), [package](https://unpkg.com/@stylexjs/eslint-plugin@0.19.2/package.json)).
- StyleX's install page enables four of them in its sample config (`valid-styles` and `no-unused` as errors, `valid-shorthands` and `sort-keys` as warnings) ([installation](https://stylexjs.com/docs/learn/installation/)).
- Biome 2.6.10 has 880 rules. The linter page says it turns on a domain's recommended rules when it finds the matching dependency, and the domains page lists a React domain for `react` >=16.0.0 ([linter](https://biomejs.dev/linter/), [domains](https://biomejs.dev/linter/domains/)).
- Biome's rule source list names rules taken from typescript-eslint, eslint-plugin-react-hooks and eslint-plugin-jsx-a11y, and contains no StyleX entry ([rule sources](https://biomejs.dev/linter/rules-sources/)).
- Biome custom rules are GritQL files or JavaScript plugins. GritQL rules cannot use the semantic model or file path, and JavaScript plugins are in Developer Preview ([plugins](https://biomejs.dev/linter/plugins/)).
- Biome's formatter matches Prettier in 97 percent of cases and differs on quoting, defaults to tabs, and handles some parentheses differently ([differences with Prettier](https://biomejs.dev/formatter/differences-with-prettier/)).
- `biome ci` has no write flag and prints GitHub annotations. The `biomejs/setup-biome@v2` action reads the version from the lockfile or `package.json` ([CI recipe](https://biomejs.dev/recipes/continuous-integration/)).
- Biome type-aware rules need a project scan first, which makes linting slower ([linter](https://biomejs.dev/linter/)).
- Astryx's own repository uses ESLint 10 and Prettier, with no Biome and no StyleX plugin. It has an internal `@astryx` rules plugin, and no `@astryxdesign/eslint-plugin` package exists on npm ([eslint.config.mjs](https://raw.githubusercontent.com/meta/astryx/main/eslint.config.mjs), [registry check](https://registry.npmjs.org/@astryxdesign%2feslint-plugin)).
- `eslint-plugin-react-hooks` 7.1.1 lists ESLint 10 as supported. `eslint-plugin-jsx-a11y` 6.10.2 is from October 2024 ([react-hooks](https://registry.npmjs.org/eslint-plugin-react-hooks/latest), [jsx-a11y](https://registry.npmjs.org/eslint-plugin-jsx-a11y/latest)).

Concerns:
- Whether the StyleX plugin loads in an ESLint 10 flat config was not tested. It declares no peer range.
- The StyleX installation page says the compiler is forgiving and will compile invalid styles, and that the ESLint plugin flags them ([installation](https://stylexjs.com/docs/learn/installation/)). Which cases the compiler rejects was not checked.

Assessment: choose ESLint (typescript-eslint, react-hooks, and the StyleX plugin if app code uses StyleX) with Prettier. It is one more tool than Biome, but it is the only path with StyleX rules, and it matches Astryx. Revisit Biome when a StyleX rule exists or the team accepts a GritQL rule instead.

Alternatives: Biome for format and lint, plus ESLint only for the StyleX rules (two lint tools, more config). Biome alone (no StyleX checks).

## Type checking

- TypeScript 7.0 was announced on 8 July 2026 with a native compiler written in Go. It does not ship an API, and the team expects 7.1 to ship a new one ([announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)).
- The announcement tells API users, including typescript-eslint, to alias `typescript` to `@typescript/typescript6`, and optionally install 7.0 as `@typescript/native` for `tsc` ([announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)).
- Options removed in 7.0 include `baseUrl`, `target: es5` and `moduleResolution: node`. `strict` now defaults to true and `types` defaults to an empty list ([announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)).
- The announcement adds `--checkers` (default 4), `--builders` and `--singleThreaded`, and suggests fewer checkers on small CI runners. It does not mention `--noEmit` ([announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)).
- typescript-eslint 8.75.0 accepts TypeScript from 4.8.4 up to below 6.1.0. Open issues include one about installing beside TypeScript 7.0.2 (13294) and one asking to use TypeScript 7 for type information (10940) ([npm](https://registry.npmjs.org/typescript-eslint/latest), [issue 13294](https://github.com/typescript-eslint/typescript-eslint/issues/13294), [issue 10940](https://github.com/typescript-eslint/typescript-eslint/issues/10940)).
- The Astryx repository pins TypeScript ^6.0.3 ([package.json](https://raw.githubusercontent.com/meta/astryx/main/package.json)).
- `@vitejs/plugin-react` 6.3.1 needs Vite 8, and `@astryxdesign/build` 0.7.22 needs Vite ^8.1.3 ([plugin-react](https://registry.npmjs.org/@vitejs/plugin-react/latest), [build](https://registry.npmjs.org/@astryxdesign/build/latest)).

Assessment: run `tsc` as its own CI step on the TypeScript 6 line first, because lint and Astryx both sit there. Try TypeScript 7 for the type-check step only when it is quick to try, since it is faster. Whether Astryx's type declarations compile under 7.0 was not checked.

## Continuous integration in GitHub Actions

- The runners table groups `ubuntu-latest` with `ubuntu-24.04`, `ubuntu-22.04` and `ubuntu-26.04`, and `windows-latest` with `windows-2025`, `windows-2025-vs2026` and `windows-2022`. It links `ubuntu-latest` to the Ubuntu 24.04 image notes and `windows-latest` to Windows 2025 image notes, and does not state the mapping in words. The page says `-latest` is GitHub's latest stable image and may not be the vendor's newest OS ([runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)).
- GitHub advises pinning third-party actions to a full commit SHA and setting the default `GITHUB_TOKEN` to read-only contents ([security hardening](https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions)).
- `concurrency` with `cancel-in-progress: true` cancels running jobs in the same group. Without it only pending runs are cancelled ([workflow syntax](https://docs.github.com/en/actions/using-workflows/workflow-syntax-for-github-actions)).
- Vitest and Biome both emit GitHub annotations in CI ([Vitest reporters](https://vitest.dev/guide/reporters), [Biome CI recipe](https://biomejs.dev/recipes/continuous-integration/)).
- Node 24.24.0 and 26.15.0 are LTS, and 22.24.0 is in maintenance with end of life on 2027-04-30. Vitest 5, jsdom 31, msw 3 and the Astryx CLI need Node 22.12, 22.13 or newer ([schedule](https://raw.githubusercontent.com/nodejs/Release/main/schedule.json), [Astryx CLI](https://registry.npmjs.org/@astryxdesign/cli/latest)).
- The Astryx repository pins Node 24.22.1 in `.nvmrc` ([.nvmrc](https://raw.githubusercontent.com/meta/astryx/main/.nvmrc)).

Assessment: one workflow with these jobs.
1. `check` on a matrix of ubuntu-latest and windows-latest: install with the lockfile, lint, format check, type check, unit tests, build. This job is the one to require on `develop`.
2. `e2e` on ubuntu-latest only: install Playwright browsers with dependencies, run the tests against the built app, upload the report on failure.
3. `release` on tag push (see Releases below).

Assessment: pin actions by SHA with a version comment, set `permissions: contents read`, give each job a timeout and use `cancel-in-progress` only for pull requests.

## Serving the built app

What it is for: the single page app is a folder of static files. The question is which process serves them next to the API.

- Vite writes hashed chunk and asset names as `[name]-[hash]` into `assets/` by default ([build.ts](https://github.com/vitejs/vite/blob/main/packages/vite/src/node/build.ts), [build options](https://vite.dev/config/build-options)).
- MDN recommends `Cache-Control: public, max-age=31536000, immutable` for versioned URLs, and `no-cache` (not `no-store`) for the HTML entry ([MDN caching](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching)).
- Vite says to set `Cache-Control: no-cache` on the HTML file. It also documents a `vite:preloadError` event and says to keep old chunks for a while after a deploy, because open tabs may request deleted files ([build guide](https://vite.dev/guide/build), [troubleshooting](https://vite.dev/guide/troubleshooting)).

### Caddy

- Caddy's documented single page app pattern is `root`, `encode` and `try_files {path} /index.html` then `file_server` ([patterns](https://caddyserver.com/docs/caddyfile/patterns)).
- With an API, the documented pattern uses one `handle /api/*` block with `reverse_proxy` and a second `handle` block with the files. `route` also works, because `try_files` is otherwise sorted before `reverse_proxy` and would rewrite API paths to `/index.html` ([patterns](https://caddyserver.com/docs/caddyfile/patterns), [route](https://caddyserver.com/docs/caddyfile/directives/route)).
- `encode` enables zstd and gzip by default, with a 512 byte minimum, and does not hold back server-sent events ([encode](https://caddyserver.com/docs/caddyfile/directives/encode)).
- `file_server precompressed` looks for `.br`, `.zst` and `.gz` sidecar files in that order when given no arguments. `encode` can still compress the rest on the fly ([file_server](https://caddyserver.com/docs/caddyfile/directives/file_server)).
- The `header` directive can set `Cache-Control` per path matcher. The `>` prefix defers the write until after a proxy response so it overrides upstream values. The `-` prefix deletes a header ([header](https://caddyserver.com/docs/caddyfile/directives/header)).
- The `file_server` page does not say whether it follows symlinks, and warns that links inside the root can allow access outside it ([file_server](https://caddyserver.com/docs/caddyfile/directives/file_server)).

### The API process (axum with tower-http)

- tower-http is at 0.7.1. `ServeDir` needs the `fs` feature, has `precompressed_gzip`, `precompressed_br`, `precompressed_zstd` and `precompressed_deflate`, and does not mention setting `Cache-Control` ([ServeDir](https://docs.rs/tower-http/0.7.1/tower_http/services/fs/struct.ServeDir.html)).
- `ServeDir::fallback` keeps the fallback's status. `not_found_service` forces 404. A fallback to `index.html` therefore answers 200 for any path ([ServeDir](https://docs.rs/tower-http/0.7.1/tower_http/services/fs/struct.ServeDir.html)).
- 0.7.0 added strong `ETag` and conditional request support to `ServeDir`, made trailing-slash file requests return 404, and made `Vary: Accept-Encoding` appear with precompressed files ([changelog](https://raw.githubusercontent.com/tower-rs/tower-http/master/tower-http/CHANGELOG.md)).
- 0.7.0 also changed `CompressionLayer` so a client that refuses every encoding gets 406. The default compression predicate skips images, gRPC, server-sent events and bodies under 32 bytes ([changelog](https://raw.githubusercontent.com/tower-rs/tower-http/master/tower-http/CHANGELOG.md), [predicate](https://docs.rs/tower-http/latest/src/tower_http/compression/predicate.rs.html)).
- `SetResponseHeaderLayer::overriding` replaces a header, and `if_not_present` keeps an existing one ([set_header](https://docs.rs/tower-http/latest/tower_http/set_header/response/index.html)).
- In axum, `fallback_service` is called only when no route matches. A matched handler that returns 404 itself does not reach the fallback ([Router](https://docs.rs/axum/0.8.9/axum/struct.Router.html)).

### nginx

- `try_files` checks files in order and ends with an internal redirect to the last URI ([ngx_http_core_module](https://nginx.org/en/docs/http/ngx_http_core_module.html)).
- `gzip_static` serves `.gz` files and is not built by default, it needs `--with-http_gzip_static_module` ([gzip_static](https://nginx.org/en/docs/http/ngx_http_gzip_static_module.html)).

### Same origin or separate hosts

- With a cross-origin API and cookies, the response must name an explicit origin (not `*`) and send `Access-Control-Allow-Credentials: true`. The preflight cache defaults to 5 seconds ([MDN CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)).
- Vite's dev server can proxy a path prefix such as `/api` to the API and rewrite it ([server.proxy](https://vite.dev/config/server-options#server-proxy)).

Concerns:
- The API has no path prefix, so a path split on one host needs an explicit list of API paths in Caddy, or an API change.
- The compressed size of the first build is not known, so the value of precompression is not measured.

Assessment: Caddy serves the files and proxies the API on one host. This gives the same origin (no CORS), TLS in one place, and no Node process. Use `encode` first and add precompressed files only if the build size justifies the extra build step. The axum option is workable but mixes two jobs, and its 200 fallback conflicts with the API's documented 404 for unknown paths.

Assessment: mark `assets/*` immutable for one year, send `no-cache` for `index.html`, and keep the previous release's `assets/` for a while after each deploy. Add a `vite:preloadError` handler that reloads the page.

Alternatives: nginx with `try_files` and `gzip_static` (needs the ACME module or Certbot for TLS). A separate app host such as `app.` with an `api.` host (needs CORS and credentials).

## Content Security Policy and StyleX

What it is for: limiting what scripts and styles the back office can load, as a second defence after input escaping.

- MDN recommends a strict CSP based on nonces or hashes. Nonces must be unique per response, so static HTML cannot carry them without a server that rewrites it ([MDN CSP guide](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP)).
- The same guide shows `object-src 'none'` and `base-uri 'none'` and recommends `frame-ancestors 'none'` unless the site must be framed ([MDN CSP guide](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP)).
- `Content-Security-Policy-Report-Only` reports without blocking and cannot be set in a `<meta>` element. Both headers can be sent together ([MDN CSP guide](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP)).
- With `style-src` set, MDN says inline `<style>` blocks, `style` attributes, `setAttribute("style", ...)` and `style.cssText` are blocked. Setting `element.style.property` directly is not blocked ([MDN style-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/style-src)).
- React's client code applies style props with `style.setProperty` or direct property assignment, so client-rendered inline styles fall in the allowed group (this is the main branch, React version not checked) ([CSSPropertyOperations.js](https://raw.githubusercontent.com/facebook/react/main/packages/react-dom-bindings/src/client/CSSPropertyOperations.js)).
- The StyleX build-time compiler writes a stylesheet. The docs recommend it for development and production, and `stylex.props` returns a `className` and a `style` object ([installation](https://stylexjs.com/docs/learn/installation/), [props](https://stylexjs.com/docs/api/javascript/props/)).
- `@astryxdesign/build` writes one shared stylesheet in production and sets `runtimeInjection: false` in its webpack config ([build README](https://raw.githubusercontent.com/meta/astryx/main/packages/build/README.md)).
- Astryx core `Theme` creates `<style>` elements for a runtime theme and sets no nonce on them. For a built theme it skips injection: the code returns early when `theme.__built` is set, with the comment that built themes have their CSS in a separate file. The built Neutral theme (`@astryxdesign/theme-neutral/built`) sets `__built: true`, so on the prebuilt route its CSS comes from `theme.css` ([Theme.tsx](https://raw.githubusercontent.com/meta/astryx/v0.7.22/packages/core/src/theme/Theme.tsx), [neutral.js](https://cdn.jsdelivr.net/npm/@astryxdesign/theme-neutral@0.7.22/dist/neutral.js)).
- `ensureSlideRules` in the Layer code still creates a `<style>` element with no nonce and appends it to `<head>`. It holds the `@position-try` rules that place layers such as menus and popovers ([layerSlideRules.ts](https://raw.githubusercontent.com/meta/astryx/v0.7.22/packages/core/src/Layer/layerSlideRules.ts)).
- The touch-action rule code prefers a constructable stylesheet and falls back to a `<style>` element ([touchActionRule.ts](https://raw.githubusercontent.com/meta/astryx/v0.7.22/packages/core/src/gestures/touchActionRule.ts)).
- The text size probe sets `style.cssText` on a hidden element, in the code path for `font: -apple-system-body`, which only some browsers support ([dynamicType.ts](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/theme/dynamicType.ts)).
- Vite adds a nonce to script, style and link tags when `html.cspNonce` is set, with a placeholder that must be replaced per request. It inlines assets under 4096 bytes as `data:` URIs by default, so `img-src` and `font-src` need `data:` or `assetsInlineLimit: 0` ([Vite CSP](https://vite.dev/guide/features#content-security-policy-csp), [assetsInlineLimit](https://vite.dev/config/build-options#build-assetsinlinelimit)).

Concerns:
- A policy with `style-src 'self'` would likely block the Layer slide rules `<style>` element, so menus and popovers may lose their placement. A runtime theme, which the prebuilt route does not use, would also lose its component overrides. The result would be misplaced layers, not a crash (assessment, code read, not run).
- Whether hash sources can allow script-created `<style>` text, and whether constructable stylesheets are exempt, was not confirmed from a primary page.

Assessment: ship `script-src 'self'` and `style-src 'self' 'unsafe-inline'` as the first enforced policy. The script rule needs a build with no inline script, which must be checked on the real output. Roll out in Report-Only mode and watch the console on every page before enforcing. Re-test after every Astryx upgrade, because 0.7.x moves fast.

## Other security headers

- OWASP recommends `Strict-Transport-Security` with max-age 63072000 plus includeSubDomains and preload, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and a `Permissions-Policy` that turns off unused features such as geolocation, camera and microphone ([OWASP headers](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html)).
- OWASP also lists `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-site` and `Cross-Origin-Embedder-Policy: require-corp`, and says to send `X-Frame-Options: DENY` or use `frame-ancestors`. It warns that a long HSTS max-age can lock users out if the certificate lapses ([OWASP headers](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html)).
- OWASP says not to rely on `X-XSS-Protection` and notes `no-store` for sensitive responses ([OWASP headers](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html)).
- MDN says preload needs max-age of at least 31536000, includeSubDomains and the preload directive, and that a subdomain policy does not cover the parent domain ([MDN HSTS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security)).
- Caddy's `header` directive can set all of these in one block for a site ([header](https://caddyserver.com/docs/caddyfile/directives/header)).

Assessment: set HSTS with a one-year max-age first and add preload later, after the API host and any subdomains are all on HTTPS. Set `nosniff`, the referrer policy, a minimal permissions policy and `frame-ancestors 'none'` now. Delay COEP, because it blocks cross-origin resources that do not opt in. Delay COOP until the billing provider's flow is known, since a popup flow may depend on `window.opener`.

Assessment: the session cookie belongs to the API, so its flags (`Secure`, `HttpOnly`, `SameSite`) are API work and need tests there. The web app should send no tokens to `localStorage`.

## Browser support targets

- Astryx tier 1 is Chrome and Edge 125, Safari 26 and Firefox 147 or newer. Tier 2 is Chrome and Edge 114, Safari 17 and Firefox 125. Below tier 2, `light-dark()` is missing and theme colours may fall back ([Astryx browser support](https://astryx.atmeta.com/docs/browser-support)).
- In tier 2, only anchor positioning is missing, so tooltips, menus and popovers may not sit beside their trigger ([Astryx browser support](https://astryx.atmeta.com/docs/browser-support)).
- Vite 8's default `build.target` is Chrome 111, Edge 111, Firefox 114 and Safari 16.4, from Baseline Widely Available on 2026-01-01 ([build options](https://vite.dev/config/build-options)).
- StatCounter shows Indonesia in November 2026 as Chrome 78.1, Safari 9.2, Edge 6.28, Firefox 3.12 and Samsung Internet 1.41 percent, all platforms ([StatCounter](https://gs.statcounter.com/browser-market-share/all/indonesia)).
- Playwright 1.66.0 was tested against Chrome 159 and Edge 159, and bundles Firefox 162 ([release](https://github.com/microsoft/playwright/releases/tag/v1.66.0)).

Concerns:
- The StatCounter figures are vendor shares for all platforms, not versions, and not the owner's users.
- The Vite default target sits below Astryx tier 2 for all four browsers, so the build would transpile for browsers Astryx does not support.

Assessment: state tier 2 as the floor and tier 1 as the tested level. Samsung Internet is Chromium based but its version floor was not checked. Set `build.target` to match the chosen Astryx tier, and test Chromium, Firefox and WebKit in end-to-end runs.

## Error reporting

- `@sentry/react` 11.26.0 supports React 17 to 19. For React 19, `Sentry.reactErrorHandler` plugs into `createRoot` through `onUncaughtError`, `onCaughtError` and `onRecoverableError` ([Sentry React docs](https://docs.sentry.io/platforms/javascript/guides/react/)).
- Sentry recommends a tunnel through your own origin to avoid ad blockers. Source maps are generated and uploaded only on production builds ([Sentry React docs](https://docs.sentry.io/platforms/javascript/guides/react/), [source maps](https://docs.sentry.io/platforms/javascript/guides/react/sourcemaps/)).
- Self-hosted Sentry asks for 4 cores, 16 GB RAM plus 16 GB swap, and 20 GB of disk ([self-hosted](https://develop.sentry.dev/self-hosted/)).
- GlitchTip needs PostgreSQL 14 or newer. It says 512 MB RAM is recommended and 256 MB is the minimum for all-in-one mode. Its SDK page points to "any Sentry-compatible SDK" and lists JavaScript and React ([install](https://glitchtip.com/documentation/install), [SDK docs](https://glitchtip.com/sdkdocs)).
- The API is planned to write JSON logs to journald and to treat a Sentry layer in the API as optional (not checked here).

Concerns:
- The back office shows customer and sales data. A reporter must not send page contents, form values or session identifiers.
- Source maps served publicly expose source. Whether to upload and delete them was not decided in the pages read.

Assessment: do not self-host Sentry or GlitchTip on the shared VM. Pick between a hosted service with the Sentry SDK and a small first-party endpoint in the API that writes browser errors to the same log. The second needs API work and gives no grouping. A CSP `report-to` endpoint could share it.

## What a release of the web app is

- A GitHub Release is tied to a tag. Assets can be attached, each file under 2 GiB and up to 1000 per release. Source archives hold the repository files, not build output ([releases](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository), [about releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)).
- If immutable releases are on, assets cannot be added or replaced after publishing. The docs advise a draft release, then attach all assets, then publish ([managing releases](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)).
- `gh release upload <tag> <files>` adds assets. `--clobber` deletes the old asset first, so a failed upload loses it ([gh release upload](https://cli.github.com/manual/gh_release_upload)).
- `actions/attest` v4.2.2 needs `id-token: write`, `attestations: write` and `contents: read`. `gh attestation verify` checks a file against its repository ([artifact attestations](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations)).
- The release steps in [CONTRIBUTING.md](../../CONTRIBUTING.md#releases) end with a tag on the merge commit and a published GitHub Release with generated notes.

Assessment: the artefact is one tarball named `lumio-web-vX.Y.Z.tar.gz` holding the `dist` folder, plus a SHA-256 checksum file. A workflow runs on the tag, builds from that exact commit with the lockfile, and uploads both files to the Release. A draft-then-publish order avoids trouble if immutable releases are enabled, but the current steps publish the Release from the tag after pushing it, so decide whether the workflow or the release step uploads the files first.

Assessment: deploy by copying the tarball to the server, unpacking it into a versioned folder, then pointing a `current` link at it, which Caddy uses as `root`. Keep the previous folder for rollback and for old tabs. Whether Caddy follows the link was not confirmed, so test it, or use two roots.

## Open points

- Windows and Linux are read in this file as the web developer's machines and the CI runners. Which desktop browsers the web app supports is O1 in [../open-questions.md](../open-questions.md). The owner decided that the desktop cashier is a separate app built with GPUI, so it does not run this web app.
- Test API source for end-to-end runs: a mock built from `openapi.json`, or the real API with PostgreSQL started in a Linux job. The second needs an API build or image in CI.
- API paths: add a prefix to the API, or list its paths in Caddy, or use a separate API host.
- ESLint plus Prettier, or Biome with a gap in StyleX rules.
- TypeScript 6 or 7 for the type check step, and the order to adopt 7.1.
- Which Astryx tier is the support floor, and which `build.target` follows.
- CSP: accept `'unsafe-inline'` for styles, or ask Astryx for nonce support.
- Error reporting: hosted service or first-party endpoint, and who owns the data.
- Whether the release workflow or the manual step uploads the artefact, and how the server fetches it.

## Not established

- Whether `@stylexjs/eslint-plugin` 0.19.2 loads in an ESLint 10 flat config.
- Which invalid styles the StyleX compiler rejects, since its installation page calls it forgiving.
- Whether `astryxStylex()` works under Vitest, and whether Astryx's types compile under TypeScript 7.0.
- Whether a running app with the built Neutral theme adds no `<style>` element from `Theme`, and how the Layer slide rules behave under a strict `style-src`. The code was read, not run.
- Whether CSP hash sources cover script-created `<style>` elements, and whether `adoptedStyleSheets` and `replaceSync` are exempt. MDN's style-src page does not say.
- Which React version the main-branch `CSSPropertyOperations.js` belongs to.
- Whether Caddy's `file_server` sends `ETag` and `Last-Modified`, and whether it follows symlinks. The pages read do not say.
- Memory use of Caddy on the VM, and the compressed size of the first production build.
- Whether `add_header` inheritance in nginx matches expectations. The page read does not cover it.
- Quotas and plan limits for GitHub-hosted runners, artefact attestations and hosted error tracking. They were not read.
- Whether Samsung Internet versions meet the Astryx floors.
- Whether GlitchTip supports source map upload for the Sentry browser SDK.
- The current nginx stable version. The nginx home page does not show it.
- Whether the Astryx `Theme` and Layer code behave the same on the next release, since 0.7.23 is unreleased.
