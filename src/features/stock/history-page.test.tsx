import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { now } from "../../testing/now.ts";
import { textOf } from "../../testing/open-home.tsx";
import { openStock } from "../../testing/open-stock.ts";
import { bintaro, denpasar, kemang } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import {
  beans,
  level,
  listMovements,
  milk,
  movement,
  movements,
  pastry,
  water,
} from "../../testing/stock.ts";

const atKemang = `/stock/history?outletId=${kemang.id}`;
const address = "/api/outlets/:outletId/stock-movements";

/** On the Sunday that the design draws, in a browser in Jakarta. */
function openHistory(
  url = atKemang,
  options: Parameters<typeof openStock>[1] = {},
) {
  vi.stubEnv("TZ", "Asia/Jakarta");
  vi.useFakeTimers({ toFake: ["Date"], now });
  onTestFinished(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
  return openStock(url, options);
}

const columns = () =>
  screen.getAllByRole("columnheader").map(({ textContent }) => textContent);
const readRows = () =>
  screen
    .queryAllByRole("rowheader")
    .map((name) => [...(name.parentElement?.children ?? [])].map(textOf));
/** The texts of the rows, once the first row is there. */
async function findRows() {
  await screen.findAllByRole("rowheader");
  return readRows();
}
const names = () =>
  screen.queryAllByRole("rowheader").map(({ textContent }) => textContent);

const lists = (asked: string[]) =>
  asked.filter((each) => each.includes("/stock-movements?"));
/** The filters of the last list that was asked for. */
function lastFilters(asked: string[]) {
  const { pathname, searchParams } = new URL(
    lists(asked).at(-1) ?? "",
    window.location.origin,
  );
  searchParams.delete("limit");
  return { pathname, ...Object.fromEntries(searchParams) };
}
const lastWeek = {
  pathname: `/api/outlets/${kemang.id}/stock-movements`,
  businessDateFrom: "2026-12-14",
  businessDateTo: "2026-12-20",
};

const itemFilter = () => screen.getByRole("combobox", { name: "Item" });
async function chooseType(user: UserEvent, name: string) {
  await user.click(screen.getByRole("button", { name: /Jenis$/ }));
  await user.click(await screen.findByRole("option", { name }));
}

test("every change names its kind, amount, time, value and person", async () => {
  const { asked } = openHistory();

  expect(await findRows()).toEqual([
    [
      "20 Des, 14.32",
      milk.name,
      "TerbuangKedaluwarsa",
      "-500 ml",
      "-Rp 9.000",
      "Rina Wijaya",
    ],
    [
      "20 Des, 14.05",
      beans.name,
      "Terjual",
      "-36 g",
      "-Rp 9.360",
      "Budi Santoso",
    ],
    [
      "20 Des, 13.10",
      "Cup plastik 16 oz",
      "TerjualStok jadi minus",
      "-2 pcs",
      "-Rp 1.700",
      "Sari Dewi",
    ],
    [
      "20 Des, 09.12",
      milk.name,
      "Barang masukINV/2026/12/0412",
      "+12.000 ml",
      "Rp 216.000",
      "Rina Wijaya",
    ],
    [
      "19 Des, 21.40",
      beans.name,
      "KoreksiSalah hitung",
      "-250 g",
      "-Rp 65.000",
      "Rina Wijaya",
    ],
    [
      "19 Des, 16.02",
      pastry.name,
      "RefundKembali ke stok",
      "+1 pcs",
      "Rp 14.000",
      "Budi Santoso",
    ],
    [
      "18 Des, 08.00",
      water.name,
      "KoreksiStok awal",
      "+48 botol",
      "Rp 0",
      "Rina Wijaya",
    ],
  ]);
  expect(columns()).toEqual([
    "Waktu",
    "Item",
    "Jenis",
    "Perubahan",
    "Nilai",
    "Oleh",
  ]);
  expect(document.title).toBe("Riwayat stok · Lumio");
  expect(screen.getByRole("link", { name: "Riwayat" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  // The last seven days, in one request.
  expect(lastFilters(asked)).toEqual(lastWeek);
  expect(lists(asked)).toHaveLength(1);
});

test("a refund that was thrown away is a change of 0", async () => {
  openHistory(atKemang, {
    movements: [
      movement(level(pastry, "6"), {
        type: "waste",
        reason: "refund",
        quantityDelta: "0",
        wastedQuantity: "1.5",
        totalCostAmount: "0",
      }),
    ],
  });

  expect(await findRows()).toEqual([
    [
      "20 Des, 14.32",
      pastry.name,
      "TerbuangRefund, 1,5 pcs dibuang",
      "0 pcs",
      "Rp 0",
      "—",
    ],
  ]);
});

test("shows what a person wrote about a change", async () => {
  const change = (end: string, changes: Parameters<typeof movement>[1]) =>
    movement(level(milk, "1800"), { id: `${kemang.id}${end}`, ...changes });
  openHistory(atKemang, {
    movements: [
      change("1", { reason: "other", note: "Tumpah di gudang" }),
      change("3", {
        type: "waste",
        reason: "damaged",
        note: "1 karton penyok",
      }),
      change("4", {
        type: "goods_in",
        reason: null,
        reference: "INV/7",
        note: "dari Toko Sinar Baru",
      }),
      change("5", { type: "count", reason: null }),
    ],
  });

  expect((await findRows()).map((row) => row[2])).toEqual([
    "KoreksiTumpah di gudang",
    "TerbuangRusak · 1 karton penyok",
    "Barang masukINV/7 · dari Toko Sinar Baru",
    "Opname",
  ]);
});

test("nobody sees a cost or a person without the right to it", async () => {
  const { asked, untilIdle } = openHistory(atKemang, {
    user: { permissions: without("costs.view", "staff.view") },
  });

  expect((await findRows())[0]).toEqual([
    "20 Des, 14.32",
    milk.name,
    "TerbuangKedaluwarsa",
    "-500 ml",
  ]);
  await untilIdle();
  expect(columns()).toEqual(["Waktu", "Item", "Jenis", "Perubahan"]);
  expect(document.body).not.toHaveTextContent("Rp");
  expect(asked.filter((each) => each.startsWith("/api/staff?"))).toEqual([]);
});

test("the time is that of the outlet, and says so when it is another one here", async () => {
  openHistory(`/stock/history?outletId=${denpasar.id}`, {
    outlets: [denpasar],
    levels: [level(milk, "1800", { outlet: denpasar })],
    movements: [
      movement(level(milk, "1800", { outlet: denpasar }), {
        // 23.40 of the 20th in Jakarta.
        occurredAt: "2026-12-20T16:40:00.000Z",
      }),
    ],
  });

  expect((await findRows())[0][0]).toBe("21 Des, 00.40 WITA");
});

test("the days are those of the outlet", async () => {
  // 01.30 of the 21st in Denpasar, where the day of business ends at 03.00.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-20T17:30Z") });
  onTestFinished(() => void vi.useRealTimers());
  const { asked } = openStock(`/stock/history?outletId=${denpasar.id}`, {
    outlets: [denpasar],
  });

  await screen.findByText("Belum ada perubahan stok");
  expect(lastFilters(asked)).toMatchObject({
    businessDateFrom: "2026-12-15",
    businessDateTo: "2026-12-21",
  });
});

test("the filters go to the address and to the API", async () => {
  const { user, router, asked } = openHistory();
  await findRows();

  await user.click(itemFilter());
  await user.keyboard("{ArrowDown}");
  expect(await screen.findAllByRole("option")).toHaveLength(8);
  await user.click(await screen.findByRole("option", { name: /Susu UHT/ }));
  await waitFor(() => expect(names()).toEqual([milk.name, milk.name]));
  expect(itemFilter()).toHaveValue(milk.name);
  expect(lastFilters(asked)).toEqual({ ...lastWeek, itemId: milk.id });

  await chooseType(user, "Barang masuk");
  await waitFor(() => expect(names()).toEqual([milk.name]));
  expect(lastFilters(asked)).toEqual({
    ...lastWeek,
    itemId: milk.id,
    type: "goods_in",
  });
  expect(router.state.location.search).toEqual({
    outletId: kemang.id,
    itemId: milk.id,
    type: "goods_in",
  });

  // The first choice of the menu takes the filter off again.
  await user.click(itemFilter());
  await user.keyboard("{ArrowDown}");
  await user.click(await screen.findByRole("option", { name: "Semua item" }));
  await waitFor(() =>
    expect(lastFilters(asked)).toEqual({ ...lastWeek, type: "goods_in" }),
  );
  expect(itemFilter()).toHaveValue("");
  await chooseType(user, "Semua jenis");
  await waitFor(() => expect(names()).toHaveLength(movements.length));
});

test("the filter offers what has a stock, also when it is no choice any more", async () => {
  const { user } = openHistory(atKemang, {
    items: [{ ...milk, isActive: false }],
  });
  await findRows();

  await user.click(itemFilter());
  await user.type(itemFilter(), "susu");

  expect(
    await screen.findByRole("option", { name: `${milk.name} · ml` }),
  ).toBeInTheDocument();
});

test("nothing is said about a new filter before it has its answer", async () => {
  const { user } = openHistory(`${atKemang}&type=count`);
  await screen.findByText("Perubahan stok tidak ditemukan");
  const { released, release } = hold();
  apiServer.use(
    http.get(address, async () => {
      await released;
      return undefined;
    }),
  );

  await chooseType(user, "Terjual");
  await waitFor(() =>
    expect(screen.queryByText("Perubahan stok tidak ditemukan")).toBeNull(),
  );
  expect(readRows()).toEqual([]);
  release();
  expect(await findRows()).toHaveLength(2);
});

test("the dates go to the address and to the API", async () => {
  const { user, router, asked } = openHistory();
  await findRows();
  const filter = screen.getByRole("button", { name: /Tanggal$/ });
  expect(filter).toHaveTextContent("14–20 Des 2026");

  await user.click(filter);
  await user.click(await screen.findByRole("button", { name: "Kemarin" }));

  await waitFor(() => expect(names()).toEqual([beans.name, pastry.name]));
  expect(router.state.location.search).toEqual({
    outletId: kemang.id,
    from: "2026-12-19",
    to: "2026-12-19",
  });
  expect(lastFilters(asked)).toMatchObject({
    businessDateFrom: "2026-12-19",
    businessDateTo: "2026-12-19",
  });
});

test.each([
  ["reversed", "from=2026-12-19&to=2026-12-18"],
  ["in the future", "from=2026-12-19&to=2026-12-21"],
  ["with one end", "from=2026-12-19"],
])("dates %s give the last seven days", async (_what, dates) => {
  const { asked } = openHistory(`${atKemang}&${dates}`);

  await findRows();
  expect(lastFilters(asked)).toEqual(lastWeek);
});

test("the menu of an item leads to its changes of thirty days", async () => {
  const { user, router, asked } = openHistory(`/stock?outletId=${kemang.id}`);
  await user.click(
    await screen.findByRole("button", { name: `Aksi untuk ${milk.name}` }),
  );
  await user.click(
    await screen.findByRole("menuitem", { name: "Lihat riwayat" }),
  );

  await waitFor(() => expect(names()).toEqual([milk.name, milk.name]));
  expect(router.state.location.href).toBe(
    `${atKemang}&itemId=${milk.id}&from=2026-11-21&to=2026-12-20`,
  );
  expect(lastFilters(asked)).toMatchObject({
    itemId: milk.id,
    businessDateFrom: "2026-11-21",
  });
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test("an item without a change still shows its name", async () => {
  const { user, router } = openHistory(`${atKemang}&itemId=${milk.id}`, {
    movements: movements.filter(({ itemId }) => itemId !== milk.id),
  });

  expect(
    await screen.findByText("Tidak ada perubahan stok dengan filter ini."),
  ).toBeInTheDocument();
  expect(itemFilter()).toHaveValue(milk.name);

  // The dates stay, because nobody can see that they changed.
  await user.click(screen.getByRole("button", { name: "Hapus filter" }));
  await waitFor(() => expect(names()).toHaveLength(5));
  expect(itemFilter()).toHaveValue("");
  expect(router.state.location.search).toEqual({ outletId: kemang.id });
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test("an item keeps its name in an outlet that never had it", async () => {
  const { user } = openHistory(`${atKemang}&itemId=${milk.id}`);
  await findRows();
  expect(itemFilter()).toHaveValue(milk.name);

  await user.click(screen.getByRole("button", { name: /Outlet$/ }));
  await user.click(await screen.findByRole("option", { name: bintaro.name }));

  await screen.findByText("Perubahan stok tidak ditemukan");
  expect(itemFilter()).toHaveValue(milk.name);
});

test("an item is named by its changes when the stock does not come", async () => {
  openHistory(`${atKemang}&itemId=${milk.id}`);
  apiServer.use(
    http.get("/api/outlets/:outletId/stock-levels", () =>
      fail(400, "E-100008"),
    ),
  );

  await findRows();
  expect(itemFilter()).toHaveValue(milk.name);
});

test("days without a change say so", async () => {
  openHistory(`${atKemang}&from=2026-12-01&to=2026-12-05`);

  expect(
    await screen.findByRole("heading", { name: "Belum ada perubahan stok" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Tidak ada barang masuk, terjual, atau koreksi pada tanggal ini.",
    ),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Hapus filter" })).toBeNull();
  // Waste can be entered all the same.
  expect(
    screen.getByRole("button", { name: "Catat terbuang" }),
  ).toBeInTheDocument();
});

test("more rows come in parts, and those that are there stay", async () => {
  const { user, asked } = openHistory();
  let isBroken = false;
  apiServer.use(
    http.get(address, ({ request }) => {
      if (isBroken) return fail(400, "E-100008");
      const { result, meta } = listMovements(
        movements.slice(0, 3),
        new URL(request.url),
        2,
      );
      return ok(result, meta);
    }),
  );
  expect(await findRows()).toHaveLength(2);

  isBroken = true;
  await user.click(screen.getByRole("button", { name: "Muat lebih banyak" }));
  expect(await screen.findByText("Belum bisa dimuat.")).toBeInTheDocument();
  expect(names()).toHaveLength(2);

  isBroken = false;
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));
  await waitFor(() => expect(names()).toHaveLength(3));
  expect(lastFilters(asked)).toEqual({ ...lastWeek, cursor: "2" });
  expect(
    screen.queryByRole("button", { name: /Muat lebih banyak|Coba lagi/ }),
  ).toBeNull();
});

test("rows of one outlet never stand under the name of another", async () => {
  const { user, router, asked } = openHistory();
  await findRows();
  const { released, release } = hold();
  apiServer.use(
    http.get(address, async () => {
      await released;
      return undefined;
    }),
  );

  await user.click(screen.getByRole("button", { name: /Outlet$/ }));
  await user.click(await screen.findByRole("option", { name: bintaro.name }));

  await waitFor(() => expect(names()).toEqual([]));
  release();
  expect(
    await screen.findByText("Belum ada perubahan stok"),
  ).toBeInTheDocument();
  expect(router.state.location.search).toEqual({ outletId: bintaro.id });
  expect(lastFilters(asked).pathname).toBe(
    `/api/outlets/${bintaro.id}/stock-movements`,
  );
});

test("an outlet of somebody else is not asked for", async () => {
  const { asked, untilIdle } = openHistory(
    `/stock/history?outletId=${denpasar.id}`,
  );

  expect(
    await screen.findByText("Kamu tidak punya akses ke outlet ini"),
  ).toBeInTheDocument();
  await untilIdle();
  expect(asked.filter((each) => each.includes(denpasar.id))).toEqual([]);
});

test("a history that fails can be asked for again", async () => {
  const { user } = openHistory();
  apiServer.use(http.get(address, () => fail(400, "E-100008"), { once: true }));

  expect(
    await screen.findByText("Riwayat stok belum bisa dibuka"),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(await findRows()).toHaveLength(movements.length);
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test("the amounts show without their units when those do not come", async () => {
  openHistory();
  apiServer.use(
    http.get("/api/outlets/:outletId/stock-levels", () =>
      fail(400, "E-100008"),
    ),
  );

  expect((await findRows()).map((row) => row[3])).toEqual([
    "-500",
    "-36",
    "-2",
    "+12.000",
    "-250",
    "+1",
    "+48",
  ]);
});

test("waste that is entered here stands on top of the rest, whatever the filter hid", async () => {
  const { user, router, loseNextAnswer } = openHistory(`${atKemang}&type=sale`);
  expect(await findRows()).toHaveLength(2);
  await user.click(screen.getByRole("button", { name: "Catat terbuang" }));
  const drawer = await screen.findByRole("dialog", { name: "Catat terbuang" });
  await user.click(within(drawer).getByRole("combobox", { name: "Item" }));
  await user.keyboard("{ArrowDown}");
  await user.click(await screen.findByRole("option", { name: /Susu UHT/ }));
  const quantity = within(drawer).getByRole("textbox", { name: /^Jumlah/ });
  await user.click(quantity);
  await user.paste("20");
  await user.click(within(drawer).getByRole("radio", { name: "Basi" }));
  const save = within(drawer).getByRole("button", { name: "Catat terbuang" });
  loseNextAnswer();
  await user.click(save);
  await within(drawer).findByRole("alert");
  await user.type(quantity, "0");
  await user.click(save);

  await waitFor(() =>
    expect(within(drawer).getByRole("alert")).toHaveTextContent(
      "Catatan ini sudah tersimpan dengan isian sebelumnya. Periksa di Riwayat sebelum mencatat lagi.",
    ),
  );
  await user.click(
    within(drawer).getByRole("button", { name: "Lihat riwayat" }),
  );
  await user.click(await screen.findByRole("button", { name: "Buang" }));

  await waitFor(() => expect(drawer).not.toBeInTheDocument());
  expect(router.state.location.search).toEqual({ outletId: kemang.id });
  await waitFor(() =>
    expect(readRows()[0]).toEqual([
      "20 Des, 14.32",
      milk.name,
      "TerbuangBasi",
      "-20 ml",
      "—",
      "Rina Wijaya",
    ]),
  );
  expect(names()).toHaveLength(movements.length + 1);
});
