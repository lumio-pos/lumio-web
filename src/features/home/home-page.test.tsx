import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { device } from "../../testing/devices.ts";
import { hold } from "../../testing/hold.ts";
import { answerHome, openHome, textOf } from "../../testing/open-home.tsx";
import { bintaro, denpasar, kemang, sudirman } from "../../testing/outlets.ts";
import { renderApp } from "../../testing/render-app.tsx";
import { salesSummary } from "../../testing/sales.ts";
import { session } from "../../testing/session.ts";
import { staff } from "../../testing/staff.ts";

const OUTLETS = "/api/outlets";
const SALES = "/api/reports/sales-summary";
const ITEM_SALES = "/api/reports/item-sales";
const SHIFTS = "/api/shifts";
const DEVICES = "/api/devices";
const STOCK_ALERTS = "/api/stock-alerts";

beforeEach(() => {
  apiServer.use(http.get("/api/auth/get-session", () => ok(session())));
});
afterEach(() => {
  vi.useRealTimers();
});

/** Without an offset, so the time is the one of the browser in every zone. */
function setClock(time: string) {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`2026-12-20T${time}`) });
}

test.each([
  { time: "03:59", greeting: "Selamat malam" },
  { time: "04:00", greeting: "Selamat pagi" },
  { time: "10:59", greeting: "Selamat pagi" },
  { time: "11:00", greeting: "Selamat siang" },
  { time: "14:59", greeting: "Selamat siang" },
  { time: "15:00", greeting: "Selamat sore" },
  { time: "17:59", greeting: "Selamat sore" },
  { time: "18:00", greeting: "Selamat malam" },
])("at $time it says $greeting and the date", async ({ time, greeting }) => {
  setClock(time);
  renderApp("/");

  expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(
    greeting,
  );
  expect(screen.getByText("Minggu, 20 Des 2026")).toBeInTheDocument();
});

test.each([
  { name: "Rina Wijaya", greeting: "Selamat sore, Rina" },
  { name: "Siti", greeting: "Selamat sore, Siti" },
  { name: "Al Farisi", greeting: "Selamat sore, Al Farisi" },
  { name: "Ni. Luh Ayu", greeting: "Selamat sore, Ni. Luh Ayu" },
])("greets $name with $greeting", async ({ name, greeting }) => {
  setClock("16:00");
  apiServer.use(http.get("/api/staff/:staffId", () => ok(staff({ name }))));
  renderApp("/");

  expect(
    await screen.findByRole("heading", { level: 1, name: greeting }),
  ).toBeInTheDocument();
});

test.each([
  { timeZone: "Asia/Jakarta", outlets: [kemang], time: "14.32" },
  { timeZone: "Asia/Pontianak", outlets: [kemang], time: "14.32" },
  { timeZone: "Asia/Makassar", outlets: [kemang], time: "14.32 WIB" },
  { timeZone: "Asia/Singapore", outlets: [denpasar], time: "15.32" },
  { timeZone: "Asia/Jakarta", outlets: [denpasar], time: "15.32 WITA" },
  {
    timeZone: "Asia/Jakarta",
    outlets: [denpasar, kemang],
    time: "14.32 WIB",
  },
  {
    timeZone: "Asia/Jayapura",
    outlets: [denpasar, kemang],
    time: "16.32 WIT",
  },
])(
  "$outlets.length outlets, first $outlets.0.name, seen from $timeZone: figures of $time",
  async ({ timeZone, outlets, time }) => {
    openHome({ timeZone, outlets });

    expect(
      await screen.findByText(
        `Minggu, 20 Des 2026 · Data per ${time}. Penjualan dari tablet yang belum sinkron belum masuk.`,
      ),
    ).toBeInTheDocument();
  },
);

test("names both days while a new one has started in one outlet only", async () => {
  // Half past eleven at night in Jakarta, half past midnight in Makassar.
  openHome({
    outlets: [bintaro, denpasar],
    report: { dataAsOf: "2026-12-20T16:30:00.000Z" },
  });

  expect(await screen.findByText(/Data per 23\.30 WIB\./)).toHaveTextContent(
    /^Minggu, 20 Des\s*–\s*Senin, 21 Des 2026 · Data per/,
  );
});

test("says that it loads until the sales are there, with the date alone", async () => {
  const { released, release } = hold();
  const { answerSales } = openHome();
  apiServer.use(
    http.get(SALES, async () => {
      await released;
      return answerSales();
    }),
  );

  expect(await screen.findByText("Memuat")).toBeInTheDocument();
  expect(screen.getByText("Minggu, 20 Des 2026")).toBeInTheDocument();

  release();

  expect(await screen.findByText(/Data per/)).toBeInTheDocument();
  await waitFor(() =>
    expect(screen.queryByText("Memuat")).not.toBeInTheDocument(),
  );
});

/** What needs a check, once it is there. */
async function findChecks() {
  const card = await screen.findByRole("region", { name: "Perlu dicek" });
  return (await within(card).findAllByRole("listitem")).map(textOf);
}

/** The products that sold for the most, once they are there. */
async function findBestSellers() {
  const card = await screen.findByRole("region", { name: "Terlaris hari ini" });
  return (await within(card).findAllByRole("rowheader")).map((name) =>
    textOf(name.parentElement!),
  );
}

const checksOfDesign = [
  "2 bahan baku menipisKopi Senja · Kemang",
  "1 bahan baku minusCup plastik 16 oz di Kopi Senja · Kemang",
  "Kasir B belum sinkron 26 jamKopi Senja · Sudirman",
  "Kas shift kurang Rp 20.000Shift Budi Santoso, Kopi Senja · Bintaro",
];
const bestSellersOfDesign = [
  "Es Kopi Susu Gula Aren64 terjualRp 1.408.000",
  "Americano38 terjualRp 684.000",
  "Nasi Goreng Kampung Telur Mata Sapi21 terjualRp 672.000",
  "Croissant Cokelat Almond dengan Taburan Gula Halus19 terjualRp 532.000",
];

test("asks for every list once, and for those of a day when the server has told the day", async () => {
  const { released, release } = hold();
  const { asked, answerSales, queryClient } = openHome({
    // This laptop is four days ahead.
    time: "2026-12-24T07:32:00.000Z",
  });
  apiServer.use(
    http.get(SALES, async () => {
      await released;
      return answerSales();
    }),
  );
  const lists = () =>
    asked.filter((address) => !/auth|tenant/.test(address)).sort();

  const checks = await screen.findByRole("region", { name: "Perlu dicek" });
  const bestSellers = screen.getByRole("region", { name: "Terlaris hari ini" });
  await waitFor(() => expect(queryClient.isFetching()).toBe(1));
  expect(checks).toHaveAttribute("aria-busy", "true");
  expect(bestSellers).toHaveAttribute("aria-busy", "true");
  const listsOfNoDay = [
    `${DEVICES}?page=1&pageSize=200`,
    `${OUTLETS}?page=1&pageSize=200`,
    `${SALES}?businessDateFrom=2026-12-15&businessDateTo=2026-12-26`,
    `${SHIFTS}?status=open&limit=200`,
    `${STOCK_ALERTS}?page=1&pageSize=200`,
  ];
  expect(lists()).toEqual(listsOfNoDay);

  release();

  expect(await findChecks()).toEqual(checksOfDesign);
  expect(await findBestSellers()).toEqual(bestSellersOfDesign);
  expect(lists()).toEqual(
    [
      ...listsOfNoDay,
      `${ITEM_SALES}?businessDateFrom=2026-12-20&businessDateTo=2026-12-20&sort=businessDate&page=1&pageSize=200`,
      `${SHIFTS}?status=closed&businessDateFrom=2026-12-19&businessDateTo=2026-12-20&limit=200`,
    ].sort(),
  );
});

test("without the sales the other parts go by the clock of the browser", async () => {
  openHome();
  apiServer.use(http.get(SALES, () => fail(400, "E-100008")));

  expect((await findChecks())[2]).toBe(
    "Kasir B belum sinkron 27 jamKopi Senja · Sudirman",
  );
  expect(await findBestSellers()).toEqual(bestSellersOfDesign);
});

test("a list that failed before the sales came is asked for again only by its button", async () => {
  const { released, release } = hold();
  const { user, asked, answerSales, queryClient } = openHome();
  apiServer.use(
    http.get(DEVICES, () => fail(400, "E-100008")),
    http.get(SALES, async () => {
      await released;
      return answerSales();
    }),
  );
  const timesAsked = () =>
    asked.filter((address) => address.startsWith(DEVICES)).length;
  await screen.findByRole("region", { name: "Perlu dicek" });
  await waitFor(() => expect(queryClient.isFetching()).toBe(1));

  release();

  expect(await findChecks()).toHaveLength(3);
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  expect(timesAsked()).toBe(1);

  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  await waitFor(() => expect(timesAsked()).toBe(2));
});

test("says that it loads until the last part is there", async () => {
  const { released, release } = hold();
  openHome();
  apiServer.use(
    http.get(ITEM_SALES, async () => {
      await released;
      return ok([], { total: 0 });
    }),
  );

  await findChecks();
  expect(await screen.findByText("Memuat")).toBeInTheDocument();

  release();

  await screen.findByText("Belum ada produk terjual hari ini.");
  await waitFor(() =>
    expect(screen.queryByText("Memuat")).not.toBeInTheDocument(),
  );
});

test("a role that may see none of the lists has no card for them at any time", async () => {
  const { released, release } = hold();
  const { asked, answerSales, queryClient } = openHome({
    user: { permissions: ["reports.view", "outlets.view"] },
  });
  apiServer.use(
    http.get(SALES, async () => {
      await released;
      return answerSales();
    }),
  );
  const checks = () => screen.queryByRole("region", { name: "Perlu dicek" });

  await screen.findByRole("region", { name: "Terlaris hari ini" });
  expect(checks()).not.toBeInTheDocument();

  release();

  expect(await findBestSellers()).toEqual(bestSellersOfDesign);
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  expect(checks()).not.toBeInTheDocument();
  expect(
    asked.filter((address) => /shifts|devices|stock/.test(address)),
  ).toEqual([]);
});

test("a session that ends while every part loads gives one notice", async () => {
  const { router } = openHome();
  apiServer.use(
    ...[OUTLETS, SALES, SHIFTS, DEVICES, STOCK_ALERTS].map((path) =>
      http.get(path, () => fail(401, "E-110006")),
    ),
  );

  expect(
    await screen.findByText("Sesi berakhir. Silakan masuk lagi."),
  ).toBeInTheDocument();
  expect(screen.getAllByRole("alert")).toHaveLength(1);
  expect(router.state.location.href).toBe("/sign-in");
});

test("without an outlet it says when sales will show", async () => {
  openHome({ outlets: [], report: {} });

  expect(
    await screen.findByRole("heading", { level: 2, name: "Belum ada outlet" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Penjualan tampil di sini setelah ada outlet dan kasir mulai jualan.",
    ),
  ).toBeInTheDocument();
  expect(screen.getByText("Minggu, 20 Des 2026")).toBeInTheDocument();
  const page = within(screen.getByRole("main"));
  expect(page.queryByRole("button")).not.toBeInTheDocument();
  expect(page.queryByRole("table")).not.toBeInTheDocument();
  expect(page.queryByText(/Rp/)).not.toBeInTheDocument();
});

test("does not say that there is no outlet before it knows whether an archived one sold today", async () => {
  const { released, release } = hold();
  const { answerSales, queryClient } = openHome({
    outlets: [{ ...kemang, isActive: false }],
  });
  apiServer.use(
    http.get(SALES, async () => {
      await released;
      return answerSales();
    }),
  );
  await screen.findByText("Memuat");
  // Only the sales are still to come.
  await waitFor(() => expect(queryClient.isFetching()).toBe(1));

  expect(screen.queryByText("Belum ada outlet")).not.toBeInTheDocument();

  release();

  expect(await findOutletNames(1)).toEqual([
    expect.stringContaining(kemang.name),
  ]);
});

test("does not say that there is no outlet when nobody knows whether an archived one sold today", async () => {
  const { user, answerSales } = openHome({
    outlets: [{ ...kemang, isActive: false }],
  });
  apiServer.use(http.get(SALES, () => fail(400, "E-100008")));

  await screen.findByRole("heading", { name: "Beranda belum bisa dibuka" });
  expect(screen.queryByText("Belum ada outlet")).not.toBeInTheDocument();

  apiServer.use(http.get(SALES, answerSales));
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(await findOutletNames(1)).toEqual([
    expect.stringContaining(kemang.name),
  ]);
});

test("without the outlets nothing can show, and one try asks for all that failed", async () => {
  const { user, answerSales } = openHome({ outlets: [kemang] });
  const refuse = vi.fn(() => fail(400, "E-100008"));
  apiServer.use(http.get(OUTLETS, refuse), http.get(SALES, refuse));

  const card = await screen.findByRole("alert");
  expect(
    within(card).getByRole("heading", {
      level: 2,
      name: "Beranda belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("region")).not.toBeInTheDocument();
  expect(screen.queryByText("Memuat")).not.toBeInTheDocument();

  const retry = screen.getByRole("button", { name: "Coba lagi" });
  await user.click(retry);
  await waitFor(() => expect(refuse).toHaveBeenCalledTimes(4));
  await waitFor(() => expect(retry).toHaveAccessibleName("Coba lagi"));
  expect(retry).toHaveFocus();

  apiServer.use(
    http.get(OUTLETS, () => ok([kemang], { total: 1 })),
    http.get(SALES, answerSales),
  );
  await user.click(retry);

  expect(await screen.findByText(/Data per 14\.32\./)).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await waitFor(() =>
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus(),
  );
});

/** The lists among the requests, each as often as it was asked for. */
const listsIn = (asked: string[]) =>
  asked
    .map((address) => address.split("?")[0])
    .filter((path) => !/auth|tenant/.test(path))
    .sort();
// The open shifts and the closed ones have the same address.
const figures = [DEVICES, ITEM_SALES, SALES, SHIFTS, SHIFTS, STOCK_ALERTS];
const everyList = [...figures, OUTLETS].sort();

test("coming back asks again for the figures after a minute, and for the outlets after five", async () => {
  const { asked, comeBackAt } = openHome();
  await findBestSellers();
  /** The lists that a return at this time asks for. */
  const listsAskedAt = async (time: string) => {
    await comeBackAt(time);
    return listsIn(asked);
  };

  // The API promises no order of the outlets in a session.
  const outletIds = [sudirman, kemang, denpasar, bintaro].map(({ id }) => id);
  answerHome({ user: { outletIds } });

  expect(await listsAskedAt("2026-12-20T08:32:59.000Z")).toEqual([]);
  expect(await listsAskedAt("2026-12-20T08:33:00.000Z")).toEqual(figures);
  expect(await listsAskedAt("2026-12-20T08:37:00.000Z")).toEqual(everyList);
});

test("coming back asks for every list at once when the session names another outlet", async () => {
  const { asked, comeBackAt } = openHome({ outlets: [bintaro, kemang] });
  await findBestSellers();
  answerHome({ outlets: [bintaro, kemang, sudirman] });

  // By their age alone, all answers of before could still stay.
  await comeBackAt("2026-12-20T08:32:30.000Z");

  await waitFor(() => expect(listsIn(asked)).toEqual(everyList));
});

test("asks for nothing by itself, so that the session of an unattended page can end", async () => {
  const { asked, untilIdle } = openHome();
  // From here on the timers of the page as well.
  vi.useFakeTimers({ shouldAdvanceTime: true, now: Date.now() });
  await findBestSellers();
  await untilIdle();
  asked.length = 0;

  await vi.advanceTimersByTimeAsync(60 * 60 * 1000);

  await untilIdle();
  expect(asked).toEqual([]);
});

test("after midnight in Jakarta it asks for the days around the new date", async () => {
  const { asked, answerSales, comeBackAt } = openHome();
  await screen.findByText(/^Total/);
  const midnight = "2026-12-20T17:00:00.000Z";
  answerSales.mockImplementation(() =>
    ok(salesSummary({ dataAsOf: midnight })),
  );

  await comeBackAt(midnight);

  expect(
    await screen.findByText(/^Senin, 21 Des 2026 · Data per 00\.00/),
  ).toBeInTheDocument();
  expect(asked.filter((address) => address.startsWith(SALES)).at(-1)).toBe(
    `${SALES}?businessDateFrom=2026-12-12&businessDateTo=2026-12-23`,
  );
});

test("keeps the figures when a later request for them fails, until new ones come", async () => {
  const { answerSales, comeBackAt } = openHome({ outlets: [kemang] });
  await screen.findByText(/Data per 14\.32\./);
  const refuse = vi.fn(() => fail(400, "E-100008"));
  apiServer.use(http.get(SALES, refuse));

  await comeBackAt("2026-12-20T08:33:00.000Z");

  expect(refuse).toHaveBeenCalledOnce();
  expect(screen.getByText(/Data per 14\.32\./)).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Coba lagi" }),
  ).not.toBeInTheDocument();

  answerSales.mockReturnValue(
    ok(salesSummary({ dataAsOf: "2026-12-20T08:33:00.000Z" })),
  );
  apiServer.use(http.get(SALES, answerSales));
  window.dispatchEvent(new Event("visibilitychange"));

  expect(await screen.findByText(/Data per 15\.33\./)).toBeInTheDocument();
});

test("no till seems silent while the new sales stand beside the tills of the day before", async () => {
  const { answerSales, untilIdle } = openHome({ outlets: [kemang] });
  await screen.findByText("Baru saja");
  await untilIdle();
  const { released, release } = hold();
  apiServer.use(
    http.get(DEVICES, async () => {
      await released;
      return ok([device(kemang, { lastSyncAt: "2026-12-21T07:30:00.000Z" })], {
        total: 1,
      });
    }),
  );
  answerSales.mockImplementation(() =>
    ok(salesSummary({ dataAsOf: "2026-12-21T07:32:00.000Z" })),
  );

  vi.setSystemTime("2026-12-21T08:32:00.000Z");
  window.dispatchEvent(new Event("visibilitychange"));

  await screen.findByText(/^Senin, 21 Des 2026 · Data per 14\.32\./);
  expect(screen.getByText("Baru saja")).toBeInTheDocument();

  release();

  expect(await screen.findByText("2 menit lalu")).toBeInTheDocument();
});

test("a till that fell silent shows although the new sales failed", async () => {
  const { comeBackAt } = openHome({ outlets: [kemang] });
  apiServer.use(
    http.get(DEVICES, () =>
      ok([device(kemang, { lastSyncAt: "2026-12-19T12:32:00.000Z" })], {
        total: 1,
      }),
    ),
  );
  await screen.findByText("19 jam lalu");
  apiServer.use(http.get(SALES, () => fail(400, "E-100008")));

  await comeBackAt("2026-12-20T15:32:00.000Z");

  expect(screen.getByText(/Data per 14\.32\./)).toBeInTheDocument();
  expect(screen.getByText("26 jam lalu")).toBeInTheDocument();
  expect(await findChecks()).toContain(
    "Kasir A belum sinkron 26 jamKopi Senja · Kemang",
  );
});

const outletField = () => screen.getByRole("button", { name: /Outlet$/ });
const findOutletNames = async (count: number) => {
  const table = within(
    await screen.findByRole("table", { name: "Per outlet hari ini" }),
  );
  await waitFor(() =>
    expect(table.getAllByRole("rowheader")).toHaveLength(count),
  );
  return table.getAllByRole("rowheader").map(textOf);
};

test("a chosen outlet stays in the address and asks only for its best sellers", async () => {
  const { user, router, asked, queryClient } = openHome();
  await findBestSellers();
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  asked.length = 0;
  expect(outletField()).toHaveTextContent("Semua outlet");

  await user.click(outletField());
  expect(
    screen.getAllByRole("option").map(({ textContent }) => textContent),
  ).toEqual([
    "Semua outlet",
    ...[bintaro, denpasar, kemang, sudirman].map(({ name }) => name),
  ]);
  await user.click(screen.getByRole("option", { name: kemang.name }));

  expect(await screen.findByText(/^Total\sRp\s9\.244\.000$/)).toBeVisible();
  expect(screen.getByText(/^63$/, { selector: "dd" })).toBeInTheDocument();
  expect(await findOutletNames(1)).toEqual([
    expect.stringContaining(kemang.name),
  ]);
  expect(outletField()).toHaveTextContent(kemang.name);
  expect(router.state.location.href).toBe(`/?outletId=${kemang.id}`);
  expect(await findChecks()).toEqual(checksOfDesign.slice(0, 2));
  expect(await findBestSellers()).toEqual([
    "Es Kopi Susu Gula Aren34 terjualRp 748.000",
    "Americano38 terjualRp 684.000",
  ]);

  await user.click(outletField());
  await user.click(screen.getByRole("option", { name: "Semua outlet" }));

  await findOutletNames(4);
  expect(await findChecks()).toEqual(checksOfDesign);
  expect(await findBestSellers()).toEqual(bestSellersOfDesign);
  expect(router.state.location.href).toBe("/");
  expect(router.history.length).toBe(1);
  expect(asked).toEqual([
    `${ITEM_SALES}?businessDateFrom=2026-12-20&businessDateTo=2026-12-20&outletId=${kemang.id}&sort=-itemsAmount&pageSize=4`,
  ]);
});

test.each([
  { writing: "as the app writes it", id: sudirman.id },
  { writing: "in capitals", id: sudirman.id.toUpperCase() },
])("opens with the outlet of the address, $writing", async ({ id }) => {
  const { router } = openHome({ url: `/?outletId=${id}` });

  expect(await findOutletNames(1)).toEqual([
    expect.stringContaining(sudirman.name),
  ]);
  expect(outletField()).toHaveTextContent(sudirman.name);
  expect(router.state.location.href).toBe(`/?outletId=${sudirman.id}`);
});

test("the field has its place while the outlets load, and after they failed", async () => {
  const { released, release } = hold();
  openHome({ url: `/?outletId=${kemang.id}` });
  apiServer.use(
    http.get(OUTLETS, async () => {
      await released;
      return fail(400, "E-100008");
    }),
  );

  await screen.findByText("Memuat");
  expect(outletField()).toBeDisabled();
  // Nobody knows the name yet, and "Semua outlet" would be wrong.
  expect(outletField()).toHaveTextContent(/^$/);

  release();

  await screen.findByRole("alert");
  expect(outletField()).toBeDisabled();
});

test("an outlet of somebody else shows no figures, and another can be chosen", async () => {
  const { user } = openHome({ url: `/?outletId=${session().outletIds[0]}` });

  expect(
    await screen.findByRole("heading", {
      level: 2,
      name: "Kamu tidak punya akses ke outlet ini",
    }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Outlet ini tidak termasuk outlet yang kamu kelola. Pilih outlet lain, atau minta pemilik usaha menambahkannya.",
    ),
  ).toBeInTheDocument();
  await waitFor(() => expect(outletField()).toBeEnabled());
  expect(outletField()).toHaveTextContent(/^$/);
  expect(screen.queryByText(/Rp/)).not.toBeInTheDocument();
  expect(screen.getByText("Minggu, 20 Des 2026")).toBeInTheDocument();

  await user.click(outletField());
  await user.click(screen.getByRole("option", { name: "Semua outlet" }));

  await findOutletNames(4);
});

test("a person with one outlet leaves the one of somebody else by a link", async () => {
  const { user, router } = openHome({
    url: `/?outletId=${sudirman.id}`,
    outlets: [kemang],
  });

  // Nothing to choose, so the text does not send the person to a select.
  expect(
    await screen.findByText(
      "Outlet ini tidak termasuk outlet yang kamu kelola. Minta pemilik usaha menambahkannya.",
    ),
  ).toBeInTheDocument();
  const link = screen.getByRole("link", { name: "Ke Beranda" });
  expect(link).not.toHaveAttribute("aria-current");
  await user.click(link);

  await findOutletNames(1);
  expect(router.state.location.href).toBe("/");
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test.each([
  { choice: "a text that is no id", outletId: "semua", href: "/" },
  {
    choice: "an own outlet that is archived",
    outletId: sudirman.id,
    href: `/?outletId=${sudirman.id}`,
  },
])("$choice in the address is no choice", async ({ outletId, href }) => {
  const { router } = openHome({
    url: `/?outletId=${outletId}`,
    outlets: [bintaro, kemang, { ...sudirman, isActive: false }],
    report: {},
  });

  await findOutletNames(2);
  expect(outletField()).toHaveTextContent("Semua outlet");
  await waitFor(() => expect(router.state.location.href).toBe(href));
});

test("offers no choice when one outlet is active", async () => {
  openHome({ outlets: [kemang, { ...sudirman, isActive: false }] });

  expect(await findOutletNames(2)).toHaveLength(2);
  expect(
    screen.queryByRole("button", { name: /Outlet$/ }),
  ).not.toBeInTheDocument();
});
