import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { textOf } from "../../testing/open-home.tsx";
import { openStock, openStockOnSunday } from "../../testing/open-stock.ts";
import { bintaro, denpasar, kemang } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import { counts, listCounts, stockCount } from "../../testing/stock.ts";

const atKemang = `/stock/counts?outletId=${kemang.id}`;
const newAtKemang = `/stock/counts/new?outletId=${kemang.id}`;
const address = "/api/outlets/:outletId/stock-counts";
const openCounts = (url = atKemang, stock?: Parameters<typeof openStock>[1]) =>
  openStockOnSunday(url, stock);

const columns = () =>
  screen.getAllByRole("columnheader").map(({ textContent }) => textContent);
/** The texts of the rows, once the first row is there. */
async function findRows() {
  const names = await screen.findAllByRole("rowheader");
  return names.map((name) =>
    [...(name.parentElement?.children ?? [])].map(textOf),
  );
}
const names = () =>
  screen.queryAllByRole("rowheader").map(({ textContent }) => textContent);
const startLink = () => screen.queryByRole("link", { name: "Mulai opname" });
const lists = (asked: string[]) =>
  asked.filter((each) => each.includes("/stock-counts?"));

test("every count names its day, time, person and difference", async () => {
  const { asked, untilIdle } = openCounts();

  expect(await findRows()).toEqual([
    [
      "Opname mingguan6 item · diterapkan 21.15",
      "20 Des 2026",
      "Rina Wijaya",
      "-Rp 41.350",
    ],
    [
      "Opname mingguan12 item · diterapkan 21.40",
      "13 Des 2026",
      "Budi Santoso",
      "-Rp 18.200",
    ],
    [
      "Opname akhir bulan34 item · diterapkan 22.05",
      "30 Nov 2026",
      "Rina Wijaya",
      "+Rp 6.500",
    ],
    [
      "Cek cup dan sedotan2 item · diterapkan 15.10",
      "27 Nov 2026",
      "Budi Santoso",
      "Rp 0",
    ],
  ]);
  expect(columns()).toEqual([
    "Opname",
    "Hari bisnis",
    "Dihitung oleh",
    "Selisih nilai",
  ]);
  expect(document.title).toBe("Opname · Lumio");
  expect(screen.getByRole("link", { name: "Opname" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await untilIdle();
  // All dates, in one request.
  expect(lists(asked)).toEqual([
    `/api/outlets/${kemang.id}/stock-counts?limit=50`,
  ]);
});

test("nobody sees a cost or a person without the right to it", async () => {
  const { asked, untilIdle } = openCounts(atKemang, {
    user: { permissions: without("costs.view", "staff.view") },
  });

  expect((await findRows())[0]).toEqual([
    "Opname mingguan6 item · diterapkan 21.15",
    "20 Des 2026",
  ]);
  await untilIdle();
  expect(columns()).toEqual(["Opname", "Hari bisnis"]);
  expect(document.body).not.toHaveTextContent("Rp");
  expect(asked.filter((each) => each.startsWith("/api/staff?"))).toEqual([]);
});

test("the time is that of the outlet, and a count without a name still has a link", async () => {
  openCounts(`/stock/counts?outletId=${denpasar.id}`, {
    outlets: [denpasar],
    counts: [stockCount({ outletId: denpasar.id, name: null })],
  });

  expect((await findRows())[0][0]).toBe("Opname1 item · diterapkan 22.15 WITA");
  const row = within(screen.getByRole("rowheader"));
  expect(row.getByRole("link", { name: "Opname" })).toBeInTheDocument();
});

test("the dates go to the address and to the API, and come off again", async () => {
  const { user, router, asked } = openCounts();
  await findRows();
  const filter = screen.getByRole("button", { name: /Hari bisnis$/ });
  expect(filter).toHaveTextContent("Semua tanggal");

  await user.click(filter);
  await user.click(await screen.findByRole("button", { name: "Kemarin" }));

  expect(
    await screen.findByRole("heading", { name: "Opname tidak ditemukan" }),
  ).toBeInTheDocument();
  expect(router.state.location.search).toEqual({
    outletId: kemang.id,
    from: "2026-12-19",
    to: "2026-12-19",
  });
  expect(lists(asked).at(-1)).toBe(
    `/api/outlets/${kemang.id}/stock-counts?businessDateFrom=2026-12-19&businessDateTo=2026-12-19&limit=50`,
  );

  await user.click(screen.getByRole("button", { name: "Hapus filter" }));
  expect(await findRows()).toHaveLength(counts.length);
  expect(router.state.location.search).toEqual({ outletId: kemang.id });
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test.each([
  ["reversed", "from=2026-12-19&to=2026-12-18"],
  ["in the future", "from=2026-12-19&to=2026-12-21"],
  ["with one end", "from=2026-12-19"],
])("dates %s do not filter", async (_what, dates) => {
  const { asked } = openCounts(`${atKemang}&${dates}`);

  await findRows();
  expect(lists(asked)).toEqual([
    `/api/outlets/${kemang.id}/stock-counts?limit=50`,
  ]);
});

test("an outlet that was never counted says so, and where to begin", async () => {
  openCounts(atKemang, { counts: [] });

  expect(
    await screen.findByRole("heading", { name: "Belum ada opname" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Hapus filter" })).toBeNull();
  // Once, and not in the header too.
  expect(startLink()).toHaveAttribute("href", newAtKemang);
});

test("a count begins for the outlet of the list", async () => {
  openCounts();
  await findRows();
  expect(startLink()).toHaveAttribute("href", newAtKemang);
});

test("a role that may not change the stock sees no way to a new count", async () => {
  openCounts(atKemang, {
    counts: [],
    user: { permissions: without("stock.manage") },
  });
  await screen.findByRole("heading", { name: "Belum ada opname" });
  expect(startLink()).toBeNull();
});

test("a business that has not paid learns why it cannot count", async () => {
  openCounts(atKemang, { isReadOnly: true });
  await findRows();
  expect(
    screen.getByRole("button", { name: "Mulai opname" }),
  ).toHaveAccessibleDescription(/Bayar tagihan untuk mengubah data/);
  expect(startLink()).toBeNull();
});

test("more counts come in parts, and those that are there stay", async () => {
  const { user, asked } = openCounts();
  apiServer.use(
    http.get(address, ({ request }) => {
      const { result, meta } = listCounts(counts, new URL(request.url), 3);
      return ok(result, meta);
    }),
  );
  expect(await findRows()).toHaveLength(3);

  await user.click(screen.getByRole("button", { name: "Muat lebih banyak" }));
  await waitFor(() => expect(names()).toHaveLength(counts.length));
  expect(lists(asked).at(-1)).toContain("cursor=3");
  expect(
    screen.queryByRole("button", { name: "Muat lebih banyak" }),
  ).toBeNull();
});

test("counts of one outlet never stand under the name of another", async () => {
  const { user, router, asked } = openCounts();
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
  expect(await screen.findByText("Belum ada opname")).toBeInTheDocument();
  expect(router.state.location.search).toEqual({ outletId: bintaro.id });
  expect(lists(asked).at(-1)).toContain(bintaro.id);
});

test("an outlet of somebody else is not asked for", async () => {
  const { asked, untilIdle } = openCounts(
    `/stock/counts?outletId=${denpasar.id}`,
  );

  expect(
    await screen.findByText("Kamu tidak punya akses ke outlet ini"),
  ).toBeInTheDocument();
  await untilIdle();
  expect(asked.filter((each) => each.includes(denpasar.id))).toEqual([]);
});

test("a list that fails can be asked for again", async () => {
  const { user } = openCounts();
  apiServer.use(http.get(address, () => fail(400, "E-100008"), { once: true }));

  expect(
    await screen.findByText("Daftar opname belum bisa dibuka"),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(await findRows()).toHaveLength(counts.length);
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});
