# Open questions

Points that are not decided yet and that affect the web back office. They were checked on 11 December 2026, and against the `lumio-api` repository on 22 December 2026. How an open question is handled is set in [CONTRIBUTING.md, section Docs](../CONTRIBUTING.md#docs).

Questions that concern only the API or the Android apps are kept in their own repositories.

The letter in a question ID says who decides: O the owner, D the web developer, T the team. The team means the owner and the web developer together. Every change to the API goes through the owner.

O13 to O20, T14 and T15 came up while the pages were built and were written down on 24 December 2026. Today the app works as the first option of each says. Questions about what a page has to do are in section 13 of its product requirements in YouTrack (LUM-A-37 to LUM-A-42), and what the pages miss in the API is in the YouTrack issues LUM-165 and LUM-246.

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

### O13. Does the back office get a page where somebody sells?

- **Options:**
  - No. Sales come from the cashier apps only.
  - Yes, after release 1.
  - Yes, in release 1.
- **Recommendation:** Assessment: not in release 1. The screen file draws a till for the browser on its page Sales. The Fixed list in [CLAUDE.md](../CLAUDE.md) names what the back office manages, and selling is not in it. It also makes the desktop cashier an app of its own that comes after release 1. In the API only an enrolled till opens a shift and records a sale, so the page would need new routes first.
- **Waits on it:** The page "Penjualan" and its item in the sidebar. The sales that were made are in "Laporan", tab "Transaksi".
- **Read more:** `openapi.json`, `pushOperations`, which only a till can call

### O14. Which permissions come together with "Melihat outlet"?

- **Options:**
  - Only "Mengelola outlet", as the screen file draws it.
  - Also every permission whose page needs the outlets.
- **Recommendation:** Assessment: the second. The pages Beranda, Laporan, Stok and Perangkat and the part Struk of Pengaturan ask for the outlets, and so does adding somebody in Staf. A role with "Melihat stok" but without "Melihat outlet" does not see the page Stok, and the form of the role does not say so.
- **Waits on it:** The pairs in `src/features/roles/permission-pairs.ts` and the notes below the permissions, which name them.
- **Read more:** The part about the sidebar in [stack.md](stack.md), layer 4

### O15. Does "Penjualan bersih" include PBJT?

- **Options:**
  - Yes: what the customers owed minus the refunds. The contract defines net sales this way (`getSalesSummaryReport`).
  - No: PBJT is taken off both. The contract has the figures for it, `salesExcludingTaxAmount` and `refundTaxAmount`.
- **Recommendation:** Assessment: the second, in the web app, the owner app and the contract at the same time. The shop passes the tax on and does not earn it. An outlet can have a rate of its own, so two outlets with the same sales differ by the tax alone.
- **Waits on it:** The figures "Penjualan bersih hari ini" and "Rata-rata per transaksi", the chart and the table of Beranda. The figures and the table of "Laporan", tab "Penjualan".
- **Read more:** `openapi.json`, `SalesTotals`

### O16. Which cash differences stand in "Perlu dicek"?

- **Options:**
  - Every difference other than 0, from the shifts of today and yesterday.
  - Only those from a certain amount on, which is fixed or which the tenant sets.
- **Recommendation:** Assessment: every difference. A limit hides a small amount that is missing every day. If owners say that the list is too long, a limit can follow.
- **Waits on it:** The card "Perlu dicek" of Beranda.
- **Read more:** `src/features/home/attention.ts`

### O17. When is a new business done with its first steps?

- **Options:**
  - With all five steps, or with the first sale. The steps are an outlet, a product, a person with a PIN, a way to pay besides cash, and a till.
  - The same without the way to pay as a must, because cash always works.
  - One of the two, with a message when the last step is done.
- **Recommendation:** Assessment: the first. A shop that takes only cash never does the fourth step, but nobody is stuck, because the first sale takes the list away. As the app works now, the list goes away without a message after the last step, and Beranda shows the sales figures, all at zero until the first sale. A message at that point is worth having once it is drawn.
- **Waits on it:** The list "Siapkan tokomu" on Beranda. A new owner makes the first outlet on a page of its own and gets to the list after it, because the screen file draws both.
- **Read more:** `src/features/home/first-steps.ts`

### O18. Do reports tell legal entities apart?

- **Options:**
  - No. A report is about one outlet or all of them.
  - Yes, with a filter in Laporan.
  - Yes, with a filter and a sum for each legal entity.
- **Recommendation:** Assessment: not in release 1. Two texts of the screen file promise it, but no report of the API knows legal entities. The app leaves these words out until the reports can do it.
- **Waits on it:** A filter in Laporan and two texts about legal entities in Outlet.
- **Read more:** `openapi.json`, `getSalesSummaryReport`, which can be narrowed to an outlet but not to a legal entity

### O19. Can somebody deactivate their own profile?

- **Options:**
  - No. Somebody else with the right has to do it.
  - Yes. The API refuses it only to the last active owner.
- **Recommendation:** Assessment: no. It signs the person out at once, and they cannot undo it.
- **Waits on it:** "Nonaktifkan staf" in the own profile in Staf.
- **Read more:** `openapi.json`, `deactivateStaff`

### O20. At which times can the business day of an outlet change?

- **Options:**
  - At a full hour from 00.00 to 06.00.
  - At every minute the API takes.
- **Recommendation:** Assessment: the first, until a shop asks for another time. A time that was set in another way stays and is offered too.
- **Waits on it:** The field "Pergantian hari bisnis" in the form of an outlet.
- **Read more:** `openapi.json`, `businessDayCutoff`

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

### T13. Which colours does a chart with several series use?

- **Options:**
  - The palette of the design system grows for charts.
  - No chart with several series: one colour in each chart, and tables for the rest.
- **Recommendation:** Assessment: the second option for release 1, because no screen of the back office draws such a chart: the home page has seven bars in one colour, and the reports are tables. When a screen needs one, the owner decides whether the palette grows. It is locked to orange, warm grey and three status colours. New colours could also give the bars of the home page the contrast of 3 to 1 that WCAG 2.2 asks of a graphic.
- **Waits on it:** A chart with several series (layer 13).
- **Read more:** [stack.md](stack.md), layer 13 for the charts and layer 5 for where the other parts come from that the design system lacks. [Lumio Design System](https://www.figma.com/design/1uZvrveIPF9qCKn9s6m3pY/Lumio-Design-System)

### T14. What does a till keep when it is reset?

- **Options:**
  - Its id, so that "Hubungkan ulang" gives it back its name and, in the same outlet, its letter.
  - Nothing, so that it always comes back as a new till.
- **Recommendation:** Assessment: ask the Android developer, who knows what the app can keep. The API takes the code for an enrolled till only from a till that still has its old id, and answers any other one as if the code were wrong. The screen file offers "Hubungkan ulang" for a tablet that was reset or replaced. The app offers it for the same tablet and sends a replacement to "Hubungkan perangkat". If a reset till keeps nothing, it belongs there too.
- **Waits on it:** The text of "Hubungkan ulang" in Perangkat.
- **Read more:** `openapi.json`, `enrolDevice`

### T15. What is the address of a USB printer?

- **Options:**
  - The ids of its maker and its model as hexadecimal numbers, such as `04B8:0202`.
  - Another text that the till writes.
- **Recommendation:** Assessment: the first, because these ids stay the same at another socket. Ask the Android developer. The API takes any text of up to 100 characters. The form shows `04B8:0202` as an example and refuses only an empty field, so a wrong address shows only when nothing is printed.
- **Waits on it:** The example of "ID USB" in the form of a printer in Perangkat, and a check of its shape, which the form does not have yet.
- **Read more:** `openapi.json`, `DevicePrinterCreate`
