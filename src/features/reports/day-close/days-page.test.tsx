import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import { weekSummaries } from "../../../testing/day-close.ts";
import { hold } from "../../../testing/hold.ts";
import { openDayClose } from "../../../testing/open-day-close.ts";
import { textOf } from "../../../testing/open-home.tsx";
import { bintaro, denpasar, kemang, outlet } from "../../../testing/outlets.ts";
import { without } from "../../../testing/permissions.ts";

const daysOf = ({ id }: { id: string }) =>
  `/api/outlets/${id}/day-close-reports`;
const requestsIn = (asked: string[]) =>
  asked.filter((address) => address.includes("day-close-reports"));
const findTable = () => screen.findByRole("table", { name: "Laporan" });

/** The texts of the rows, once the days are there. */
async function findRows() {
  const names = await within(await findTable()).findAllByRole("rowheader");
  return names.map((name) =>
    [...(name.parentElement?.children ?? [])].map(textOf),
  );
}

test("shows the business days of the first outlet, and why one can still change", async () => {
  const { router, asked } = openDayClose("/reports/day-close");

  expect(await findRows()).toEqual([
    [
      "Min, 20 DesHari ini · 1 shift masih buka",
      "Belum lengkap",
      "Rp 520.000",
      "Rp 600.000",
      "Rp 1.120.000",
      "—",
      "",
    ],
    [
      "Sab, 19 Des1 shift buka · Kasir B belum sinkron",
      "Belum lengkap",
      "Rp 1.240.000",
      "Rp 1.384.000",
      "Rp 2.624.000",
      "—",
      "",
    ],
    [
      "Jum, 18 Des",
      "Lengkap",
      "Rp 1.050.000",
      "Rp 1.260.000",
      "Rp 2.310.000",
      "Rp 0",
      "",
    ],
    [
      "Kam, 17 Des",
      "Lengkap",
      "Rp 905.000",
      "Rp 1.080.000",
      "Rp 1.985.000",
      "+Rp 5.000",
      "",
    ],
    [
      "Rab, 16 Des",
      "Lengkap",
      "Rp 990.000",
      "Rp 1.150.000",
      "Rp 2.140.000",
      "−Rp 12.000",
      "",
    ],
    [
      "Sel, 15 Des",
      "Lengkap",
      "Rp 830.000",
      "Rp 1.040.000",
      "Rp 1.870.000",
      "Rp 0",
      "",
    ],
    [
      "Sen, 14 Des",
      "Lengkap",
      "Rp 925.000",
      "Rp 1.080.000",
      "Rp 2.005.000",
      "Rp 0",
      "",
    ],
  ]);
  expect(requestsIn(asked)).toEqual([
    `${daysOf(bintaro)}?businessDateFrom=2026-12-14&businessDateTo=2026-12-20&pageSize=93`,
  ]);
  expect(router.state.location.search).toEqual({});
  expect(screen.getByRole("link", { name: "Tutup hari" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(
    screen.queryByRole("button", { name: /Unduh CSV/ }),
  ).not.toBeInTheDocument();
});

test("is always about one outlet, and keeps the choice for the other tabs", async () => {
  const { user, router, asked } = openDayClose("/reports/day-close");
  await findRows();
  const select = screen.getByRole("button", { name: /Outlet$/ });
  expect(select).toHaveTextContent(bintaro.name);

  await user.click(select);
  const options = await screen.findAllByRole("option");
  expect(options.map(textOf)).not.toContain("Semua outlet");
  await user.click(screen.getByRole("option", { name: kemang.name }));

  await waitFor(() =>
    expect(requestsIn(asked).at(-1)).toContain(daysOf(kemang)),
  );
  expect(router.state.location.search).toEqual({ outletId: kemang.id });
  expect(screen.getByRole("link", { name: "Penjualan" })).toHaveAttribute(
    "href",
    `/reports?outletId=${kemang.id}`,
  );
});

test("without a choice an archived outlet is not the first", async () => {
  const closed = outlet(denpasar.id, { name: "A", isActive: false });
  const { asked } = openDayClose("/reports/day-close", {
    outlets: [closed, kemang],
  });

  await findRows();

  expect(requestsIn(asked)).toHaveLength(1);
  expect(requestsIn(asked)[0]).toContain(daysOf(kemang));
});

test("today is the date of the outlet", async () => {
  const { asked } = openDayClose(
    `/reports/day-close?outletId=${denpasar.id}`,
    // In Denpasar the 21st has begun half an hour ago.
    { time: new Date("2026-12-20T16:30:00.000Z") },
  );

  await findRows();

  expect(requestsIn(asked)).toEqual([
    `${daysOf(denpasar)}?businessDateFrom=2026-12-15&businessDateTo=2026-12-21&pageSize=93`,
  ]);
});

test.each([
  {
    of: "both dates",
    search: "?from=2026-12-20&to=2026-12-21",
    first: "2026-12-20",
  },
  {
    of: "the later date",
    search: "?from=2026-12-21&to=2026-12-21",
    first: "2026-12-20",
  },
  {
    of: "a week",
    search: "?from=2026-12-15&to=2026-12-21",
    first: "2026-12-15",
  },
])(
  "$of of all outlets end today where the next date has not begun",
  async ({ search, first }) => {
    // The 21st has begun in Denpasar and not in Bintaro.
    const { router, asked } = openDayClose(`/reports/day-close${search}`, {
      time: new Date("2026-12-20T16:30:00.000Z"),
    });

    const [[name]] = await findRows();

    expect(name).toMatch(/^Min, 20 DesHari ini/);
    expect(requestsIn(asked)).toEqual([
      `${daysOf(bintaro)}?businessDateFrom=${first}&businessDateTo=2026-12-20&pageSize=93`,
    ]);
    // The other tabs still show the dates that were chosen.
    expect(router.state.location.search).toMatchObject({ to: "2026-12-21" });
  },
);

test("a day that has begun for the API stays, also when it has in other outlets", async () => {
  const { asked } = openDayClose(
    `/reports/day-close?outletId=${bintaro.id}&from=2026-12-20&to=2026-12-21`,
    {
      // The browser is behind the API, for which it is after midnight in Bintaro.
      time: new Date("2026-12-20T16:57:00.000Z"),
      outlets: [{ ...bintaro, currentBusinessDate: "2026-12-21" }, denpasar],
    },
  );

  await findRows();

  expect(requestsIn(asked)).toEqual([
    `${daysOf(bintaro)}?businessDateFrom=2026-12-20&businessDateTo=2026-12-21&pageSize=93`,
  ]);
});

test.each([
  {
    of: "a range",
    search: "",
    first: "2026-12-14",
    last: "2026-12-19",
    names: ["Sab, 19 Des", "Jum, 18 Des"],
  },
  {
    of: "today alone",
    search: "?from=2026-12-20&to=2026-12-20",
    first: "2026-12-19",
    last: "2026-12-19",
    names: ["Sab, 19 Des"],
  },
  {
    of: "tomorrow",
    search: "?from=2026-12-21&to=2026-12-21",
    first: "2026-12-20",
    last: "2026-12-20",
    names: ["Min, 20 Des"],
  },
])(
  "$of ends a day earlier when the date has not begun for the API",
  async ({ search, first, last, names }) => {
    const { asked } = openDayClose(`/reports/day-close${search}`);
    apiServer.use(
      http.get(daysOf(bintaro), ({ request }) =>
        new URL(request.url).searchParams.get("businessDateTo") === last
          ? undefined
          : fail(400, "E-100008"),
      ),
    );

    const rows = await findRows();

    expect(requestsIn(asked)).toHaveLength(2);
    expect(requestsIn(asked)[1]).toContain(
      `businessDateFrom=${first}&businessDateTo=${last}`,
    );
    expect(rows.map(([name]) => name).slice(0, names.length)).toEqual([
      `${names[0]}Hari ini · 1 shift masih buka`,
      ...names.slice(1),
    ]);
  },
);

test("a refusal of past days is not taken for a date that has not begun", async () => {
  const { asked } = openDayClose(
    "/reports/day-close?from=2026-12-14&to=2026-12-18",
  );
  apiServer.use(http.get(daysOf(bintaro), () => fail(400, "E-100008")));

  expect(
    await screen.findByRole("heading", {
      name: "Tutup hari belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  expect(requestsIn(asked)).toHaveLength(1);
});

test("a day without an open shift is only still running", async () => {
  openDayClose("/reports/day-close?from=2026-12-20&to=2026-12-20");
  const [today] = weekSummaries;
  apiServer.use(
    http.get(daysOf(bintaro), () => ok([{ ...today, openShiftCount: 0 }])),
  );

  const [[name]] = await findRows();

  expect(name).toBe("Min, 20 DesHari ini, masih berjalan");
});

test("a past day tells apart a shift and tablets", async () => {
  openDayClose("/reports/day-close?from=2026-12-18&to=2026-12-19");
  const [, saturday, friday] = weekSummaries;
  apiServer.use(
    http.get(daysOf(bintaro), () =>
      ok([
        {
          ...saturday,
          openShiftCount: 2,
          pendingDeviceCount: 0,
          pendingDeviceNames: [],
        },
        {
          ...friday,
          isComplete: false,
          pendingDeviceCount: 3,
          pendingDeviceNames: ["Kasir A", "Kasir B", "Kasir C"],
        },
      ]),
    ),
  );

  const rows = await findRows();

  expect(rows.map(([name, status]) => [name, status])).toEqual([
    ["Sab, 19 Des2 shift buka", "Belum lengkap"],
    ["Jum, 18 Des3 tablet belum sinkron", "Belum lengkap"],
  ]);
});

test.each([
  [2, ["Kasir A", "Kasir B"], "Kasir A dan Kasir B belum sinkron"],
  [2, ["Kasir A"], "2 tablet belum sinkron"],
  [1, [" "], "1 tablet belum sinkron"],
  [1, [], "1 tablet belum sinkron"],
])("%i tablets with the names %j read as %s", async (count, names, text) => {
  openDayClose("/reports/day-close?from=2026-12-18&to=2026-12-18");
  const [, , friday] = weekSummaries;
  apiServer.use(
    http.get(daysOf(bintaro), () =>
      ok([
        {
          ...friday,
          isComplete: false,
          pendingDeviceCount: count,
          pendingDeviceNames: names,
        },
      ]),
    ),
  );

  const [[name]] = await findRows();

  expect(name).toBe(`Jum, 18 Des${text}`);
});

test("a day opens and leads back to the dates of the list", async () => {
  const { user, router } = openDayClose(
    `/reports/day-close?outletId=${bintaro.id}&from=2026-12-16&to=2026-12-19`,
  );
  await findRows();

  await user.click(screen.getByRole("link", { name: "Sab, 19 Des" }));
  expect(
    await screen.findByRole("heading", { name: "Sab, 19 Des 2026", level: 1 }),
  ).toHaveFocus();
  expect(router.state.location.pathname).toBe(
    `/reports/day-close/${bintaro.id}/2026-12-19`,
  );
  await user.click(screen.getByRole("link", { name: "Tutup hari" }));

  await findRows();
  expect(router.state.location.search).toEqual({
    outletId: bintaro.id,
    from: "2026-12-16",
    to: "2026-12-19",
  });
});

test("a day still knows the dates after its payments", async () => {
  const days = `/reports/day-close?outletId=${bintaro.id}&from=2026-12-16&to=2026-12-19`;
  const { user } = openDayClose(days);
  await findRows();

  await user.click(screen.getByRole("link", { name: "Sab, 19 Des" }));
  await user.click(
    await screen.findByRole("link", { name: /pembayaran non-tunai$/ }),
  );
  await user.click(
    await screen.findByRole("link", { name: "Sab, 19 Des 2026" }),
  );

  expect(
    await screen.findByRole("link", { name: "Tutup hari" }),
  ).toHaveAttribute("href", days);
});

test("another range shows no day of the one before", async () => {
  const { user } = openDayClose("/reports/day-close");
  await findRows();
  const { released, release } = hold();
  apiServer.use(
    http.get(daysOf(bintaro), async () => {
      await released;
      return undefined;
    }),
  );

  await user.click(screen.getByRole("button", { name: /Tanggal$/ }));
  await user.click(await screen.findByRole("button", { name: "Kemarin" }));

  await waitFor(() =>
    expect(screen.queryByText("Sen, 14 Des")).not.toBeInTheDocument(),
  );
  expect(await findTable()).toHaveAttribute("aria-busy", "true");
  release();
  expect(await findRows()).toHaveLength(1);
});

test("days that do not come can be asked for again", async () => {
  let isBroken = true;
  const { user } = openDayClose("/reports/day-close");
  apiServer.use(
    http.get(daysOf(bintaro), () =>
      isBroken ? fail(400, "E-100005") : undefined,
    ),
  );

  expect(
    await screen.findByRole("heading", {
      name: "Tutup hari belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  isBroken = false;
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(await findRows()).toHaveLength(7);
});

test("a role that sees only the days lands on them", async () => {
  const { router, asked } = openDayClose(
    `/reports?outletId=${kemang.id}&from=2026-12-14&to=2026-12-15`,
    {
      user: {
        permissions: without("reports.view", "reports.export", "sales.view"),
      },
    },
  );

  expect(await findRows()).toHaveLength(2);

  expect(router.state.location).toMatchObject({
    pathname: "/reports/day-close",
    search: { outletId: kemang.id, from: "2026-12-14", to: "2026-12-15" },
  });
  expect(screen.queryByRole("link", { name: "Penjualan" })).toBeNull();
  expect(asked.filter((address) => address.startsWith("/api/reports"))).toEqual(
    [],
  );
});

test("a role without the days has no tab for them", async () => {
  openDayClose("/reports", {
    user: { permissions: without("day-close-reports.view") },
  });

  expect(
    await screen.findByRole("link", { name: "Per produk" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "Tutup hari" }),
  ).not.toBeInTheDocument();
});

test("a role without the days cannot open the list, and nothing is asked", async () => {
  const { asked, untilIdle } = openDayClose("/reports/day-close", {
    user: { permissions: without("day-close-reports.view") },
  });

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Laporan",
    }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(requestsIn(asked)).toEqual([]);
});
