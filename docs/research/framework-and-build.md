# Framework, build tool and routing for the React web back office

Covers the framework, build tool, routing, TypeScript, Node and package manager choices for the web back office, with Windows and Linux support. Everything was checked on 11 December 2026. Each fact links to the page it comes from. A sentence marked "assessment" is a judgement, not a sourced fact.

## Takeaway

- Four options were compared: a client-rendered single page app on Vite with a router, React Router in framework mode, Next.js, and TanStack Start. All four can end as static files in a SPA setup, but only the plain Vite option needs no server-side step at build time and no server code in the project.
- Assessment: for a 1 GB host shared with the API and PostgreSQL, a Vite single page app is the best fit. The build runs on a developer machine or in CI, and the output is plain files that the reverse proxy already in the stack can serve. No Node process runs on the host.
- Assessment: React Router framework mode with `ssr: false` is the second choice. It also produces static files, but it still renders the root route on a Node server at build time and forces SSR-safe code.
- Assessment: Next.js and TanStack Start are a poor fit. Their strengths (server rendering, server components, server functions) are not needed for an online-only back office behind a login, and their server modes need an always-on Node process with no published memory figure.
- Vite is at 8.4.2 (2026-12-08) and uses Rolldown, and TypeScript is at 7.0.2 (2026-07-08) with a native compiler ([Vite on npm](https://registry.npmjs.org/vite), [TypeScript on npm](https://registry.npmjs.org/typescript)).
- Node 26 "Lithium" became LTS on 2026-10-28 and is at 26.15.0. React Router 8 needs Node 22.22.0 or newer ([Node schedule](https://raw.githubusercontent.com/nodejs/Release/main/schedule.json), [@react-router/dev](https://registry.npmjs.org/@react-router/dev)).
- Astryx ships prebuilt CSS, so Astryx components alone need no build plugin. Custom `stylex.create()` calls in app code need a StyleX compiler, and Astryx provides a Vite plugin for that ([core README](https://raw.githubusercontent.com/meta/astryx/main/packages/core/README.md), [build README](https://raw.githubusercontent.com/meta/astryx/main/packages/build/README.md)).

## Project inputs used

- The back office is online-only, has no public pages and is served to desktop and phone browsers. The API is Rust with axum and PostgreSQL 18 on one VM with 1 vCPU and 1 GB RAM, with Caddy as the TLS and reverse proxy layer. The API contract is OpenAPI 3.1.0 and today lists only the health routes and the spec route. Opaque server-side sessions are planned for the back office. These facts about the API and the VM were not checked here.
- The owner fixed React with Astryx (Beta, built on React 19 and StyleX) and the Neutral theme. The operating system of the VM is not known.

## Versions checked

| Component | Latest stable | Published | Node needed | React peer | Source |
|---|---|---|---|---|---|
| Vite | 8.4.2 | 2026-12-08 | ^20.19.0 or >=22.12.0 | none | [npm](https://registry.npmjs.org/vite) |
| @vitejs/plugin-react | 6.3.1 | 2026-12-02 | ^20.19.0 or >=22.12.0 | none | [npm](https://registry.npmjs.org/@vitejs/plugin-react) |
| react-router | 8.5.4 | 2026-12-09 | >=22.22.0 | >=19.2.7 | [npm](https://registry.npmjs.org/react-router) |
| @react-router/dev | 8.5.4 | 2026-12-09 | >=22.22.0 | none | [npm](https://registry.npmjs.org/@react-router/dev) |
| @tanstack/react-router | 1.171.0 | 2026-12-05 | >=20.19 | >=18 or >=19 | [npm](https://registry.npmjs.org/@tanstack/react-router) |
| @tanstack/router-plugin | 1.170.1 | 2026-12-05 | ^20.19.0 or >=22.12.0 | none | [npm](https://registry.npmjs.org/@tanstack/router-plugin) |
| @tanstack/react-start | 1.170.1 | 2026-12-05 | >=22.12.0 | >=18 or >=19 | [npm](https://registry.npmjs.org/@tanstack/react-start) |
| next | 16.5.1 | 2026-12-07 | >=20.9.0 | ^18.2 or ^19.0 | [npm](https://registry.npmjs.org/next) |
| react | 19.3.1 | 2026-10-14 | not stated | not applicable | [npm](https://registry.npmjs.org/react) |
| typescript | 7.0.2 | 2026-07-08 | >=16.20.0 | not applicable | [npm](https://registry.npmjs.org/typescript) |
| @stylexjs/stylex | 0.19.2 | 2026-11-12 | not stated | not applicable | [npm](https://registry.npmjs.org/@stylexjs/stylex) |
| @astryxdesign/core | 0.7.22 | 2026-12-09 | not stated | >=19.0.0 | [npm](https://registry.npmjs.org/@astryxdesign/core) |
| @astryxdesign/build | 0.7.22 | 2026-12-09 | not stated | none | [npm](https://registry.npmjs.org/@astryxdesign/build) |

- The Vite, React Router and Next.js versions match the newest non-prerelease GitHub releases read on the same day ([Vite](https://api.github.com/repos/vitejs/vite/releases?per_page=4), [React Router](https://api.github.com/repos/remix-run/react-router/releases?per_page=4)). Next.js has a 16.6.0-canary line on GitHub that is marked pre-release ([Next.js](https://api.github.com/repos/vercel/next.js/releases?per_page=4)).

## Option 1: Vite single page app with a router

### Vite

- Vite 8.4.2 is the current version, published 2026-12-08. Vite 8.0.0 came out on 2026-03-12 ([npm registry](https://registry.npmjs.org/vite)).
- The package needs Node ^20.19.0 or >=22.12.0, is MIT licensed, and depends on rolldown ~1.4.0, lightningcss and postcss ([npm registry](https://registry.npmjs.org/vite/8.4.2)).
- Vite 8 replaces esbuild and Rollup with Rolldown and Oxc. CSS is minified with Lightning CSS. The default browser targets rose to Chrome and Edge 111, Firefox 114 and Safari 16.4 ([migration guide](https://vite.dev/guide/migration)).
- The build option `build.rollupOptions` is renamed `build.rolldownOptions`, and the object form of `manualChunks` is removed ([migration guide](https://vite.dev/guide/migration)).
- Vite has no fixed schedule. Vite 8.4 gets regular patches, 8.3 and 7.3 get important fixes and security patches, and older lines are unsupported. A major is usually yearly and follows the Node.js end-of-life schedule ([releases page](https://vite.dev/releases)).
- `vite build` writes to `dist` by default. `vite preview` is "not meant as a production server" ([static deploy guide](https://vite.dev/guide/static-deploy)).
- The static deploy guide gives a catch-all rewrite to `/index.html` only for Firebase. Other hosts need the same rule set by hand ([static deploy guide](https://vite.dev/guide/static-deploy)).
- A failed dynamic import raises `vite:preloadError`. Vite advises `Cache-Control: no-cache` on the HTML so users do not point at chunks deleted by a new deploy ([build guide](https://vite.dev/guide/build)).
- Code splitting follows dynamic `import()`, and chunk grouping is set with `build.rolldownOptions.output.codeSplitting` ([build guide](https://vite.dev/guide/build)).
- The scaffold `create-vite` is at 9.4.0 (2026-11-26). Its react-ts template on the main branch uses React ^19.3.1, @vitejs/plugin-react ^6.3.1, TypeScript ~7.0.2, Vite ^8.4.1 and oxlint, with the build script `tsc -b && vite build` ([create-vite on npm](https://registry.npmjs.org/create-vite), [template](https://raw.githubusercontent.com/vitejs/vite/main/packages/create-vite/template-react-ts/package.json)).
- @vitejs/plugin-react 6.3.1 has a peer on Vite ^8.0.0, and it has peers on `@rolldown/plugin-babel` and `babel-plugin-react-compiler` ([npm registry](https://registry.npmjs.org/@vitejs/plugin-react/6.3.1)).

### React Router as a library (data mode)

- React Router has three modes. Declarative mode has no data loading. Data mode uses `createBrowserRouter` and `RouterProvider` and adds `loader`, `action` and `useFetcher`. Framework mode wraps data mode with a Vite plugin ([modes](https://reactrouter.com/start/modes)).
- Data mode lazy-loads a route with `lazy: () => import("./routes/about")`, so code splitting is written by hand per route ([upgrading guide](https://github.com/remix-run/react-router/blob/main/docs/upgrading/router-provider.md)).
- In version 8, middleware is on by default. A middleware function can throw `redirect("/login")` and put the user in route context ([route objects](https://github.com/remix-run/react-router/blob/main/docs/start/data/route-object.md)).
- Version 8 removed `react-router-dom`. Imports come from `react-router` and `react-router/dom`. It requires Node 22.22 or newer and React 19.2.7 or newer ([v7 to v8 guide](https://reactrouter.com/upgrading/v7)).
- Version 8.0.0 was published on 2026-06-17. Version 7.18.7 (2026-11-24) is still published under the `version-7` tag ([npm registry](https://registry.npmjs.org/react-router)).

### TanStack Router

- @tanstack/react-router 1.171.0 was published on 2026-12-05. The 1.0.0 release is from 2023-12-23 ([npm registry](https://registry.npmjs.org/@tanstack/react-router)).
- It needs React 18 or newer with `createRoot`. TypeScript 5.3 or newer is recommended and the project aims to support the last five TypeScript minor versions ([quick start](https://github.com/tanstack/router/blob/main/docs/router/quick-start.md)).
- File-based routing is "the preferred and recommended way". A bundler plugin generates the route configuration, and the page lists Vite, Rspack and Rsbuild, Webpack and Esbuild. Code-based routing also works ([file-based routing](https://tanstack.com/router/latest/docs/framework/react/routing/file-based-routing)).
- Automatic code splitting is turned on with `autoCodeSplitting: true` in the Vite plugin from `@tanstack/router-plugin/vite`. The Vite install page says the router plugin must be passed before the React plugin ([code splitting guide](https://github.com/tanstack/router/blob/main/docs/router/guide/automatic-code-splitting.md), [Vite install](https://tanstack.com/router/latest/docs/framework/react/installation/with-vite)). The code splitting guide itself says nothing about the order.
- `beforeLoad` runs serially and can redirect. Loaders of all matched routes run in parallel. The built-in cache is stale-while-revalidate with `staleTime` 0 and `gcTime` 5 minutes by default ([data loading](https://tanstack.com/router/latest/docs/framework/react/guide/data-loading)).
- With an external cache such as TanStack Query, set `defaultPreloadStaleTime: 0` so the external cache decides when to fetch ([data loading](https://tanstack.com/router/latest/docs/framework/react/guide/data-loading)).
- Authenticated routes use a layout route whose `beforeLoad` throws `redirect({ to: '/login' })` when `context.auth.isAuthenticated` is false ([authenticated routes](https://github.com/tanstack/router/blob/main/docs/router/guide/authenticated-routes.md)).
- The docs advise that a loader which returns query data can inflate the inferred route-tree types, and suggest an async loader that returns nothing ([type safety note](https://github.com/tanstack/router/blob/main/packages/router-core/skills/router-core/type-safety/SKILL.md)).

### Runtime and hosting of Option 1

- No Node process is needed at runtime. The build output is files, and Caddy can serve it with `root`, `encode`, `try_files {path} /index.html` and `file_server`. A `handle /api/*` block with `reverse_proxy` can send API calls to the backend on the same site ([Caddy patterns](https://caddyserver.com/docs/caddyfile/patterns)).
- Assessment: serving the SPA and the API from one site name avoids CORS and keeps an opaque session cookie same-origin. A separate web subdomain would need CORS and cookie-domain work in the API.

## Option 2: React Router in framework mode

- Framework mode adds a Vite plugin, a typed route module API, automatic code splitting, a `routes.ts` file and the choice of SPA, SSR or static rendering ([modes](https://reactrouter.com/start/modes)).
- `@react-router/dev` 8.5.4 needs Node >=22.22.0 and has peers on Vite ^7 or ^8 and TypeScript ^5.1, ^6 or ^7 ([npm registry](https://registry.npmjs.org/@react-router/dev/8.5.4)).
- Routes are set in `app/routes.ts` with `route`, `index`, `layout` and `prefix`. Folder naming is optional through `@react-router/fs-routes` ([routing](https://reactrouter.com/start/framework/routing)).
- Route modules are split into separate chunks automatically ([routing](https://reactrouter.com/start/framework/routing)).
- With `ssr: false` the app is a SPA. React Router still "server render[s] your root route at build time" to produce `index.html`, so the project still needs `@react-router/node` and the code must be SSR-safe ([SPA mode](https://reactrouter.com/how-to/spa)).
- In SPA mode only the root route may have a server `loader` (run at build time), and other routes use `clientLoader` and `clientAction` ([SPA mode](https://reactrouter.com/how-to/spa)).
- The output folder is `build/client`, there is no server build, and the host must send all URLs to `index.html` ([SPA mode](https://reactrouter.com/how-to/spa)).
- A root `HydrateFallback` is rendered into `index.html` at build time ([SPA mode](https://reactrouter.com/how-to/spa)).
- Server rendering needs a Node server, either `@react-router/serve` (Express 5, compression and morgan) or a custom server. The deploy page gives no memory figures ([deploying](https://reactrouter.com/start/framework/deploying), [@react-router/serve](https://registry.npmjs.org/@react-router/serve/8.5.4)).
- Version 8 moved data request URLs to `/_.data`, which matters for any cache or rewrite rule on `.data` paths ([v7 to v8 guide](https://reactrouter.com/upgrading/v7)).

## Option 3: Next.js

- Next.js 16.5.1 was published on 2026-12-07. Version 16.0.0 was published on 2025-10-22 ([npm registry](https://registry.npmjs.org/next)).
- The package needs Node >=20.9.0 and React 18.2 or newer, and Next.js 16 sets a minimum of TypeScript 5.1 ([npm registry](https://registry.npmjs.org/next/16.5.1), [version 16 upgrade guide](https://github.com/vercel/next.js/blob/canary/docs/01-app/02-guides/upgrading/version-16.mdx)).
- Next.js 16 uses a React 19.2 canary inside the App Router ([version 16 upgrade guide](https://github.com/vercel/next.js/blob/canary/docs/01-app/02-guides/upgrading/version-16.mdx)).
- Turbopack is the default bundler since Next.js 16 ([Astryx build README](https://raw.githubusercontent.com/meta/astryx/main/packages/build/README.md)).
- Routing is by folders under `app` with `page` files, and server components fetch data. Client components fetch in the browser, and the docs example uses SWR ([static exports](https://nextjs.org/docs/app/guides/static-exports)).
- `output: 'export'` writes HTML, CSS and JS to the `out` folder. Server components run at build time and any web server can host the result ([static exports](https://nextjs.org/docs/app/guides/static-exports)).
- A static export does not support dynamic routes without `generateStaticParams()`, cookies, rewrites, redirects, headers, Proxy, server actions, ISR, draft mode, intercepting routes or the default image loader ([static exports](https://nextjs.org/docs/app/guides/static-exports)).
- Assessment: a back office has many detail pages such as an item, an outlet or a staff member with an id in the path. Static export cannot pre-build ids that do not exist at build time, so those screens would need query-string ids or one placeholder page, which fights the framework.
- Running `next start` needs a Node server. The docs recommend a reverse proxy in front of it ([self-hosting](https://nextjs.org/docs/app/guides/self-hosting)).
- The docs give no memory figure for the server. They say the server preloads each page's modules at start "in exchange for a larger initial memory footprint", that this memory is not unloaded, and that the default in-memory cache is 50 MB ([memory usage](https://nextjs.org/docs/app/guides/memory-usage), [self-hosting](https://nextjs.org/docs/app/guides/self-hosting)).
- The docs warn that on glibc Linux, image optimisation may need extra configuration to avoid excessive memory use ([self-hosting](https://nextjs.org/docs/app/guides/self-hosting)).
- The memory guide lists ways to cut build memory, such as skipping the TypeScript check in the build, turning off source maps and using `experimental.webpackMemoryOptimizations` ([memory usage](https://nextjs.org/docs/app/guides/memory-usage)).

## Option 4: TanStack Start

- @tanstack/react-start 1.170.1 was published on 2026-12-05. It needs Node >=22.12.0 and has a peer on Vite >=8.0.0 (or Rsbuild) ([npm registry](https://registry.npmjs.org/@tanstack/react-start/1.170.1)).
- The overview page says "TanStack Start is stable" and describes full-document SSR, streaming, server routes and type-safe server functions. React Server Components are described as experimental. No date for the stable label was found ([overview](https://tanstack.com/start/latest/docs/framework/react/overview)).
- npm tags show `latest` at 1.170.1 and an older `rc` tag at 1.169.6 ([npm dist-tags](https://registry.npmjs.org/-/package/@tanstack/react-start/dist-tags)).
- Routing is TanStack Router, so file-based routes, automatic code splitting and loaders work as listed under Option 1 ([overview](https://tanstack.com/start/latest/docs/framework/react/overview)).
- SPA mode is on with `spa: { enabled: true }` in the `tanstackStart` plugin. The build prerenders only the root route into `/_shell.html` ([SPA mode](https://tanstack.com/start/latest/docs/framework/react/guide/spa-mode)).
- A static host works if it serves existing files and rewrites other 404 responses to the shell. Server functions still run in SPA mode but need the `/_serverFn/*` path passed through to a server ([SPA mode](https://tanstack.com/start/latest/docs/framework/react/guide/spa-mode)).
- A Node deployment uses Nitro and `node .output/server/index.mjs`. The page warns that the Nitro plugin is still under active development ([hosting](https://tanstack.com/start/latest/docs/framework/react/guide/hosting)).
- The hosting page gives no memory or Node version figures ([hosting](https://tanstack.com/start/latest/docs/framework/react/guide/hosting)).
- Assessment: used as a pure SPA, TanStack Start adds a build step and a server-oriented plugin stack over TanStack Router alone, and gives nothing that an online-only back office needs.

## StyleX and Astryx with each option

- StyleX is a build-time compiler. The runtime package `@stylexjs/stylex` is always required, and the compiler is `@stylexjs/babel-plugin` plus `@stylexjs/postcss-plugin`, or `@stylexjs/unplugin` for Vite ([installation](https://stylexjs.com/docs/learn/installation/)).
- @stylexjs/stylex is at 0.19.2 (2026-11-12), so it is still 0.x. Astryx core has a peer on `@stylexjs/stylex` ^0.19.0 ([npm registry](https://registry.npmjs.org/@stylexjs/stylex), [Astryx core](https://registry.npmjs.org/@astryxdesign/core/0.7.22)).
- Astryx "ships pre-built CSS and JS". Using Astryx components needs only four stylesheet imports and a `Theme` provider, with no Babel or PostCSS setup ([core README](https://raw.githubusercontent.com/meta/astryx/main/packages/core/README.md)).
- Your own `stylex.create()` calls need the StyleX compiler. Without it they throw "Unexpected 'stylex.create' call at runtime" ([core README](https://raw.githubusercontent.com/meta/astryx/main/packages/core/README.md)).
- Vite: Astryx has `@astryxdesign/build/vite`, used as `plugins: [...astryxStylex(), react()]`. It wraps `@stylexjs/unplugin`, sets the layer order `reset < astryx-base < astryx-theme < product` and splits library and app class prefixes ([build README](https://raw.githubusercontent.com/meta/astryx/main/packages/build/README.md)).
- `@astryxdesign/build` 0.7.22 has a peer on Vite ^8.1.3 and optional peers on `@stylexjs/unplugin` and Vite ([npm registry](https://registry.npmjs.org/@astryxdesign/build/0.7.22)).
- The Astryx Vite example uses Vite ^8.1.3, @vitejs/plugin-react ^5.2.0, TypeScript ^6.0.3 and React ^19.3.1 ([example-vite](https://raw.githubusercontent.com/meta/astryx/main/apps/example-vite/package.json)).
- The StyleX Vite guide shows `stylex.vite(...)` before `react()` in its example without giving a reason, says to import one CSS file from a component on every route, and, for a React entry in dev, to load `virtual:stylex:runtime` in development ([StyleX Vite guide](https://stylexjs.com/docs/learn/installation/vite/)). The unplugin page gives the reason: keep `stylex.vite()` before framework plugins to preserve Fast Refresh ([StyleX unplugin configuration](https://stylexjs.com/docs/api/configuration/unplugin)).
- React Router framework mode: the StyleX guide for it uses the experimental RSC plugin and does not cover SPA mode ([StyleX React Router guide](https://stylexjs.com/docs/learn/installation/vite/react-router)). Because SPA mode renders the root on a server at build time, Astryx and StyleX code would run in Node at build. Astryx's Next.js setup marks its provider `'use client'`, and Next.js prerenders client components to HTML at build ([core README](https://raw.githubusercontent.com/meta/astryx/main/packages/core/README.md), [static exports](https://nextjs.org/docs/app/guides/static-exports)).
- Next.js: StyleX needs a Babel config and a PostCSS config, and works with both webpack and Turbopack since Next.js 16.0.3 ([StyleX Next.js guide](https://stylexjs.com/docs/learn/installation/nextjs/)).
- Next.js with webpack and a custom Babel config turns off the SWC compiler, and `next/font` then fails the build ([build README](https://raw.githubusercontent.com/meta/astryx/main/packages/build/README.md)).
- Astryx has a documented Next.js setup in three flavours (plain, Tailwind, StyleX) and a `withAstryx()` helper for Turbopack ([core README](https://raw.githubusercontent.com/meta/astryx/main/packages/core/README.md), [build README](https://raw.githubusercontent.com/meta/astryx/main/packages/build/README.md)).
- TanStack Start: no StyleX or Astryx guide was found. It is Vite based, so the Vite plugin path would apply, but this was not tested ([overview](https://tanstack.com/start/latest/docs/framework/react/overview)).
- Astryx routes links through a `LinkProvider` that takes the router's link component, shown with `next/link` ([core README](https://raw.githubusercontent.com/meta/astryx/main/packages/core/README.md)).
- Astryx's own repository pins `packageManager` to pnpm 11.10.0 ([package.json](https://raw.githubusercontent.com/meta/astryx/main/package.json)).
- Astryx has example apps for Vite and Next.js only, and its build README documents Vite and Next.js setups ([getting started](https://astryx.atmeta.com/docs/getting-started), [build README](https://raw.githubusercontent.com/meta/astryx/main/packages/build/README.md)). Nothing read says these paths are tested in CI.
- Assessment: the Vite path is the closest match to Option 1 and needs no extra framework layer.

## React 19 and TypeScript

- React 19.3.1 is the latest release (2026-10-14). Version 19.2.7 was published on 2026-06-01 ([npm registry](https://registry.npmjs.org/react)).
- Astryx needs React 19 or newer. React Router 8 needs 19.2.7 or newer. Next.js lists React 19 in its peers and TanStack Router and Start accept 18 or 19 ([Astryx core](https://registry.npmjs.org/@astryxdesign/core/0.7.22), [react-router](https://registry.npmjs.org/react-router/8.5.4), [next](https://registry.npmjs.org/next/16.5.1), [@tanstack/react-router](https://registry.npmjs.org/@tanstack/react-router/1.171.0)).
- TypeScript 7.0 was announced on 2026-07-08 as a native port that is "10x faster". 7.1 Beta followed on 2026-10-20 and 7.1 RC on 2026-12-04 ([TypeScript blog](https://devblogs.microsoft.com/typescript/)).
- The newest 6.x release on npm is 6.0.3, and 6.0 was announced on 2026-03-23 ([npm registry](https://registry.npmjs.org/typescript), [TypeScript blog](https://devblogs.microsoft.com/typescript/)).
- TypeScript 7.0.2 ships its compiler as per-platform packages. The list includes win32-x64, win32-arm64, linux-x64 and linux-arm64 ([npm registry](https://registry.npmjs.org/typescript/7.0.2)).
- React Router's dev package accepts TypeScript ^5.1, ^6 or ^7. Next.js 16 needs 5.1 or newer. TanStack Router recommends 5.3 or newer ([@react-router/dev](https://registry.npmjs.org/@react-router/dev/8.5.4), [Next.js 16 guide](https://github.com/vercel/next.js/blob/canary/docs/01-app/02-guides/upgrading/version-16.mdx), [quick start](https://github.com/tanstack/router/blob/main/docs/router/quick-start.md)).
- The Astryx examples build against TypeScript ^6.0.3, and no Astryx page read states TypeScript 7 support ([example-vite](https://raw.githubusercontent.com/meta/astryx/main/apps/example-vite/package.json)).
- Assessment: looking at the build alone, TypeScript 7.0.x is the natural start because the current Vite scaffold uses it. The lint tools pull the other way: typescript-eslint accepts TypeScript below 6.1.0 only (see [quality-hosting-and-delivery.md](quality-hosting-and-delivery.md)). The stack therefore starts on 6.0.3 and tries 7 for the type-check step.

## Node and package managers

### Node

- Node 26 "Lithium" entered LTS on 2026-10-28 and is supported to 2029-04-30. The latest is 26.15.0 (2026-12-07) with npm 11.21.3 ([schedule](https://raw.githubusercontent.com/nodejs/Release/main/schedule.json), [release index](https://nodejs.org/dist/index.json)).
- Node 24 "Krypton" is in maintenance since 2026-10-20 and supported to 2028-04-30, latest 24.24.0 ([schedule](https://raw.githubusercontent.com/nodejs/Release/main/schedule.json), [release index](https://nodejs.org/dist/index.json)).
- Node 22 "Jod" is in maintenance, supported to 2027-04-30, latest 22.24.0. Node 20 reached end of life on 2026-04-30 ([schedule](https://raw.githubusercontent.com/nodejs/Release/main/schedule.json), [release index](https://nodejs.org/dist/index.json)).
- Node 27 is an alpha with LTS planned for 2027-10-20 ([schedule](https://raw.githubusercontent.com/nodejs/Release/main/schedule.json)).
- Assessment: build on Node 26 LTS. It satisfies every engine range above, including React Router 8's 22.22.0 floor. Node 24 is the safe fallback.

### npm, pnpm and bun

- The owner chose bun as the package manager on 11 December 2026, for installs and for running scripts. Vite stays the build tool, and bun's own bundler is not used. The assessment at the end of this section was written before that decision and is kept as the record.
- npm latest on the registry is 12.2.3, while Node 26.15.0 bundles npm 11.21.3 ([npm dist-tags](https://registry.npmjs.org/-/package/npm/dist-tags), [release index](https://nodejs.org/dist/index.json)).
- `npm ci` needs `package-lock.json`, fails if it does not match `package.json`, and never writes the lockfile ([npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci)).
- pnpm latest on npm is 12.28.0 (2026-12-07). The GitHub release page marks v12.28.0 as Latest, and also lists v12.29.0, dated 10 December, without that mark ([npm registry](https://registry.npmjs.org/pnpm), [GitHub releases](https://github.com/pnpm/pnpm/releases)).
- pnpm uses `pnpm-lock.yaml`. In CI it freezes the lockfile by default when one is present ([pnpm install](https://pnpm.io/cli/install)).
- pnpm 11 needs Node 22 or newer. pnpm 10 and 12 also run on Node 18 and 20. The standalone pnpm 12 binary runs without Node ([pnpm installation](https://pnpm.io/installation)).
- bun latest is 1.4.5 (2026-11-19). It writes the text lockfile `bun.lock`, and `bun ci` or `bun install --frozen-lockfile` does not change it ([bun on GitHub](https://api.github.com/repos/oven-sh/bun/releases?per_page=3), [bun lockfile](https://bun.com/docs/pm/lockfile)).
- `actions/setup-node` v7 caches npm, yarn and pnpm, and does not mention bun. npm caching starts by itself only when `package.json` names npm in `devEngines.packageManager` or `packageManager`, and yarn and pnpm need the `cache` input. `oven-sh/setup-bun` installs bun and caches only the downloaded executable ([setup-node](https://raw.githubusercontent.com/actions/setup-node/main/README.md), [setup-bun](https://raw.githubusercontent.com/oven-sh/setup-bun/main/README.md)).
- bun-v1.4.5 was published on 2026-11-19 and is not marked as a pre-release. The release before it, bun-v1.4.4, came out on 2026-10-22 ([bun on GitHub](https://api.github.com/repos/oven-sh/bun/releases?per_page=3)).
- `bun ci` is the same as `bun install --frozen-lockfile`. With a frozen lockfile, the install fails when a change to `package.json` adds or removes a package or changes a version, and bun does not update `bun.lock`. Changes that leave every locked version the same, such as a looser range, are allowed. Bun does not turn on the frozen lockfile in CI by itself, so CI must pass the flag or use `bun ci` ([bun install](https://bun.com/docs/pm/cli/install)).
- By default bun respects a `#!/usr/bin/env node` shebang and runs such a CLI with Node, for `bun run` and for `bunx`. The `--bun` flag runs it on bun's runtime instead, and for `bunx` the flag goes before the executable name. The pages do not say what happens when Node is not installed ([bun runtime](https://bun.com/docs/runtime), [bunx](https://bun.com/docs/pm/bunx)).
- `bunx` is bun's equivalent of `npx`. Like `npx`, it uses a locally installed package first and otherwise installs the package from npm, into bun's global cache ([bunx](https://bun.com/docs/pm/bunx)).
- Bun's Vite guide scaffolds with `bun create vite`, installs with `bun install` and builds with `bunx --bun vite build`. It says Vite's CLI runs on Node by default and on bun only with `--bun` ([bun Vite guide](https://bun.com/docs/guides/ecosystem/vite)).
- Bun does not run lifecycle scripts of dependencies, such as `postinstall`, unless the package is on an allow list. A default list of popular packages is allowed. `trustedDependencies` in `package.json` sets the list, and it replaces the default list rather than extending it ([bun lifecycle scripts](https://bun.com/docs/pm/lifecycle)).
- Bun can hold back new releases with `minimumReleaseAge` under `[install]` in `bunfig.toml`, or the `--minimum-release-age` flag. A plain number is in seconds, and a number with a unit such as `3d` also works. `minimumReleaseAgeExcludes` takes package names and `name@version` entries ([bun install](https://bun.com/docs/pm/cli/install), [bunfig](https://bun.com/docs/runtime/bunfig)).
- `oven-sh/setup-bun` v2.2.0 was published on 2026-03-14. Without an explicit version it reads `packageManager` in `package.json` (for example `bun@1.0.25`), then `engines.bun`, then falls back to the latest. The `bun-version` and `bun-version-file` inputs set it explicitly. Its README names no runner operating system and does not mention caching installed dependencies ([setup-bun releases](https://api.github.com/repos/oven-sh/setup-bun/releases?per_page=3), [setup-bun](https://raw.githubusercontent.com/oven-sh/setup-bun/main/README.md)).
- Dependabot lists bun as a supported ecosystem from v1.1.39, with version updates but without security updates ([Dependabot ecosystems](https://docs.github.com/en/code-security/dependabot/ecosystems-supported-by-dependabot/supported-ecosystems-and-repositories)).
- The Vitest guide installs with `bun add -D vitest` and says to run tests with `bun run test`, not `bun test`, because `bun test` starts bun's own test runner. It does not say whether bun's runtime is supported ([Vitest guide](https://vitest.dev/guide/)).
- Playwright's intro page lists npm, yarn and pnpm, needs Node 22.x, 24.x or 26.x, and does not mention bun ([Playwright intro](https://playwright.dev/docs/intro)).
- The Astryx getting-started page gives npm commands only, and the Astryx README gives npm, pnpm and Yarn commands. Neither mentions bun ([getting started](https://astryx.atmeta.com/docs/getting-started), [Astryx README](https://raw.githubusercontent.com/meta/astryx/main/README.md)).
- Assessment: npm or pnpm are the lower-risk choices because Node bundles npm and `setup-node` caches both. bun adds a second runtime to the toolchain without a need for one. If the web developer picks pnpm, Astryx's own repository already uses it.

## Windows and Linux

- Node lists Linux x64 and arm64 and Windows x64 as Tier 1, and Windows arm64 as Tier 2. At the v26.15.0 tag the minimums are kernel 4.18 with glibc 2.28 on Linux and Windows 10 or Server 2016 on Windows x64 ([Node BUILDING.md at v26.15.0](https://github.com/nodejs/node/blob/v26.15.0/BUILDING.md)). The main branch lists higher minimums, kernel 5.14 with glibc 2.34 and Windows 11 or Server 2022 ([Node BUILDING.md on main](https://github.com/nodejs/node/blob/main/BUILDING.md)).
- Vite's native parts have Windows and Linux builds. Rolldown 1.4.0 lists optional packages for win32-x64-msvc, win32-arm64-msvc, linux-x64-gnu, linux-x64-musl, linux-arm64-gnu and linux-arm64-musl. Lightning CSS 1.33.0 lists the same families and esbuild 0.28.2 lists win32 and linux builds for x64 and arm64 ([rolldown](https://registry.npmjs.org/rolldown), [lightningcss](https://registry.npmjs.org/lightningcss), [esbuild](https://registry.npmjs.org/esbuild)).
- @swc/core 1.16.30, used by the SWC React plugin variant, lists win32 and linux binaries too ([npm registry](https://registry.npmjs.org/@swc/core)).
- pnpm ships Windows x64 and arm64 binaries and Linux glibc and musl builds. Its docs recommend installing through npm on Windows because Windows Defender may block the executable when it is installed with the standalone script ([pnpm installation](https://pnpm.io/installation)).
- bun needs Windows 10 version 1809 or newer and does not support x64 CPUs without SSE4.2. A Windows ARM64 download is offered, with no separate minimum. On Linux, kernel 5.6 or newer is recommended, bun runs on kernels as old as 3.10, and its glibc builds need glibc 2.17 or newer. A musl build is recommended for systems without glibc, such as Alpine ([bun installation](https://bun.com/docs/installation)).
- GitHub-hosted runners: the page links `ubuntu-latest` to the Ubuntu 24.04 image notes and `windows-latest` to Windows 2025 image notes, and does not state the mapping in words. Standard runners have 4 vCPU and 16 GB in public repositories and 2 vCPU and 8 GB in private ones, on Linux and on Windows ([runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)).
- Assessment: the whole toolchain (Node 26, Vite 8, TypeScript 7, and bun as the package manager) runs natively on both systems. A CI matrix of `ubuntu-latest` and `windows-latest` that runs install, type check, lint, test and build would catch platform problems early. Production only needs the Linux or Windows machine that serves the static files.
- Assessment: keep path handling and line endings platform-neutral. Commit a `.gitattributes` that fixes line endings and use only forward slashes in config files. Neither was tested here.

## Serving on a 1 GB host shared with the API and PostgreSQL

- No page read for Next.js, React Router's server, or TanStack Start gives a memory figure for the production server. The Next.js docs give only qualitative notes and one 50 MB cache default ([self-hosting](https://nextjs.org/docs/app/guides/self-hosting), [memory usage](https://nextjs.org/docs/app/guides/memory-usage), [React Router deploying](https://reactrouter.com/start/framework/deploying), [TanStack Start hosting](https://tanstack.com/start/latest/docs/framework/react/guide/hosting)).
- Memory of a Vite build was not found in any page read, so the build is not sized ([Vite build guide](https://vite.dev/guide/build)).
- The API stack already includes Caddy as TLS terminator and reverse proxy (not checked here). Caddy can serve the built files, so the web tier adds no process (assessment).
- Assessment: build in CI and copy the build output to the host. Do not install dependencies or run the Vite build on the VM, because the build competes with PostgreSQL and the API for 1 GB.
- Assessment: a server-rendered option also puts an extra hop between the browser and the API for every screen, because the server must forward the session cookie to the API. That is added latency and memory for no gain in an online-only app behind a login.

## Comparison

| Option | Server at runtime | Static output | StyleX path | Fit for 1 GB shared host |
|---|---|---|---|---|
| Vite SPA with React Router data mode | none | yes, `dist` | documented for Vite | best (assessment) |
| Vite SPA with TanStack Router | none | yes, `dist` | documented for Vite | best (assessment) |
| React Router framework mode, `ssr: false` | none (Node at build) | yes, `build/client` | RSC-only guide, SPA not covered | good, with build-time server render (assessment) |
| Next.js, `output: 'export'` | none (Node at build) | yes, `out` | documented, Astryx examples exist | works, but dynamic ids and no cookies in export (assessment) |
| Next.js, `next start` | always-on Node | no | documented | poor, no memory figure (assessment) |
| TanStack Start, SPA mode | none for shell, Node for server functions | partly, `/_shell.html` | not documented | poor, extra plugin stack (assessment) |
| TanStack Start, Node server | always-on Node | no | not documented | poor, no memory figure (assessment) |

## Open points for the web developer and the owner

- Router choice inside Option 1. React Router data mode has typed loaders and manual `lazy` splitting. TanStack Router has fully typed file-based routes and automatic splitting through a plugin. Both fit the same Vite and Astryx setup (assessment).
- Same site or separate subdomain for the web app and the API. Same site lets Caddy route `/api/*` and avoids CORS (assessment).
- Package manager: answered. The owner chose bun on 11 December 2026.
- Browser targets. Vite 8 defaults to Chrome and Edge 111, Firefox 114 and Safari 16.4, and Astryx examples set `last 1 Chrome version`. The owner's minimum phone browsers are not defined ([migration guide](https://vite.dev/guide/migration), [example-vite](https://raw.githubusercontent.com/meta/astryx/main/apps/example-vite/package.json)).
- Whether the build host is a developer machine, CI, or both, and whether CI runs Windows as well as Linux.

## Not established

- Memory use at runtime for the Next.js server, `@react-router/serve` and the TanStack Start Node build. No page read gives a figure.
- Memory use and time of `vite build` or of the other builds on a 1 GB host. Nothing was measured.
- Whether `@astryxdesign/build/vite` works with `@vitejs/plugin-react` 6.x. The Astryx examples use 5.2.0.
- Whether Astryx and StyleX run without error when React Router framework mode renders the root route on Node at build time. This is inferred from Astryx's Next.js setup, not read.
- Any StyleX or Astryx guide for TanStack Start, and the StyleX plugin order next to the TanStack Router plugin.
- Astryx compatibility with TypeScript 7. The examples use ^6.0.3.
- The date TanStack Start was labelled stable. The overview page says "stable", and no date was found.
- Corepack status in Node 26 and the `pnpm/action-setup` action. Neither was read. Whether Corepack or `actions/setup-node` accepts `bun@...` in the `packageManager` field was not checked.
- Whether `setup-bun` supports the `windows-latest` and `ubuntu-latest` runners. Its README names no runner operating system and shows only a Linux download in an example. It does not mention a cache for installed dependencies.
- Windows-specific issues such as long paths and line endings, with bun on either system. None was tested.
- Any install, build or test with bun. No bun command was run.
- Whether Vite, the Astryx CLI, Vitest and Playwright run on bun's runtime with `--bun`, and what bun does with a CLI that has a Node shebang when Node is not installed. The bun pages do not say.
- Whether bun itself reads or enforces the `packageManager` field. The bun install and bunfig pages do not mention it. Only `setup-bun` is documented to read it.
- Whether `bunx` runs the Astryx CLI and `playwright install` without problems. Neither was run with `bunx`.
- Which dependencies of the stack need lifecycle scripts, and whether they are on bun's default allow list.
- Whether `minimumReleaseAgeExcludes` accepts a scope pattern such as `@astryxdesign/*`. The docs name package names and `name@version` entries only.
- A Windows ARM64 or Linux arm64 minimum for bun. The installation page gives none.
- The rest of the Dependabot ecosystems page. Only the first part of it was read.
- The operating system of the production VM. It is not known.
- Whether pnpm 12.29.0, listed on GitHub without the Latest mark, becomes the latest release.
- The Vite 8.4.2 release date on the Vite site. The releases page shows no date, so the npm date was used.
