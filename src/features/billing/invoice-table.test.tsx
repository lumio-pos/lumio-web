import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { invoice, subscriptions } from "../../testing/billing.ts";
import { hold } from "../../testing/hold.ts";
import { openBilling } from "../../testing/open-billing.ts";
import { textOf } from "../../testing/open-home.tsx";

const INVOICES = "/api/invoices";

function findHistory() {
  return screen.findByRole("table", { name: "Riwayat tagihan" });
}

/** The texts of each row under the header, without the button at its end. */
async function findRows(): Promise<string[][]> {
  const [, ...rows] = within(await findHistory()).getAllByRole("row");
  return rows.map((row) => [...row.children].slice(0, 4).map(textOf));
}

test("lists the invoices as the API sorts them", async () => {
  const { asked } = openBilling();

  await screen.findByRole("rowheader", { name: /LUM-2026-00142/ });
  expect(await findRows()).toEqual([
    [
      "LUM-2026-00142Terbit 17 Des 2026",
      "1–31 Jan 2027",
      "Rp 873.032",
      "Belum dibayar",
    ],
    [
      "LUM-2026-00118Terbit 17 Nov 2026",
      "1–31 Des 2026",
      "Rp 796.000",
      "Lunas",
    ],
    [
      "LUM-2026-00087Terbit 17 Okt 2026",
      "1–30 Nov 2026",
      "Rp 597.000",
      "Lunas",
    ],
  ]);
  expect(asked).toContain("/api/invoices?pageSize=200&sort=-issuedAt");
});

test.each([
  {
    period: "from the middle of a month over New Year",
    periodStart: "2026-12-20T09:00:00.000Z",
    periodEnd: "2027-01-20T09:00:00.000Z",
    text: /^20 Des 2026\s*–\s*20 Jan 2027$/,
  },
  {
    period: "of a year",
    periodStart: "2026-12-31T17:00:00.000Z",
    periodEnd: "2027-12-31T17:00:00.000Z",
    text: /^1 Jan\s*–\s*31 Des 2027$/,
  },
])("writes a period $period", async ({ periodStart, periodEnd, text }) => {
  openBilling({ invoices: [invoice({ periodStart, periodEnd })] });

  expect(await screen.findByText(text)).toBeInTheDocument();
});

test("says that there is no invoice yet", async () => {
  openBilling({ subscription: subscriptions.trial, invoices: [] });

  expect(await screen.findByText("Belum ada tagihan.")).toBeInTheDocument();
  expect(await findRows()).toEqual([["Belum ada tagihan."]]);
});

test("holds the place of the rows while they load", async () => {
  const { released, release } = hold();
  openBilling();
  apiServer.use(
    http.get(INVOICES, async () => {
      await released;
      return ok([invoice()], { total: 1 });
    }),
  );

  expect(await findHistory()).toHaveAttribute("aria-busy", "true");
  expect(screen.queryByText("Belum ada tagihan.")).not.toBeInTheDocument();

  release();

  await screen.findByRole("rowheader", { name: /LUM-2026-00118/ });
  expect(await findHistory()).toHaveAttribute("aria-busy", "false");
});

test("says that the invoices cannot be read and leaves the retry to the card", async () => {
  openBilling();
  apiServer.use(http.get(INVOICES, () => fail(400, "E-100008")));

  await waitFor(async () =>
    expect(await findRows()).toEqual([["Tagihan belum bisa dibuka"]]),
  );
  expect(await findHistory()).toHaveAttribute("aria-busy", "false");
  expect(screen.getAllByRole("button", { name: "Coba lagi" })).toHaveLength(1);
  expect(screen.queryByText("Belum ada tagihan.")).not.toBeInTheDocument();
});
