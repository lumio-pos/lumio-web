import type { SupportAccessRequest } from "../../src/lib/api/generated/model/index.valibot.ts";
import { kemang } from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import { session } from "../../src/testing/session.ts";
import {
  endedByShop,
  listRequests,
  listSupportEvents,
  otherRunning,
  pastRequests,
  running,
  supportEvent,
  supportEvents,
  supportNow,
  waiting,
} from "../../src/testing/support-access.ts";
import { ok } from "./answers.ts";
import { expect, test } from "./test.ts";

const address = "/settings/support-access";
const waitingTitle = "Intan Permata dari tim Lumio minta izin";
const runningTitle = "Intan Permata sedang punya akses";

let requests: SupportAccessRequest[];

test.beforeEach(async ({ page, api }) => {
  requests = [waiting, otherRunning, ...pastRequests];
  // The clock runs on, and half a minute later the time left is the same.
  await page.clock.install({ time: new Date(Date.parse(supportNow) - 30_000) });
  api.answer("getSession", ok(session({ permissions: allPermissions })));
  api.answer("listOutlets", ok([kemang], { total: 1 }));
  api.answer("listSupportAccessRequests", (url) => {
    const { result, meta } = listRequests(requests, url);
    return ok(result, meta);
  });
  api.answer("listSupportAccessEvents", (url) => {
    const { result, meta } = listSupportEvents(supportEvents, url);
    return ok(result, meta);
  });
});

test("the page stands as drawn, and on a phone the table scrolls and not the page", async ({
  page,
  checkPage,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(address);
  await expect(page.getByRole("region", { name: waitingTitle })).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(1 + pastRequests.length);
  const widthOf = async (name: string) =>
    (await page.getByRole("columnheader", { name }).boundingBox())!.width;
  expect(await widthOf("Kapan")).toBe(200);
  expect(await widthOf("Siapa")).toBe(176);
  expect(await widthOf("Status")).toBe(120);
  await checkPage();

  await page.setViewportSize({ width: 320, height: 800 });
  await checkPage();
});

test("a request is allowed from the banner, read and ended", async ({
  page,
  api,
  checkPage,
}) => {
  requests = [waiting];
  await page.goto("/account");
  const banner = page.getByRole("region", { name: "Permintaan tim Lumio" });
  await expect(banner).toBeVisible();
  await checkPage();
  await banner.getByRole("link", { name: "Lihat permintaan" }).click();
  await expect(page).toHaveURL(address);
  await expect(page.getByRole("region", { name: waitingTitle })).toBeVisible();
  await expect(banner).toBeHidden();

  api.answer("allowSupportAccess", () => {
    requests = [running];
    return ok(running);
  });
  await page.getByRole("button", { name: "Izinkan 24 jam" }).click();
  const card = page.getByRole("region", { name: runningTitle });
  await expect(card).toContainText("Sisa 21 jam 14 menit");
  await page.clock.runFor(60_000);
  await expect(card).toContainText("Sisa 21 jam 13 menit");

  await card.getByRole("link", { name: "Lihat yang dibuka" }).click();
  const drawer = page.getByRole("dialog", { name: "Akses 24 Des 2026" });
  await expect(drawer.getByText("Penjualan SDR-A-000418")).toBeVisible();
  await checkPage();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();

  api.answer("endSupportAccess", () => {
    requests = [endedByShop];
    return ok(endedByShop);
  });
  await card.getByRole("button", { name: "Akhiri akses" }).click();
  await expect(page.getByRole("row", { name: /Diakhiri/ })).toBeVisible();
  await expect(card).toBeHidden();
  await expect(
    page.getByRole("heading", { level: 2, name: "Akses tim Lumio" }),
  ).toBeFocused();
});

test("the drawer and the banner fit on a phone", async ({
  page,
  checkPage,
}) => {
  requests = [waiting, { ...endedByShop, id: pastRequests[0].id }];
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/account");
  await expect(
    page.getByText("Tim Lumio minta izin melihat penjualanmu"),
  ).toBeVisible();
  await checkPage();

  await page.goto(`${address}?requestId=${pastRequests[0].id}`);
  const drawer = page.getByRole("dialog");
  await expect(
    drawer.getByText("Tim Lumio belum membuka apa pun."),
  ).toBeVisible();
  await expect.poll(async () => (await drawer.boundingBox())!.width).toBe(320);
  await checkPage();
});

test("repeated reads open on a phone with the keyboard", async ({
  page,
  api,
  checkPage,
}) => {
  requests = [endedByShop];
  const events = Array.from({ length: 60 }, (_, index) =>
    supportEvent(index, "list_sales", {
      // As long as they get: another day than the access, and two years.
      at: "2026-12-25T01:00:00.000Z",
      details: {
        outletName: null,
        businessDateFrom: "2025-12-26",
        businessDateTo: "2026-12-24",
      },
    }),
  );
  api.answer("listSupportAccessEvents", (url) => {
    const { result, meta } = listSupportEvents(events, url);
    return ok(result, meta);
  });
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(`${address}?requestId=${endedByShop.id}`);
  const drawer = page.getByRole("dialog");
  const fold = drawer.getByRole("button", { name: /50\+ kali$/ });
  await fold.focus();
  await page.keyboard.press("Enter");
  await expect(fold).toHaveAttribute("aria-expanded", "true");
  await expect(drawer.getByText(/^Daftar penjualan/)).toHaveCount(51);
  await checkPage();
  // The drawer itself hides what is too wide for it.
  const right = Math.max(
    ...(await drawer
      .locator("dl *")
      .evaluateAll((parts) =>
        parts.map((part) => part.getBoundingClientRect().right),
      )),
  );
  expect(right).toBeLessThanOrEqual(320);

  await drawer.getByRole("button", { name: "Muat lebih banyak" }).click();
  await expect(
    drawer.getByRole("button", { name: /, 60 kali$/, expanded: true }),
  ).toBeVisible();
});

test("the empty page fits", async ({ page, checkPage }) => {
  requests = [];
  await page.goto(address);
  await expect(
    page.getByRole("heading", { name: "Belum pernah ada permintaan" }),
  ).toBeVisible();
  await checkPage();
});
