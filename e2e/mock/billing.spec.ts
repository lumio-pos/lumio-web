import type { Locator, Page } from "@playwright/test";
import type {
  Invoice,
  Session,
  Subscription,
} from "../../src/lib/api/generated/model/index.valibot.ts";
import {
  invoice,
  invoices,
  openInvoice,
  planPrice,
  subscriptions,
} from "../../src/testing/billing.ts";
import { now } from "../../src/testing/now.ts";
import { allPermissions, without } from "../../src/testing/permissions.ts";
import { session } from "../../src/testing/session.ts";
import { staff } from "../../src/testing/staff.ts";
import { fail, held, ok } from "./answers.ts";
import { expect, expectSignedIn, test } from "./test.ts";

const paid = invoice();

const sessionIn = ({ status }: Subscription, changes: Partial<Session> = {}) =>
  ok(
    session({
      permissions: allPermissions,
      subscriptionStatus: status,
      ...changes,
    }),
  );

/** Those of the status that the request asks for, as the API does. */
const listOf = (list: Invoice[]) => (url: URL) => {
  const status = url.searchParams.get("status");
  const result = list.filter(
    (each) => status === null || each.status === status,
  );
  return ok(result, { total: result.length });
};

test.beforeEach(async ({ page, api }) => {
  await page.clock.setFixedTime(now);
  api.answer("getSession", sessionIn(subscriptions.active));
  api.answer("getStaff", ok(staff()));
  api.answer("getSubscription", ok(subscriptions.active));
  api.answer("getBillingPlan", ok(planPrice));
  api.answer("listInvoices", listOf(invoices));
});

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const statusCard = (page: Page) =>
  page.getByRole("region", { name: /^Periode berjalan/ });
const invoiceCard = (page: Page) =>
  page.getByRole("region", { name: "Tagihan belum dibayar" });
const history = (page: Page) =>
  page.getByRole("region", { name: "Riwayat tagihan" });
const rowMenu = (page: Page, { number }: Invoice = paid) =>
  page.getByRole("button", { name: `Aksi untuk ${number}` });
const drawer = (page: Page, { number }: Invoice = paid) =>
  page.getByRole("dialog", { name: number });
const banner = (page: Page) =>
  page.getByRole("region", { name: "Status langganan" });

async function boxOf(part: Locator) {
  await expect(part).toBeVisible();
  return (await part.boundingBox())!;
}

for (const { width, places } of [
  { width: 1440, places: "invoice beside both" },
  { width: 1280, places: "invoice beside the state" },
  { width: 1024, places: "invoice on top" },
  { width: 768, places: "invoice on top" },
  { width: 320, places: "invoice on top" },
]) {
  test(`has the ${places} in a window ${width} wide`, async ({
    page,
    checkPage,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/billing");

    const state = await boxOf(statusCard(page));
    const toPay = await boxOf(invoiceCard(page));
    const list = await boxOf(history(page));
    if (places === "invoice on top") {
      expect(toPay.x).toBe(state.x);
      expect(state.y).toBeGreaterThan(toPay.y + toPay.height);
    } else {
      expect(toPay).toMatchObject({ y: state.y, width: 380 });
      expect(toPay.x).toBe(state.x + state.width + 24);
    }
    expect(list.x).toBe(state.x);
    expect(list.y).toBeGreaterThan(state.y + state.height);
    // The way to an invoice needs no scrolling sideways but on a phone.
    if (width > 320) {
      const button = await boxOf(rowMenu(page));
      expect(button.x + button.width).toBeLessThan(list.x + list.width);
    }
    await checkPage();
  });
}

test("the history keeps its place while the cards above it load", async ({
  page,
  api,
}) => {
  const answer = held(ok(subscriptions.active));
  api.answer("getSubscription", answer);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/billing");
  await expect(rowMenu(page)).toBeVisible();
  const before = await boxOf(history(page));

  answer.release();

  await expect(statusCard(page)).toBeVisible();
  expect(await boxOf(history(page))).toEqual(before);
});

test("the keyboard opens an invoice from its row and comes back to it", async ({
  page,
  checkPage,
}) => {
  await page.goto("/billing");
  await rowMenu(page).focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("menuitem", { name: "Lihat tagihan" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(drawer(page)).toBeVisible();
  await expect(page).toHaveURL(`/billing?invoiceId=${paid.id}`);
  await checkPage();

  await page.keyboard.press("Escape");
  await expect(drawer(page)).toHaveCount(0);
  await expect(page).toHaveURL("/billing");
  await expect(rowMenu(page)).toBeFocused();
});

test("the invoice to pay opens from its card, and Back closes it", async ({
  page,
}) => {
  await page.goto("/billing");
  const link = invoiceCard(page).getByRole("link", { name: "Lihat tagihan" });
  await link.click();
  await drawer(page, openInvoice)
    .getByRole("button", { name: "Selesai" })
    .click();
  await expect(drawer(page, openInvoice)).toHaveCount(0);
  await expect(link).toBeFocused();

  await link.click();
  await expect(drawer(page, openInvoice)).toBeVisible();
  await page.goBack();
  await expect(drawer(page, openInvoice)).toHaveCount(0);
  await expect(page).toHaveURL("/billing");
});

test.describe("in California", () => {
  // Every date of the samples begins at midnight in Indonesia.
  test.use({ timezoneId: "America/Los_Angeles" });

  test("the dates are those of Jakarta", async ({ page }) => {
    await page.goto(`/billing?invoiceId=${openInvoice.id}`);

    const open = drawer(page, openInvoice);
    await expect(open).toContainText("Bayar sebelum 31 Des 2026");
    await expect(open).toContainText("1–31 Jan 2027 · bulanan");
    await expect(open).toContainText("17 Des 2026");
    await expect(open).toContainText("Outlet baru, 20–31 Des 2026");
    await open.getByRole("button", { name: "Selesai" }).click();

    await expect(statusCard(page)).toContainText("sampai 31 Des 2026");
    await expect(history(page)).toContainText("1–30 Nov 2026");
    await rowMenu(page).click();
    await page.getByRole("menuitem", { name: "Lihat tagihan" }).click();
    await expect(drawer(page)).toContainText("Dibayar 28 Nov 2026");
  });
});

const states = [
  {
    name: "a trial with its first invoice",
    subscription: subscriptions.trial,
    time: "2027-01-06T02:00:00.000Z",
    list: [openInvoice],
    text: /^Masa coba selesai 19 Jan 2027\. /,
    link: "Lihat tagihan",
  },
  {
    name: "the days of grace",
    subscription: subscriptions.grace,
    time: "2027-01-03T02:00:00.000Z",
    list: invoices,
    text: /^Masa tenggang sampai 7 Jan 2027\. /,
    link: "Bayar tagihan",
  },
  {
    name: "blocked sales",
    subscription: subscriptions.readOnly,
    time: "2027-01-10T02:00:00.000Z",
    list: invoices,
    text: /^Jualan diblokir sejak 8 Jan 2027\. /,
    link: "Bayar tagihan",
  },
];
for (const { name, subscription, time, list, text, link } of states) {
  for (const width of [1440, 320]) {
    test(`a banner on the home page tells of ${name}, ${width} wide`, async ({
      page,
      api,
      checkPage,
    }) => {
      await page.clock.setFixedTime(time);
      api.answer("getSession", sessionIn(subscription));
      api.answer("getSubscription", ok(subscription));
      api.answer("listInvoices", listOf(list));
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await expectSignedIn(page, "Rina Wijaya");

      await expect(banner(page).getByText(text)).toBeVisible();
      await checkPage();
      await banner(page).getByRole("link", { name: link }).click();

      await expect(title(page)).toHaveText("Langganan");
      await expect(title(page)).toBeFocused();
      await expect(banner(page)).toHaveCount(0);
      await expect(page.getByRole("radiogroup")).toBeVisible();
      await checkPage();
    });
  }
}

test("a role that may not see bills learns whom to ask, also on their page", async ({
  page,
  api,
  checkPage,
}) => {
  api.answer(
    "getSession",
    sessionIn(subscriptions.readOnly, {
      permissions: without("billing.view", "billing.manage"),
    }),
  );
  await page.goto("/billing");

  await expect(title(page)).toHaveText("Langganan");
  await expect(banner(page)).toHaveText(
    "Jualan diblokir sejak 8 Jan 2027. Minta pemilik usaha membayar langganan.",
  );
  await expect(banner(page).getByRole("link")).toHaveCount(0);
  await checkPage();
  expect(api.requests("listInvoices")).toEqual([]);
});

test("a failed sign-out stands 8 above the state of the subscription", async ({
  page,
  api,
}) => {
  api.answer("getSession", sessionIn(subscriptions.grace));
  api.answer("deleteSession", fail(400, "E-100008"));
  await page.goto("/");
  await expect(banner(page)).toBeVisible();

  await page.getByRole("button", { name: "Keluar" }).click();

  const failure = await boxOf(page.getByRole("alert"));
  const state = await boxOf(banner(page));
  expect(state.y - failure.y - failure.height).toBeCloseTo(8);
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

  // The longest that the API takes for each, without a place to break.
  const longest: Invoice = {
    ...openInvoice,
    number: "LUM".repeat(11).slice(0, 32),
    buyerName: "KopiSenjaNusantara".repeat(6).slice(0, 100),
    transfer: {
      bankName: "BankPembangunan".repeat(7).slice(0, 100),
      accountNumber: "0123456789".repeat(4),
      accountHolder: "PTLumioKasirIndonesia".repeat(5).slice(0, 100),
      reference: "LUM".repeat(11).slice(0, 32),
    },
    lines: Array.from({ length: 50 }, () => openInvoice.lines[1]),
  };

  test("the longest invoice fits, and its number can be copied", async ({
    page,
    api,
    checkPage,
  }) => {
    api.answer("listInvoices", listOf([longest]));
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: (text: string) => {
            document.documentElement.dataset.copied = text;
            return Promise.resolve();
          },
        },
      });
    });
    await page.goto("/billing");
    await expect(invoiceCard(page)).toBeVisible();
    await checkPage();

    await page.getByRole("button", { name: "Salin no. rekening" }).tap();
    await expect(page.getByText("No. rekening disalin")).toBeInViewport({
      ratio: 1,
    });
    await expect(page.locator("html")).toHaveAttribute(
      "data-copied",
      "0123456789".repeat(4),
    );

    await rowMenu(page, longest).tap();
    await page.getByRole("menuitem", { name: "Lihat tagihan" }).tap();
    const open = drawer(page, longest);
    await expect(open).toBeVisible();
    await checkPage();
    expect(
      await open.evaluate(
        ({ scrollWidth, clientWidth }) => scrollWidth - clientWidth,
      ),
      "pixels to scroll sideways in the drawer",
    ).toBe(0);
    await open.getByRole("button", { name: "Selesai" }).tap();
    await expect(open).toHaveCount(0);
  });
});
