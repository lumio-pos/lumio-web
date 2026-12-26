import { budisShift, shiftReport } from "../../src/testing/day-close.ts";
import { now } from "../../src/testing/now.ts";
import { bintaro, denpasar, kemang } from "../../src/testing/outlets.ts";
import { allPermissions } from "../../src/testing/permissions.ts";
import { session } from "../../src/testing/session.ts";
import { shiftsFor } from "../../src/testing/shift-list.ts";
import { ok } from "./answers.ts";
import { cutTexts, expect, test } from "./test.ts";

const outlets = [bintaro, denpasar, kemang];

test.beforeEach(async ({ page, api }) => {
  await page.clock.setFixedTime(now);
  api.answer(
    "getSession",
    ok(
      session({
        permissions: allPermissions,
        outletIds: outlets.map(({ id }) => id),
      }),
    ),
  );
  api.answer("listOutlets", ok(outlets, { total: outlets.length }));
  api.answer("listShifts", (url) => {
    const { result, meta } = shiftsFor(url);
    return ok(result, meta);
  });
  api.answer("getShiftReport", ok(shiftReport()));
});

test("the back button leads from a shift to the list with its filter", async ({
  page,
}) => {
  await page.goto("/reports/shifts?from=2026-12-01&to=2026-12-20");
  await expect(page.getByRole("rowheader")).toHaveCount(5);
  await page.getByRole("button", { name: /Selisih kas$/ }).click();
  await page.getByRole("option", { name: "Ada selisih" }).click();
  await expect(page.getByRole("rowheader")).toHaveCount(2);
  const address = page.url();
  expect(address).toContain("difference=some");

  // The whole row opens the shift.
  await page.getByRole("cell", { name: /^−Rp\s20\.000$/ }).click();

  await expect(page).toHaveURL(`/reports/shifts/${budisShift.id}`);
  await expect(
    page.getByRole("heading", { name: "Shift Budi Santoso" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Sab, 19 Des 2026" }),
  ).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(address);
  await expect(page.getByRole("rowheader")).toHaveCount(2);
});

for (const { width, height } of [
  { width: 1440, height: 1000 },
  { width: 1280, height: 720 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 320, height: 640 },
]) {
  test(`everything can be reached in a window ${width} wide`, async ({
    page,
    checkPage,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/reports/shifts");
    await expect(page.getByRole("rowheader")).toHaveCount(5);
    await checkPage();
    expect(await cutTexts(page)).toEqual([]);
    const tabs = page.getByRole("navigation", { name: "Bagian laporan" });
    for (const part of [
      ...(await tabs.getByRole("link").all()),
      page.getByRole("cell", { name: /^−Rp\s20\.000$/ }),
      page.getByRole("cell", { name: "Ditutup" }).last(),
    ]) {
      await part.scrollIntoViewIfNeeded();
      await expect(part).toBeInViewport({ ratio: 1 });
    }
  });
}
