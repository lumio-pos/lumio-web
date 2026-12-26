import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { textOf } from "../../testing/open-home.tsx";
import { openStock } from "../../testing/open-stock.ts";
import { bintaro, kemang, outlet, sudirman } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import { product } from "../../testing/products.ts";
import {
  bottledTea,
  ice,
  items,
  level,
  levels,
  listLevels,
  milk,
  palmSugar,
  water,
} from "../../testing/stock.ts";

const atKemang = `/stock?outletId=${kemang.id}`;

const findTable = () => screen.findByRole("table", { name: "Stok" });
const queryNames = () =>
  screen.queryAllByRole("rowheader").map(({ textContent }) => textContent);
const lists = (asked: string[]) =>
  asked.filter((address) => address.includes("/stock-levels?"));

/** Hundreds of items. A page shows one of them, because fifty take long to draw. */
function answerHundreds() {
  apiServer.use(
    http.get("/api/outlets/:outletId/stock-levels", ({ request }) => {
      const { searchParams } = new URL(request.url);
      if (searchParams.has("status")) return undefined;
      const page = searchParams.get("page") ?? "1";
      return ok([level(product(page, `Sirup ${page}`), "10")], { total: 312 });
    }),
  );
}

/** The texts of the rows, once the first row is there. */
async function findRows() {
  const names = await screen.findAllByRole("rowheader");
  return names.map((name) =>
    [...(name.parentElement?.children ?? [])]
      .filter((cell) => !cell.querySelector("button"))
      .map(textOf),
  );
}

/** Each tile in one line: its name, its figure and what it counts. */
const readTiles = () =>
  screen
    .queryAllByRole("term")
    .map((name) =>
      [...(name.parentElement?.children ?? [])].map(textOf).join(" | "),
    );

test("shows what an outlet has and what runs low", async () => {
  const { asked, untilIdle } = openStock(atKemang);
  await findRows();
  await untilIdle();

  expect(await findRows()).toEqual([
    [
      "Aqua 600 mlProduk · botol",
      "48 botol",
      "12 botol",
      "Rp 3.500 / botol",
      "Aman",
    ],
    [
      "Biji kopi house blendBahan baku · g",
      "4.250 g",
      "2.000 g",
      "Rp 260 / g",
      "Aman",
    ],
    [
      "Croissant Cokelat Almond dengan Taburan Gula HalusProduk · pcs",
      "6 pcs",
      "—",
      "Rp 14.000 / pcs",
      "Aman",
    ],
    [
      "Cup plastik 16 ozBahan baku · pcs",
      "−24 pcs",
      "100 pcs",
      "Rp 850 / pcs",
      "Minus",
    ],
    [
      "Gula aren cairBahan baku · ml",
      "650 ml",
      "1.000 ml",
      "Rp 45 / ml",
      "Menipis",
    ],
    [
      "Susu UHT full creamBahan baku · ml",
      "1.800 ml",
      "5.000 ml",
      "Rp 18 / ml",
      "Menipis",
    ],
    [
      "Teh Botol Sosro 450 mlProduk · botol",
      "30 botol",
      "12 botol",
      "Rp 5.200 / botol",
      "Aman",
    ],
  ]);
  expect(readTiles()).toEqual([
    "Menipis | 2 item | Di bawah batas menipis",
    "Minus | 1 item | Terjual melebihi stok tercatat",
    "Nilai stok | Rp 1.574.650 | Dari biaya per satuan",
  ]);
  expect(screen.getByText("7 item")).toBeInTheDocument();
  expect(document.title).toBe("Stok · Lumio");
  expect(lists(asked)).toContain(
    `/api/outlets/${kemang.id}/stock-levels?page=1&pageSize=50&sort=itemName`,
  );
});

test("asks the API for what stands in the address", async () => {
  const { asked, untilIdle } = openStock(
    `${atKemang}&search=GULA&status=low&page=2`,
  );
  await findRows();
  await untilIdle();

  // There is no second page, and the pager leads back to the first.
  expect(queryNames()).toEqual(["Gula aren cairBahan baku · ml"]);
  expect(screen.getByRole("searchbox")).toHaveValue("GULA");
  expect(
    screen.getByRole("button", { name: /Menipis atau minus Status/ }),
  ).toBeInTheDocument();
  expect(lists(asked)).toContain(
    `/api/outlets/${kemang.id}/stock-levels?search=GULA&status=low&page=2&pageSize=50&sort=itemName`,
  );
  // The figures are those of the whole outlet.
  expect(readTiles()[0]).toBe("Menipis | 2 item | Di bawah batas menipis");
});

test("a filter goes to the address and starts at the first page", async () => {
  const { user, router } = openStock(`${atKemang}&page=3`);
  answerHundreds();
  await screen.findByRole("rowheader", { name: /^Sirup 3/ });
  const { length } = router.history;

  await user.click(screen.getByRole("button", { name: /Semua status/ }));
  await user.click(await screen.findByRole("option", { name: "Minus" }));

  await waitFor(() =>
    expect(queryNames()).toEqual(["Cup plastik 16 ozBahan baku · pcs"]),
  );
  expect(router.state.location.search).toEqual({
    outletId: kemang.id,
    status: "negative",
  });
  expect(router.history).toHaveLength(length);
});

test("the pager asks for one page of hundreds of items", async () => {
  const { user, router } = openStock(atKemang);
  answerHundreds();
  expect(
    await screen.findByText("Menampilkan 1–50 dari 312 item"),
  ).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Halaman berikutnya" }));

  await screen.findByText("Menampilkan 51–100 dari 312 item");
  await screen.findByRole("rowheader", { name: /^Sirup 2/ });
  expect(router.state.location.search).toEqual({
    outletId: kemang.id,
    page: 2,
  });
});

test("without an outlet in the address the first one by name shows", async () => {
  const { user, router } = openStock("/stock", {
    outlets: [
      outlet("0", { name: "Kopi Senja · Antasari", isActive: false }),
      bintaro,
      kemang,
    ],
    levels: [level(water, "7", { outlet: bintaro }), ...levels],
  });
  await findRows();
  expect(queryNames()).toEqual(["Aqua 600 mlProduk · botol"]);
  expect(router.state.location.search).toEqual({});

  await user.click(
    screen.getByRole("button", { name: "Kopi Senja · Bintaro Outlet" }),
  );
  // No "Semua outlet", because the stock is counted in one.
  expect((await screen.findAllByRole("option")).map(textOf)).toEqual([
    "Kopi Senja · Bintaro",
    "Kopi Senja · Kemang",
  ]);
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/outlets/:outletId/stock-levels", async ({ request }) => {
      await released;
      const { result, meta } = listLevels(levels, new URL(request.url));
      return ok(result, meta);
    }),
  );
  await user.click(screen.getByRole("option", { name: "Kopi Senja · Kemang" }));

  await waitFor(() =>
    expect(router.state.location.search).toEqual({ outletId: kemang.id }),
  );
  // Never the stock of one outlet under the name of another.
  expect(queryNames()).toEqual([]);
  expect(await findTable()).toHaveAttribute("aria-busy", "true");
  release();
  await waitFor(() => expect(queryNames()).toHaveLength(levels.length));
});

test("a person of one outlet has nothing to choose", async () => {
  openStock("/stock", { outlets: [kemang] });
  await findRows();

  expect(screen.queryByRole("button", { name: /Outlet$/ })).toBeNull();
});

test("an outlet of somebody else is not asked for", async () => {
  const { asked, untilIdle } = openStock(`/stock?outletId=${sudirman.id}`, {
    outlets: [bintaro, kemang],
  });

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke outlet ini",
    }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(asked.filter((address) => address.includes("stock"))).toEqual([]);
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
});

test("a business without an active outlet has no stock yet", async () => {
  const { asked, untilIdle } = openStock("/stock", {
    outlets: [{ ...kemang, isActive: false }],
  });

  expect(
    await screen.findByRole("heading", { name: "Belum ada outlet" }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(asked.filter((address) => address.includes("stock"))).toEqual([]);
});

test("nobody sees a cost without the right to it", async () => {
  const { asked, untilIdle } = openStock(atKemang, {
    user: { permissions: without("costs.view") },
  });
  await findRows();
  await untilIdle();

  expect(
    screen.getAllByRole("columnheader").map(({ textContent }) => textContent),
  ).toEqual(["Item", "Di tangan", "Batas menipis", "Status", "Aksi"]);
  expect(readTiles()).toEqual([
    "Menipis | 2 item | Di bawah batas menipis",
    "Minus | 1 item | Terjual melebihi stok tercatat",
  ]);
  expect(screen.getByRole("main")).not.toHaveTextContent("Rp");
  // Nor is all of the stock read for a value that nobody shows.
  expect(lists(asked)).toHaveLength(1);
});

test("without the right to the catalogue the unit stands alone", async () => {
  const { asked, untilIdle } = openStock(atKemang, {
    user: { permissions: without("catalogue.view") },
  });
  await findRows();
  await untilIdle();

  expect(queryNames()).toContain("Gula aren cairml");
  expect(asked.filter((address) => address.startsWith("/api/items"))).toEqual(
    [],
  );
});

test("an ingredient whose stock is no longer tracked says so", async () => {
  openStock(atKemang, {
    items: [
      ...items.filter(({ id }) => id !== milk.id),
      { ...milk, isStocked: false },
    ],
  });

  await waitFor(() =>
    expect(queryNames()).toContain(
      "Susu UHT full creamBahan baku · ml · tidak dilacak",
    ),
  );
});

test("the typed cost counts until goods come in with a price", async () => {
  openStock(atKemang, {
    levels: [
      level(palmSugar, "10.5"),
      level({ ...water, costAmount: "0" }, "3"),
      level({ ...bottledTea, costAmount: "2800" }, "12"),
      level({ ...milk, costAmount: "20" }, "1800", {
        averageCostAmount: "17.8564",
      }),
    ],
  });

  const rows = await findRows();
  expect(rows.map(([, ...values]) => values)).toEqual([
    ["10,5 ml", "—", "—", "Aman"],
    ["3 botol", "—", "Rp 0 / botol", "Aman"],
    ["12 botol", "—", "Rp 2.800 / botol", "Aman"],
    ["1.800 ml", "—", "Rp 17,86 / ml", "Aman"],
  ]);
  // 33.600 and 32.141,52.
  await waitFor(() =>
    expect(readTiles()).toContain(
      "Nilai stok | Rp 65.742 | Dari biaya per satuan",
    ),
  );
});

test("the value is that of the goods that are there", async () => {
  openStock(atKemang, {
    levels: [
      level({ ...water, costAmount: "2800" }, "10"),
      level({ ...bottledTea, costAmount: "3000" }, "-500"),
      level({ ...ice, costAmount: "5" }, "1000"),
    ],
  });

  await waitFor(() =>
    expect(readTiles()).toContain(
      "Nilai stok | Rp 28.000 | Dari biaya per satuan",
    ),
  );
});

test("the value covers every item, and more alerts than are read have no figure", async () => {
  openStock(atKemang, {
    levels: Array.from({ length: 1_200 }, (_, index) =>
      level(
        product(`x${index}`, `Sirup ${index + 1}`, {
          isStocked: true,
          costAmount: "100",
        }),
        "10",
        { lowStockThreshold: "10" },
      ),
    ),
  });
  await findRows();

  await waitFor(() =>
    expect(readTiles()).toEqual([
      "Menipis | – | Di bawah batas menipis",
      "Minus | – | Terjual melebihi stok tercatat",
      "Nilai stok | Rp 1.200.000 | Dari biaya per satuan",
    ]),
  );
});

test("an outlet without any stock learns how to start", async () => {
  openStock(`/stock?outletId=${sudirman.id}`);

  expect(
    await screen.findByRole("heading", { name: "Belum ada stok tercatat" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Produk dan bahan dengan Lacak stok muncul di sini setelah barang masuk pertama atau stok awal dicatat.",
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Catat barang masuk" }),
  ).toHaveAttribute("href", `/stock/goods-in?outletId=${sudirman.id}`);
  // Nothing to count and nothing to filter, but what the list will show.
  expect(screen.getAllByRole("columnheader")).not.toHaveLength(0);
  expect(readTiles()).toEqual([]);
  expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Barang masuk" })).toBeNull();
});

test("leads to goods in for the outlet of the address before the outlets are there", async () => {
  const { released, release } = hold();
  openStock(atKemang);
  apiServer.use(http.get("/api/outlets", () => released));

  expect(
    await screen.findByRole("link", { name: "Barang masuk" }),
  ).toHaveAttribute("href", `/stock/goods-in?outletId=${kemang.id}`);
  release();
  expect(await findRows()).toHaveLength(levels.length);
});

test("a filter without a result can be taken off", async () => {
  const { user, router } = openStock(
    `${atKemang}&search=pandan&status=negative`,
  );
  const table = within(await findTable());

  expect(
    await table.findByRole("heading", { name: "Item tidak ditemukan" }),
  ).toBeInTheDocument();
  expect(
    table.getByText("Tidak ada item dengan filter ini."),
  ).toBeInTheDocument();
  expect(screen.getByText("0 item")).toBeInTheDocument();
  await user.click(table.getByRole("button", { name: "Hapus filter" }));

  await waitFor(() => expect(queryNames()).toHaveLength(levels.length));
  expect(router.state.location.search).toEqual({ outletId: kemang.id });
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test("a list that fails can be asked for again", async () => {
  const { user } = openStock(atKemang);
  apiServer.use(
    http.get("/api/outlets/:outletId/stock-levels", () =>
      fail(403, "E-110011"),
    ),
  );

  expect(
    await screen.findByRole("heading", {
      name: "Daftar stok belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  expect(readTiles()).toEqual([]);
  apiServer.use(
    http.get("/api/outlets/:outletId/stock-levels", ({ request }) => {
      const { result, meta } = listLevels(levels, new URL(request.url));
      return ok(result, meta);
    }),
  );
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(await findRows()).toHaveLength(levels.length);
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test("the list stays when only its figures fail", async () => {
  const { untilIdle } = openStock(atKemang);
  apiServer.use(http.get("/api/stock-alerts", () => fail(403, "E-110011")));
  await findRows();
  await untilIdle();

  expect(readTiles()).toEqual([]);
  expect(queryNames()).toHaveLength(levels.length);
  expect(screen.getByRole("searchbox")).toBeInTheDocument();
});

test("the figures are complete although the value of the stock did not come", async () => {
  openStock(atKemang);
  apiServer.use(
    http.get("/api/outlets/:outletId/stock-levels", ({ request }) =>
      // The list asks for fewer.
      new URL(request.url).searchParams.get("pageSize") === "200"
        ? fail(403, "E-110007")
        : undefined,
    ),
  );
  await findRows();

  await waitFor(() =>
    expect(readTiles()).toContain("Nilai stok | – | Dari biaya per satuan"),
  );
  expect(screen.getByText("Nilai stok").closest("dl")).not.toHaveAttribute(
    "aria-busy",
  );
});

test("a role without the stock finds it closed", async () => {
  const { asked, untilIdle } = openStock(atKemang, {
    user: { permissions: without("stock.view") },
  });

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Stok",
    }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(asked.filter((address) => address.includes("stock"))).toEqual([]);
  expect(screen.queryByRole("link", { name: "Stok" })).not.toBeInTheDocument();
});
