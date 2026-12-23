import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { answerHome, openHome, textOf } from "../../testing/open-home.tsx";
import {
  bintaro,
  denpasar,
  kemang,
  salesRow,
  sudirman,
} from "../../testing/sales.ts";

const OUTLETS = "/api/outlets";
const SALES = "/api/reports/sales-summary";
const SHIFTS = "/api/shifts";

/** The cells of each outlet, once a text of the table is there. */
async function findRows(text: string | RegExp) {
  const table = await screen.findByRole("table", {
    name: "Per outlet hari ini",
  });
  await within(table).findAllByText(text);
  const [, ...rows] = within(table).getAllByRole<HTMLTableRowElement>("row");
  return rows.map(({ cells }) => [...cells].map(textOf));
}

test("shows the sales and the open shifts of each outlet", async () => {
  openHome();

  await findRows(/^Rp/);
  expect(await findRows("WIB · 2 shift buka")).toEqual([
    ["Kopi Senja · BintaroWIB · 1 shift buka", "Rp 1.120.000", "44"],
    ["Kopi Senja · DenpasarWITA · 1 shift buka", "Rp 865.000", "31"],
    ["Kopi Senja · KemangWIB · 2 shift buka", "Rp 1.684.000", "63"],
    ["Kopi Senja · SudirmanWIB · 1 shift buka", "Rp 1.196.000", "48"],
  ]);
});

test("an outlet without a sale or an open shift says so", async () => {
  openHome({ outlets: [kemang], report: {}, openShifts: [] });

  await findRows(/^Rp/);
  expect(await findRows("WIB · Tidak ada shift buka")).toEqual([
    ["Kopi Senja · KemangWIB · Tidak ada shift buka", "Rp 0", "0"],
  ]);
});

test("an archived outlet has a row while it has sales today", async () => {
  openHome({
    outlets: [
      { ...bintaro, isActive: false },
      { ...kemang, timeZone: "Asia/Jayapura" },
      { ...sudirman, isActive: false },
    ],
    report: {
      rows: [
        salesRow(bintaro, "2026-12-19", { salesCount: 1 }),
        salesRow(sudirman, "2026-12-20", { salesCount: 1 }),
      ],
    },
    openShifts: [],
  });

  await findRows(/^Rp/);
  expect((await findRows(/Tidak ada/)).map(([name]) => name)).toEqual([
    "Kopi Senja · KemangWIT · Tidak ada shift buka",
    "Kopi Senja · SudirmanWIB · Tidak ada shift buka",
  ]);
});

test("shows the names as soon as it knows them, and the figures later", async () => {
  const list = hold();
  const sales = hold();
  const { answerSales } = openHome();
  apiServer.use(
    http.get(OUTLETS, async () => {
      await list.released;
      return ok([kemang], { total: 1 });
    }),
    http.get(SALES, async () => {
      await sales.released;
      return answerSales();
    }),
  );
  await screen.findByRole("columnheader", { name: "Transaksi" });
  expect(screen.queryByRole("rowheader")).not.toBeInTheDocument();

  list.release();
  expect(await findRows("WIB · 2 shift buka")).toEqual([
    ["Kopi Senja · KemangWIB · 2 shift buka", "", ""],
  ]);

  sales.release();
  expect((await findRows(/^Rp/))[0].slice(1)).toEqual(["Rp 1.684.000", "63"]);
});

test("an outlet that the person gets has its row and its figures at the next return", async () => {
  const { comeBackAt } = openHome({
    outlets: [kemang],
    report: {},
    openShifts: [],
  });
  await findRows("Rp 0");

  answerHome({ outlets: [kemang, sudirman] });
  // By their age alone, all answers of before could still stay.
  await comeBackAt("2026-12-20T08:32:30.000Z");

  await findRows("48");
  expect(await findRows("WIB · 2 shift buka")).toEqual([
    ["Kopi Senja · KemangWIB · 2 shift buka", "Rp 1.684.000", "63"],
    ["Kopi Senja · SudirmanWIB · 1 shift buka", "Rp 1.196.000", "48"],
  ]);
});

test("without the sales it shows a dash and no zero", async () => {
  openHome({ outlets: [kemang] });
  apiServer.use(http.get(SALES, () => fail(400, "E-100008")));

  expect((await findRows("–"))[0].slice(1)).toEqual(["–", "–"]);
});

test("a role that may not read shifts sees the zone alone, and nothing asks for them", async () => {
  const { answerShifts, queryClient } = openHome({
    outlets: [denpasar],
    user: { permissions: ["reports.view", "outlets.view"] },
  });

  expect(await findRows(/^Rp/)).toEqual([
    ["Kopi Senja · DenpasarWITA", "Rp 865.000", "31"],
  ]);
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  expect(answerShifts).not.toHaveBeenCalled();
});

test("without the shifts it shows the zone alone and offers no other try", async () => {
  const { queryClient } = openHome({ outlets: [denpasar] });
  apiServer.use(http.get(SHIFTS, () => fail(400, "E-100008")));

  await findRows(/^Rp/);
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  expect((await findRows(/^Rp/))[0][0]).toBe("Kopi Senja · DenpasarWITA");
  expect(
    screen.queryByRole("button", { name: "Coba lagi" }),
  ).not.toBeInTheDocument();
});

test.each([
  {
    change: "a later request for them fails",
    answerNext: () =>
      apiServer.use(http.get(SHIFTS, () => fail(400, "E-100008"))),
  },
  {
    change: "the role loses the right to see them",
    answerNext: () =>
      answerHome({
        outlets: [denpasar],
        user: { permissions: ["reports.view", "outlets.view"] },
      }),
  },
])("the count of open shifts goes when $change", async ({ answerNext }) => {
  const { comeBackAt } = openHome({ outlets: [denpasar] });
  await findRows("WITA · 1 shift buka");

  answerNext();
  await comeBackAt("2026-12-20T08:33:00.000Z");

  expect(await findRows("WITA")).toEqual([
    ["Kopi Senja · DenpasarWITA", "Rp 865.000", "31"],
  ]);
});
