import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, expect, test, vi } from "vitest";
import { apiServer, fail } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { openReport } from "../../testing/open-report.ts";
import { bintaro, kemang } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import { session } from "../../testing/session.ts";

const EXPORT = "/api/reports/:report/export";
const table = "businessDate,outletName\r\n2026-12-20,Kopi Senja\r\n";

const saved: { name: string; content: Blob }[] = [];

beforeEach(() => {
  saved.length = 0;
  // jsdom makes no address for a file and saves none.
  let content = new Blob();
  URL.createObjectURL = (file) => {
    content = file as Blob;
    return "blob:file";
  };
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push({ name: this.download, content });
  });
});

function csv(content = table) {
  return new HttpResponse(content, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="sales_summary.csv"',
    },
  });
}

const findDownload = () => screen.findByRole("button", { name: /Unduh CSV/ });
const exportsIn = (asked: string[]) =>
  asked.filter((address) => address.includes("/export"));

test.each([
  { url: "/reports", report: "sales_summary" },
  { url: "/reports/items", report: "item_sales" },
])(
  "$url saves the file $report of its dates and its outlet",
  async ({ url, report }) => {
    const { released, release } = hold();
    const { user, asked } = openReport(
      `${url}?outletId=${kemang.id}&from=2026-12-16&to=2026-12-20`,
    );
    apiServer.use(
      http.get(EXPORT, async () => {
        await released;
        return csv();
      }),
    );
    await screen.findByRole("rowheader", { name: /Total|Americano/ });

    const button = await findDownload();
    await user.click(button);
    expect(await within(button).findByLabelText("Memuat")).toBeVisible();
    expect(button).toHaveFocus();
    await user.click(button);
    release();

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].name).toBe("sales_summary.csv");
    expect(await saved[0].content.text()).toBe(table);
    expect(exportsIn(asked)).toEqual([
      `/api/reports/${report}/export?businessDateFrom=2026-12-16&businessDateTo=2026-12-20&outletId=${kemang.id}`,
    ]);
    expect(button).toHaveAccessibleName("Unduh CSV");
    expect(button).toHaveFocus();
  },
);

test("a double click asks for one file", async () => {
  const { asked } = openReport("/reports");
  apiServer.use(http.get(EXPORT, () => csv()));
  const button = await findDownload();
  await waitFor(() => expect(button).toBeEnabled());

  // Both presses before the page can show that the first one counts.
  act(() => {
    button.click();
    button.click();
  });

  await waitFor(() => expect(saved).not.toHaveLength(0));
  expect(exportsIn(asked)).toHaveLength(1);
});

test.each([
  {
    failure: "breaks off",
    answer: () => csv(table.slice(0, -10)),
    text: "Unduhan terputus. Coba lagi.",
  },
  {
    failure: "gets no answer",
    answer: () => HttpResponse.error(),
    text: "Unduhan terputus. Coba lagi.",
  },
  {
    failure: "has to wait for another one",
    answer: () => fail(503, "E-600003", { retryAfterSeconds: 30 }),
    text: "Unduhan lain masih berjalan. Coba lagi sebentar lagi.",
  },
  {
    failure: "comes back as the page of a proxy",
    answer: () => HttpResponse.html("<h1>Proxy</h1>", { status: 502 }),
    text: "Lumio sedang ada gangguan. Coba lagi beberapa menit lagi.",
  },
])(
  "a file that $failure is not saved, and the page says so",
  async ({ answer, text }) => {
    let isBroken = true;
    const { user } = openReport("/reports");
    apiServer.use(http.get(EXPORT, () => (isBroken ? answer() : csv())));

    await user.click(await findDownload());

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(saved).toEqual([]);

    isBroken = false;
    await user.click(await findDownload());

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(screen.queryByText(text)).not.toBeInTheDocument();
  },
);

test("who leaves the page gives the file up", async () => {
  const { released, release } = hold();
  const { user, untilIdle } = openReport("/reports");
  let isGivenUp = false;
  apiServer.use(
    http.get(EXPORT, async ({ request }) => {
      request.signal.addEventListener("abort", () => (isGivenUp = true));
      await released;
      return csv();
    }),
  );
  await user.click(await findDownload());

  await user.click(screen.getByRole("link", { name: "Per produk" }));
  await screen.findByRole("rowheader", { name: "Americano" });

  await waitFor(() => expect(isGivenUp).toBe(true));
  release();
  await untilIdle();
  expect(saved).toEqual([]);
  expect(screen.getByRole("button", { name: "Unduh CSV" })).toBeEnabled();
});

test("without the right to export there is no button", async () => {
  openReport("/reports", { user: { permissions: without("reports.export") } });

  await screen.findByRole("rowheader", { name: /^Total/ });

  expect(
    screen.queryByRole("button", { name: /Unduh CSV/ }),
  ).not.toBeInTheDocument();
});

test.each(["/reports", "/reports/items"])(
  "%s has no file when nothing was sold",
  async (url) => {
    openReport(url, { sales: [], items: [] });

    await screen.findByRole("heading", {
      name: "Belum ada penjualan di rentang ini",
    });

    expect(
      screen.queryByRole("button", { name: /Unduh CSV/ }),
    ).not.toBeInTheDocument();
  },
);

test("the button waits for the outlets, which say what today is", async () => {
  const { released, release } = hold();
  openReport("/reports", { outlets: [bintaro, kemang] });
  apiServer.use(
    http.get("/api/outlets", async () => {
      await released;
      return undefined;
    }),
  );

  expect(await findDownload()).toBeDisabled();
  release();
  await waitFor(async () => expect(await findDownload()).toBeEnabled());
});

test("a business that may only read can take its files along", async () => {
  const { subscriptionStatus } = session();
  const { user } = openReport("/reports", {
    user: {
      subscriptionStatus: {
        ...subscriptionStatus,
        state: "read_only",
        sellingAllowed: false,
      },
    },
  });
  apiServer.use(http.get(EXPORT, () => csv()));

  await user.click(await findDownload());

  await waitFor(() => expect(saved).toHaveLength(1));
});
