import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import type {
  Device,
  Permission,
  Shift,
  StockAlert,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { device } from "../../testing/devices.ts";
import { hold } from "../../testing/hold.ts";
import { inRouter } from "../../testing/in-router.tsx";
import {
  bintaro,
  denpasar,
  kemang,
  low,
  negative,
  outlets,
  stockAlert,
  sudirman,
} from "../../testing/home.ts";
import { minutesAgo, now } from "../../testing/now.ts";
import { renderPart } from "../../testing/render-part.tsx";
import { session } from "../../testing/session.ts";
import { closedShift } from "../../testing/shifts.ts";
import { AttentionCard } from "./attention-card.tsx";
import type { HomeOutlet } from "./outlets.ts";

// The server is at the time of the design, whatever the clock here says.
const serverLead = now.getTime() - Date.now();

const silentTill = device(sudirman, {
  id: "silent",
  name: "Kasir B",
  lastSyncAt: minutesAgo(26 * 60),
});

type Answers = {
  alerts?: StockAlert[];
  devices?: Device[];
  shifts?: Shift[];
  /** The lists that go on after what the test answers. */
  isLong?: boolean;
};

/** Answers the three lists and keeps the address of each request. */
function answerLists({
  alerts = [],
  devices = [],
  shifts = [],
  isLong = false,
}: Answers = {}) {
  const asked: string[] = [];
  const keep = (request: Request) => {
    const { pathname, search } = new URL(request.url);
    asked.push(`${pathname}${search}`);
  };
  // Five pages are read, and the rows are all on the first.
  const page = <Row,>(request: Request, rows: Row[]) =>
    new URL(request.url).searchParams.get("page") === "1" ? rows : [];
  const total = isLong ? 1001 : 1;
  apiServer.use(
    http.get("/api/stock-alerts", ({ request }) => {
      keep(request);
      return ok(page(request, alerts), { total });
    }),
    http.get("/api/devices", ({ request }) => {
      keep(request);
      return ok(page(request, devices), { total });
    }),
    http.get("/api/shifts", ({ request }) => {
      keep(request);
      return ok(shifts, { hasMore: isLong });
    }),
  );
  return asked;
}

const allThree: Permission[] = ["stock.view", "devices.view", "shifts.view"];

function renderCard({
  permissions = allThree,
  inView = outlets,
}: { permissions?: Permission[]; inView?: HomeOutlet[] } = {}) {
  return renderPart(
    inRouter(
      <AttentionCard
        outlets={inView}
        serverLead={serverLead}
        session={session({ permissions })}
      />,
    ),
  );
}

/** The title and the detail of every row. */
async function findRows() {
  const items = await screen.findAllByRole("listitem");
  return items.map((item) => {
    const lines = [...item.querySelectorAll("div > div")].slice(-2);
    return lines.map((line) => line.textContent.replaceAll("\u00a0", " "));
  });
}

test("shows one row for each kind, in the order of the design", async () => {
  const asked = answerLists({
    alerts: [
      stockAlert(kemang, "Cup plastik 16 oz", negative),
      stockAlert(kemang, "Gula aren", low),
      stockAlert(kemang, "Susu segar", low),
    ],
    devices: [device(kemang), silentTill],
    shifts: [
      closedShift(bintaro, -20_000),
      closedShift(kemang, 0),
      closedShift(sudirman, null),
    ],
  });
  renderCard();

  expect(await findRows()).toEqual([
    ["2 bahan baku menipis", "Kopi Senja · Kemang"],
    ["1 bahan baku minus", "Cup plastik 16 oz di Kopi Senja · Kemang"],
    ["Kasir B belum sinkron 26 jam", "Kopi Senja · Sudirman"],
    ["Kas shift kurang Rp 20.000", "Shift Budi Santoso, Kopi Senja · Bintaro"],
  ]);
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(asked.sort()).toEqual([
    "/api/devices?page=1&pageSize=200",
    "/api/shifts?status=closed&businessDateFrom=2026-12-19&businessDateTo=2026-12-20&limit=200",
    "/api/stock-alerts?page=1&pageSize=200",
  ]);
});

test("counts the records of a kind and their outlets", async () => {
  answerLists({
    alerts: [
      stockAlert(bintaro, "Gula aren", low),
      stockAlert(bintaro, "Teh", { isLow: false, isNegative: true }),
      stockAlert(denpasar, "Kopi", negative),
      stockAlert(kemang, "Susu", negative),
    ],
    devices: [
      silentTill,
      device(sudirman, { name: "Kasir C", lastSyncAt: minutesAgo(5000) }),
    ],
    shifts: [closedShift(bintaro, 5_000), closedShift(kemang, -1_000)],
  });
  renderCard();

  expect(await findRows()).toEqual([
    ["1 bahan baku menipis", "Gula aren di Kopi Senja · Bintaro"],
    ["3 bahan baku minus", "Kopi Senja · Bintaro dan 2 outlet lain"],
    ["2 perangkat belum sinkron", "Kopi Senja · Sudirman"],
    ["Selisih kas di 2 shift", "2 outlet"],
  ]);
});

test("calls it stock when a product is among the items", async () => {
  const product = (alert: StockAlert) => ({ ...alert, isIngredient: false });
  answerLists({
    alerts: [
      stockAlert(kemang, "Gula aren", low),
      product(stockAlert(kemang, "Croissant", low)),
      product(stockAlert(kemang, "Air mineral", negative)),
    ],
  });
  renderCard({ permissions: ["stock.view"] });

  expect((await findRows()).map(([title]) => title)).toEqual([
    "2 stok menipis",
    "1 stok minus",
  ]);
});

/** The addresses that the rows lead to. */
const targets = () =>
  screen.queryAllByRole("link").map((link) => link.getAttribute("href"));

test("a row leads to its records", async () => {
  answerLists({
    alerts: [
      stockAlert(bintaro, "Gula aren", low),
      stockAlert(kemang, "Teh", low),
      stockAlert(kemang, "Susu", negative),
    ],
    devices: [silentTill],
    shifts: [closedShift(bintaro, -20_000, { id: "short" })],
  });
  renderCard();
  await findRows();

  expect(targets()).toEqual([
    // One outlet at a time is all that Stok can show.
    `/stock?outletId=${bintaro.id}&status=low`,
    `/stock?outletId=${kemang.id}&status=negative`,
    `/devices?outletId=${sudirman.id}&deviceId=silent`,
    "/reports/shifts/short",
  ]);
});

test.each([
  { where: "one outlet", other: sudirman, to: `?outletId=${sudirman.id}` },
  { where: "two outlets", other: kemang, to: "" },
])("several tills of $where lead to their list", async ({ other, to }) => {
  answerLists({
    devices: [silentTill, device(other, { lastSyncAt: minutesAgo(3000) })],
  });
  renderCard();
  await findRows();

  expect(targets()).toEqual([`/devices${to}`]);
});

test.each([
  {
    permissions: [...allThree, "day-close-reports.view"],
    detail: "Kopi Senja · Denpasar dan 1 outlet lain",
    to: [
      `/reports/day-close?outletId=${denpasar.id}&from=2026-12-20&to=2026-12-21`,
    ],
  },
  { permissions: allThree, detail: "2 outlet", to: [] },
] satisfies { permissions: Permission[]; detail: string; to: string[] }[])(
  "with $permissions several shifts say $detail and lead to $to",
  async ({ permissions, detail, to }) => {
    // The next day has started in Denpasar only.
    const ahead = { ...denpasar, today: "2026-12-21" };
    answerLists({
      shifts: [closedShift(ahead, 5_000), closedShift(kemang, -1_000)],
    });
    renderCard({ permissions, inView: [ahead, kemang] });

    expect(await findRows()).toEqual([["Selisih kas di 2 shift", detail]]);
    expect(targets()).toEqual(to);
  },
);

test("a till is silent from 24 hours on, unless it is revoked or new", async () => {
  const till = (name: string, minutes: number, changes: Partial<Device> = {}) =>
    device(kemang, { name, lastSyncAt: minutesAgo(minutes), ...changes });
  answerLists({
    devices: [
      till("Hampir", 24 * 60 - 1),
      till("Dicabut", 9000, { state: "revoked" }),
      till("Baru didaftarkan lagi", 9000, { enrolledAt: minutesAgo(5) }),
      till("Tepat", 24 * 60),
    ],
  });
  renderCard();

  expect(await findRows()).toEqual([
    ["Tepat belum sinkron 24 jam", "Kopi Senja · Kemang"],
  ]);
});

test.each([
  ["locked for days", { state: "locked", lastSyncAt: minutesAgo(8 * 1440) }],
  [
    "enrolled and never synced",
    { enrolledAt: minutesAgo(8 * 1440), lastSyncAt: null },
  ],
] as const)("counts in days for a till %s", async (_case, changes) => {
  answerLists({ devices: [device(kemang, changes)] });
  renderCard();

  expect(await findRows()).toEqual([
    ["Kasir A belum sinkron 8 hari", "Kopi Senja · Kemang"],
  ]);
});

test("a shift can have too much cash, and nobody's name", async () => {
  answerLists({
    shifts: [
      closedShift(bintaro, 5_000, { openedBy: { id: "budi", name: null } }),
    ],
  });
  renderCard();

  expect(await findRows()).toEqual([
    ["Kas shift lebih Rp 5.000", "Shift di Kopi Senja · Bintaro"],
  ]);
});

test("goes by today and yesterday of each outlet", async () => {
  // The next day has started in Denpasar only.
  const ahead = { ...denpasar, today: "2026-12-21" };
  const asked = answerLists({
    shifts: [
      closedShift(ahead, -1_000, { businessDate: "2026-12-19" }),
      closedShift(kemang, -2_000, { businessDate: "2026-12-19" }),
      closedShift(kemang, -3_000, { businessDate: "2026-12-21" }),
    ],
  });
  renderCard({ inView: [ahead, kemang] });

  expect((await findRows())[0][0]).toBe("Kas shift kurang Rp 2.000");
  expect(asked).toContain(
    "/api/shifts?status=closed&businessDateFrom=2026-12-19&businessDateTo=2026-12-21&limit=200",
  );
});

test("leaves out the outlets that are not in view", async () => {
  answerLists({
    alerts: [stockAlert(kemang, "Gula aren", low)],
    devices: [silentTill],
    shifts: [closedShift(bintaro, -20_000)],
  });
  renderCard({ inView: [denpasar] });

  expect(
    await screen.findByRole("heading", { name: "Tidak ada yang perlu dicek" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
});

test("marks the count of a list that was not read to its end", async () => {
  const asked = answerLists({
    alerts: [
      stockAlert(kemang, "Gula aren", low),
      stockAlert(kemang, "Teh", negative),
    ],
    devices: [silentTill, device(kemang, { lastSyncAt: minutesAgo(3000) })],
    shifts: [closedShift(bintaro, -20_000)],
    isLong: true,
  });
  renderCard();

  expect(await findRows()).toEqual([
    ["1+ stok menipis", "1+ outlet"],
    ["1+ stok minus", "1+ outlet"],
    ["2+ perangkat belum sinkron", "2+ outlet"],
    ["Selisih kas di 1+ shift", "1+ outlet"],
  ]);
  // Five pages of each list by page, one of the shifts.
  expect(asked).toHaveLength(11);
});

test("names the outlet that opens when more outlets can be on the list", async () => {
  answerLists({
    alerts: [
      stockAlert(kemang, "Teh", negative),
      stockAlert(bintaro, "Kopi", negative),
    ],
    shifts: [closedShift(kemang, -1_000), closedShift(bintaro, 5_000)],
    isLong: true,
  });
  renderCard({ permissions: [...allThree, "day-close-reports.view"] });

  const detail = "Kopi Senja · Kemang dan 1+ outlet lain";
  expect(await findRows()).toEqual([
    ["2+ stok minus", detail],
    ["Selisih kas di 2+ shift", detail],
  ]);
  expect(targets()).toEqual([
    `/stock?outletId=${kemang.id}&status=negative`,
    `/reports/day-close?outletId=${kemang.id}&from=2026-12-19&to=2026-12-20`,
  ]);
});

test("does not call it nothing when a list was not read to its end", async () => {
  answerLists({ isLong: true });
  renderCard({ permissions: ["stock.view"] });

  expect(
    await screen.findByText("Sebagian belum bisa dimuat."),
  ).toBeInTheDocument();
  expect(
    screen.queryByText("Tidak ada yang perlu dicek"),
  ).not.toBeInTheDocument();
  // Asking again would bring the same part of the list.
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

test.each([
  ["stock.view", "/api/stock-alerts", "1 bahan baku menipis"],
  ["devices.view", "/api/devices", "Kasir B belum sinkron 26 jam"],
  ["shifts.view", "/api/shifts", "Kas shift kurang Rp 20.000"],
] as const)(
  "with only %s it asks for nothing else",
  async (permission, path, title) => {
    const asked = answerLists({
      alerts: [stockAlert(kemang, "Gula aren", low)],
      devices: [silentTill],
      shifts: [closedShift(bintaro, -20_000)],
    });
    renderCard({ permissions: [permission] });

    expect((await findRows()).map(([rowTitle]) => rowTitle)).toEqual([title]);
    expect(asked.map((address) => address.split("?")[0])).toEqual([path]);
  },
);

test("is not there without any of the three permissions", async () => {
  const asked = answerLists({ devices: [silentTill] });
  const { container } = renderCard({ permissions: ["reports.view"] });

  // Long enough for a request to go out.
  await new Promise((resolve) => setTimeout(resolve, 50));

  expect(container).toBeEmptyDOMElement();
  expect(asked).toEqual([]);
});

test.each([
  { permissions: allThree, asksFor: ["/api/devices", "/api/stock-alerts"] },
  { permissions: ["shifts.view"], asksFor: [] },
] satisfies { permissions: Permission[]; asksFor: string[] }[])(
  "with $permissions it holds its place while the outlets load",
  async ({ permissions, asksFor }) => {
    const asked = answerLists();
    renderPart(
      <AttentionCard
        outlets={undefined}
        serverLead={serverLead}
        session={session({ permissions })}
      />,
    );
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(screen.getByRole("region", { name: "Perlu dicek" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    expect(asked.map((address) => address.split("?")[0]).sort()).toEqual(
      asksFor,
    );
  },
);

test("forgets what it has read when the role loses the permission", async () => {
  answerLists({
    alerts: [stockAlert(kemang, "Gula aren", low)],
    devices: [silentTill],
    shifts: [closedShift(bintaro, -20_000)],
  });
  const card = (permissions: Permission[]) =>
    inRouter(
      <AttentionCard
        outlets={outlets}
        serverLead={serverLead}
        session={session({ permissions })}
      />,
    );
  const { container, rerender } = renderPart(card(allThree));
  expect(await findRows()).toHaveLength(3);

  rerender(card(["devices.view"]));

  expect((await findRows()).map(([title]) => title)).toEqual([
    "Kasir B belum sinkron 26 jam",
  ]);

  rerender(card(["reports.view"]));

  expect(container).toBeEmptyDOMElement();
});

test("a source that the role has lost counts as one it never had", async () => {
  answerLists();
  apiServer.use(http.get("/api/devices", () => fail(403, "E-110011")));
  renderCard();

  expect(
    await screen.findByRole("heading", { name: "Tidak ada yang perlu dicek" }),
  ).toBeInTheDocument();
});

test("waits for every source before it says that there is nothing", async () => {
  answerLists();
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/devices", async () => {
      await released;
      return ok([], { total: 0 });
    }),
  );
  renderCard();
  const card = screen.getByRole("region", { name: "Perlu dicek" });
  await new Promise((resolve) => setTimeout(resolve, 50));

  expect(card).toHaveAttribute("aria-busy", "true");
  expect(card).toHaveTextContent(/^Perlu dicek$/);

  release();

  expect(
    await screen.findByRole("heading", { name: "Tidak ada yang perlu dicek" }),
  ).toBeInTheDocument();
  expect(card).toHaveAttribute("aria-busy", "false");
});

test("one failed source leaves the others, and its retry asks only for it", async () => {
  answerLists({ shifts: [closedShift(bintaro, -20_000)] });
  apiServer.use(http.get("/api/devices", () => fail(400, "E-100008")));
  const { user } = renderCard();

  expect(
    await screen.findByText("Sebagian belum bisa dimuat."),
  ).toBeInTheDocument();
  expect(await findRows()).toHaveLength(1);

  const askedAgain = answerLists();
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/devices", async () => {
      await released;
      return ok([silentTill], { total: 1 });
    }),
  );
  const button = screen.getByRole("button", { name: "Coba lagi" });
  await user.click(button);

  expect(await screen.findByRole("img", { name: "Memuat" })).toBeVisible();
  expect(button).toHaveFocus();
  expect(await findRows()).toHaveLength(1);

  release();

  expect(
    await screen.findByText("Kasir B belum sinkron 26 jam"),
  ).toBeInTheDocument();
  expect(
    screen.queryByText("Sebagian belum bisa dimuat."),
  ).not.toBeInTheDocument();
  expect(askedAgain).toEqual([]);
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Perlu dicek" })).toHaveFocus(),
  );
});

test("a source that fails later counts as failed, and not as its old rows", async () => {
  answerLists({
    alerts: [stockAlert(kemang, "Gula aren", low)],
    devices: [silentTill],
    shifts: [closedShift(bintaro, -20_000)],
  });
  const { queryClient } = renderCard();
  expect(await findRows()).toHaveLength(3);
  const answerFailure = () => fail(400, "E-100008");

  apiServer.use(http.get("/api/devices", answerFailure));
  await queryClient.refetchQueries();

  expect(
    await screen.findByText("Sebagian belum bisa dimuat."),
  ).toBeInTheDocument();
  expect((await findRows()).map(([title]) => title)).toEqual([
    "1 bahan baku menipis",
    "Kas shift kurang Rp 20.000",
  ]);

  apiServer.use(
    http.get("/api/stock-alerts", answerFailure),
    http.get("/api/shifts", answerFailure),
  );
  await queryClient.refetchQueries();

  expect(
    await screen.findByRole("heading", {
      name: "Daftar ini belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
});

test("one failed source and nothing in the others is not nothing", async () => {
  answerLists();
  apiServer.use(http.get("/api/stock-alerts", () => fail(400, "E-100008")));
  renderCard();

  expect(
    await screen.findByText("Sebagian belum bisa dimuat."),
  ).toBeInTheDocument();
  expect(
    screen.queryByText("Tidak ada yang perlu dicek"),
  ).not.toBeInTheDocument();
});

test("says once that the whole list failed and asks for all of it again", async () => {
  const answerFailure = () => fail(400, "E-100008");
  apiServer.use(
    http.get("/api/stock-alerts", answerFailure),
    http.get("/api/devices", answerFailure),
    http.get("/api/shifts", answerFailure),
  );
  const { user } = renderCard();
  const card = screen.getByRole("region", { name: "Perlu dicek" });

  expect(
    await within(card).findByRole("heading", {
      name: "Daftar ini belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  const asked = answerLists();
  await user.click(within(card).getByRole("button", { name: "Coba lagi" }));

  expect(
    await screen.findByRole("heading", { name: "Tidak ada yang perlu dicek" }),
  ).toBeInTheDocument();
  expect(asked).toHaveLength(3);
});

test("keeps the focus in the card when only a part of the list comes back", async () => {
  const answerFailure = () => fail(400, "E-100008");
  apiServer.use(
    http.get("/api/stock-alerts", answerFailure),
    http.get("/api/devices", answerFailure),
    http.get("/api/shifts", answerFailure),
  );
  const { user } = renderCard();
  const button = await screen.findByRole("button", { name: "Coba lagi" });
  apiServer.use(http.get("/api/stock-alerts", () => ok([], { total: 0 })));

  await user.click(button);

  // The rest has a button of its own, in another place.
  expect(
    await screen.findByText("Sebagian belum bisa dimuat."),
  ).toBeInTheDocument();
  expect(button).not.toBeInTheDocument();
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Perlu dicek" })).toHaveFocus(),
  );
});
