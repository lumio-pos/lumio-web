import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { answerHome, openHome } from "../../testing/open-home.tsx";
import { renderApp } from "../../testing/render-app.tsx";
import {
  bintaro,
  denpasar,
  kemang,
  salesSummary,
  sudirman,
} from "../../testing/sales.ts";
import { session } from "../../testing/session.ts";
import { staff } from "../../testing/tenant.ts";

const OUTLETS = "/api/outlets";
const SALES = "/api/reports/sales-summary";
const SHIFTS = "/api/shifts";
const DEVICES = "/api/devices";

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
  expect(screen.queryByText("Memuat")).not.toBeInTheDocument();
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

test("coming back asks again for the figures after a minute, and for the outlets after five", async () => {
  const { asked, comeBackAt } = openHome();
  await screen.findByText(/^Total/);
  /** The lists that a return at this time asks for. */
  const listsAskedAt = async (time: string) => {
    await comeBackAt(time);
    return listsIn(asked);
  };

  // The API promises no order of the outlets in a session.
  const outletIds = [sudirman, kemang, denpasar, bintaro].map(({ id }) => id);
  answerHome({ user: { outletIds } });

  expect(await listsAskedAt("2026-12-20T08:32:59.000Z")).toEqual([]);
  expect(await listsAskedAt("2026-12-20T08:33:00.000Z")).toEqual([
    DEVICES,
    SALES,
    SHIFTS,
  ]);
  expect(await listsAskedAt("2026-12-20T08:37:00.000Z")).toEqual([
    DEVICES,
    OUTLETS,
    SALES,
    SHIFTS,
  ]);
});

test("coming back asks for every list at once when the session names another outlet", async () => {
  const { asked, comeBackAt } = openHome({ outlets: [kemang] });
  await screen.findByText(/^Total/);
  answerHome({ outlets: [kemang, sudirman] });

  // By their age alone, all answers of before could still stay.
  await comeBackAt("2026-12-20T08:32:30.000Z");

  await waitFor(() =>
    expect(listsIn(asked)).toEqual([DEVICES, OUTLETS, SALES, SHIFTS]),
  );
});

test("asks for nothing by itself, so that the session of an unattended page can end", async () => {
  const { asked, untilIdle } = openHome();
  // From here on the timers of the page as well.
  vi.useFakeTimers({ shouldAdvanceTime: true, now: Date.now() });
  await screen.findByText(/^Total/);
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

const outletField = () => screen.getByRole("button", { name: /Outlet$/ });
const findOutletNames = async (count: number) => {
  await waitFor(() =>
    expect(screen.getAllByRole("rowheader")).toHaveLength(count),
  );
  return screen.getAllByRole("rowheader").map(({ textContent }) => textContent);
};

test("a chosen outlet stays in the address and asks for nothing new", async () => {
  const { user, router, answerSales } = openHome();
  await screen.findByText(/^Total/);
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

  await user.click(outletField());
  await user.click(screen.getByRole("option", { name: "Semua outlet" }));

  await findOutletNames(4);
  expect(router.state.location.href).toBe("/");
  expect(router.history.length).toBe(1);
  expect(answerSales).toHaveBeenCalledOnce();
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
