# API client, data fetching, sessions, forms, tables, charts and formatting for the web back office

Covers the typed API client, data fetching, cookie sessions, forms, tables, charts, number, date and time zone formatting and localisation for the web back office, with Windows and Linux in mind. Everything was checked on 11 December 2026. Each fact links to the page it comes from. A sentence marked "assessment" is a judgement, not a sourced fact.

## Takeaway

- Assessment: generate the client with Hey API (`@hey-api/openapi-ts`) or Orval, not with openapi-typescript and openapi-fetch. The openapi-typescript family is the lightest option, but its repository is now marked as in maintenance mode, its last release is from February 2026, and it caps TypeScript at 5.x.
- Assessment: pin the generator exactly and commit the generated code. Hey API is still 0.x and its own docs say to pin an exact version. Orval ships a new minor about every week.
- Assessment: TanStack Query 5 is the data layer. Both Hey API and Orval generate its hooks or query options.
- Assessment: serve the app and the API from one origin through the Caddy proxy that the stack already has (`/api/*` to axum, everything else static files). That removes CORS, allows a `__Host-` session cookie, and shrinks the CSRF surface. A split on two subdomains also works but needs CORS with credentials and an exact Origin check.
- Assessment: keep CSRF defence in layers. Use `SameSite`, a server check of `Origin` and `Sec-Fetch-Site` on every unsafe method, and a synchroniser token kept in the server-side session. Do not rely on `SameSite` alone.
- Assessment: Astryx inputs are controlled and report the value first, not the DOM event. React Hook Form needs `Controller` or `useController` for them. TanStack Form fits more directly. Zod 4 and Valibot 1 both work with either, and both ship Indonesian messages.
- Assessment: Astryx 0.7.22 already has a Table with controlled sort, server-friendly pagination and row virtualization. TanStack Table is not needed for the first version.
- Assessment: Astryx has no chart component. Recharts 3 with Astryx's data colour tokens is the simplest start. ECharts 6 is the heavier fallback.
- Assessment: use `Intl` for rupiah, dates and time zones and add no date library at first. Set the fraction digits of rupiah by hand, because the sources disagree on the default.
- Astryx 0.7.22 ships no Indonesian catalogue, so the app must supply one for Astryx's own strings.

## Versions checked

| Component | Latest stable | Published | Note | Source |
|---|---|---|---|---|
| openapi-typescript | 7.13.0 | 2026-02-11 | peer `typescript ^5.x`, repo in maintenance mode | [npm](https://registry.npmjs.org/openapi-typescript) |
| openapi-fetch | 0.17.0 | 2026-02-11 | maintenance mode per roadmap | [npm](https://registry.npmjs.org/openapi-fetch) |
| openapi-react-query | 0.5.4 | 2026-02-11 | peer `@tanstack/react-query ^5.80.0` | [npm](https://registry.npmjs.org/openapi-react-query) |
| @hey-api/openapi-ts | 0.99.0 | 2026-06-22 | 0.x, Node 22.18 or newer | [npm](https://registry.npmjs.org/@hey-api/openapi-ts) |
| orval | 8.52.0 | 2026-12-05 | Node 22.18 or newer | [npm](https://registry.npmjs.org/orval), [releases](https://github.com/orval-labs/orval/releases) |
| @tanstack/react-query | 5.108.7 | 2026-12-08 | React 18 or 19 | [npm](https://registry.npmjs.org/@tanstack/react-query) |
| swr | 2.5.1 | 2026-08-12 | alternative | [npm](https://registry.npmjs.org/swr) |
| react-hook-form | 7.93.0 | 2026-12-05 | v8 only as alpha and beta tags | [npm](https://registry.npmjs.org/react-hook-form) |
| @hookform/resolvers | 7.0.13 | 2026-12-09 | has a Standard Schema resolver | [npm](https://registry.npmjs.org/@hookform/resolvers) |
| @tanstack/react-form | 1.33.6 | 2026-11-26 | v2 only as alpha | [npm](https://registry.npmjs.org/@tanstack/react-form) |
| zod | 4.6.7 | 2026-10-12 | v4.0.0 came 2025-07-09 | [npm](https://registry.npmjs.org/zod) |
| valibot | 1.6.0 | 2026-12-04 | with `@valibot/i18n` 1.4.0 (2026-12-04) | [npm](https://registry.npmjs.org/valibot) |
| @tanstack/react-table | 9.3.1 | 2026-10-12 | v9.0.0 came 2026-08-04, last v8 is 8.21.3 | [npm](https://registry.npmjs.org/@tanstack/react-table) |
| @tanstack/react-virtual | 3.14.34 | 2026-12-10 | | [npm](https://registry.npmjs.org/@tanstack/react-virtual) |
| recharts | 3.11.3 | 2026-11-29 | MIT | [npm](https://registry.npmjs.org/recharts) |
| echarts | 6.1.0 | 2026-05-19 | Apache-2.0 | [npm](https://registry.npmjs.org/echarts) |
| @visx/visx | 4.0.0 | 2026-06-11 | low level primitives | [npm](https://registry.npmjs.org/@visx/visx) |
| uplot | 1.6.32 | 2025-03-14 | no release for 21 months | [npm](https://registry.npmjs.org/uplot) |
| react-intl | 12.2.3 | 2026-12-01 | FormatJS, BSD-3-Clause | [npm](https://registry.npmjs.org/react-intl) |
| @lingui/core | 6.12.0 | 2026-11-03 | Node 22.19 or newer | [npm](https://registry.npmjs.org/@lingui/core) |
| i18next / react-i18next | 27.2.11 / 18.0.3 | 2026-12-04 / 2026-11-19 | Node 22 or newer | [i18next](https://registry.npmjs.org/i18next), [react-i18next](https://registry.npmjs.org/react-i18next) |
| date-fns / @date-fns/tz | 4.4.0 / 1.5.0 | 2026-05-29 / 2026-05-21 | | [date-fns](https://registry.npmjs.org/date-fns), [tz](https://registry.npmjs.org/@date-fns/tz) |
| temporal-polyfill | 1.0.9 | 2026-11-29 | | [npm](https://registry.npmjs.org/temporal-polyfill) |
| @astryxdesign/core | 0.7.22 | 2026-12-09 | needs React 19 and StyleX 0.19 | [npm](https://registry.npmjs.org/@astryxdesign/core) |

## The contract today

- On 11 December 2026 the committed `openapi.json` of the API is OpenAPI 3.1.0 and lists three paths, `/health/live`, `/health/ready` and `/openapi.json`. It has one schema, `ErrorBody`, and no security scheme and no cookie description yet.
- `ErrorBody` has only `code` and `message`. The text says clients branch on `code`, and that `message` is English for developers and is not meant for end users.
- Every operation declares an optional `x-request-id` header parameter, and the schemas use the 3.1 `examples` array.
- Assessment: the web app must map each error `code` to its own Indonesian or English text. A field-level error list with codes is not in the contract yet, and forms need one. See the open points.
- utoipa 6.0.0 (2026-09-23) can also write OpenAPI 3.2.0 through `Version32`. The API writes 3.1.0 today. [utoipa changelog](https://raw.githubusercontent.com/juhaku/utoipa/master/utoipa/CHANGELOG.md)
- utoipa lists OpenAPI 3.1 as the supported version in its README. [utoipa README](https://raw.githubusercontent.com/juhaku/utoipa/master/README.md)

## Generating a typed client

### openapi-typescript, openapi-fetch and openapi-react-query

- The docs say openapi-typescript supports OpenAPI 3.0 and 3.1, including discriminators, and that 2.x needs version 5 or older. [Introduction](https://raw.githubusercontent.com/openapi-ts/openapi-typescript/main/docs/introduction.md)
- It makes types only and no runtime code. openapi-fetch is a 6 kB fetch wrapper that reads those types, and its `createClient` takes any fetch option, so `credentials` can be set once. [openapi-fetch README](https://raw.githubusercontent.com/openapi-ts/openapi-typescript/main/packages/openapi-fetch/README.md), [createClient options](https://openapi-ts.dev/openapi-fetch/api)
- openapi-fetch has middleware with `onRequest`, `onResponse` and `onError`. A middleware can add a CSRF header or react to a 401 in one place. [Middleware](https://openapi-ts.dev/openapi-fetch/middleware-auth)
- A roadmap post dated 2025-12-29 says openapi-fetch, openapi-react-query and openapi-metadata go into maintenance mode, and that openapi-typescript itself continues. It points openapi-react-query users to TanStack Query. [Roadmap discussion](https://github.com/openapi-ts/openapi-typescript/discussions/2559)
- The repository README on the main branch is newer and says the whole project is in maintenance mode with no future updates, and the docs site repeats it. The last commit seen is dated 2026-11-29 and is titled "docs: put in maintenance mode". Where the roadmap and the README differ, the README is the later statement. [README](https://raw.githubusercontent.com/openapi-ts/openapi-typescript/main/README.md), [Introduction](https://openapi-ts.dev/introduction)
- The newest release is 7.13.0 from 2026-02-11, and its peer range is `typescript ^5.x`. TypeScript 7.0.2 is `latest` on npm, so a project on TypeScript 6 or 7 would break that peer range. [openapi-typescript on npm](https://registry.npmjs.org/openapi-typescript/7.13.0), [typescript dist-tags](https://registry.npmjs.org/-/package/typescript/dist-tags)
- Known shape limit from its own docs: `oneOf` mixed with sibling `properties` makes a union and intersection that TypeScript cannot narrow. Keep `oneOf` on its own in the schema. [Advanced](https://openapi-ts.dev/advanced)
- Assessment: it is the smallest and simplest option and works today, but it is a frozen dependency. A frozen tool is fine for a contract that stays 3.1, and a risk if the API moves to 3.2 or the project moves to a newer TypeScript.

### Hey API (`@hey-api/openapi-ts`)

- Version 0.99.0 was published on 2026-06-22. There are 271 stable 0.x versions on npm. No release has appeared since June, while the repository saw commits until 2026-09-30 and a `next` tag build dated 2026-09-30. [npm](https://registry.npmjs.org/@hey-api/openapi-ts), [commits](https://github.com/hey-api/hey-api/commits/main)
- The docs say the package is in initial development and tell users to pin an exact version. Migration notes exist for every breaking release. [Get started](https://heyapi.dev/docs/openapi/typescript/get-started)
- It needs Node 22 or newer. The peer range of TypeScript is `>=5.5.3`, which includes 7. [Get started](https://heyapi.dev/docs/openapi/typescript/get-started), [npm](https://registry.npmjs.org/@hey-api/openapi-ts/0.99.0)
- Its changelog records fixes for OpenAPI 3.1 type arrays, `$ref` with siblings, `contentMediaType` and 3.1.2 support. No entry for OpenAPI 3.2 was found. [Changelog](https://raw.githubusercontent.com/hey-api/openapi-ts/main/packages/openapi-ts/CHANGELOG.md)
- Plugins cover a fetch client, a TanStack Query plugin (`queryOptions`, `queryKeys`), Zod, Valibot and a transformers plugin. Transformers can turn date strings into `Date`, and the transformers plugin types 64-bit integers as `bigint` by default (`bigInt: true`). Without the plugin they are `number`. Corrected on 22 December 2026 from the published 0.99.0 package. [Fetch client](https://heyapi.dev/docs/openapi/typescript/clients/fetch), [TanStack Query plugin](https://heyapi.dev/docs/openapi/typescript/plugins/tanstack-query), [Transformers](https://heyapi.dev/docs/openapi/typescript/plugins/transformers)
- The fetch client takes any Fetch option through `setConfig()` and has request and response interceptors added with `use`. The page does not show `credentials: 'include'` by name. [Fetch client](https://heyapi.dev/docs/openapi/typescript/clients/fetch)
- Assessment: the strongest feature set, with one real risk, which is a 0.x API and a release gap since June.

### Orval

- Version 8.52.0 was published on 2026-12-05. Versions 8.49.0 to 8.52.0 came between 2026-11-22 and 2026-12-05. [Releases](https://github.com/orval-labs/orval/releases)
- Orval 8 needs Node 22.18 or newer, is ESM only, uses fetch as the default HTTP client, and validates every spec with the Scalar parser, which turns old warnings into errors. [v8 notes](https://orval.dev/docs/versions/v8)
- The Scalar parser it uses states support for OpenAPI 3.2, 3.1, 3.0 and Swagger 2.0. [Scalar parser README](https://raw.githubusercontent.com/scalar/scalar/main/packages/openapi-parser/README.md)
- It generates React Query hooks, SWR, native fetch clients, Zod, Valibot and MSW mocks. [README](https://raw.githubusercontent.com/orval-labs/orval/master/README.md)
- A custom `mutator` replaces the request function, which is where credentials, a CSRF header and 401 handling go. `runtimeValidation` can check responses with Zod or Valibot and can log contract drift while still failing. [Custom client](https://orval.dev/docs/guides/custom-client/), [Output options](https://orval.dev/docs/reference/configuration/output/)
- Generated `anyOf`, `oneOf` and `allOf` are inlined by default in version 8, and Zod schema names became PascalCase. [v8 notes](https://orval.dev/docs/versions/v8)
- Assessment: a good fit if the web developer wants hooks and mocks from one tool. The weekly minors mean the version must be pinned and the output reviewed on every bump.

### Comparison

- Assessment: for this project the order is Hey API, Orval, then openapi-typescript with openapi-fetch. All three read the 3.1 document. Hey API and Orval both write TanStack Query code, and both can emit Zod or Valibot schemas for forms.
- Assessment: run a spike on the real document once it has more than health routes. Check the `x-request-id` parameter, the `examples` arrays, nullable fields, integer formats and the error body in the output of two generators.
- Assessment: generated code should be committed and regenerated by one script. A Node script in `package.json` runs the same on Windows and Linux. Shell scripts do not.

## Data fetching and caching

- TanStack Query 5.108.7 was published on 2026-12-08. It peers on React 18 or 19. [npm](https://registry.npmjs.org/@tanstack/react-query/5.108.7)
- Defaults that matter: `staleTime` is 0, `refetchOnWindowFocus` is true, `retry` is 3 on the client with exponential back-off capped at 30 seconds, and `gcTime` replaced the old `cacheTime`. [Query options](https://tanstack.com/query/latest/docs/framework/react/reference/interfaces/QueryObserverOptions.md), [v5 migration](https://tanstack.com/query/latest/docs/framework/react/guides/migrating-to-v5.md)
- `placeholderData: keepPreviousData` keeps the old page on screen while the next page loads, and `invalidateQueries` after a mutation refetches the lists. [Paginated queries](https://tanstack.com/query/latest/docs/framework/react/guides/paginated-queries.md), [Invalidation from mutations](https://tanstack.com/query/latest/docs/framework/react/guides/invalidations-from-mutations.md)
- SWR 2.5.1 (2026-08-12) is the lighter alternative. Orval can generate for it. [npm](https://registry.npmjs.org/swr), [Orval README](https://raw.githubusercontent.com/orval-labs/orval/master/README.md)
- Assessment: set `retry` to false for 4xx errors, because a 401 or 422 will not change on retry. Set a `staleTime` of a few seconds for lists and longer for settings. Report queries keyed by outlet, range and time zone must put all three in the key.
- Assessment: the web app is online-only, so no persisted cache is needed. A back office has no offline rule like the cashier app.
- A live dashboard over server-sent events works with cookie sessions. `EventSource` takes `withCredentials` for a cross-origin stream, and it cannot set custom headers. [EventSource](https://developer.mozilla.org/en-US/docs/Web/API/EventSource/EventSource)

## Sessions, cookies, CSRF and CORS

### What the browser rules say

- An origin is scheme, host and port. A site is the scheme plus the registrable domain from the Public Suffix List. `app.example.com` and `api.example.com` are same-site and cross-origin. [web.dev](https://web.dev/articles/same-site-same-origin)
- `fetch` sends cookies only to the same origin by default. A cross-origin call needs `credentials: "include"` on the client, `Access-Control-Allow-Credentials: true` and one exact origin in `Access-Control-Allow-Origin` on the server. A wildcard is refused. `Access-Control-Allow-Headers`, `Allow-Methods` and `Expose-Headers` also cannot be `*`. [MDN CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)
- The server should send `Vary: Origin` when it picks the origin from a list. A JSON body or a custom header triggers a preflight, and the preflight answer must also carry `Access-Control-Allow-Credentials: true`. [MDN CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)
- `Access-Control-Max-Age` defaults to 5 seconds. Chromium 76 and later cap it at 7200 seconds and Firefox at 86400. [MDN Max-Age](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Access-Control-Max-Age)
- Cookies set in CORS responses follow third-party cookie rules, and a browser can refuse them even when the server allows credentials. [MDN CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)
- `SameSite=Lax` keeps cookies off cross-site `fetch` calls and subresources. `Strict` sends them only for same-site requests. Some browsers treat a missing attribute as Lax. [MDN Set-Cookie](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)
- A cookie with no `Domain` is host-only. One with `Domain` also goes to every subdomain. The `__Host-` prefix needs `Secure`, `Path=/` and no `Domain`. [MDN Set-Cookie](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)
- `Sec-Fetch-Site` is set by the browser and scripts cannot change it. Its values are `same-origin`, `same-site`, `cross-site` and `none`. It is Baseline widely available since March 2023. [MDN Sec-Fetch-Site](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Sec-Fetch-Site)
- `tower-http` 0.7.1 has `CorsLayer` with an exact origin list, `allow_credentials` and a `max_age` that is unset by default. [docs.rs](https://docs.rs/tower-http/0.7.1/tower_http/cors/struct.CorsLayer.html)

### What OWASP says

- Session ids need at least 64 bits of entropy from a secure random source and must carry no data. [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- Cookie attributes: `Secure`, `HttpOnly`, an explicit `SameSite` (`Strict` preferred or `Lax`), no `Domain`, the narrowest `Path`, and the `__Host-` prefix for the session cookie. [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- Renew the id on login and on any privilege or role change. Enforce an idle timeout and an absolute timeout on the server. Invalidate on the server at logout. [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- Never keep session ids, tokens or refresh tokens in `localStorage` or `sessionStorage`. [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- For CSRF, stateful apps should use the synchroniser token pattern, and the token should not travel in a cookie. [OWASP CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- Naive double-submit cookies are discouraged because a compromised subdomain can inject the cookie. The signed variant bound to the session is the recommended one for stateless apps. [OWASP CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- Fetch Metadata is a primary signal. Reject cross-site unsafe methods, and fall back to an exact `Origin` check, then `Referer`, for requests without the header. A missing header or `Origin: null` is not proof of a same-origin request. [OWASP CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- A custom request header works through preflight, and the allowed origins must be an explicit list, not a wide subdomain pattern. [OWASP CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- `SameSite` is scoped to the site and not the origin, and OWASP says it does not replace a CSRF defence. XSS defeats every CSRF defence. [OWASP CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)

### Hosting shapes

- Caddy documents `try_files {path} /index.html` for a single page app fallback and passes `X-Forwarded-For`, `-Proto` and `-Host` to the upstream. It ignores incoming `X-Forwarded-*` values unless the client is in `trusted_proxies`. It flushes `text/event-stream` responses at once. [try_files](https://caddyserver.com/docs/caddyfile/directives/try_files), [reverse_proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)
- Assessment, shape A (one origin): Caddy serves the static build and proxies `/api/*` to axum. There is no CORS and no preflight. The cookie is `__Host-` named, `Secure`, `HttpOnly`, `SameSite=Strict` or `Lax`, with no `Domain`. Strict is workable for a single page app because its own `fetch` calls start from the same site, even when the page was reached from an emailed link. The Caddy patterns page shows this `handle` layout. A test should still prove that API paths never reach `try_files`, because the `route` page says `try_files` is otherwise sorted before `reverse_proxy`.
- Assessment, shape B (two subdomains, for example `app.` and `api.`): same-site, cross-origin. It needs CORS with credentials, an exact allow-list of one origin, `Vary: Origin`, preflight handling and a cookie on the API host. `Sec-Fetch-Site: same-site` also matches a sibling subdomain, so the server must accept only the exact app origin and not any `same-site` value.
- Assessment, shape C (two registrable domains): avoid. The cookie becomes third party and can be blocked.
- Assessment, CSRF layers for either shape: (1) `SameSite`. (2) Reject unsafe methods when `Sec-Fetch-Site` is not `same-origin` or `none`, and fall back to an exact `Origin` match. OWASP says to reject `cross-site` requests, so also rejecting `same-site` is stricter, and is meant to exclude a sibling subdomain. (3) A synchroniser token stored in the session row, returned in the login and session responses and sent back in a header by the client middleware. (4) JSON only, no state change on GET. XSS stays the larger risk, so a strict Content-Security-Policy belongs in the hosting work.
- Assessment: the planned own-built session table puts cookie flags, id rotation and CSRF in the team's code, so each needs a test. The contract must show the cookie name, the login and logout routes and the CSRF header name.
- OWASP gives idle timeouts of 2 to 5 minutes for high-value applications and 15 to 30 minutes for low-risk ones, and 4 to 8 hours for an absolute timeout when an office worker uses the application all day. [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- The back office is for owners and managers, who can hold much money data. Assessment: pick the absolute and idle timeouts from those OWASP ranges, and let the owner decide where in them the back office sits.

## Forms and validation

- React Hook Form 7.93.0 (2026-12-05) works with uncontrolled inputs and refs. For controlled components it provides `Controller` and `useController`, which hand over `value`, `onChange`, `onBlur`, `name` and `ref`. `field.ref` accepts any object with a `focus` method. [npm](https://registry.npmjs.org/react-hook-form/7.93.0), [Controller docs](https://github.com/react-hook-form/documentation/blob/master/src/content/docs/usecontroller/controller.mdx)
- `@hookform/resolvers` 7.0.13 has `zodResolver` for Zod 3 and 4, and `standardSchemaResolver` for any Standard Schema library, which includes Valibot. [Resolvers README](https://github.com/react-hook-form/resolvers)
- TanStack Form 1.33.6 (2026-11-26) accepts Zod or any Standard Schema value in `validators.onChange` on a field or on the whole form, with async and debounced validators. [npm](https://registry.npmjs.org/@tanstack/react-form/1.33.6), [Validation guide](https://github.com/tanstack/form/blob/main/docs/framework/preact/guides/validation.md)
- Zod 4.6.7 and Valibot 1.6.0 are both current. Both ship Indonesian error messages: Zod has `id` among `z.locales` and Valibot has an `id` folder in `@valibot/i18n`. [Zod locales source](https://raw.githubusercontent.com/colinhacks/zod/main/packages/zod/src/v4/locales/index.ts), [@valibot/i18n](https://registry.npmjs.org/@valibot/i18n)
- The Zod docs list all locales as `z.locales`. The exact call `z.config(z.locales.id())` is not shown on the page. [Zod error customisation](https://zod.dev/error-customization)
- Package sizes from a size service for the whole package entry, not tree shaken, not checked again on 11 December 2026: zod 88.9 kB gzip, valibot 14.9 kB, react-hook-form 16.9 kB, openapi-fetch 2.9 kB, react-query 13.5 kB. A real build is smaller. [zod](https://bundlephobia.com/package/zod@4.6.7), [valibot](https://bundlephobia.com/package/valibot@1.6.0), [react-hook-form](https://bundlephobia.com/package/react-hook-form@7.93.0)
- Hey API and Orval both generate Zod and Valibot schemas from the OpenAPI document. Orval's generated Zod needs Zod 3.24 or newer. [Hey API Zod plugin](https://heyapi.dev/docs/openapi/typescript/plugins/zod), [Orval output options](https://orval.dev/docs/reference/configuration/output/)
- Assessment: generated schemas check the shape of a request. They cannot hold rules the OpenAPI file does not state, such as a PIN length chosen by the owner. Write form schemas by hand where the UX differs from the wire type, and derive from generated ones where it matches.
- Assessment: the server stays the source of truth. The API needs a field-level error shape so that a 422 can set the error of one field.

### Do Astryx form components work with these libraries

- Astryx 0.7.22 has no form library or schema code, and its form inputs are controlled. `TextInput` takes a required `value: string` and calls `onChange(value, event)`. It also takes `name`, `isRequired`, `isDisabled` and a `status` prop that draws the error state and message. [TextInput source at v0.7.22](https://raw.githubusercontent.com/meta/astryx/v0.7.22/packages/core/src/TextInput/TextInput.tsx)
- `NumberInput` takes `value: number | null | undefined` and calls `onChange(number)`, or `onChange(number | null)` with `hasClear`. It commits on blur or Enter, parses by the field locale, and has `formatValue` for display. [NumberInput source](https://raw.githubusercontent.com/meta/astryx/v0.7.22/packages/core/src/NumberInput/NumberInput.tsx)
- `DateInput` and `DateRangeInput` use `YYYY-MM-DD` strings (`ISODateString`) with no time or zone. `CheckboxInput` and `Switch` call `onChange(checked, event)`. `Selector` calls `onChange(string)` or `onChange(string | null)`. [Package files](https://registry.npmjs.org/@astryxdesign/core/-/core-0.7.22.tgz)
- `FormLayout` sets a default optionality and when date, time and number inputs show their own entry errors. It sets `aria-required` and never the native `required`, so the browser does not run its own validation. [Package files](https://registry.npmjs.org/@astryxdesign/core/-/core-0.7.22.tgz)
- Assessment: with React Hook Form, wrap each Astryx input in `Controller` and pass `onChange={(value) => field.onChange(value)}`, `status` from `fieldState.error` and `ref={field.ref}`. `register()` does not fit because it expects the DOM event. With TanStack Form, `field.handleChange(value)` takes the value directly, so the glue is smaller. Either way, write a thin adapter per input type once and reuse it.
- Assessment: the money field needs a decision before the form code starts. See the open points.

## Tables for large lists

- Astryx 0.7.22 has a `Table` with plugins as hooks: sort, pagination, filtering, selection, infinite scroll, column resize, sticky columns, grouped rows, row expansion, tree data and virtualization. [Package files](https://registry.npmjs.org/@astryxdesign/core/-/core-0.7.22.tgz)
- The sort plugin keeps no state. The caller owns the sort array and receives `onSortChange`, which suits a server-side sort. [Sortable plugin types](https://registry.npmjs.org/@astryxdesign/core/-/core-0.7.22.tgz)
- The pagination plugin takes `page`, `onPageChange`, `totalItems` or `totalPages`, and `hasMore` for cursor paging with an unknown total. It can show a page size selector. [Pagination plugin types](https://registry.npmjs.org/@astryxdesign/core/-/core-0.7.22.tgz)
- Row virtualization is for flat rows of a fixed height, and unsupported shapes fall back to ordinary rendering. [Virtualization types](https://registry.npmjs.org/@astryxdesign/core/-/core-0.7.22.tgz)
- TanStack Table 9.3.1 (2026-10-12) is headless. Version 9.0.0 came out on 2026-08-04, and 8.21.3 from 2025-04-14 is the last version 8. TanStack Virtual is 3.14.34. [react-table](https://registry.npmjs.org/@tanstack/react-table), [react-virtual](https://registry.npmjs.org/@tanstack/react-virtual)
- Assessment: start with the Astryx Table, server paging and server sort driven by TanStack Query, and keep the page size at 25 to 100 rows. Most back office lists (items, staff, devices, sales) are paged by the server, so client virtualization is rarely needed. Reach for TanStack Table only for client-side pivots or grouping that the Astryx plugins do not cover.
- Assessment: the API must choose offset or cursor paging, and a total count or `hasMore`. The Astryx plugin supports all of these.
- Phone browsers are in scope. Assessment: wide tables need a card or horizontal scroll layout check on a 375 px screen, which was not tested here.

## Charts for sales reports

- Astryx 0.7.22 has no chart component. It ships data visualisation colour tokens such as `--color-data-categorical-blue` and sequential ramps, defined with `light-dark()`. [Data tokens source](https://registry.npmjs.org/@astryxdesign/core/-/core-0.7.22.tgz)
- Recharts 3.11.3 (2026-11-29) draws SVG, is MIT licensed and peers on React up to 19. From version 3.0 `accessibilityLayer` is on by default, which adds a tab stop and arrow key movement between points. [npm](https://registry.npmjs.org/recharts/3.11.3), [Accessibility notes](https://github.com/recharts/recharts/blob/main/storybook/stories/API/Accessibility.mdx)
- ECharts 6.1.0 (2026-05-19) is Apache-2.0. It uses canvas by default with an SVG renderer, supports tree shaken imports and has an `aria` component. [npm](https://registry.npmjs.org/echarts/6.1.0), [Canvas or SVG](https://github.com/apache/echarts-handbook/blob/master/contents/en/best-practices/canvas-vs-svg.md), [Aria](https://github.com/apache/echarts-handbook/blob/master/contents/en/best-practices/aria.md)
- visx 4.0.0 (2026-06-11) gives primitives, and uPlot 1.6.32 is a small canvas library with no release since 2025-03-14. [visx](https://registry.npmjs.org/@visx/visx), [uplot](https://registry.npmjs.org/uplot)
- Whole package sizes, not tree shaken, not checked again on 11 December 2026: recharts 177.5 kB gzip, echarts 368 kB, uplot 21.9 kB. [recharts](https://bundlephobia.com/package/recharts@3.11.3), [echarts](https://bundlephobia.com/package/echarts@6.1.0), [uplot](https://bundlephobia.com/package/uplot@1.6.32)
- Assessment: sales reports are daily or hourly aggregates of a few hundred points, so SVG is enough. Recharts fits the React and Astryx model. Pass Astryx data tokens as colours and format every axis and tooltip value with the same `Intl` helpers as the tables. A chart needs a table or text equivalent for people who cannot use the chart.
- Not checked here: whether a CSS variable works as a Recharts `fill` or `stroke` value in all target browsers, and how Recharts behaves on a phone.

## Rupiah, dates, numbers and time zones

- `Intl.NumberFormat` with `style: "currency"` takes `currencyDisplay` (`symbol`, `narrowSymbol`, `code`, `name`) and `currencySign: "accounting"`. MDN says the default fraction digits come from the ISO 4217 list. [MDN NumberFormat](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat/NumberFormat)
- The ISO 4217 list published 2026-09-17 gives IDR 2 minor units. The CLDR supplemental data has `iso4217="IDR" digits="0"`. The two sources disagree. [ISO 4217 list](https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml), [CLDR supplementalData](https://raw.githubusercontent.com/unicode-org/cldr/main/common/supplemental/supplementalData.xml)
- Output seen in Node 24.22.2 (ICU 78.3, CLDR 48.0), not in a browser: `id-ID` gives `Rp 1.234.567` with 0 fraction digits, and `en-US` with IDR gives `IDR 1,235` for 1234.5. `en-ID` gave the `Rp` form with dots. [MDN NumberFormat](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat/NumberFormat)
- The same run gave compact output `1,2 jt` for 1234567 and `Rp 1,2 M` for 1234567890, where `M` means miliar. Assessment: do not use compact currency for reports, because `M` reads as million to an English reader. [MDN NumberFormat](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat/NumberFormat)
- Assessment: write one `formatRupiah` helper that sets `minimumFractionDigits` and `maximumFractionDigits` to 0 and fixes the locale for numbers (`id-ID`) whatever the UI language, so an English UI still shows `Rp` and Indonesian grouping. The same helper feeds tables, charts and the Astryx `NumberInput` `formatValue`.
- Indonesia has four IANA zones in the 2026f data: `Asia/Jakarta` and `Asia/Pontianak` (WIB, UTC+7), `Asia/Makassar` (WITA, UTC+8) and `Asia/Jayapura` (WIT, UTC+9). Their current rules have a fixed offset and no daylight saving rule. [zone1970.tab](https://raw.githubusercontent.com/eggert/tz/main/zone1970.tab), [tz asia file](https://raw.githubusercontent.com/eggert/tz/main/asia)
- `Intl.DateTimeFormat` takes an IANA `timeZone`, defaults to the runtime zone, and `timeZoneName: "short"` or `"shortOffset"` chooses the label. In the Node run, `id-ID` printed `WIB`, `WITA` and `WIT`, and `en-GB` printed `GMT+7`, `GMT+8` and `GMT+9`. [MDN DateTimeFormat](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat/DateTimeFormat)
- Astryx `Timestamp` takes an IANA `timezoneID` for absolute formats, and its `DateInput` works on zone-free `YYYY-MM-DD` strings. [Package files](https://registry.npmjs.org/@astryxdesign/core/-/core-0.7.22.tgz)
- The API stores instants as `timestamptz`. The day-close report is per outlet and business date, so each outlet needs a time zone and a business day cut-off (assessment).
- Assessment: show every instant in the outlet's zone, not the browser zone, because an owner may travel or sit in another zone than the outlet. Send report ranges as plain business dates and let the server apply the cut-off. Label the zone in the report header.
- `Temporal` is marked limited availability on MDN. Browser compatibility data lists Chrome 144, Firefox 139 and Safari 27.3 as first versions. Polyfills are temporal-polyfill 1.0.9 (2026-11-29) and `@js-temporal/polyfill` 0.5.1. [MDN Temporal](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Temporal), [browser-compat-data](https://raw.githubusercontent.com/mdn/browser-compat-data/main/javascript/builtins/Temporal.json), [temporal-polyfill](https://registry.npmjs.org/temporal-polyfill)
- Assessment: no date library is needed at first. Use `Intl` for display and plain date strings for ranges. Add `date-fns` 4.4.0 with `@date-fns/tz` 1.5.0 only if the app does date arithmetic in an outlet zone. Luxon 3.7.2 has no release since 2025-09-05. [date-fns](https://registry.npmjs.org/date-fns), [luxon](https://registry.npmjs.org/luxon)

## Localisation in Indonesian and English

- Astryx ships 30 locale files, with `en` bundled. There is no Indonesian (`id`) file. [Package files](https://registry.npmjs.org/@astryxdesign/core/-/core-0.7.22.tgz)
- `InternationalizationProvider` takes a `locale`, extra `messages` per locale and sparse `overrides`, for example `'@astryx.pagination.next'`. Resolution walks from the specific tag to the language and then to English. [Provider source](https://raw.githubusercontent.com/meta/astryx/v0.7.22/packages/core/src/i18n/InternationalizationProvider.tsx)
- Astryx messages are ICU MessageFormat, and its `Translator` interface lets an app inject react-intl, Lingui or i18next. The package depends on `intl-messageformat`. [Translator source](https://raw.githubusercontent.com/meta/astryx/v0.7.22/packages/core/src/i18n/translator.ts), [package.json](https://registry.npmjs.org/@astryxdesign/core/0.7.22)
- react-intl 12.2.3 (2026-12-01, BSD-3-Clause) is the FormatJS library, the same ICU family as Astryx. Lingui 6.12.0 needs Node 22.19 or newer. i18next 27.2.11 with react-i18next 18.0.3 needs Node 22 or newer. [react-intl](https://registry.npmjs.org/react-intl/12.2.3), [lingui](https://registry.npmjs.org/@lingui/core/6.12.0), [i18next](https://registry.npmjs.org/i18next/27.2.11), [react-i18next](https://registry.npmjs.org/react-i18next/18.0.3)
- Assessment: the simplest start is react-intl, because the message syntax matches Astryx and the translator adapter is a few lines. Lingui is worth a look for extraction of messages from code. Fix the catalogue key style early, and write the Indonesian text for the Astryx strings the app actually shows first (pagination, dialogs, table menus, date pickers).
- Assessment: keep the UI language and the number format locale as two settings. The UI language is Indonesian ([../stack.md](../stack.md), layer 15).

## Windows and Linux

- The browser side is the same on both systems: the app is static files, and `Intl` and cookies run in the browser. Assessment: Intl output can still differ between browser engines, so add a small formatting test that runs in the browsers the owners use, not only in Node. Chrome on Windows against Firefox on Linux was not compared.
- Developer machines: Orval 8 and Hey API need Node 22.18 or newer, and i18next 27 and Lingui 6 need Node 22 or 22.19. Node 20 reached end of life on 2026-04-30. Node 22 (Jod) is in maintenance until 2027-04-30. Node 24 (Krypton) entered maintenance on 2026-10-20 and runs to 2028-04-30. Node 26 (Lithium) became LTS on 2026-10-28. [Node schedule](https://raw.githubusercontent.com/nodejs/Release/main/schedule.json)
- Orval documents a Docker image for older Node lines and lists separate commands for Git Bash, CMD and PowerShell on Windows. [Orval README](https://raw.githubusercontent.com/orval-labs/orval/master/README.md)
- Assessment: write the generate, lint and test commands as `package.json` scripts that call Node tools, not shell scripts, so one command works in PowerShell, Git Bash and Linux shells. Commit the generated client so a developer does not need the API running to build.
- The owner decided that the desktop cashier for Windows and Linux is a separate app built with GPUI, a Rust UI framework. It is not a web view of this app, and this file does not cover it.

## Open points to decide

- Which generator, after a spike on a larger contract: Hey API (0.x, release gap since June), Orval (fast minors), or openapi-typescript with openapi-fetch (frozen, TypeScript 5 peer).
- One origin behind Caddy (`/api/*`) or two subdomains. This sets CORS, the cookie name, the CSRF checks and the Caddy file.
- The cookie `SameSite` value (`Strict` or `Lax`), the idle and absolute timeouts, and whether the CSRF token travels in the session response and a header.
- How money crosses the wire: integer rupiah, or a decimal string. JSON numbers are safe up to 2^53 in JavaScript, and Hey API types 64-bit integers as `bigint` unless told otherwise.
- The error body for forms: a list of field errors with codes, plus the codes the web app must translate.
- Paging style (offset or cursor) and whether lists return a total.
- The UI language default and whether the number locale follows it. Who writes the Indonesian catalogue for Astryx strings.
- Whether the report API takes plain business dates and the outlet time zone, and returns instants or business dates per row.
- Zod or Valibot for form schemas, and React Hook Form or TanStack Form.

## Not established

- How the three generators handle the real contract. The document has three routes and one schema, so no spike on a realistic API was possible. Nothing was generated.
- Why Hey API has had no npm release since 2026-06-22 while the repository shows later commits. The reason was not found.
- Whether Hey API supports OpenAPI 3.2. The changelog shows 3.1 work only.
- Whether `credentials: 'include'` is documented for the Hey API client. The page shows only the general `setConfig()` call.
- The exact text of the openapi-typescript maintenance notice and its linked issue. Only the README and docs site statements were read.
- Whether a Strict `SameSite` cookie works with every sign-in path the product will use, for example a link from an email. Assessment only, not tested.
- Safari and Firefox behaviour for third-party cookies in shape C, and the browser versions the owners really use.
- The 400 day cap on cookie lifetime. The MDN page read does not state it.
- Rupiah, date and time zone output in browsers. Only Node 24.22.2 output was seen. Chrome, Firefox and Safari on Windows and Linux were not compared, and the rupiah default of 0 digits was not confirmed in a browser.
- How Astryx `DateInput` parses and shows an Indonesian date such as `11/12/2026`, since no `id` catalogue exists.
- Whether a CSS variable works as a Recharts `fill` or `stroke`, chart behaviour on phones, and chart accessibility with a screen reader.
- Bundle sizes after tree shaking in a real build. The sizes above are for the whole package entry.
- Memory or load effects of the web tier. The app is static files, and no figure was measured.
- Which Astryx table plugins work together on a phone width, and whether the virtualization plugin falls back for the row shapes the app needs.
- Rate limits and CSRF behaviour of the planned identity code, which does not exist yet.
