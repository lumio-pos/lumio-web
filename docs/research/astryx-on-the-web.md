# Astryx in a React web app

> Superseded on 19 December 2026. The owner decided on 18 December 2026 that the web back office uses the Lumio Design System instead of Astryx (see [CLAUDE.md](../../CLAUDE.md#fixed) and [stack.md](../stack.md)). This file is kept for reference and is not a basis for new work.

This file covers the Astryx design system and its Neutral theme in a React web back office, including Windows and Linux developer machines and desktop browsers. Everything was checked on 11 December 2026. A bullet marked "assessment" is a judgement. All other bullets end with their source.

## Takeaway

- Astryx is public, MIT licensed and in Beta. The newest stable release is 0.7.22 from 9 December 2026 ([GitHub README](https://github.com/meta/astryx), [npm core](https://registry.npmjs.org/@astryxdesign/core)).
- It needs React 19 or later and StyleX 0.19.x as peers ([npm core](https://registry.npmjs.org/@astryxdesign/core)).
- A Vite app needs no Astryx build plugin. Astryx ships pre-built CSS and JS. A StyleX compiler is needed only to compile the app's own `stylex.create()` calls ([core README](https://raw.githubusercontent.com/meta/astryx/main/packages/core/README.md)).
- Core ships a data table with sorting, filtering, selection, server-side pagination and virtualization, plus dialog, toast, date inputs, form fields and an app shell. The chart packages are canary only ([sitemap](https://astryx.atmeta.com/sitemap.xml), [README](https://github.com/meta/astryx)).
- Astryx has no Indonesian catalog among its 30 locale files ([locales folder](https://github.com/meta/astryx/tree/main/packages/core/locales)).
- Assessment: Astryx is usable for the back office today. The risk is churn, not missing components. Pin exact versions and plan a dated upgrade step.

## Versions checked

| Item | Version | Date | Status |
|---|---|---|---|
| @astryxdesign/core | 0.7.22 | 2026-12-09 | Beta, MIT |
| @astryxdesign/theme-neutral | 0.7.22 | 2026-12-09 | Beta, MIT |
| @astryxdesign/cli | 0.7.22 | 2026-12-09 | Beta, MIT |
| @astryxdesign/build | 0.7.22 | 2026-12-09 | Beta, MIT |
| @astryxdesign/richtext | 0.7.22 | 2026-12-09 | Beta |
| @astryxdesign/charts, @astryxdesign/vega | canary tag 0.7.23-canary.g75da3e7, `latest` is 0.0.0-bootstrap.0 | 2026-12-10 | no stable release |
| @stylexjs/stylex and plugins | 0.19.2 | 2026-11-12 | MIT, 0.x |
| React and React DOM | 19.3.1 | 2026-10-14 | stable |
| Vite | 8.4.2 | 2026-12-08 | stable |
| @vitejs/plugin-react | 6.3.1 | 2026-12-02 | stable |
| lucide-react | 1.89.0 | 2026-12-08 | ISC |

Sources: [npm core](https://registry.npmjs.org/@astryxdesign/core), [npm neutral](https://registry.npmjs.org/@astryxdesign/theme-neutral), [npm cli](https://registry.npmjs.org/@astryxdesign/cli), [npm build](https://registry.npmjs.org/@astryxdesign/build), [npm richtext](https://registry.npmjs.org/@astryxdesign/richtext), [npm charts](https://registry.npmjs.org/@astryxdesign/charts), [npm vega](https://registry.npmjs.org/@astryxdesign/vega), [npm stylex](https://registry.npmjs.org/@stylexjs/stylex), [npm react](https://registry.npmjs.org/react), [npm vite](https://registry.npmjs.org/vite), [npm plugin-react](https://registry.npmjs.org/@vitejs/plugin-react), [npm lucide-react](https://registry.npmjs.org/lucide-react).

## Packages and release state

- The scoped packages are @astryxdesign/core (components, theme system, utilities), @astryxdesign/cli (docs, templates, scaffolding, themes, codemods), @astryxdesign/build (build plugins for StyleX source builds) and seven themes named @astryxdesign/theme-* ([README](https://github.com/meta/astryx)).
- The README says Astryx is "Currently in Beta" and built on React 19+ and StyleX ([README](https://github.com/meta/astryx)).
- The repository license is MIT. The npm metadata of core, theme-neutral and cli shows MIT ([npm core](https://registry.npmjs.org/@astryxdesign/core), [npm neutral](https://registry.npmjs.org/@astryxdesign/theme-neutral), [npm cli](https://registry.npmjs.org/@astryxdesign/cli)).
- npm latest and the newest GitHub release are both 0.7.22. GitHub does not flag it as a pre-release ([GitHub releases](https://api.github.com/repos/meta/astryx/releases?per_page=3)).
- The main branch already carries 0.7.23 and canary builds of it are on npm. Stable users stay on 0.7.22 ([core package.json](https://raw.githubusercontent.com/meta/astryx/main/packages/core/package.json), [npm dist-tags](https://registry.npmjs.org/-/package/@astryxdesign/core/dist-tags)).
- Core 0.1.0 was published on 24 June 2026, 0.5.0 on 24 August, 0.6.0 on 10 September and 0.7.0 on 13 October. Twenty-three 0.7.x releases came out between 13 October and 9 December 2026 ([npm core](https://registry.npmjs.org/@astryxdesign/core)).
- The repository page shows 35.9k stars and 9,382 commits. Its tab labels show 348 issues and 583 pull requests, and the page does not say whether those count open items only. These numbers change from hour to hour ([GitHub](https://github.com/meta/astryx)).
- The README says Astryx grew inside Meta over eight years and powers more than 13,000 apps there ([README](https://github.com/meta/astryx)).
- Core unpacks to about 35 MB on disk, because the package ships both `src` and `dist`. Neutral unpacks to about 0.35 MB ([npm core 0.7.22](https://registry.npmjs.org/@astryxdesign/core/0.7.22), [npm neutral 0.7.22](https://registry.npmjs.org/@astryxdesign/theme-neutral/0.7.22)).
- Assessment: eight weeks of near daily patch releases inside a 0.x line means no version is "settled". Treat every upgrade as a small migration.

## React version

- Astryx requires React 19 or later. `react` and `react-dom` are peer dependencies at `>=19.0.0` ([getting started](https://astryx.atmeta.com/docs/getting-started), [npm core](https://registry.npmjs.org/@astryxdesign/core)).
- React 19.3.1 is the current stable release, published 14 October 2026 ([npm react](https://registry.npmjs.org/react)).
- Astryx's own Vite example app uses React 19.3.1 ([example-vite](https://raw.githubusercontent.com/meta/astryx/main/apps/example-vite/package.json)).

## StyleX and the build

### What StyleX is today

- The core peer range is `@stylexjs/stylex` `^0.19.0` ([npm core](https://registry.npmjs.org/@astryxdesign/core)).
- StyleX is at 0.19.2, published 12 November 2026, MIT licensed. The unplugin, Babel plugin, PostCSS plugin, Rollup plugin, ESLint plugin and CLI all share that version ([npm stylex](https://registry.npmjs.org/@stylexjs/stylex), [npm unplugin](https://registry.npmjs.org/@stylexjs/unplugin), [npm babel-plugin](https://registry.npmjs.org/@stylexjs/babel-plugin), [npm postcss-plugin](https://registry.npmjs.org/@stylexjs/postcss-plugin)).
- Assessment: a caret range on a 0.x version only allows 0.19.x. The next StyleX minor version will need an Astryx release that raises the peer range first.

### The prebuilt route (no Astryx plugin)

- The README says the app imports pre-built CSS and uses typed React components, with no build plugin and no styling library to adopt ([README](https://github.com/meta/astryx)).
- The core README says the Vite setup uses the same CSS imports and providers as the Next.js one and needs no build plugin ([core README](https://raw.githubusercontent.com/meta/astryx/main/packages/core/README.md)).
- Your own `stylex.create()` calls need the StyleX compiler. Without it they throw "Unexpected 'stylex.create' call at runtime" ([core README](https://raw.githubusercontent.com/meta/astryx/main/packages/core/README.md)).
- The styling page documents plain CSS and CSS Modules (with `var(--color-text-primary)` style tokens), StyleX tokens from `@astryxdesign/core/theme/tokens.stylex`, Tailwind v4 through `tailwind-theme.css`, and notes for Panda, Chakra, MUI, Emotion and UnoCSS ([styling libraries](https://astryx.atmeta.com/docs/styling-libraries)).
- The getting-started page lists four example apps. Its only Vite example is "Vite + Tailwind", and it does not mention a StyleX plugin for Vite ([getting started](https://astryx.atmeta.com/docs/getting-started)).
- The Vite + Tailwind example has no Astryx plugin and no StyleX plugin in its Vite config ([example-vite-tailwind config](https://raw.githubusercontent.com/meta/astryx/main/apps/example-vite-tailwind/vite.config.ts)).
- Assessment: the lowest-risk start is the prebuilt route with plain CSS or CSS Modules for the app's own styling. Add the StyleX compiler later only if the web developer chooses `xstyle` and `stylex.create()`.

### The source-build route (@astryxdesign/build)

- `@astryxdesign/build` compiles Astryx source with its own class prefix (`astryx`) and the app's code with the default `x` prefix. It puts each in a CSS layer: `reset < astryx-base < astryx-theme < product` ([build README](https://raw.githubusercontent.com/meta/astryx/main/packages/build/README.md)).
- The reason given is that StyleX atomic classes collide between library and app, which breaks theme overrides ([build README](https://raw.githubusercontent.com/meta/astryx/main/packages/build/README.md)).
- Documented integrations are: Vite (`@astryxdesign/build/vite`), Next.js with Turbopack (`withAstryx()` and a PostCSS plugin), Next.js with webpack (Babel and PostCSS plugins), and "any babel pipeline" ([build README](https://raw.githubusercontent.com/meta/astryx/main/packages/build/README.md)).
- Vite setup is `plugins: [...astryxStylex(), react()]`. The plugin sets the StyleX options, the layer order, the `resolve.alias` and `optimizeDeps.exclude` ([build README](https://raw.githubusercontent.com/meta/astryx/main/packages/build/README.md)).
- Install for Vite is `npm install -D @astryxdesign/build @stylexjs/babel-plugin @babel/core @stylexjs/unplugin` ([build README](https://raw.githubusercontent.com/meta/astryx/main/packages/build/README.md)).
- The build package has a peer dependency on `vite` `^8.1.3` and `@stylexjs/unplugin` `>=0.18.0` ([npm build](https://registry.npmjs.org/@astryxdesign/build)).
- Astryx's `example-vite` config is `plugins: [...astryxStylex(), react()]`, with `vite` ^8.1.3, `@vitejs/plugin-react` ^5.2.0 and `@stylexjs/unplugin` ^0.19.0 in its `package.json` ([example-vite config](https://raw.githubusercontent.com/meta/astryx/main/apps/example-vite/vite.config.ts), [example-vite package.json](https://raw.githubusercontent.com/meta/astryx/main/apps/example-vite/package.json)). The StyleX Vite guide documents `@stylexjs/unplugin` for Vite on its own ([StyleX Vite guide](https://stylexjs.com/docs/learn/installation/vite/)).
- Astryx's `example-vite` app also needs a CSS file so Vite emits a CSS asset for StyleX to append to. The example holds a placeholder rule with the comment "Placeholder to ensure Vite emits a CSS asset for StyleX aggregation" ([example-vite index.css](https://raw.githubusercontent.com/meta/astryx/main/apps/example-vite/src/index.css), [main.tsx](https://raw.githubusercontent.com/meta/astryx/main/apps/example-vite/src/main.tsx)).
- The example sets `"browserslist": ["last 1 Chrome version"]`. The webpack path in the build README sets the same ([example-vite package.json](https://raw.githubusercontent.com/meta/astryx/main/apps/example-vite/package.json), [build README](https://raw.githubusercontent.com/meta/astryx/main/packages/build/README.md)).
- The README says a swizzled copy of a component (made with `astryx swizzle`) is compiled as library code through a marker file. Turbopack builds do not read that marker yet ([build README](https://raw.githubusercontent.com/meta/astryx/main/packages/build/README.md)).

### Which bundler plugins exist for StyleX itself

- The StyleX installation page lists guides for Next.js, Bun, Vite (with React, React Server Components, React Router RSC, SvelteKit, RedwoodSDK, Waku), Webpack, Rspack, Esbuild, PostCSS, Babel and a CLI. Rollup is not listed there ([StyleX installation](https://stylexjs.com/docs/learn/installation)).
- The StyleX documentation index says `@stylexjs/unplugin` covers Vite, Rollup, Webpack, esbuild and Rspack, and that Next.js uses the Babel and PostCSS plugins ([StyleX LLM resources](https://stylexjs.com/docs/llm-resources)). The two pages disagree on Rollup. The unplugin page is the more specific source.
- The StyleX Vite guide says to keep `stylex.vite()` before the framework plugins to keep Fast Refresh, and to provide a CSS entry so Vite emits an asset ([StyleX unplugin configuration](https://stylexjs.com/docs/api/configuration/unplugin)).
- The older `@stylexjs/nextjs-plugin` and `@stylexjs/webpack-plugin` are at 0.11.1 from 3 March 2025. The 0.19 line has no new release of them ([npm nextjs-plugin](https://registry.npmjs.org/@stylexjs/nextjs-plugin), [npm webpack-plugin](https://registry.npmjs.org/@stylexjs/webpack-plugin)).
- Astryx documents no Rspack, esbuild, Rollup, Parcel or Bun setup ([build README](https://raw.githubusercontent.com/meta/astryx/main/packages/build/README.md)).

### Vite and its plugin versions

- Vite 8.4.2 needs Node `^20.19.0 || >=22.12.0` ([npm vite](https://registry.npmjs.org/vite)).
- `@vitejs/plugin-react` 6.3.1 has a peer of `vite ^8.0.0`. Astryx's example still uses `^5.2.0`, whose peer range also includes Vite 8 ([npm plugin-react](https://registry.npmjs.org/@vitejs/plugin-react), [plugin-react 5.2.0](https://registry.npmjs.org/@vitejs/plugin-react/5.2.0), [example-vite package.json](https://raw.githubusercontent.com/meta/astryx/main/apps/example-vite/package.json)).
- Assessment: Vite 8 is the only Vite version the build plugin accepts, so choosing the source-build route also fixes the Vite major version.

## The Neutral theme

- Install is `npm install @astryxdesign/core @astryxdesign/theme-neutral @stylexjs/stylex` plus the CLI as a dev dependency, then `npx @astryxdesign/cli init` ([README](https://github.com/meta/astryx)).
- The getting-started page documents `npx @astryxdesign/cli theme add neutral`. The generated app module imports the theme's production and font CSS ([getting started](https://astryx.atmeta.com/docs/getting-started)).
- The core README documents a manual alternative. Import four stylesheets in this order: `theme-neutral/fonts.css`, `core/reset.css`, `core/astryx.css`, `theme-neutral/theme.css` ([core README](https://raw.githubusercontent.com/meta/astryx/main/packages/core/README.md)).
- The two ways must not be mixed. A theme added with `theme add` already imports `theme.css` and `fonts.css`, and doing both registers each font face twice ([core README](https://raw.githubusercontent.com/meta/astryx/main/packages/core/README.md)).
- The import order maps to CSS layers: `reset.css` in `@layer reset`, component styles in `@layer astryx-base`, `theme.css` in `@layer astryx-theme`. Unlayered app CSS wins over all three ([core README](https://raw.githubusercontent.com/meta/astryx/main/packages/core/README.md), [getting started](https://astryx.atmeta.com/docs/getting-started)).
- The app root wraps in `<Theme theme={neutralTheme}>`, with `neutralTheme` from `@astryxdesign/theme-neutral/built` ([theme-neutral README](https://raw.githubusercontent.com/meta/astryx/main/packages/themes/neutral/README.md)).
- Neutral exports `.` (source build), `./built`, `./theme.css` and `./fonts.css`. Use the bare path only with `@astryxdesign/build` and `/built` otherwise ([theme-neutral package.json](https://raw.githubusercontent.com/meta/astryx/main/packages/themes/neutral/package.json), [theme-neutral README](https://raw.githubusercontent.com/meta/astryx/main/packages/themes/neutral/README.md)).
- Neutral depends on `lucide-react` `^1.66.0` at runtime ([npm neutral](https://registry.npmjs.org/@astryxdesign/theme-neutral)).
- Components import from their own entry path, for example `@astryxdesign/core/Button`. Core exports 185 entry points ([getting started](https://astryx.atmeta.com/docs/getting-started), [core package.json](https://raw.githubusercontent.com/meta/astryx/main/packages/core/package.json)).
- The pre-built `astryx.css` is 332 KB and `reset.css` is 12 KB. Neutral's `theme.css` is 57 KB. These are sizes on disk, not compressed ([jsDelivr core](https://data.jsdelivr.com/v1/packages/npm/@astryxdesign/core@0.7.22), [jsDelivr neutral](https://data.jsdelivr.com/v1/packages/npm/@astryxdesign/theme-neutral@0.7.22)).
- Neutral's body and heading font is Figtree with fallbacks `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`. Code uses `ui-monospace` then SF Mono, Monaco, Consolas, Liberation Mono, Courier New ([neutralTheme.ts](https://raw.githubusercontent.com/meta/astryx/main/packages/themes/neutral/src/neutralTheme.ts)).
- Neutral raises the type scale from base 14 to base 16 on coarse pointers below the `lg` breakpoint ([neutralTheme.ts](https://raw.githubusercontent.com/meta/astryx/main/packages/themes/neutral/src/neutralTheme.ts)).
- Themes can be customised with `defineTheme({extends: ...})`. `theme eject` is only for an independent fork ([getting started](https://astryx.atmeta.com/docs/getting-started)).
- Other themes exist: butter, chocolate, gothic (dark only), matcha, stone and y2k ([getting started](https://astryx.atmeta.com/docs/getting-started)).
- After upgrading Astryx, every custom built theme must be rebuilt and deployed together with the new files ([theming](https://astryx.atmeta.com/docs/theme)).

## Light and dark mode

- `<Theme>` takes `theme`, `mode` and `children`. `mode` is `'system'` by default (follows the OS), or `'light'` or `'dark'` to force one ([theming](https://astryx.atmeta.com/docs/theme)).
- Tokens may be `[light, dark]` tuples and the matching value is picked. Neutral draws both modes ([theming](https://astryx.atmeta.com/docs/theme), [neutralTheme.ts](https://raw.githubusercontent.com/meta/astryx/main/packages/themes/neutral/src/neutralTheme.ts)).
- The theming page shows a toggle with React state. It does not describe saving the choice, so persistence is the app's job ([theming](https://astryx.atmeta.com/docs/theme)).
- Server-rendered apps can set `<html data-theme="dark">` for the first paint. Built themes ship pre-compiled CSS and are "fully SSR safe with no flash". Runtime themes inject a `<style>` at hydration and can flash ([theming](https://astryx.atmeta.com/docs/theme)).
- A different `Theme` can be nested to mix modes, such as a dark sidebar beside light content ([theming](https://astryx.atmeta.com/docs/theme)).
- The theme paints no page background. Wrap pages in `AppShell` or add a body background rule ([theming](https://astryx.atmeta.com/docs/theme)).
- Assessment: for a client-only app, store the owner's choice (system, light, dark) in local storage and pass it to `mode`. A first-paint flash is then limited to the moment before the script runs.

## Fonts and icons

- The Neutral package ships Figtree as local woff2 files for Latin and Latin Extended at weights 400, 500, 600 and 700, with the font licence file. `fonts.css` uses `font-display: fallback` and requests nothing from outside the app ([jsDelivr neutral](https://data.jsdelivr.com/v1/packages/npm/@astryxdesign/theme-neutral@0.7.22), [fonts.css](https://cdn.jsdelivr.net/npm/@astryxdesign/theme-neutral@0.7.22/fonts.css)).
- A theme loads no fonts by itself. The app must import the font CSS, and the build warns when a theme names fonts it does not load ([theming](https://astryx.atmeta.com/docs/theme)).
- Core's CDN example loads Figtree from Google Fonts. That is the CDN route only. The package route uses the bundled files ([core README](https://raw.githubusercontent.com/meta/astryx/main/packages/core/README.md)).
- Indonesian uses Latin letters, so the Latin subset covers it. Assessment: no extra font file is needed.
- The icons page does not name a default icon library. It shows Lucide only as an example. Themes map built-in icon names such as `close` and `chevronDown` to their own artwork ([icons](https://astryx.atmeta.com/docs/icons)).
- The Neutral README says it "Uses Lucide icons", and the package depends on `lucide-react` ([theme-neutral README](https://raw.githubusercontent.com/meta/astryx/main/packages/themes/neutral/README.md), [npm neutral](https://registry.npmjs.org/@astryxdesign/theme-neutral)).
- `lucide-react` is ISC licensed and its npm metadata sets `sideEffects` to false, which allows tree shaking by named import ([npm lucide-react](https://registry.npmjs.org/lucide-react)).
- The icons page says nothing on bundle size or tree shaking of the registry ([icons](https://astryx.atmeta.com/docs/icons)).
- The changelog says 0.8.0 makes a `drag` entry required in any registry typed as `IconRegistry`. This affects only custom icon registries ([changelog](https://astryx.atmeta.com/changelog)).

## Components a back office needs

Presence below comes from the component sitemap and the component doc files in the repository. Behaviour was not run.

- Data table: `Table` with plugin hooks for sorting (`useTableSortable`), filtering, selection, pagination, row expansion, sticky columns, column resize, column settings, grouped rows, tree data, infinite scroll, and row and column virtualization ([sitemap](https://astryx.atmeta.com/sitemap.xml), [Table doc](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/Table/Table.doc.mjs)).
- Table data is an array of rows with a `columns` definition. Rows must be `Record<string, unknown>`. Column widths use `proportional(n)` or `pixel(n)` helpers ([Table doc](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/Table/Table.doc.mjs)).
- Pagination supports client slicing, server-side paging with `totalItems` or `totalPages`, and cursor paging with `hasMore` ([useTablePagination doc](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/Table/useTablePagination.doc.mjs)).
- The Table has no `onRowClick` prop. The supported way to open details is a link or button in the main cell, or row expansion ([Table doc](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/Table/Table.doc.mjs)).
- On a phone, wide tables scroll sideways. The Table doc suggests also rendering a `List` for phone-first pages ([Table doc](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/Table/Table.doc.mjs)).
- Forms: `Field`, `FormLayout`, `TextInput`, `TextArea`, `NumberInput`, `Selector`, `MultiSelector`, `CheckboxInput`, `RadioList`, `Switch`, `Slider`, `FileInput`, `Stepper` and a form-wizard template ([sitemap](https://astryx.atmeta.com/sitemap.xml)).
- `NumberInput` has a `formatValue` prop that formats the committed value when not focused. A pasted formatted number is read under the field's locale ([NumberInput doc](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/NumberInput/NumberInput.doc.mjs)).
- The component docs read do not mention React Hook Form, Formik or a schema validator. They show `Field` status and `FormLayout` error behaviour props ([FormLayout doc](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/FormLayout/FormLayout.doc.mjs)).
- Dates: `DateInput`, `DateRangeInput`, `DateTimeInput`, `TimeInput` and `Calendar`. `DateInput` is a text input with a calendar popover ([DateInput doc](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/DateInput/DateInput.doc.mjs)).
- From 0.7.22, `DateRangeInput` opens a bottom sheet on coarse pointers instead of a popover ([changelog](https://astryx.atmeta.com/changelog)).
- Dialogs: `Dialog` uses the native `<dialog>` element and is modal. `AlertDialog`, `Drawer`, `BottomSheet` and imperative hooks (`useImperativeDialog`, `useImperativeAlertDialog`) also exist ([Dialog doc](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/Dialog/Dialog.doc.mjs), [sitemap](https://astryx.atmeta.com/sitemap.xml)).
- Toasts: `Toast` is shown with `useToast()`. It needs no provider and has auto-dismiss, stacking and de-duplication ([Toast doc](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/Toast/Toast.doc.mjs)).
- Navigation shell: `AppShell` (header, side nav, main content), `SideNav` (collapsible and resizable), `TopNav`, `MobileNav` (slide-out drawer for phones), `Breadcrumbs`, `TabList`, `Pagination` and `CommandPalette` ([AppShell doc](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/AppShell/AppShell.doc.mjs), [SideNav doc](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/SideNav/SideNav.doc.mjs), [MobileNav doc](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/MobileNav/MobileNav.doc.mjs)).
- Other useful pieces: `Banner`, `EmptyState`, `Skeleton`, `Spinner`, `Badge`, `StatusDot`, `ProgressBar`, `DropdownMenu`, `Tooltip` and `Popover` ([sitemap](https://astryx.atmeta.com/sitemap.xml)).
- Page templates for dashboard, table page, table filter, settings, detail page, login, shell with side nav and shell with top nav exist in the CLI and on the templates page ([sitemap](https://astryx.atmeta.com/sitemap.xml)).
- Routing: `LinkProvider` replaces the default `<a>` with a router link component for all Astryx links. It passes `href` and a `to` equal to `href` ([LinkProvider source](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/Link/LinkProvider.tsx)).
- The LinkProvider docs only show Next.js `Link` as an example. A React Router or TanStack Router `Link` is not documented ([LinkProvider doc](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/Link/LinkProvider.doc.mjs)).
- Not found in the sitemap: a stand-alone money or currency input, a CSV export helper, and a form library binding ([sitemap](https://astryx.atmeta.com/sitemap.xml)).

### Charts

- `@astryxdesign/charts` and `@astryxdesign/vega` are published to npm only under the `canary` tag. Their `latest` tag points at `0.0.0-bootstrap.0` from 7 July 2026 ([README](https://github.com/meta/astryx), [npm charts](https://registry.npmjs.org/@astryxdesign/charts), [npm vega](https://registry.npmjs.org/@astryxdesign/vega)).
- The visualization page covers Recharts, the d3 library, Canvas 2D and Vega-Lite. It shows only bar chart examples. It gives no install commands ([visualization](https://astryx.atmeta.com/docs/visualization)).
- The theme exposes 56 data colors, used through `dataVars` in a StyleX build or through `var(--color-data-*)` in CSS. Canvas and Vega-Lite need resolved colors from `useTheme().token()` ([visualization](https://astryx.atmeta.com/docs/visualization)).
- The visualization page says axes, grid lines and tick labels are "not covered yet" ([visualization](https://astryx.atmeta.com/docs/visualization)).
- SVG and canvas charts use `role="img"` with an `aria-label` that describes the data ([visualization](https://astryx.atmeta.com/docs/visualization)).
- Assessment: do not depend on the canary chart packages. Use a separate chart library and feed it Astryx data colors. The choice of chart library belongs to the charts topic.

### Rich text

- `@astryxdesign/richtext` 0.7.22 is stable on npm and depends on Lexical 0.52 packages ([npm richtext](https://registry.npmjs.org/@astryxdesign/richtext)). A back office for retail likely does not need it.

## Localisation

- Astryx ships English plus first-party catalogs. Wrap the app in `InternationalizationProvider` with a `locale`. Missing keys fall back through the locale chain, for example `pt-BR`, then `pt`, then English ([internationalization](https://astryx.atmeta.com/docs/internationalization)).
- The locale folder holds 30 files: af-ZA, ar-SA, ca-ES, cs-CZ, da-DK, de-DE, el-GR, en, es-ES, fi-FI, fr-FR, he-IL, hu-HU, it-IT, ja-JP, ko-KR, nl-NL, no-NO, pl-PL, pt-BR, pt-PT, ro-RO, ru-RU, sr-SP, sv-SE, tr-TR, uk-UA, vi-VN, zh-CN and zh-TW. There is no Indonesian file ([locales folder](https://api.github.com/repos/meta/astryx/contents/packages/core/locales)).
- Assessment: Astryx's own strings (pagination, dialogs, table menus, date pickers) would show in English for an Indonesian user until the app supplies an `id` catalog.
- Custom locales go in through the `messages` prop, for example `messages={{'xx': catalog}}`. A catalog can be a plain key-to-string map. The `overrides` prop changes single strings ([internationalization](https://astryx.atmeta.com/docs/internationalization)).
- The app's own strings can use another i18n library next to the provider, or `useTranslator()` with a namespace like `'@myapp.actions.save'`. Both providers must use the same locale ([internationalization](https://astryx.atmeta.com/docs/internationalization)).
- Contributions go through Crowdin or a pull request against the locale JSON files ([internationalization](https://astryx.atmeta.com/docs/internationalization)).
- The page does not cover number or currency formatting. `NumberInput` uses the field's locale for pasting and display ([internationalization](https://astryx.atmeta.com/docs/internationalization), [NumberInput doc](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/NumberInput/NumberInput.doc.mjs)).
- Core depends on `intl-messageformat` `^11.2.9` for message formatting ([npm core](https://registry.npmjs.org/@astryxdesign/core)).
- Assessment: writing the Indonesian catalog is a one-time task. Its size was not counted. The English catalog is the template.

## Accessibility

- The core package description calls the components "accessible, themeable React components". The README says 150+ accessible components ([core package.json](https://raw.githubusercontent.com/meta/astryx/main/packages/core/package.json), [README](https://github.com/meta/astryx)).
- No WCAG conformance level and no accessibility conformance report were found on the pages read ([README](https://github.com/meta/astryx), [core docs](https://astryx.atmeta.com/docs/core), [principles](https://astryx.atmeta.com/docs/principles)).
- The 0.7.0 post makes specific claims: keycap text in `Kbd` meets WCAG AA contrast in every stable theme, Escape closes the top layer first for menus, popovers and dialogs inside a sheet, spacing scales with the browser font size, and dialog focus rings show only after keyboard use ([v0.7.0 post](https://astryx.atmeta.com/blog/astryx-v0-7-0)).
- The Table doc describes `aria-sort`, `aria-expanded` on the expand toggle, a keyboard-reachable scroll region, and pagination landmarks named to satisfy the axe rule `landmark-unique` ([Table doc](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/Table/Table.doc.mjs), [useTablePagination doc](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/Table/useTablePagination.doc.mjs)).
- `NumberInput` exposes the formatted value through `aria-valuetext` ([NumberInput doc](https://raw.githubusercontent.com/meta/astryx/main/packages/core/src/NumberInput/NumberInput.doc.mjs)).
- The repository has a workflow named `a11y-contract-shard.yml`. Its content was not read ([workflows folder](https://github.com/meta/astryx/tree/main/.github/workflows)).
- Assessment: the claims are specific and testable but not a certified level. The web developer should run an automated check (axe) on the real screens and on the Indonesian text.

## Working with AI coding tools

This is the content of the page https://astryx.atmeta.com/docs/working-with-ai ([working with AI](https://astryx.atmeta.com/docs/working-with-ai)).

- The CLI has an agent docs system. `npx @astryxdesign/cli init --features agents` writes instructions into `AGENTS.md` in the project root, so AI tools write correct Astryx code instead of generic React.
- Claude Code skips `AGENTS.md` when a `CLAUDE.md` or `.claude/CLAUDE.md` exists, so init writes into those files too, and writes copies into subfolders. Gemini CLI gets a one-line import in `GEMINI.md`.
- Text between the Astryx markers is owned by Astryx and rewritten by `init` and `upgrade`. Text outside the markers is left alone. `init --remove-agents` removes the generated files.
- `--agent` targets one tool: `claude`, `cursor`, `codex`, `hermes`, `muse` or `all`. For Cursor, `--agent-docs-path .cursor/rules/astryx.mdc` keeps frontmatter such as `alwaysApply: true`.
- `init --user` writes one short global skill file in the user's home folder, outside the repository, and links it into the skill folders of the agent tools. A project's own agent docs take precedence.
- The generated rules set a three-step flow: `build "<idea>"` for a starting template, `template <name> <path>` to scaffold it, and `component <Name>` for import, usage and props. They say to start pages from a template, avoid raw divs and inline `style`, and use design tokens.
- The page suggests asking the AI three questions before it writes code: the import path of Button, how to make a Dialog non-dismissible, and which prop Selector uses for its items.
- An npm script alias `"astryx": "node node_modules/@astryxdesign/cli/clients/cli/bin/astryx.mjs"` avoids path guessing. Output flags `--detail brief`, `--dense` and `--full` shorten or expand answers.
- The page prefers the CLI over MCP. For MCP, `npx @astryxdesign/cli mcp` is a stdio project server, and `https://astryx.atmeta.com/mcp` is a hosted docs-only server. `claude mcp add astryx -- npx @astryxdesign/cli mcp` registers it in Claude Code.
- The page does not mention `llms.txt`. The site serves one anyway and it points agents to the CLI ([llms.txt](https://astryx.atmeta.com/llms.txt)).
- The core README adds `npx @astryxdesign/cli doctor --built .` to check the setup and the code ([core README](https://raw.githubusercontent.com/meta/astryx/main/packages/core/README.md)).
- The core README warns to always use the scoped `@astryxdesign/cli`, because the unscoped `astryx` resolves to an unrelated npm package until the CLI is a dependency ([core README](https://raw.githubusercontent.com/meta/astryx/main/packages/core/README.md)).
- Assessment: `init` edits `CLAUDE.md` and `AGENTS.md` inside the repository. Review that diff once and commit it. Skip `init --user`, because it writes outside the repository.
- Assessment: the pnpm advice below matters here. The getting-started page suggests `minimumReleaseAgeExclude: ['@astryxdesign/*']` for pnpm users who delay new releases, and says to exempt the whole scope ([getting started](https://astryx.atmeta.com/docs/getting-started)). Assessment: the same advice carries over to bun's `minimumReleaseAgeExcludes`, whose scope-pattern support was not checked (see stack.md, layer 2).

## Server rendering

- Core components start with the `'use client'` directive, for example Button, Table, Dialog and `useToast` ([Button.js](https://cdn.jsdelivr.net/npm/@astryxdesign/core@0.7.22/dist/Button/Button.js), [Table.js](https://cdn.jsdelivr.net/npm/@astryxdesign/core@0.7.22/dist/Table/Table.js), [Dialog.js](https://cdn.jsdelivr.net/npm/@astryxdesign/core@0.7.22/dist/Dialog/Dialog.js)).
- The Next.js setup wraps the app in a client `Providers` file that holds `Theme` and `LinkProvider` ([core README](https://raw.githubusercontent.com/meta/astryx/main/packages/core/README.md)).
- The docs site itself is a Next.js app, which shows server rendering works with Astryx ([sitemap](https://astryx.atmeta.com/sitemap.xml), [docs page markup](https://astryx.atmeta.com/docs/styling)).
- The browser support page does not mention server rendering ([browser support](https://astryx.atmeta.com/docs/browser-support)).
- Astryx's Vite example renders with `createRoot` and has no server step ([example-vite main.tsx](https://raw.githubusercontent.com/meta/astryx/main/apps/example-vite/src/main.tsx)).
- Assessment: the back office is online-only and sits behind a login, so it needs no server rendering. A static Vite build keeps a Node process off the shared virtual machine. This needs no Astryx feature beyond the prebuilt CSS route.

## Browser support

- Tier 1 (full fidelity): Chrome and Edge 125+, Safari 26+, Firefox 147+. Tier 2 (officially supported, but menus, tooltips and popovers are not positioned beside their trigger): Chrome and Edge 114+, Safari 17+, Firefox 125+. Older browsers are best effort and lack `light-dark()` ([browser support](https://astryx.atmeta.com/docs/browser-support)).
- CSS anchor positioning sets the Tier 1 floor. The Popover API and `light-dark()` are also required ([browser support](https://astryx.atmeta.com/docs/browser-support)).
- Mobile: on-screen keyboard handling exists for the tall `BottomSheet` and `ChatLayout` composer in Safari on iOS, Firefox for Android and Chrome on Android. The app owns its viewport `<meta>` tag ([browser support](https://astryx.atmeta.com/docs/browser-support)).
- Assessment: owners on an old Android phone with a Chrome older than 125 get the Tier 2 experience. The share of such users in Indonesia was not checked.

## Windows and Linux

This section covers the Windows and Linux platforms as developer machines, CI runners and desktop browsers. It does not cover a desktop shell around the web app. The owner decided that the desktop cashier for Windows and Linux is a separate app built with GPUI, a Rust UI framework, so it does not use Astryx, which is a React library.

- The Astryx CLI needs Node `>=22.13.0` ([npm cli](https://registry.npmjs.org/@astryxdesign/cli), [GitHub](https://github.com/meta/astryx)).
- Vite 8.4.2 needs Node `^20.19.0 || >=22.12.0`. A single Node 22 LTS line from 22.13.0 up satisfies both ([npm vite](https://registry.npmjs.org/vite), [npm cli](https://registry.npmjs.org/@astryxdesign/cli)).
- The `@astryxdesign/build` package depends on `lightningcss`, which ships prebuilt binaries as optional dependencies for Linux (x64 and arm64, glibc and musl) and Windows (x64 and arm64) ([npm lightningcss](https://registry.npmjs.org/lightningcss)).
- The Babel and PostCSS plugins convert backslashes to forward slashes before they match library paths, and the Vite plugin joins output paths with `path.sep` converted to `/`. This is how the code handles Windows paths ([build babel.js](https://cdn.jsdelivr.net/npm/@astryxdesign/build@0.7.22/src/babel.js), [build index.js](https://cdn.jsdelivr.net/npm/@astryxdesign/build@0.7.22/src/index.js), [build vite.ts](https://cdn.jsdelivr.net/npm/@astryxdesign/build@0.7.22/src/vite.ts)).
- The suggested `astryx` npm script calls `node` on a file path, so the same line works in any shell on both platforms ([working with AI](https://astryx.atmeta.com/docs/working-with-ai)).
- Neutral's font stacks include Segoe UI (Windows) and Liberation Mono (common on Linux), and Figtree is bundled, so text does not depend on a system font ([neutralTheme.ts](https://raw.githubusercontent.com/meta/astryx/main/packages/themes/neutral/src/neutralTheme.ts), [fonts.css](https://cdn.jsdelivr.net/npm/@astryxdesign/theme-neutral@0.7.22/fonts.css)).
- The Astryx repository has workflow files named `cli-minimum-node.yml`, `cli-smoke-test.yml` and `cli-global-mode-smoke.yml`. Two other workflow names mention macOS (`chrome-macos-stills.yml` and `webkit-macos-proof.yml`), and no workflow name mentions Windows. Which operating systems the CI runs on was not read ([workflows folder](https://github.com/meta/astryx/tree/main/.github/workflows)).
- Safari is a Tier 1 browser on the Astryx page. Assessment, no page read for it: Safari is not available on Windows or Linux, so the Tier 1 floors that apply there are Chrome and Edge 125 and Firefox 147. The current versions of those browsers were not checked ([browser support](https://astryx.atmeta.com/docs/browser-support)).
- Assessment: Windows and Linux developers should have no platform-specific Astryx step. Verify this by running one install and build on each before the web developer commits to the setup.
- Assessment: for CI on Linux, use the same Node line as local machines (the stack picks Node 26, which also meets the Astryx CLI floor) and commit the lockfile, so native binaries resolve per platform.

## Risks of a beta library

- The 0.7.0 post lists 26 breaking migrations: 4 manual edits, 10 CLI and script changes, 4 visual or token changes and 8 handled by the upgrade command ([v0.7.0 post](https://astryx.atmeta.com/blog/astryx-v0-7-0)).
- The changelog labels no entry as breaking in the part read (the first 100,000 of 163,811 characters). It shows changes that alter defaults, such as `DateRangeInput` moving to a bottom sheet on touch screens in 0.7.22 and text truncation moving from `break-all` to `break-word` in 0.7.20 ([changelog](https://astryx.atmeta.com/changelog)).
- Exports also move. In 0.7.19 and 0.7.20, `CommentPin`, `SelectableCardGroup` and `InfoTip` moved from `@astryxdesign/lab` to core ([changelog](https://astryx.atmeta.com/changelog)).
- The `lab` package holds experimental components and is not published to npm ([README](https://github.com/meta/astryx)).
- The changelog gives no release dates and no semver or stability policy. The 0.7.0 post gives no plan or date for 1.0 ([changelog](https://astryx.atmeta.com/changelog), [v0.7.0 post](https://astryx.atmeta.com/blog/astryx-v0-7-0)).
- `npx @astryxdesign/cli upgrade --from <old version> --apply` runs codemods between versions ([getting started](https://astryx.atmeta.com/docs/getting-started)).
- The core package runs a `postinstall` script. Its header says it only prints a hint to run `init`, never fails the install, and stays quiet once set up ([postinstall.mjs](https://raw.githubusercontent.com/meta/astryx/main/packages/core/scripts/postinstall.mjs)).
- The core package pins StyleX to `^0.19.0` and the build package needs Vite `^8.1.3`. Three pre-1.0 or fast-moving pieces (Astryx, StyleX, Vite 8) must move together ([npm core](https://registry.npmjs.org/@astryxdesign/core), [npm build](https://registry.npmjs.org/@astryxdesign/build)).
- The pnpm advice on the getting-started page implies Astryx expects frequent releases ([getting started](https://astryx.atmeta.com/docs/getting-started)).
- Assessment: pin Astryx packages to one exact version with the CLI at the same version, upgrade on a schedule (for example monthly) with `upgrade --apply`, and read the changelog for each step. Keep a screenshot check of the main screens in CI so a default change shows up.
- Assessment: wrap the few Astryx pieces the app uses most (page shell, data table, form field, money input) in small app components. A later breaking change then needs one edit instead of many.
- Assessment: do not use `@astryxdesign/charts` or `@astryxdesign/vega` before they have a stable release.
- Assessment: do not use the CDN route in production. The core README itself calls it for prototypes and embeds, and says to pin every version ([core README](https://raw.githubusercontent.com/meta/astryx/main/packages/core/README.md)).

## Not established

- Whether any Astryx workflow runs on Windows runners. Only the workflow file names were read.
- Whether the Vite plus Astryx setup was installed and built on Windows. No install was run for this file.
- Which framework, router and data layer the web developer will choose. Astryx documents `LinkProvider` with Next.js `Link` only.
- Whether `LinkProvider` works with React Router or TanStack Router `Link`. The source passes `href` and `to`, but no test or doc confirms it.
- The size of a production bundle with Astryx and the Neutral theme. Only on-disk sizes of the CSS files were read.
- The size of an Indonesian message catalog, and whether the Indonesian locale will be added upstream.
- Whether `NumberInput` with `formatValue` gives correct Rupiah display with no decimals. It was not run.
- Whether the app can bind Astryx form fields to a form library such as React Hook Form. No documentation was found.
- The WCAG level that Astryx targets, and the result of an independent accessibility audit.
- How the table behaves with large server-paged data sets and on phones. Only the documentation was read.
- Which Lucide icons Neutral registers by default, and how many end up in a production bundle.
- The content of the 63,811 characters at the end of the changelog page, which were not read.
- Whether Meta plans a 1.0 date or a semver policy.
- Whether the 348 issues and 583 pull requests on the repository tabs count open items only.
- The current share of Indonesian users on Chrome older than 125, and the Android versions that cannot run a current Chrome.
