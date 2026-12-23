# Open questions

Points that are not decided yet and that affect the web back office. They were checked on 11 December 2026, and against the `lumio-api` repository on 22 December 2026. How an open question is handled is set in [CONTRIBUTING.md, section Docs](../CONTRIBUTING.md#docs).

Questions that concern only the API or the Android apps are kept in their own repositories.

The letter in a question ID says who decides: O the owner, D the web developer, T the team. The team means the owner and the web developer together. Every change to the API goes through the owner.

## The owner decides

### O1. Which browsers must the back office support?

- **Options:**
  - The Vite 8 default target (Chrome and Edge 111, Firefox 114, Safari 16.4).
  - A newer floor, raised when a Lumio component needs newer CSS or a newer browser API.
  - An explicit list of browsers and versions tested end to end.
- **Recommendation:** Assessment: the Vite 8 default target as the floor, raised only when a component needs it, with Chromium, Firefox and WebKit tested end to end. Confirm once the share of Indonesian users on older browser versions is known. StatCounter gives Chrome 78.1 percent in Indonesia in November 2026, all platforms, but not versions.
- **Waits on it:** Vite `build.target`. The end-to-end browser list. The phone layout checks.
- **Read more:** [stack.md](stack.md), [research/quality-hosting-and-delivery.md](research/quality-hosting-and-delivery.md)

### O7. Does the back office follow the light or dark setting of the system?

- **Options:**
  - Light only.
  - Follow the system setting.
  - Follow the system setting by default, with a switch for light, dark or system that the browser remembers.
- **Recommendation:** Assessment: light only for now. The Lumio Design System shows light values only, and dark mode needs a second set of colours in Figma first. The same question is open for the Android apps, where the recommendation is light only, and for the desktop cashier, where it is light first. The owner decides them together.
- **Waits on it:** The colour tokens (layer 6) and the chart colour checks.
- **Read more:** [stack.md](stack.md)

### O10. Is there no cash rounding in release 1?

- **Options:**
  - No cash rounding.
  - A rounding mode and step that the tenant sets.
- **Recommendation:** Assessment: confirm no cash rounding. The owner chose no default cash rounding on 10 December 2026 and marked it as not yet confirmed. `lumio-api` builds on no rounding as a proposal (Q21 in its `docs/contract/questions.md`), so its contract has no rounding field.
- **Waits on it:** A rounding setting on the tax settings screen and a rounding line in the reports, only if the answer is yes.
- **Read more:** [stack.md](stack.md#what-the-web-app-needs-from-the-api)

## The team decides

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
  - `style-src 'self'`.
  - `style-src 'self'` plus the hash of each `<style>` element React Aria Components adds.
  - `style-src 'self' 'unsafe-inline'`.
  - A nonce, with a server step that rewrites the HTML per response.
- **Recommendation:** Assessment: `style-src 'self'` plus the hashes, with a strict `script-src 'self'`, rolled out in Report-Only mode first, with `'unsafe-inline'` as the fallback. React Aria Components adds a `<style>` element as soon as a button renders. In Chrome, `style-src 'self'` alone blocks it and its hash lets it through ([research/component-base.md](research/component-base.md)). A hash changes when a React Aria release changes the style text, so an end-to-end test that fails on a policy violation should cover it.
- **Waits on it:** The Caddy header block and the Report-Only rollout.
- **Read more:** [research/quality-hosting-and-delivery.md](research/quality-hosting-and-delivery.md)

### T13. Where do the table, chart, select, checkbox and date input come from?

- **Options:**
  - The designer adds each one to the Figma library before the first screen that uses it, and the web developer builds it from there.
  - The web developer builds it from the screen file, and the designer adds it to the library afterwards.
  - Also open: whether the Lumio table is built on the React Aria Components `Table` or on TanStack Table. The web developer decides.
- **Recommendation:** Assessment: the first option, which follows the rule of the design system: "Kalau ada yang kurang, usulkan. Jangan membuat warna, gaya teks, atau komponen baru di file layar." Charts with several series also need colours the locked palette does not have, so the owner decides whether the palette grows for charts. Try the React Aria `Table` first, because it is already in the stack and brings keyboard access, sorting and selection. On 19 December 2026 the library had no table, chart, select, checkbox, date input, side navigation or money input. On 23 December 2026 it has a Sidebar, table cells, Badge, EmptyState, Tooltip and MenuItem. The shell of the back office and the home page do not wait for the answer: the web developer builds them from the screen file, the second option.
- **Waits on it:** The list screens (layer 12), reports and charts (layer 13), and forms with a select, checkbox, date or money field (layer 11).
- **Read more:** [stack.md](stack.md), [Lumio Design System](https://www.figma.com/design/1uZvrveIPF9qCKn9s6m3pY/Lumio-Design-System)
