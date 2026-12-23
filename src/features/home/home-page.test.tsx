import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { openHome } from "../../testing/open-home.tsx";
import { renderApp } from "../../testing/render-app.tsx";
import {
  bintaro,
  denpasar,
  kemang,
  salesSummary,
} from "../../testing/sales.ts";
import { session } from "../../testing/session.ts";
import { staff } from "../../testing/tenant.ts";

const OUTLETS = "/api/outlets";
const SALES = "/api/reports/sales-summary";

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

test("asks again when the person comes back later, and keeps the figures when that fails", async () => {
  const { answerSales, queryClient } = openHome({ outlets: [kemang] });
  await screen.findByText(/Data per 14\.32\./);
  const isAsking = () => queryClient.isFetching({ queryKey: [SALES] }) > 0;
  const refuse = vi.fn(() => fail(400, "E-100008"));
  apiServer.use(http.get(SALES, refuse));

  window.dispatchEvent(new Event("visibilitychange"));
  expect(isAsking()).toBe(false);
  vi.setSystemTime("2026-12-20T08:33:00.000Z");
  window.dispatchEvent(new Event("visibilitychange"));

  await waitFor(() => expect(refuse).toHaveBeenCalledOnce());
  await waitFor(() => expect(isAsking()).toBe(false));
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
