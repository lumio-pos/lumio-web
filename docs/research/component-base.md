# Component base for the Lumio Design System

Covers what the Lumio components should be built on so that the team does not write every component from scratch: shadcn/ui with Tailwind, or an unstyled library (React Aria Components, Base UI, Radix, UI SDK) styled with CSS Modules and the `--lumio-*` tokens. Checked on 21 December 2026, UI SDK and the Content Security Policy on 22 December 2026. Each fact links to its source. A sentence marked "assessment" is a judgement, not a sourced fact.

## Takeaway

- Assessment: what costs the most to build by hand is behaviour, not looks: focus trapping, keyboard handling, ARIA roles, overlay placement, date and number input in `id-ID`. The look of every component the Figma library holds is already set there.
- shadcn/ui gives both, but its look is shadcn's, written as Tailwind classes. To match Figma, each component's class strings are rewritten anyway. It also brings Tailwind 4 and replaces layer 6 of [stack.md](../stack.md).
- Assessment: build the Lumio components on React Aria Components, styled with CSS Modules and the `--lumio-*` variables. Of the unstyled libraries compared, it is the only one that has all of a date picker, a calendar, a table with sorting and selection, and a number field with `Intl.NumberFormat` options, which the back office needs for rupiah, reports and the day-close report. shadcn has a Calendar, and a date picker and a data table only as recipes on `react-day-picker`, `date-fns` and `@tanstack/react-table`.
- Measured: React Aria with Dialog, Select, DatePicker, Table and NumberField adds 130 KB gzip to React alone, and Base UI with Dialog and Select adds 44 KB. Tested: the React Aria DatePicker, Calendar and NumberField render `id-ID` dates and rupiah, but the library's own labels have no Indonesian version.
- Assessment: read shadcn's source, its React Aria variant included, as a reference for how to split a component into parts and name its props. Do not install it.
- The owner decided on 22 December 2026 that the rule against outside libraries covers visual components only, and that React Aria Components sits under the Lumio components ([CLAUDE.md](../../CLAUDE.md), "Fixed"). That rules out shadcn/ui.
- React Aria Components adds `<style>` elements at runtime. `style-src 'self'` blocks them, and a hash in the policy lets them through.

## Inputs used

- [stack.md](../stack.md), layers 5 to 7 (UI library, styling, fonts and icons) and 11 to 15 (forms, tables, charts, dates and money, localisation), and T13 in [open-questions.md](../open-questions.md) for the components the Figma library lacks.
- The web developer allowed this research to propose Tailwind in place of the CSS Modules Default of layer 6 on 21 December 2026.

## Option 1: shadcn/ui with Tailwind

- The `shadcn` CLI writes component source into the project. The Vite install adds Tailwind first, then runs `shadcn init` and `shadcn add <component>` ([installation for Vite](https://ui.shadcn.com/docs/installation/vite), [registry](https://ui.shadcn.com/docs/registry)).
- The components are written with Tailwind 4 utility classes. The theming page uses CSS variables in pairs (`--primary`, `--primary-foreground`) under `:root` and `.dark`, exposed to Tailwind with `@theme inline`. It says changing the variables changes the look "without rewriting component classes" ([theming](https://ui.shadcn.com/docs/theming)). No page read states whether plain CSS or CSS Modules are supported.
- `style` and `tailwind.cssVariables` in `components.json` cannot be changed after init ([components.json](https://ui.shadcn.com/docs/components-json)).
- The Dialog page shows three variants: Base UI, React Aria and Radix UI ([dialog](https://ui.shadcn.com/docs/components/base/dialog)). The Base UI dialog imports `@base-ui/react/dialog`, the Radix one `radix-ui` ([base dialog source](https://raw.githubusercontent.com/shadcn-ui/ui/main/apps/v4/registry/bases/base/ui/dialog.tsx), [radix dialog source](https://raw.githubusercontent.com/shadcn-ui/ui/main/apps/v4/registry/bases/radix/ui/dialog.tsx)).
- Class names are merged with `cn` from the `cn` package (0.5.2, 2026-11-02), described as "class-name merging for Tailwind CSS", a "drop-in replacement for clsx + tailwind-merge" ([utils source](https://raw.githubusercontent.com/shadcn-ui/ui/main/apps/v4/registry/bases/radix/lib/utils.ts), [npm](https://registry.npmjs.org/cn)). The base dialog overlay carries both a `cn-dialog-overlay` class and utilities such as `fixed inset-0 isolate z-50`.
- The component index lists 66 components, among them Calendar, Checkbox, Combobox, Data Table, Date Picker, Dialog, Dropdown Menu, Popover, Select, Sidebar, Toast and Tooltip ([components](https://ui.shadcn.com/docs/components)).
- The npm packages each component adds, read from the registry files of the `new-york-v4` (Radix) and `base-nova` (Base UI) styles ([example](https://ui.shadcn.com/r/styles/new-york-v4/calendar.json)):

| Component | Radix style (`new-york-v4`) | Base UI style (`base-nova`) |
|---|---|---|
| Dialog, Dropdown Menu, Popover, Select, Checkbox, Tooltip | `cn`, `radix-ui` | `cn` |
| Combobox | `cn`, `@base-ui/react` | `cn`, `@base-ui/react` |
| Calendar | `cn`, `react-day-picker`, `date-fns` | `cn`, `react-day-picker`, `date-fns` |
| Toast (Sonner) | `sonner`, `next-themes` | `sonner`, `next-themes` |
| Table | `cn` (a styled HTML table) | `cn` |
| Sidebar | `cn`, `radix-ui`, `class-variance-authority`, `lucide-react` | `cn`, plus other registry items |

- Date Picker and Data Table are not registry items: `date-picker.json` and `data-table.json` return no entry. They are recipes in the docs, built from Popover and Calendar, and from Table with `@tanstack/react-table`.
- Assessment: a shadcn back office would carry three date and table stacks of its own (`react-day-picker`, `date-fns`, `@tanstack/react-table`), plus `next-themes` for the toast in an app that is not built on Next.js, and `lucide-react` icons beside the Phosphor icons that the Lumio Design System sets ([stack.md](../stack.md), layer 7).
- A team can publish its own registry for the CLI to install from ([registry](https://ui.shadcn.com/docs/registry)). The registry schema was not read.
- Versions: `shadcn` 4.24.1 (2026-12-04), `tailwindcss` 4.3.5 (2026-11-06) ([npm](https://registry.npmjs.org/shadcn), [npm](https://registry.npmjs.org/tailwindcss)).

Assessment:

- For: the fastest way to a working screen, and a wide set of components including the ones Figma lacks today.
- Against: shadcn's look is the default look of many apps. Matching the Lumio Figma file means editing the class strings of every component, which is most of the styling work shadcn was meant to save. The Figma tokens gain a second name layer (`--primary` beside `--lumio-*`). Tailwind replaces the CSS Modules Default and adds a build plugin. A ready-made component the Figma library lacks invites building it before the designer adds it, against T13 and the design system's rule not to make new components in screen files.
- A copied shadcn component is an outside component with its own look, so it falls under the owner's rule against outside visual components. An unstyled library does not.

## Option 2: an unstyled library with CSS Modules

Each library gives behaviour and accessibility only. The look comes from `.module.css` files that read the `--lumio-*` variables.

### React Aria Components

- `react-aria-components` 1.23.0, published 2026-12-02, with React 19 in its peer range ([npm](https://registry.npmjs.org/react-aria-components)). It depends on `react-aria`, `react-stately`, `@internationalized/date` and `@internationalized/string` (package.json of 1.23.0).
- The README says it is "style-free out of the box" and works with "any styling and animation solution" (README in the npm package of 1.23.0). The styling guide shows plain CSS selectors on state attributes such as `[data-focused]`, `data-hovered` and `data-pressed`, and the examples switch between "Vanilla CSS" and Tailwind ([styling](https://react-spectrum.adobe.com/react-aria/styling.html)).
- State attributes found in the 1.23.0 types include `data-selected`, `data-focus-visible`, `data-pressed`, `data-disabled`, `data-invalid`, `data-indeterminate`, `data-allows-sorting` and `data-sort-direction`.
- The package has one folder per component, among them Calendar, RangeCalendar, Checkbox, ComboBox, DateField, DatePicker, DateRangePicker, Dialog, Menu, Modal, NumberField, Popover, RadioGroup, Select, Switch, Table, Tabs, TimeField, Toast and Tooltip, plus `I18nProvider` (package tarball of 1.23.0).
- Toast is exported as `UNSTABLE_Toast`, `UNSTABLE_ToastQueue` and `UNSTABLE_ToastRegion`, and its docs page marks it alpha ([toast](https://react-spectrum.adobe.com/react-aria/Toast.html)).
- NumberField takes `formatOptions`, "compatible with the Intl.NumberFormat API", and formats by the user's locale ([number field](https://react-spectrum.adobe.com/react-aria/NumberField.html)).
- `@internationalized/date` is at 3.12.4 (2026-09-01) ([npm](https://registry.npmjs.org/@internationalized/date)).

Tested with bun 1.5.0, React 19.3.1, `react-aria-components` 1.23.0 and `@internationalized/date` 3.12.4, rendered with `react-dom/server` in a throwaway project:

- `DateFormatter("id-ID", { dateStyle: "full" })` gives "Senin, 21 Desember 2026".
- A DatePicker under `I18nProvider locale="id-ID"` orders its segments day, month, year (`21/12/2026`). Under `en-US` it is `12/21/2026`.
- A Calendar under `id-ID` has the heading "Desember 2026" and starts the week on Sunday (`M, S, S, R, K, J, S`).
- A NumberField with `formatOptions={{ style: "currency", currency: "IDR", maximumFractionDigits: 0 }}` and `1500000` renders `Rp1.500.000`. `Intl.NumberFormat` gives the same string in bun. On 22 December 2026, Node 26.15.1 and Chrome 159 put a no-break space after `Rp`, as the design system writes it, so the space comes from the engine.
- `react-aria` 3.54.0 has its own labels in 34 locales, and `id-ID` is not one of them. Under `id-ID` the calendar buttons read "Previous" and "Next", an empty Select shows "Select an item" and an empty date segment reads "Empty". Under `de-DE` the same labels are German. Checked on 22 December 2026.
- `toZoned` of 2026-12-21 16:30 UTC gives 23:30 on 21 December in `Asia/Jakarta`, and 00:30 and 01:30 on 22 December in `Asia/Makassar` and `Asia/Jayapura`. The business date of one sale differs by outlet time zone, so the outlet zone has to reach every date shown or sent.
- Not tested: typing and parsing in a browser, the keyboard, and a screen reader.

Content Security Policy, checked on 22 December 2026 in the code of `react-aria` 3.54.0, which `react-aria-components` 1.23.0 depends on:

- `usePress` adds one `<style id="react-aria-pressable-style">` to the page head. It sets `touch-action` on pressable elements. `usePreventScroll` adds a second one, with `overscroll-behavior: contain`, when an overlay opens in mobile WebKit.
- Both take a nonce from a `<meta property="csp-nonce">` tag. A static page has no per-response nonce ([stack.md](../stack.md), layer 22).
- `TokenField` uses `adoptedStyleSheets`. The back office has no use for it today (assessment).

A Vite 8.4.4 production build with a Dialog, a Select and a DatePicker, opened in headless Chrome 159:

| `style-src` | The three open | The `usePress` style | Violations |
|---|---|---|---|
| `'self'` | yes | blocked, `touch-action` stays `auto` | 1 per page |
| `'self' 'sha256-38RhXrc7EdReTKsOm23ZPOCUgniTUUcjky8QOOrQx6o='` | yes | applied | none |
| `'self' 'unsafe-inline'` | yes | applied | none |

- The hash belongs to the exact style text of this version. The mobile WebKit style needs its own hash and was not tested, nor were Firefox and Safari.

### Base UI

- `@base-ui/react` 1.10.0, React 17 to 19 in its peer range ([npm](https://registry.npmjs.org/@base-ui/react/latest)). The 1.0 release date was not found.
- `className` takes a string or a function of the component state. State attributes include `data-checked`, `data-pressed`, `data-highlighted`, `data-starting-style` and `data-ending-style`. Base UI ships no CSS, and CSS Modules are passed through `className` ([styling](https://base-ui.com/react/handbook/styling)).
- The components page lists Dialog, Toast, Menu, Popover, Select, Combobox, Checkbox, Radio Group, Switch, Tabs, Tooltip and Number Field. It lists no date picker, calendar or table ([components](https://base-ui.com/react/components)).

### Radix Primitives

- `radix-ui` 1.9.1, React 16.8 to 19 in its peer range ([npm](https://registry.npmjs.org/radix-ui/latest)).
- Each part takes `className`, and stateful parts expose `data-state`, for example `data-state="open"`. CSS Modules are not mentioned ([styling](https://radix-ui.com/primitives/docs/guides/styling)).
- The `radix-ui` 1.9.1 package depends on one `@radix-ui/react-*` package per primitive. Among them are dialog, alert-dialog, dropdown-menu, context-menu, menubar, popover, select, checkbox, radio-group, switch, tabs, toast, tooltip, toggle-group, slider and form. There is no combobox, date picker, calendar, table or number field ([npm](https://registry.npmjs.org/radix-ui/latest)).
- No 2026 statement on its future was found.

### UI SDK

- `@ui-sdk/react` 0.1.0-beta.26 (2026-12-18), first published 2026-11-12, Apache-2.0, React 19 or newer ([npm](https://registry.npmjs.org/@ui-sdk/react)). There is no stable release. The docs say "UI SDK is in beta, so some APIs may still change" ([docs](https://ui-sdk.dev/docs)).
- Its package exports include dialog, toast, menu, popover, select, combobox, checkbox, radio, switch, tabs, tooltip, calendar, date-picker and number-input. There is no table (package.json of 0.1.0-beta.26).
- Assessment: not picked, because it is in beta and six weeks old.

### Coverage

| Needed by the back office | React Aria Components | Base UI | Radix | UI SDK (beta) |
|---|---|---|---|---|
| Dialog, Menu, Popover, Tooltip | yes | yes | yes | yes |
| Select | yes | yes | yes | yes |
| Combobox | yes | yes | no | yes |
| Checkbox, Radio, Switch, Tabs | yes | yes | yes | yes |
| Toast | yes, alpha | yes | yes | yes |
| Number field with `Intl` formatting | yes, tested with IDR | Number Field listed, formatting not checked | no | number input listed, formatting not checked |
| Date picker, date range picker, calendar | yes, tested with `id-ID` | no | no | yes, `id-ID` not checked |
| Table with sort and selection | yes | no | no | no |
| Locale provider | `I18nProvider`, no Indonesian labels | not checked | not checked | not checked |

### Bundle size

Measured on 21 December 2026 in a throwaway Vite 8.4.4 project with React 19.3.1, one production build per entry. The size is all JavaScript output, compressed with `gzip -9`. Each entry renders the parts named, unstyled.

| Entry | gzip | Added to React alone |
|---|---|---|
| React alone | 67 KB | none |
| Base UI 1.10.0: Dialog and Select | 111 KB | 44 KB |
| React Aria Components 1.23.0: Dialog and Select | 124 KB | 57 KB |
| React Aria Components 1.23.0: Dialog, Select, DatePicker with Calendar, Table, NumberField and `I18nProvider` | 197 KB | 130 KB |

- Assessment: React Aria costs about 13 KB more than Base UI for the same two parts. The full set, with the date, table and number parts Base UI lacks, adds 130 KB once for the whole app. With `autoCodeSplitting` in the router ([project-structure.md](project-structure.md)), screens that use no date picker do not wait for it. For a back office used by owners and managers this is acceptable. A shadcn build was not measured.

Assessment:

- For React Aria: it covers the inputs the back office needs most and the Figma library lacks today, so the dates, tables and rupiah fields do not need a second library. Its state attributes style cleanly from CSS Modules.
- Against React Aria: Toast is alpha. Its built-in labels have no Indonesian version. Dates are `@internationalized/date` objects, so they need conversion to and from the API wire format (T1, T4). It is the largest of the libraries measured. Assessment: its API is wordier than Radix or Base UI.
- Base UI would need a second library, or hand-built code, for the date picker and the table. Radix would also need one for the combobox and the number field.

## Option 3: write every component by hand

Assessment: rejected. Focus trapping, keyboard handling, ARIA roles and overlay placement are easy to get wrong by hand.

## Recommendation

Assessment. The owner approved the library in point 2 on 22 December 2026:

1. Keep layer 6 as it is: `--lumio-*` variables and CSS Modules. No Tailwind.
2. Build each Lumio component in `src/components/ui/` on React Aria Components, one folder per component with its `.module.css`, when the first screen needs it (see [project-structure.md](project-structure.md)).
3. Use shadcn's source, the React Aria variant included, as a reference for component anatomy and props. Copy no class strings.
4. Use `I18nProvider` with the Indonesian locale and `NumberField` `formatOptions` for rupiah, after O2 and T1 are answered. Pass Indonesian labels to every part that takes one.
5. Before the first form, run a short spike: one Dialog, one Select and one DatePicker styled from the Figma file, checked in a browser with the keyboard and a screen reader.

## Not covered

- shadcn's registry schema, whether its components work without Tailwind, and the bundle size of a shadcn build.
- Radix's maintenance status in 2026. Ark UI was not researched.
- Keyboard and screen reader testing of any option. Typing and parsing dates and rupiah in a browser.

## Sources

Checked on 21 December 2026:

- <https://ui.shadcn.com/docs/installation/vite>, <https://ui.shadcn.com/docs/theming>, <https://ui.shadcn.com/docs/components-json>, <https://ui.shadcn.com/docs/components>, <https://ui.shadcn.com/docs/components/base/dialog>, <https://ui.shadcn.com/docs/registry>
- <https://raw.githubusercontent.com/shadcn-ui/ui/main/apps/v4/registry/bases/base/ui/dialog.tsx>, <https://raw.githubusercontent.com/shadcn-ui/ui/main/apps/v4/registry/bases/radix/ui/dialog.tsx>, <https://raw.githubusercontent.com/shadcn-ui/ui/main/apps/v4/registry/bases/radix/lib/utils.ts>
- <https://react-spectrum.adobe.com/react-aria/styling.html>, <https://react-spectrum.adobe.com/react-aria/NumberField.html>, <https://react-spectrum.adobe.com/react-aria/Toast.html>
- <https://base-ui.com/react/handbook/styling>, <https://base-ui.com/react/components>, <https://base-ui.com/react/overview/quick-start>
- <https://radix-ui.com/primitives/docs/overview/introduction>, <https://radix-ui.com/primitives/docs/guides/styling>
- npm registry: <https://registry.npmjs.org/shadcn>, <https://registry.npmjs.org/tailwindcss>, <https://registry.npmjs.org/cn>, <https://registry.npmjs.org/react-aria-components>, <https://registry.npmjs.org/@internationalized/date>, <https://registry.npmjs.org/@base-ui/react/latest>, <https://registry.npmjs.org/radix-ui/latest>
- On 22 December 2026: <https://registry.npmjs.org/@ui-sdk/react>, <https://ui-sdk.dev/docs>, the npm tarballs of `@ui-sdk/react` 0.1.0-beta.26 and `react-aria` 3.54.0 (`usePress`, `usePreventScroll`, `getNonce`), and the policy test with Vite 8.4.4, React 19.3.1, `react-aria-components` 1.23.0 and Chrome 159.0.8154.113.
- The `react-aria-components` 1.23.0 tarball from npm: its README, folders, `package.json` and type files.
- shadcn registry files: `https://ui.shadcn.com/r/styles/<style>/<component>.json` for the styles `new-york-v4` and `base-nova`, and the components dialog, sonner, dropdown-menu, popover, select, combobox, checkbox, calendar, date-picker, data-table, table, tooltip and sidebar.
- Bundle sizes and the `id-ID` test: a throwaway project with bun 1.5.0, Vite 8.4.4, React 19.3.1, `react-aria-components` 1.23.0, `@base-ui/react` 1.10.0 and `@internationalized/date` 3.12.4.
