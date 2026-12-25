import { screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type {
  Discount,
  DiscountUpdate,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { happyHour, openingDiscount } from "../../testing/discounts.ts";
import { hold } from "../../testing/hold.ts";
import { openDiscounts } from "../../testing/open-discounts.ts";

const DISCOUNT = "/api/discounts/:discountId";

const button = (name: string) => screen.getByRole("button", { name });
const title = () => screen.getByRole("heading", { level: 1 });
const row = (name: string) =>
  screen.getByRole("row", { name: new RegExp(`^${name}`) });
const question = () =>
  screen.queryByRole("alertdialog", { name: "Nonaktifkan Happy hour?" });

/**
 * Opens the list, and stores a change the way the API does. The first answers
 * can get lost.
 */
async function openList({
  url,
  lostAnswers = 0,
}: { url?: string; lostAnswers?: number } = {}) {
  const discounts = [happyHour, openingDiscount];
  const page = openDiscounts({ url, discounts });
  const sent: (DiscountUpdate & { id: string })[] = [];
  apiServer.use(
    http.patch<{ discountId: string }, DiscountUpdate>(
      DISCOUNT,
      async ({ params, request }) => {
        const changes = await request.json();
        sent.push({ id: params.discountId, ...changes });
        const index = discounts.findIndex(({ id }) => id === params.discountId);
        discounts[index] = { ...discounts[index], ...changes } as Discount;
        return sent.length <= lostAnswers
          ? HttpResponse.error()
          : ok(discounts[index]);
      },
    ),
  );
  await screen.findByRole("rowheader", { name: openingDiscount.name });
  return { ...page, sent };
}

async function press(
  { user }: { user: ReturnType<typeof openDiscounts>["user"] },
  name: string,
  action: string,
) {
  await user.click(button(`Aksi untuk ${name}`));
  await user.click(screen.getByRole("menuitem", { name: action }));
}

test("asks before it turns a discount off", async () => {
  const page = await openList();
  const { user, sent } = page;
  await press(page, happyHour.name, "Nonaktifkan");
  expect(question()).toHaveAccessibleDescription(
    "Diskon ini tidak berlaku lagi di kasir setelah tablet sinkron. Penjualan yang sudah memakainya tetap tercatat. Kamu bisa mengaktifkannya lagi nanti.",
  );

  await user.click(button("Batal"));
  await waitFor(() => expect(button("Aksi untuk Happy hour")).toHaveFocus());
  expect(sent).toEqual([]);

  await press(page, happyHour.name, "Nonaktifkan");
  await user.click(button("Nonaktifkan"));

  expect(await screen.findByText("Happy hour dinonaktifkan")).toBeVisible();
  expect(sent).toEqual([{ id: happyHour.id, isActive: false }]);
  await waitFor(() => expect(row("Happy hour")).toHaveTextContent("Nonaktif"));
  await waitFor(() => expect(title()).toHaveFocus());
});

test("from the form it asks above it, and closes both", async () => {
  const page = await openList();
  const { user, sent } = page;
  await press(page, happyHour.name, "Ubah diskon");
  await user.click(button("Nonaktifkan"));
  expect(question()).toBeInTheDocument();

  await user.keyboard("{Escape}");
  expect(question()).not.toBeInTheDocument();
  expect(screen.getByRole("dialog", { name: "Happy hour" })).toBeVisible();
  await waitFor(() => expect(button("Nonaktifkan")).toHaveFocus());

  await user.click(button("Nonaktifkan"));
  await user.click(button("Nonaktifkan"));

  await waitFor(() => expect(row("Happy hour")).toHaveTextContent("Nonaktif"));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(sent).toEqual([{ id: happyHour.id, isActive: false }]);
  await waitFor(() => expect(title()).toHaveFocus());
});

test("the question says why a discount was not turned off, and can be answered again", async () => {
  const page = await openList();
  const { user } = page;
  apiServer.use(
    http.patch(DISCOUNT, () => fail(403, "E-180002"), { once: true }),
  );
  await press(page, happyHour.name, "Nonaktifkan");
  await user.click(button("Nonaktifkan"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Diskon belum dinonaktifkanDiskon berlaku di semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
  );
  expect(question()).toBeInTheDocument();

  await user.click(button("Nonaktifkan"));
  expect(await screen.findByText("Happy hour dinonaktifkan")).toBeVisible();
});

test("turns a discount on again without a question", async () => {
  const page = await openList();

  await press(page, openingDiscount.name, "Aktifkan lagi");

  expect(
    await screen.findByText("Promo pembukaan Kemang aktif lagi"),
  ).toBeVisible();
  expect(page.sent).toEqual([{ id: openingDiscount.id, isActive: true }]);
  await waitFor(() =>
    expect(row(openingDiscount.name)).toHaveTextContent(/Aktif/),
  );
  // The row is still there, and so is the place of the person in the list.
  expect(button("Aksi untuk Promo pembukaan Kemang")).toHaveFocus();
});

test("a row that the filter hides after it was turned on leaves the focus on the title", async () => {
  const answer = hold();
  const page = await openList({ url: "/discounts?status=inactive" });
  apiServer.use(
    http.patch(DISCOUNT, () => answer.released.then(() => undefined)),
  );
  await press(page, openingDiscount.name, "Aktifkan lagi");
  await waitFor(() =>
    expect(button("Aksi untuk Promo pembukaan Kemang")).toHaveFocus(),
  );

  answer.release();

  expect(
    await screen.findByRole("heading", { name: "Diskon tidak ditemukan" }),
  ).toBeInTheDocument();
  expect(title()).toHaveFocus();
});

test("from the form it turns on and closes the form", async () => {
  const page = await openList();
  await press(page, openingDiscount.name, "Ubah diskon");

  await page.user.click(button("Aktifkan lagi"));

  expect(
    await screen.findByText("Promo pembukaan Kemang aktif lagi"),
  ).toBeVisible();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(page.sent).toEqual([{ id: openingDiscount.id, isActive: true }]);
  await waitFor(() => expect(title()).toHaveFocus());
});

test("says above the list which discount was not turned on, until the next try", async () => {
  const page = await openList();
  apiServer.use(
    http.patch(DISCOUNT, () => fail(403, "E-180002"), { once: true }),
  );

  await press(page, openingDiscount.name, "Aktifkan lagi");

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Promo pembukaan Kemang belum aktif lagiDiskon berlaku di semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
  );
  expect(row(openingDiscount.name)).toHaveTextContent("Nonaktif");

  await press(page, openingDiscount.name, "Aktifkan lagi");
  expect(
    await screen.findByText("Promo pembukaan Kemang aktif lagi"),
  ).toBeVisible();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("the failure goes when the list shows that the discount is on after all", async () => {
  const page = await openList({ lostAnswers: 1 });
  const list = hold();
  apiServer.use(
    http.get("/api/discounts", () => list.released.then(() => undefined)),
  );
  await press(page, openingDiscount.name, "Aktifkan lagi");
  expect(await screen.findByRole("alert")).toBeInTheDocument();

  list.release();

  await waitFor(() =>
    expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
  );
  expect(row(openingDiscount.name)).not.toHaveTextContent("Nonaktif");

  // Turned off on purpose, it is no failure either.
  await press(page, openingDiscount.name, "Nonaktifkan");
  await page.user.click(button("Nonaktifkan"));
  await waitFor(() =>
    expect(row(openingDiscount.name)).toHaveTextContent("Nonaktif"),
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
