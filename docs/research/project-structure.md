# Project structure for the web back office

Covers how to lay out `src/` for a React single page app with TanStack Router file routes, so that a file is easy to find, each folder has one job, and the app can grow to every back office module without a rewrite. Checked on 21 December 2026. Each fact links to its source. A sentence marked "assessment" is a judgement, not a sourced fact.

## Takeaway

- Assessment: lay the app out by feature, as bulletproof-react does: `routes` (TanStack Router files) on top, `features/<module>` in the middle, and shared code (`components`, `lib`, `styles`) at the bottom. Imports only go downwards, and one feature never imports another.
- `bun lint` 1.5.0 has `import/no-restricted-paths` and `import/no-cycle`, the two rules bulletproof-react enforces this with through ESLint. Both were run on a test project and reported cross-feature imports, also through a `@/` path alias. No new dependency is needed.
- Assessment: keep route files thin. A route file holds the route options (`beforeLoad`, `loader`, search params) and renders a screen from its feature. The screens, the API hooks and the forms live in the feature.
- Assessment: no barrel files (`index.ts`), kebab-case file names (checked by `unicorn/filename-case`), tests next to the file they test.

## Inputs used

- The back office manages reports, outlets, catalogue, staff, devices and billing, plus roles, tenders, taxes and the day-close report ([CLAUDE.md](../../CLAUDE.md), "Fixed").
- Router: TanStack Router with file routes ([stack.md](../stack.md), layer 4). Styling: `--lumio-*` CSS variables and CSS Modules (layer 6). Lint: `bun lint` set in `bunfig.toml` (layer 19).
- On 21 December 2026 the repository held the Vite scaffold only: `src/main.tsx` and `src/App.tsx`.

## Reference: bulletproof-react

Read on 21 December 2026 from the `master` branch. Last commit on 2026-05-14 ([repository](https://github.com/alan2207/bulletproof-react)).

- `src/` holds `app` (routes, app, provider, router), `assets`, `components`, `config`, `features`, `hooks`, `lib`, `stores`, `testing`, `types` and `utils` ([project-structure.md](https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md), [react-vite src](https://github.com/alan2207/bulletproof-react/tree/master/apps/react-vite/src)).
- A feature folder may hold `api`, `assets`, `components`, `hooks`, `stores`, `types` and `utils`, and only the ones it needs. Features do not import each other. They are composed at the app level. Code flows one way: app, then features, then shared code ([project-structure.md](https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md)).
- The rules are enforced with `import/no-restricted-paths`, one zone per feature plus zones that stop features importing `app` and shared code importing features or `app`, and with `import/no-cycle` ([.eslintrc.cjs](https://github.com/alan2207/bulletproof-react/blob/master/apps/react-vite/.eslintrc.cjs)).
- Barrel files are no longer advised: they "can cause issues for Vite to do tree shaking", so files are imported directly. The code still has a few `index.ts` files under `components` ([project-structure.md](https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md)).
- File and folder names are kebab-case, enforced with `check-file/filename-naming-convention` and `check-file/folder-naming-convention` ([project-standards.md](https://github.com/alan2207/bulletproof-react/blob/master/docs/project-standards.md)).
- The Vite app uses React Router 7 with `createBrowserRouter`, and its route modules live in `src/app/routes`, not in the features ([package.json](https://github.com/alan2207/bulletproof-react/blob/master/apps/react-vite/package.json)).

What differs here: Lumio uses TanStack Router file routes, so the route folder is `src/routes` with a generated `routeTree.gen.ts`, and the lint is `bun lint`, not ESLint.

## TanStack Router file routes

From the [file-based routing guide](https://tanstack.com/router/latest/docs/framework/react/routing/file-based-routing) and the [plugin options](https://tanstack.com/router/latest/docs/framework/react/api/file-based-routing), read on 21 December 2026. `@tanstack/react-router` 1.171.0 and `@tanstack/router-plugin` 1.170.1 were published on 2026-12-05 ([npm](https://registry.npmjs.org/@tanstack/react-router), [npm](https://registry.npmjs.org/@tanstack/router-plugin)).

- `__root.tsx` is the root route. `index.tsx` matches its parent path exactly. `$param` is a path parameter and `$.tsx` a splat.
- Nesting can be written as folders or as dots in one file name (`outlets.$outletId.tsx`), and the two can be mixed. `route.tsx` inside a folder is the route of that folder.
- A leading `_` makes a pathless layout (`_app.tsx`): its children get no URL segment from it. A trailing `_` un-nests a route from its parent.
- Files and folders starting with `-` are left out of the route tree (`routeFileIgnorePrefix`, default `-`), which lets non-route files sit beside routes. `routeFileIgnorePattern` excludes by regex.
- `routesDirectory` defaults to `./src/routes` and `generatedRouteTree` to `./src/routeTree.gen.ts`. `autoCodeSplitting` is off by default. When on, it splits the route component, error component and not-found component, and leaves the loader in the main chunk ([automatic code splitting](https://tanstack.com/router/latest/docs/framework/react/guide/automatic-code-splitting)).
- Signed-in routes: a guard in `beforeLoad` of a pathless layout throws `redirect({ to: "/login", search: { redirect: location.href } })`, and every child route is covered. The root is created with `createRootRouteWithContext<Context>()`, and `<RouterProvider context={...}>` passes the session. The guide warns that a route guard is not a data authorization boundary: the API checks access itself ([authenticated routes](https://tanstack.com/router/latest/docs/framework/react/guide/authenticated-routes)).
- Not found in the docs read: guidance on where feature logic goes, and whether `routeTree.gen.ts` is committed. Passing a `QueryClient` through router context follows the same pattern, but no page read shows it.

## Enforcing the boundaries with bun lint

Run with bun 1.5.0 on 21 December 2026, in a throwaway project outside the repository.

- `bun lint --rules` lists `import/no-restricted-paths`, `import/no-cycle`, `import/no-internal-modules`, `import/no-relative-parent-imports` and `eslint/no-restricted-imports`.
- `bun lint --explain import/no-restricted-paths`: off by default, set in `bunfig.toml` under `[lint.rules]` with `zones` and `basePath`. It checks `import`, `export ... from`, `import()` and `require()`, and only paths that resolve to a file.
- This config reported `src/features/a` importing `src/features/b` and `src/components` importing a feature, and let a file in `src/features/a` import its neighbour. It also reported the cross-feature import written as `@/features/b/b` with a `paths` alias in `tsconfig.json`.

```toml
[lint.rules]
"import/no-cycle" = "error"
"import/no-restricted-paths" = ["error", { zones = [
  { target = "./src/features/a", from = "./src/features", except = ["./a"] },
  { target = "./src/components", from = "./src/features" },
] }]
```

- Each feature needs its own zone, as in bulletproof-react, so a new feature adds one line to `bunfig.toml`. A glob zone (`target = "./src/features/*"`, `from = "./src/features/*"`) reported nothing on a cross-feature import, so it does not replace the per-feature zones. A feature added without its zone has no boundary, and nothing reports it. Assessment: the pull request that adds a feature folder adds its zone, and the reviewer checks it.
- `bunfig.toml` takes per-glob overrides. With `[[lint.overrides]]`, `files = ["src/routes/**"]` and `rules = { "unicorn/filename-case" = "off" }`, `bun lint --print-config` shows the rule off for a route file, and the route files below report nothing.
- `bun lint --rules` lists `unicorn/filename-case`. Its `--explain` says it requires kebab-case by default and checks the file name only, not its folders. It skips the extension, leading and trailing underscores, index files and files that start with a dot. On the test project, `"unicorn/filename-case" = ["error", { case = "kebabCase" }]` reported `ItemForm.tsx` and passed `item-form.tsx`.
- Folder names have no rule.
- Router file names run through the same rule: `__root.tsx`, `_app.tsx`, `login.tsx`, `index.tsx`, `route.tsx`, `items.index.tsx`, `items.$itemId.tsx`, `posts_.$postId.edit.tsx` and `-components.tsx` passed. `$itemId.tsx` was reported. So a parameter file in folder form failed, and the same parameter in the dotted form passed. Assessment: keep the rule on for `src/routes` and write parameter routes in the dotted form (`items.$itemId.tsx`), as the proposed layout does. Turn the rule off with an override only for a route file that cannot take that form, named in the override.

## Proposed layout

Assessment. Folders appear when the first file needs them, not before (`.claude/rules/code-quality.md`, "Scope").

```
src/
  main.tsx                 entry: the token CSS, renders the app
  providers.tsx            react-intl, React Aria locale, TanStack Query
  router.tsx               creates the router
  routeTree.gen.ts         generated by the router plugin, never edited
  routes/                  TanStack Router files, thin
    __root.tsx
    sign-in.tsx
    _signed-in.tsx         signed-in guard (beforeLoad) and the back office shell
    _signed-in/
      index.tsx            dashboard
      catalogue/
        items.index.tsx
        items.$itemId.tsx
      outlets/
      staff/
      reports/
      billing/
  features/                one folder per back office module
    auth/
    catalogue/
      api/                 query and mutation hooks over the generated client
      components/          screens and parts used only by this module
      item-form.tsx
      item-form.test.tsx
    outlets/
    staff/                 staff and PINs
    roles/
    devices/
    tenders-and-taxes/
    day-close/
    reports/
    billing/
  components/
    ui/                    Lumio design system components, one folder each
      button/
        button.tsx
        button.module.css
    layout/                app shell, side navigation, page header
  lib/                     API client setup, query client, Intl formatting for rupiah and dates
  styles/                  lumio-tokens.css, global.css
  testing/                 test setup, renderApp, the mocked API of the unit tests
```

Import rules (assessment):

| From | May import |
|---|---|
| `routes` | `features`, `components`, `lib`, `styles` |
| `features/<name>` | its own folder, `components`, `lib`, `styles` |
| `components`, `lib` | `components`, `lib`, `styles` only |

- A screen that needs the data of two modules is composed in its route file, which imports from both features. A query hook or component that three features need moves to `lib` or `components` ("extract shared code at the third use", `.claude/rules/code-quality.md`).
- The feature list follows the modules in [CLAUDE.md](../../CLAUDE.md), "Fixed". The names of `tenders-and-taxes` and `day-close` are placeholders until the screens exist.
- The generated API client lives in `src/lib/api/generated`, next to the request layer `src/lib/api/request.ts` ([stack.md](../stack.md), layer 9). Decided on 23 December 2026.
- `routeTree.gen.ts` and the generated API client are generated files: no hand edits (`.claude/rules/code-quality.md`). Both are committed. `bun lint` checks the API client, and `bun run gen:api` formats it. The router plugin turns lint and type check off inside `routeTree.gen.ts`, and `bun fmt` skips it, because the plugin writes its own format. Decided on 23 December 2026.

How it meets the goal (assessment):

- Easy to find: a URL maps to a file under `routes/`, and a module maps to one folder under `features/`.
- Scales: a new module is a new feature folder and a new route folder. No existing folder grows across modules.
- Easy to maintain: deleting a module deletes two folders. The lint zones stop modules from reaching into each other.
- Clear responsibilities: routes own URLs, guards and loading. Features own screens and API calls. `components/ui` owns the look. `lib` owns setup.

## Alternatives considered

- Layer folders at the top (`components/`, `hooks/`, `api/` for the whole app). Assessment: easy at first, but one module's code ends up in five folders, and nothing stops modules depending on each other.
- Colocating everything under `routes/` with the `-` prefix (`routes/_signed-in/catalogue/-components/`). Assessment: works with the router, but ties code to URLs. A screen used by two routes, or a URL that changes, moves code around. Kept as an option for one-off route parts.
- Feature-Sliced Design, see the next section.

## Reference: Feature-Sliced Design

Read on 21 December 2026.

- Seven layers, from most to least responsibility: app, processes, pages, widgets, features, entities and shared. Processes is deprecated, and its contents move to features and app. A project uses only the layers that help it ([layers](https://feature-sliced.design/docs/reference/layers), [overview](https://feature-sliced.design/docs/get-started/overview)).
- Each layer except app and shared is split into slices, such as `features/aaa`. A file in a slice may only import slices on layers strictly below it. Two entities that depend on each other use a cross-import with the `@x` notation, for example `entities/song/@x/artist.ts` ([layers](https://feature-sliced.design/docs/reference/layers)).
- Each slice exposes a public API, "usually implemented as an index file with re-exports". The same page says index files "are known to cause problems with certain bundlers", and that an index file is "a clear opportunity to accidentally create a circular import" ([public API](https://feature-sliced.design/docs/reference/public-api)).
- Its rules are checked by `steiger` 0.11.0, "Universal file structure and project architecture linter", with `@feature-sliced/steiger-plugin` 0.9.0, both published 2026-12-19 ([npm](https://registry.npmjs.org/steiger), [npm](https://registry.npmjs.org/@feature-sliced/steiger-plugin)). Both would be new dependencies. Neither was run.
- Mapped to Lumio (assessment): `pages` would be the route screens, `features` the user actions (sign in, close the day), and `entities` the business objects (item, outlet, staff). That is more layers than one web developer needs at release 1, and its public API rests on the index files that bulletproof-react advises against. The proposed layout folds pages and features into one folder per module, and keeps entities inside the module that owns them until a third module needs one.

## Not covered

- Steiger was not run.

## Sources

Checked on 21 December 2026:

- <https://github.com/alan2207/bulletproof-react>, <https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md>, <https://github.com/alan2207/bulletproof-react/blob/master/docs/project-standards.md>, <https://github.com/alan2207/bulletproof-react/blob/master/apps/react-vite/.eslintrc.cjs>, <https://github.com/alan2207/bulletproof-react/blob/master/apps/react-vite/package.json>
- <https://tanstack.com/router/latest/docs/framework/react/routing/file-based-routing>, <https://tanstack.com/router/latest/docs/framework/react/api/file-based-routing>, <https://tanstack.com/router/latest/docs/framework/react/guide/authenticated-routes>, <https://tanstack.com/router/latest/docs/framework/react/guide/automatic-code-splitting>
- <https://registry.npmjs.org/@tanstack/react-router>, <https://registry.npmjs.org/@tanstack/router-plugin>
- `bun lint --help --all`, `bun lint --rules`, `bun lint --explain import/no-restricted-paths`, `bun lint --explain no-restricted-imports` and `bun lint src` on a test project, with bun 1.5.0.
