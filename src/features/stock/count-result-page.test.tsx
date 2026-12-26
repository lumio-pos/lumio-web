import { screen, waitFor } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import type { Item } from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { textOf } from "../../testing/open-home.tsx";
import { openStock, openStockOnSunday } from "../../testing/open-stock.ts";
import { denpasar, kemang } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import {
  beans,
  bottledTea,
  countLine,
  cup,
  level,
  milk,
  palmSugar,
  pastry,
  stockCount,
  water,
  weeklyCount,
} from "../../testing/stock.ts";

const atKemang = `?outletId=${kemang.id}`;
const address = "/api/outlets/:outletId/stock-counts/:stockCountId";
const openResult = (
  stock?: Parameters<typeof openStock>[1],
  url = `/stock/counts/${weeklyCount.id}${atKemang}`,
) => openStockOnSunday(url, stock);

const readRows = () =>
  screen
    .getAllByRole("rowheader")
    .map((name) => [...(name.parentElement?.children ?? [])].map(textOf));
/** The names of the items, once the first row is there. */
async function findNames() {
  await screen.findAllByRole("rowheader");
  return readRows().map(([item]) => item.replace(/(Bahan baku|Produk) .+/, ""));
}
const columns = () =>
  screen.getAllByRole("columnheader").map(({ textContent }) => textContent);
const tile = (label: string) =>
  textOf(screen.getByText(label).closest("div") as Element);

test("the result shows what is missing first, then what is too much", async () => {
  openResult();

  await waitFor(() =>
    expect(readRows().map((row) => row.join(" | "))).toEqual([
      `${beans.name}Bahan baku · g | 4.250 g | 4.100 g | −150 g | −Rp 39.000`,
      `${water.name}Produk · botol | 48 botol | 47 botol | −1 botol | −Rp 3.500`,
      `${palmSugar.name}Bahan baku · ml | 2.650 ml | 2.600 ml | −50 ml | −Rp 2.250`,
      `${cup.name}Bahan baku · pcs | 476 pcs | 480 pcs | +4 pcs | +Rp 3.400`,
      `${milk.name}Bahan baku · ml | 13.800 ml | 13.800 ml | 0 | Rp 0`,
      `${bottledTea.name}Produk · botol | 30 botol | 30 botol | 0 | Rp 0`,
    ]),
  );
  expect(columns()).toEqual([
    "Item",
    "Tercatat",
    "Dihitung",
    "Selisih",
    "Nilai selisih",
  ]);
  expect(
    screen.getByRole("table", { name: "Opname mingguan" }),
  ).toBeInTheDocument();
  expect(document.title).toBe("Opname mingguan · Lumio");
  expect(
    screen.getByText(
      `${kemang.name} · hari bisnis 20 Des 2026 · diterapkan 21.15 oleh Rina Wijaya`,
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "1 tablet belum sinkron saat opname. Penjualannya mengurangi stok setelah ini, jadi angkanya bisa sedikit beda.",
    ),
  ).toBeInTheDocument();
  expect(tile("Item dihitung")).toBe(
    "Item dihitung6 itemItem lain tidak diubah",
  );
  expect(tile("Selisih nilai")).toBe(
    "Selisih nilai−Rp 41.350Dari biaya per satuan saat opname",
  );
});

/** What a count finds of an item that was recorded with 100. */
const found = (item: Item, quantity: string, averageCostAmount = "10") =>
  countLine(level(item, "100", { averageCostAmount }), quantity);
/** By name, as the API gives them. */
const mixed = stockCount({
  lines: [
    found(water, "120"),
    found(beans, "90"),
    found(pastry, "101"),
    found(cup, "100"),
    // Nobody has entered what it costs.
    found(palmSugar, "20", "0"),
    found(milk, "50"),
  ],
});

test("a loss without a value stands with the losses", async () => {
  openResult({ counts: [mixed] });

  expect(await findNames()).toEqual(
    [milk, beans, palmSugar, water, pastry, cup].map(({ name }) => name),
  );
});

test("nobody sees a cost or a person without the right to it, and losses stay first", async () => {
  const { asked, untilIdle } = openResult({
    counts: [mixed],
    user: { permissions: without("costs.view", "staff.view") },
  });

  expect(await findNames()).toEqual(
    [beans, palmSugar, milk, water, pastry, cup].map(({ name }) => name),
  );
  await untilIdle();
  expect(columns()).toEqual(["Item", "Tercatat", "Dihitung", "Selisih"]);
  expect(readRows()[0]).toEqual([
    `${beans.name}Bahan baku · g`,
    "100 g",
    "90 g",
    "−10 g",
  ]);
  expect(document.body).not.toHaveTextContent("Rp");
  expect(screen.queryByText("Selisih nilai")).toBeNull();
  expect(screen.getByText(/diterapkan 21\.15$/)).toBeInTheDocument();
  expect(asked.filter((each) => each.startsWith("/api/staff?"))).toEqual([]);
  // Every tablet had synced.
  expect(screen.queryByText(/belum sinkron/)).toBeNull();
});

test("the numbers show without their units when those do not come", async () => {
  openResult();
  apiServer.use(
    http.get("/api/outlets/:outletId/stock-levels", () =>
      fail(400, "E-100008"),
    ),
  );

  await screen.findAllByRole("rowheader");
  expect(readRows()[0].slice(1)).toEqual([
    "4.250",
    "4.100",
    "−150",
    "−Rp 39.000",
  ]);
});

test("the list opens a result, and the link above it leads back", async () => {
  const { user, router } = openResult({}, `/stock/counts${atKemang}`);
  const [link] = await screen.findAllByRole("link", {
    name: "Opname mingguan",
  });
  await user.click(link);

  expect(
    await screen.findByRole("heading", { level: 1, name: "Opname mingguan" }),
  ).toHaveFocus();
  expect(router.state.location.href).toBe(
    `/stock/counts/${weeklyCount.id}${atKemang}`,
  );

  await user.click(screen.getByRole("link", { name: "Opname" }));
  await screen.findByRole("heading", { level: 1, name: "Stok" });
  expect(router.state.location.href).toBe(`/stock/counts${atKemang}`);
});

test("a count that the outlet does not have stays gone while the page asks again", async () => {
  const { user, router, comeBackAt } = openResult({ counts: [] });
  const title = await screen.findByRole("heading", {
    name: "Opname tidak ditemukan",
  });
  expect(document.title).toBe("Opname tidak ditemukan · Lumio");
  const { released, release } = hold();
  let isAsking = false;
  apiServer.use(
    http.get(address, async () => {
      isAsking = true;
      await released;
      return undefined;
    }),
  );

  const isBack = comeBackAt("2026-12-20T07:40:00.000Z");
  await waitFor(() => expect(isAsking).toBe(true));
  expect(title).toBeInTheDocument();
  release();
  await isBack;

  expect(screen.getByRole("link", { name: "Opname" })).toHaveAttribute(
    "href",
    `/stock/counts${atKemang}`,
  );
  await user.click(screen.getByRole("link", { name: "Ke daftar opname" }));
  await screen.findByRole("heading", { level: 1, name: "Stok" });
  expect(router.state.location.href).toBe(`/stock/counts${atKemang}`);
});

test("an address that names no count is not asked for", async () => {
  const { asked, untilIdle } = openResult(
    {},
    `/stock/counts/minggu-ini${atKemang}`,
  );

  expect(
    await screen.findByText("Opname ini tidak ada di outlet ini."),
  ).toBeInTheDocument();
  await untilIdle();
  expect(asked.filter((each) => each.includes("/stock-counts"))).toEqual([]);
});

test("a result that fails can be asked for again", async () => {
  const { user } = openResult();
  apiServer.use(http.get(address, () => fail(400, "E-100008"), { once: true }));

  expect(
    await screen.findByText("Hasil opname belum bisa dibuka"),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(await findNames()).toHaveLength(weeklyCount.lines.length);
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test("a result of an outlet of somebody else is not asked for", async () => {
  const { asked, untilIdle } = openResult(
    {},
    `/stock/counts/${weeklyCount.id}?outletId=${denpasar.id}`,
  );

  expect(
    await screen.findByText("Kamu tidak punya akses ke outlet ini"),
  ).toBeInTheDocument();
  await untilIdle();
  expect(asked.filter((each) => each.includes(denpasar.id))).toEqual([]);
});
