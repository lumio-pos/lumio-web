import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse, type HttpResponseResolver } from "msw";
import { expect, test } from "vitest";
import type {
  Device,
  Item,
  Outlet,
  Permission,
  SaleSummary,
  Session,
  Staff,
  Tender,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { frontTill, lockedTill, revokedTill } from "../../testing/devices.ts";
import { hold } from "../../testing/hold.ts";
import { openHome, textOf } from "../../testing/open-home.tsx";
import { kemang, sudirman } from "../../testing/outlets.ts";
import { budi, dewi, fajar } from "../../testing/people.ts";
import { allPermissions, without } from "../../testing/permissions.ts";
import { americano, product } from "../../testing/products.ts";
import { salesRow, salesSummary } from "../../testing/sales.ts";
import { session } from "../../testing/session.ts";
import { staff } from "../../testing/staff.ts";
import { bcaCard, bcaQris, cash, tenders } from "../../testing/tenders.ts";
import { earlierSale } from "../../testing/transactions.ts";
import { mayDoFirstSteps } from "./first-steps.ts";

const REPORT = "/api/reports/sales-summary";
const SALES = "/api/sales";
const OUTLETS = "/api/outlets";
const ITEMS = "/api/items";
const STAFF = "/api/staff";
const TENDERS = "/api/tenders";
const DEVICES = "/api/devices";

type Business = {
  sales?: SaleSummary[];
  outlets?: Outlet[];
  items?: Item[];
  people?: Staff[];
  tenders?: Tender[];
  /** By the id of the outlet. Without it, each accepts every tender in use. */
  accepted?: Record<string, Tender[]>;
  devices?: Device[];
};

/** Answers for a business that has only made its first outlet, as drawn. */
function answerBusiness({
  sales = [],
  outlets = [kemang],
  items = [],
  // Sign-up makes the profile of the owner and the tender for cash.
  people = [staff()],
  tenders = [cash],
  accepted,
  devices = [],
}: Business = {}) {
  apiServer.use(
    http.get(SALES, () => ok(sales, { hasMore: false })),
    http.get(OUTLETS, listOf(outlets)),
    http.get(ITEMS, listOf(items)),
    http.get(STAFF, listOf(people)),
    http.get(`${STAFF}/:staffId`, () => ok(people[0])),
    http.get(TENDERS, listOf(tenders)),
    http.get<{ outletId: string }>(
      `${OUTLETS}/:outletId/tenders`,
      ({ params }) =>
        ok(
          accepted
            ? (accepted[params.outletId] ?? [cash])
            : tenders.filter(({ isActive }) => isActive),
        ),
    ),
    http.get(DEVICES, listOf(devices)),
  );
}

/** Gives the page that the request asks for, of the rows that it asks for. */
function listOf(
  rows: (Outlet | Item | Staff | Tender | Device)[],
): HttpResponseResolver {
  return ({ request }) => {
    const asked = new URL(request.url).searchParams;
    const found = rows.filter((row) =>
      [...asked].every(
        ([name, value]) =>
          !(name in row) || String(row[name as keyof typeof row]) === value,
      ),
    );
    const pageSize = Number(asked.get("pageSize"));
    const start = (Number(asked.get("page") ?? 1) - 1) * pageSize;
    return ok(found.slice(start, start + pageSize), { total: found.length });
  };
}

/** As many of them as the longest page of a list has. */
const fullPageOf = <Row,>(row: Row) => Array.from({ length: 200 }, () => row);

type Opened = Business & {
  url?: string;
  user?: Partial<Session>;
  /** Of the last days. None by default, or nobody would ask about the steps. */
  rows?: ReturnType<typeof salesRow>[];
};

function openNewHome({ url, user, rows = [], ...business }: Opened = {}) {
  const { outlets = [kemang] } = business;
  const home = openHome({
    url,
    outlets,
    report: { rows },
    user: { permissions: allPermissions, ...user },
  });
  answerBusiness(business);
  return home;
}

const findSteps = async () => {
  const card = await screen.findByRole("region", { name: "Siapkan tokomu" });
  return within(card).getAllByRole("listitem");
};
/**
 * The page of a business that has sold something. Everything but a figure is
 * there before the page knows that.
 */
const findSalesOfToday = () => screen.findByRole("row", { name: /Kemang.*Rp/ });
const queryCard = () =>
  screen.queryByRole("region", { name: "Siapkan tokomu" });
const title = () => screen.getByRole("heading", { level: 1 });
const reports = (asked: string[]) =>
  asked.filter((address) => address.startsWith(REPORT));
/** The lists that only the first steps ask for. */
const extraLists = (asked: string[]) =>
  asked.filter((address) =>
    /^\/api\/(sales|items|staff|tenders)\?/.test(address),
  );

test("leads a new business through its five steps, with one to do next", async () => {
  openNewHome();

  const steps = await findSteps();
  expect(steps.map(textOf)).toEqual([
    "SelesaiBuat outletKopi Senja · Kemang sudah dibuat.",
    "2Tambah produkMinimal satu produk supaya kasir bisa jualan.Tambah produk",
    "3Tambah staf dan PINStaf masuk ke kasir dengan PIN.Tambah staf",
    "4Atur pembayaranTunai selalu aktif. Tambah QRIS, kartu, atau transfer, lalu centang di outlet.Atur pembayaran",
    "5Hubungkan perangkat kasirBuat kode di sini, lalu ketik di Lumio pada tablet atau komputer kasir.Hubungkan perangkat",
  ]);
  expect(
    steps.map((step) => within(step).queryByRole("link")?.getAttribute("href")),
  ).toEqual([
    undefined,
    "/products/new",
    "/staff",
    "/settings/payments",
    "/devices",
  ]);
  expect(steps.map((step) => step.getAttribute("aria-current"))).toEqual([
    null,
    "step",
    null,
    null,
    null,
  ]);
  expect(screen.getByText("1 dari 5 selesai")).toBeInTheDocument();
  expect(title()).toHaveTextContent(/^Selamat datang di Lumio, Rina$/);
  expect(
    screen.getByText(
      "Siapkan Kopi Senja dalam 5 langkah. Kasir bisa mulai jualan setelah perangkat kasir terhubung.",
    ),
  ).toBeInTheDocument();
  expect(document.title).toBe("Beranda · Lumio");
});

test("shows no figure but zero beside the steps, and no outlet to choose", async () => {
  openNewHome({ outlets: [kemang, sudirman] });

  await findSteps();
  const page = within(screen.getByRole("main"));
  expect(page.getAllByRole("definition").map(textOf)).toEqual(
    ["Rp 0", "0", "Rp 0", "Rp 0"].flatMap((figure) => [
      figure,
      "Belum ada penjualan",
    ]),
  );
  expect(page.getAllByRole("region")).toEqual([queryCard()]);
  expect(page.queryByRole("button")).not.toBeInTheDocument();
});

test("with only an archived outlet the first step is the next one", async () => {
  openNewHome({ outlets: [{ ...kemang, isActive: false }] });

  const [first] = await findSteps();
  expect(textOf(first)).toBe(
    "1Buat outletTempat kamu berjualan. Produk, staf, dan perangkat menempel ke outlet.Buat outlet",
  );
  expect(first).toHaveAttribute("aria-current", "step");
  expect(within(first).getByRole("link")).toHaveAttribute("href", "/outlets");
  expect(screen.getByText("0 dari 5 selesai")).toBeInTheDocument();
  expect(screen.queryByText("Belum ada outlet")).not.toBeInTheDocument();
});

test.each<{ name: string; step: number; has: Business; detail: string }>([
  {
    name: "two outlets",
    step: 1,
    has: { outlets: [kemang, sudirman] },
    detail: "2 outlet sudah dibuat.",
  },
  {
    name: "a product",
    step: 2,
    has: { items: [americano] },
    detail: "1 produk sudah ditambahkan.",
  },
  {
    name: "a person with a PIN",
    step: 3,
    has: { people: [staff(), budi, dewi] },
    detail: "1 staf sudah punya PIN.",
  },
  {
    name: "an owner with a PIN",
    step: 3,
    has: { people: [staff({ isPinSet: true })] },
    detail: "1 staf sudah punya PIN.",
  },
  {
    name: "a person with a PIN on the second page of the list",
    step: 3,
    has: { people: [staff(), ...fullPageOf(dewi), budi] },
    detail: "1 staf sudah punya PIN.",
  },
  {
    name: "a card, two kinds of QRIS and a transfer besides cash",
    step: 4,
    has: { tenders },
    detail: "Selain tunai, ada 4 cara bayar.",
  },
  {
    name: "a tender that only the second outlet accepts",
    step: 4,
    has: {
      outlets: [kemang, sudirman],
      tenders: [cash, bcaQris, bcaCard],
      accepted: { [sudirman.id]: [cash, bcaQris] },
    },
    detail: "Selain tunai, ada 1 cara bayar.",
  },
  {
    name: "a till, and a locked one",
    step: 5,
    has: { devices: [frontTill, lockedTill] },
    detail: "2 perangkat sudah terhubung.",
  },
  {
    name: "a till on the second page of the list",
    step: 5,
    has: { devices: [...fullPageOf(revokedTill), frontTill] },
    detail: "1 perangkat sudah terhubung.",
  },
])("$name: step $step is done", async ({ step, has, detail }) => {
  openNewHome(has);

  const steps = await findSteps();
  expect(steps[step - 1]).toHaveTextContent(/^Selesai/);
  expect(steps[step - 1]).toHaveTextContent(detail);
  expect(within(steps[step - 1]).queryByRole("link")).not.toBeInTheDocument();
  // The first outlet is there in each of these.
  expect(
    screen.getByText(`${step === 1 ? 1 : 2} dari 5 selesai`),
  ).toBeInTheDocument();
});

test.each<{ name: string; step: number; has: Business }>([
  {
    name: "an ingredient and a product out of use",
    step: 2,
    has: {
      items: [
        product("80", "Gula aren", { isIngredient: true }),
        { ...americano, isActive: false },
      ],
    },
  },
  {
    name: "people without a PIN, and one with a PIN who has left",
    step: 3,
    has: { people: [staff(), dewi, fajar] },
  },
  {
    name: "a tender out of use besides cash",
    step: 4,
    has: { tenders: [cash, { ...bcaQris, isActive: false }] },
  },
  {
    name: "a tender that no outlet accepts",
    step: 4,
    has: { tenders: [cash, bcaQris], accepted: {} },
  },
  {
    name: "a tender that only an archived outlet accepts",
    step: 4,
    has: {
      outlets: [kemang, { ...sudirman, isActive: false }],
      tenders: [cash, bcaQris],
      accepted: { [sudirman.id]: [cash, bcaQris] },
    },
  },
  { name: "a revoked till", step: 5, has: { devices: [revokedTill] } },
])("$name: step $step is still open", async ({ step, has }) => {
  openNewHome(has);

  const steps = await findSteps();
  expect(steps[step - 1]).toHaveTextContent(new RegExp(`^${step}`));
  expect(within(steps[step - 1]).getByRole("link")).toBeInTheDocument();
  expect(screen.getByText("1 dari 5 selesai")).toBeInTheDocument();
});

test("a step that is done out of order keeps its place, and the first open one is next", async () => {
  openNewHome({ items: [americano], tenders: [cash, bcaQris] });

  const steps = await findSteps();
  expect(steps.map((step) => textOf(step).slice(0, 7))).toEqual([
    "Selesai",
    "Selesai",
    "3Tambah",
    "Selesai",
    "5Hubung",
  ]);
  expect(steps[2]).toHaveAttribute("aria-current", "step");
  expect(screen.getByText("3 dari 5 selesai")).toBeInTheDocument();
});

const allDone: Business = {
  items: [americano],
  people: [staff({ isPinSet: true })],
  tenders: [cash, bcaQris],
  devices: [frontTill],
};

test.each<{ name: string; business: Business }>([
  { name: "the last step", business: allDone },
  { name: "the first sale", business: { sales: [earlierSale] } },
])("after $name it shows the sales of today", async ({ business }) => {
  openNewHome(business);

  await findSalesOfToday();
  expect(screen.getAllByText("Belum ada penjualan")).toHaveLength(4);
  expect(queryCard()).not.toBeInTheDocument();
  expect(title()).toHaveTextContent(/^Selamat sore, Rina$/);
});

test("a business that sold today is not asked how far it is", async () => {
  const { asked, untilIdle } = openNewHome({
    rows: [salesRow(kemang, "2026-12-20", { salesCount: 1 })],
  });

  await findSalesOfToday();
  await untilIdle();
  expect(extraLists(asked)).toEqual([]);
});

test("a business that sold long ago pays one small request", async () => {
  const { asked, untilIdle } = openNewHome({ sales: [earlierSale] });

  await findSalesOfToday();
  await untilIdle();
  expect(extraLists(asked)).toEqual([`${SALES}?limit=1`]);
});

test("asks for one row where the number of them is enough", async () => {
  const { asked, untilIdle } = openNewHome();

  await findSteps();
  await untilIdle();
  expect(extraLists(asked).sort()).toEqual([
    `${ITEMS}?isActive=true&isIngredient=false&pageSize=1`,
    `${SALES}?limit=1`,
    `${STAFF}?page=1&pageSize=200&isActive=true`,
    `${TENDERS}?page=1&pageSize=200&isActive=true`,
  ]);
});

const outletTenders = (asked: string[]) =>
  asked.filter((address) => /^\/api\/outlets\/[^/]+\/tenders/.test(address));

test.each<{ name: string; business: Business; lists: string[] }>([
  { name: "with cash only, no outlet", business: {}, lists: [] },
  {
    name: "with a tender besides cash, each outlet in use",
    business: {
      outlets: [kemang, sudirman],
      tenders: [cash, bcaQris],
    },
    lists: [kemang, sudirman].map(
      ({ id }) => `${OUTLETS}/${id}/tenders?pageSize=200`,
    ),
  },
])("asks for the tenders of outlets: $name", async ({ business, lists }) => {
  const { asked, untilIdle } = openNewHome(business);

  await findSteps();
  await untilIdle();
  expect(outletTenders(asked).sort()).toEqual([...lists].sort());
});

test.each([
  { held: "the sales of these days", path: REPORT },
  { held: "the first sale", path: SALES },
  { held: "the products", path: ITEMS },
  { held: "the people", path: STAFF },
])(
  "claims nothing about the business before $held are there",
  async ({ path }) => {
    const { released, release } = hold();
    const { queryClient } = openNewHome({
      outlets: [{ ...kemang, isActive: false }],
    });
    apiServer.use(
      http.get(path, async () => {
        await released;
      }),
    );
    await screen.findByText("Memuat");
    await waitFor(() => expect(queryClient.isFetching()).toBe(1));

    expect(queryCard()).not.toBeInTheDocument();
    expect(screen.queryByText(/Rp/)).not.toBeInTheDocument();
    expect(screen.queryByText("Belum ada outlet")).not.toBeInTheDocument();
    expect(title()).toHaveTextContent(/^Selamat sore, Rina$/);

    release();

    expect(await findSteps()).toHaveLength(5);
  },
);

test("names no outlet that would go away again for the steps", async () => {
  const { released, release } = hold();
  const { queryClient } = openNewHome({ sales: [earlierSale] });
  apiServer.use(
    http.get(REPORT, async () => {
      await released;
    }),
  );
  await screen.findByText("Memuat");
  await waitFor(() => expect(queryClient.isFetching()).toBe(1));

  expect(screen.queryByText(kemang.name)).not.toBeInTheDocument();

  release();

  await findSalesOfToday();
});

const needed: Permission[] = [
  "sales.view",
  "outlets.view",
  "outlets.manage",
  "catalogue.view",
  "catalogue.manage",
  "staff.view",
  "staff.manage",
  "roles.view",
  "selling-settings.view",
  "tenders.manage",
  "devices.view",
  "devices.manage",
];
test("only a role that may do each step sees them", () => {
  expect(mayDoFirstSteps(session({ permissions: needed }))).toBe(true);
  for (const missing of needed) {
    const permissions = without(missing);
    expect([missing, mayDoFirstSteps(session({ permissions }))]).toEqual([
      missing,
      false,
    ]);
  }
});

test("a role that may not do every step gets the page of the others, and nothing is asked for it", async () => {
  const { asked, untilIdle } = openNewHome({
    outlets: [{ ...kemang, isActive: false }],
    user: { permissions: without("devices.manage") },
  });

  await screen.findByRole("heading", { name: "Belum ada outlet" });
  await untilIdle();
  expect(extraLists(asked)).toEqual([]);
});

test("somebody who works in some outlets cannot tell how far the business is, and nothing is asked", async () => {
  const { released, release } = hold();
  const { asked, untilIdle } = openNewHome({
    people: [staff({ hasAllOutlets: false })],
  });
  apiServer.use(
    http.get(REPORT, async () => {
      await released;
    }),
  );
  // The name comes from the same profile as the outlets.
  await screen.findByRole("heading", { level: 1, name: "Selamat sore, Rina" });

  release();

  await findSalesOfToday();
  await untilIdle();
  expect(extraLists(asked)).toEqual([]);
});

test("a late profile of somebody who works in some outlets does not make an old business new", async () => {
  const { released, release } = hold();
  openNewHome({ people: [staff({ hasAllOutlets: false })] });
  apiServer.use(
    http.get(`${STAFF}/:staffId`, async () => {
      await released;
    }),
  );

  await findSalesOfToday();
  expect(queryCard()).not.toBeInTheDocument();
  release();
});

test("an outlet of somebody else in the address asks for no steps", async () => {
  const { asked, untilIdle } = openNewHome({
    url: `/?outletId=${sudirman.id}`,
  });

  await screen.findByRole("heading", {
    name: "Kamu tidak punya akses ke outlet ini",
  });
  await untilIdle();
  expect(extraLists(asked)).toEqual([]);
  expect(title()).toHaveTextContent(/^Selamat sore, Rina$/);
});

test.each([
  { list: "the first sale", path: SALES },
  { list: "the outlets", path: OUTLETS },
  { list: "the products", path: ITEMS },
  { list: "the people", path: STAFF },
  { list: "the tenders", path: TENDERS },
  { list: "the tills", path: DEVICES },
])(
  "without $list no step seems open, and another try brings them",
  async ({ path }) => {
    const { user, untilIdle } = openNewHome();
    apiServer.use(http.get(path, () => fail(400, "E-100008")));

    expect(
      await screen.findByRole("heading", { name: "Beranda belum bisa dibuka" }),
    ).toBeInTheDocument();
    await untilIdle();
    expect(queryCard()).not.toBeInTheDocument();
    expect(title()).toHaveTextContent(/^Selamat sore, Rina$/);

    const { released, release } = hold();
    answerBusiness();
    apiServer.use(
      http.get(path, async () => {
        await released;
      }),
    );
    const retry = screen.getByRole("button", { name: "Coba lagi" });
    await user.click(retry);
    expect(retry).toHaveAccessibleName(/^Memuat/);

    release();

    expect(await findSteps()).toHaveLength(5);
    await waitFor(() => expect(title()).toHaveFocus());
  },
);

test("says what to do about the list that failed", async () => {
  const { queryClient } = openNewHome();
  // Without the seconds that the page waits before it asks again by itself.
  const { queries } = queryClient.getDefaultOptions();
  queryClient.setDefaultOptions({ queries: { ...queries, retryDelay: 0 } });
  apiServer.use(http.get(ITEMS, () => HttpResponse.error()));

  expect(
    await screen.findByText(
      "Data belum sampai ke sini. Cek koneksi internet kamu, lalu coba lagi.",
    ),
  ).toBeInTheDocument();
});

test("a new owner without an outlet in use can ask again for the report that failed", async () => {
  const { user, asked, untilIdle } = openNewHome({
    outlets: [{ ...kemang, isActive: false }],
  });
  apiServer.use(http.get(REPORT, () => fail(400, "E-100008")));

  await screen.findByRole("heading", { name: "Beranda belum bisa dibuka" });
  expect(screen.queryByText("Belum ada outlet")).not.toBeInTheDocument();

  await untilIdle();
  asked.length = 0;
  apiServer.use(http.get(REPORT, () => ok(salesSummary())));
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(await findSteps()).toHaveLength(5);
  expect(reports(asked)).toHaveLength(1);
  await waitFor(() => expect(title()).toHaveFocus());
});

test("the steps do not stay when a later request for them fails", async () => {
  const { comeBackAt } = openNewHome();
  await findSteps();
  apiServer.use(http.get(ITEMS, () => fail(400, "E-100008")));

  await comeBackAt("2026-12-20T08:32:10.000Z");

  expect(
    await screen.findByRole("heading", { name: "Beranda belum bisa dibuka" }),
  ).toBeInTheDocument();
  expect(queryCard()).not.toBeInTheDocument();
});

test("a role that loses a list while the page is open loses the steps", async () => {
  const { comeBackAt } = openNewHome();
  await findSteps();
  apiServer.use(http.get(TENDERS, () => fail(403, "E-110011")));

  await comeBackAt("2026-12-20T08:32:10.000Z");

  await findSalesOfToday();
  expect(queryCard()).not.toBeInTheDocument();
});

test("a business that is not new is not asked again in the same visit", async () => {
  const { asked, comeBackAt } = openNewHome({ sales: [earlierSale] });
  await findSalesOfToday();

  await comeBackAt("2026-12-20T09:32:00.000Z");

  expect(extraLists(asked)).toEqual([]);
});

test("coming back from the page of a step shows it done, and never the state of before", async () => {
  const { user, router } = openNewHome();
  const till = within((await findSteps())[4]).getByRole("link");
  await user.click(till);
  await screen.findByRole("heading", { level: 1, name: "Perangkat" });
  const { released, release } = hold();
  answerBusiness({ devices: [frontTill] });
  apiServer.use(
    http.get(SALES, async () => {
      await released;
    }),
  );

  router.history.back();

  await screen.findByRole("heading", { level: 1, name: "Selamat sore, Rina" });
  await screen.findByText("Memuat");
  expect(queryCard()).not.toBeInTheDocument();

  release();

  const steps = await findSteps();
  expect(steps[4]).toHaveTextContent("1 perangkat sudah terhubung.");
  expect(screen.getByText("2 dari 5 selesai")).toBeInTheDocument();
  expect(title()).toHaveFocus();
});

test("a step that somebody does elsewhere hands its focus to the title", async () => {
  const { comeBackAt } = openNewHome();
  const product = within((await findSteps())[1]).getByRole("link");
  product.focus();
  answerBusiness({ items: [americano] });

  await comeBackAt("2026-12-20T08:32:10.000Z");

  await screen.findByText("1 produk sudah ditambahkan.");
  expect(product).not.toBeInTheDocument();
  expect(title()).toHaveFocus();
});

test("the button that becomes the next one keeps its focus", async () => {
  const { comeBackAt } = openNewHome();
  const people = within((await findSteps())[2]).getByRole("link");
  people.focus();
  answerBusiness({ items: [americano] });

  await comeBackAt("2026-12-20T08:32:10.000Z");

  await screen.findByText("1 produk sudah ditambahkan.");
  expect((await findSteps())[2]).toHaveAttribute("aria-current", "step");
  expect(people).toHaveFocus();
});

test.each([
  {
    name: "another outlet, made in another tab",
    outlets: [kemang, sudirman],
    time: "2026-12-20T08:32:10.000Z",
    from: "2026-12-11",
  },
  {
    name: "a new day in Jakarta",
    outlets: [kemang],
    time: "2026-12-20T17:01:00.000Z",
    from: "2026-12-12",
  },
])(
  "the steps and the focus stay while the report loads for $name",
  async ({ outlets, time, from }) => {
    const { asked, comeBackAt } = openNewHome();
    const people = within((await findSteps())[2]).getByRole("link");
    people.focus();
    const outletIds = outlets.map(({ id }) => id);
    apiServer.use(
      http.get("/api/auth/get-session", () =>
        ok(session({ permissions: allPermissions, outletIds })),
      ),
    );
    answerBusiness({ outlets, items: [americano] });

    await comeBackAt(time);

    await screen.findByText("1 produk sudah ditambahkan.");
    // Ten seconds alone would not make it old.
    expect(reports(asked).at(-1)).toContain(`businessDateFrom=${from}`);
    expect(people).toBeInTheDocument();
    expect(people).toHaveFocus();
  },
);

test("a new report that fails puts its button in place of the steps, and it brings them back", async () => {
  const { user, comeBackAt } = openNewHome();
  await findSteps();
  apiServer.use(http.get(REPORT, () => fail(400, "E-100008")));

  // A new day in Jakarta.
  await comeBackAt("2026-12-20T17:01:00.000Z");

  const retry = await screen.findByRole("button", { name: "Coba lagi" });
  expect(queryCard()).not.toBeInTheDocument();

  apiServer.use(http.get(REPORT, () => ok(salesSummary())));
  await user.click(retry);

  expect(await findSteps()).toHaveLength(5);
  expect(title()).toHaveFocus();
});

test.each<{ name: string; business: Business }>([
  { name: "the last step", business: allDone },
  { name: "the first sale", business: { sales: [earlierSale] } },
])(
  "$name takes the steps away while the page is open",
  async ({ business }) => {
    const { comeBackAt } = openNewHome();
    within((await findSteps())[1])
      .getByRole("link")
      .focus();
    answerBusiness(business);

    await comeBackAt("2026-12-20T08:32:10.000Z");

    await findSalesOfToday();
    expect(queryCard()).not.toBeInTheDocument();
    expect(title()).toHaveTextContent(/^Selamat sore, Rina$/);
    expect(title()).toHaveFocus();
  },
);

const stopped: Partial<Session> = {
  subscriptionStatus: {
    ...session().subscriptionStatus,
    state: "read_only",
    sellingAllowed: false,
  },
};

test("a business that stopped paying hears at each button why it cannot go on", async () => {
  const { user, router } = openNewHome({ user: stopped });

  const card = (await findSteps())[1].closest("section")!;
  const buttons = within(card).getAllByRole("button");
  expect(buttons.map(textOf)).toEqual([
    "Tambah produk",
    "Tambah staf",
    "Atur pembayaran",
    "Hubungkan perangkat",
  ]);
  for (const button of buttons) {
    expect(button).toHaveAccessibleDescription(
      "Langganan berhenti. Bayar tagihan untuk mengubah data.",
    );
  }
  await user.click(buttons[0]);
  expect(router.state.location.href).toBe("/");
});

test("a business that stopped without an outlet can still make one, to get an invoice", async () => {
  const { user, router } = openNewHome({ outlets: [], user: stopped });

  const [first, second] = await findSteps();
  expect(within(second).getByRole("button")).toHaveAccessibleDescription(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );
  await user.click(within(first).getByRole("link", { name: "Buat outlet" }));
  await waitFor(() => expect(router.state.location.href).toBe("/outlets"));
});

test("welcomes an owner whose profile has the name of the business", async () => {
  openNewHome({ people: [staff({ name: "Kopi Senja" })] });

  await findSteps();
  expect(title()).toHaveTextContent(/^Selamat datang di Lumio$/);
});

test("speaks of the shop while nobody knows its name", async () => {
  openNewHome();
  apiServer.use(http.get("/api/tenant", () => fail(400, "E-100008")));

  await findSteps();
  expect(
    screen.getByText(
      "Siapkan tokomu dalam 5 langkah. Kasir bisa mulai jualan setelah perangkat kasir terhubung.",
    ),
  ).toBeInTheDocument();
  expect(title()).toHaveTextContent(/^Selamat datang di Lumio$/);
});
