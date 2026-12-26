import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import {
  auditEvent,
  auditEvents,
  listEvents,
} from "../../../testing/activity.ts";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import { newTill } from "../../../testing/devices.ts";
import { hold } from "../../../testing/hold.ts";
import { now } from "../../../testing/now.ts";
import { openActivity } from "../../../testing/open-activity.ts";
import { textOf } from "../../../testing/open-home.tsx";
import { denpasar, sudirman } from "../../../testing/outlets.ts";
import { rina, yoga } from "../../../testing/people.ts";
import { without } from "../../../testing/permissions.ts";
import { milkCoffee } from "../../../testing/products.ts";

/** On the Sunday that the design draws, in a browser in Jakarta. */
function openLog(...options: Parameters<typeof openActivity>) {
  vi.stubEnv("TZ", "Asia/Jakarta");
  vi.useFakeTimers({ toFake: ["Date"], now });
  onTestFinished(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
  return openActivity(...options);
}

const table = () => screen.getByRole("table", { name: "Riwayat aktivitas" });
const readRows = () =>
  within(table())
    .queryAllByRole("rowheader")
    .map((name) => [...(name.parentElement?.children ?? [])].map(textOf));
/** The texts of the rows, once they all have their names. */
async function findRows() {
  await screen.findAllByRole("rowheader");
  await waitFor(() =>
    expect(within(table()).getAllByRole("link")).toHaveLength(
      within(table()).getAllByRole("rowheader").length,
    ),
  );
  return readRows();
}

/** The filters of the last part that was asked for. */
function lastAsked(asked: string[]) {
  const url = asked
    .filter((each) => each.startsWith("/api/audit-events"))
    .at(-1);
  const { searchParams } = new URL(url ?? "", window.location.origin);
  searchParams.delete("limit");
  return Object.fromEntries(searchParams);
}
const field = (name: string) =>
  screen.getByRole("button", { name: new RegExp(`${name}$`) });
async function choose(user: UserEvent, name: string, option: string) {
  await user.click(field(name));
  await user.click(await screen.findByRole("option", { name: option }));
}
const title = () => screen.getByRole("heading", { name: "Riwayat aktivitas" });

test("each entry says when, who, what and from where", async () => {
  const { asked } = openLog();

  expect((await findRows()).slice(0, 4)).toEqual([
    [
      "20 Des, 14.32",
      "Rina Wijaya mencatat Susu UHT full cream terbuang500 ml",
      "Back office",
      "",
    ],
    [
      "20 Des, 14.28",
      "Sari Dewi mencatat penjualan SDR-A-001204Rp 52.000",
      "Kasir depan",
      "",
    ],
    [
      "20 Des, 14.10",
      "Rina Wijaya mengubah harga Es Kopi Susu Gula ArenRp 22.000 menjadi Rp 23.000",
      "Back office",
      "",
    ],
    [
      "20 Des, 13.47",
      "PIN Andi Pratama terkunci di tablet Kasir bar10 kali salah PIN",
      "Kasir bar",
      "",
    ],
  ]);
  expect(readRows()).toHaveLength(auditEvents.length);
  expect(lastAsked(asked)).toEqual({});
  expect(document.title).toBe("Riwayat aktivitas · Pengaturan · Lumio");
  // The name of a product or a role takes a request, and one is enough.
  const singles = asked.filter((url) => /^\/api\/(items|roles)\//.test(url));
  expect(new Set(singles).size).toBe(singles.length);
});

test("an action that the web app does not know still has its row", async () => {
  openLog("", { events: [auditEvent("loyalty_rule.create")] });

  expect(await findRows()).toEqual([
    ["20 Des, 14.32", "Rina Wijaya mengubah data", "Back office", ""],
  ]);
});

test("a role that may see nothing else reads the log without names", async () => {
  const { asked, untilIdle } = openLog("", { permissions: ["audit.view"] });

  const rows = await findRows();
  await untilIdle();

  expect(rows.map(([, activity]) => activity)).toEqual([
    "Seorang staf mencatat item terbuang500",
    "Seorang staf mencatat penjualan SDR-A-001204Rp 52.000",
    "Seorang staf mengubah harga produkRp 22.000 menjadi Rp 23.000",
    "PIN staf terkunci di tablet10 kali salah PIN",
    "Seorang staf mengatur PIN baru untuk stafAngka PIN tidak dicatat",
    "Tablet terhubung ke outletHuruf nota A",
    "Seorang staf mencatat barang masuk item12.000",
    "Seorang staf mengoreksi stok item−250",
    "Seorang staf mengubah izin peranMengembalikan uang: Tidak menjadi Ya",
  ]);
  expect(textOf(document.body)).not.toMatch(/[\da-f]{8}-[\da-f]{4}/);
  // Neither list may be read, so the filter for them is not there.
  expect(
    screen.queryByRole("combobox", { name: "Staf dan tablet" }),
  ).not.toBeInTheDocument();
  expect(
    asked.filter((url) => /\/(staff|devices|outlets|items|roles)\b/.test(url)),
  ).toEqual([]);
});

test("a person of some outlets reads where the others belong", async () => {
  openLog("", {
    hasAllOutlets: false,
    people: [rina],
    events: [auditEvent("staff.pin_set", { entityId: yoga.id })],
  });

  expect((await findRows())[0]?.[1]).toBe(
    "Rina Wijaya mengatur PIN baru untuk staf dari outlet lainAngka PIN tidak dicatat",
  );
});

test("the clock names its zone when the outlets have several", async () => {
  openLog("", { outlets: [denpasar, sudirman] });

  expect((await findRows())[0]?.[0]).toBe("20 Des, 14.32 WIB");
});

test("days wait for the zone of the outlets", async () => {
  const { released, release } = hold();
  const { asked } = openLog("?from=2026-12-20&to=2026-12-20");
  apiServer.use(
    http.get("/api/outlets", async () => {
      await released;
      return ok([denpasar, { ...sudirman, isActive: false }], { total: 2 });
    }),
  );
  await screen.findByRole("combobox", { name: "Staf dan tablet" });
  expect(asked.filter((url) => url.startsWith("/api/audit-events"))).toEqual(
    [],
  );

  release();
  await findRows();
  // An archived outlet has no say.
  expect(lastAsked(asked).from).toBe("2026-12-19T16:00:00.000Z");
});

test("the filters stand in the address and in the request", async () => {
  const { user, router, asked } = openLog();
  await findRows();
  const address = () => router.state.location.search;

  await user.click(field("Tanggal"));
  await user.click(await screen.findByRole("button", { name: "Hari ini" }));
  await waitFor(() =>
    expect(lastAsked(asked)).toEqual({
      from: "2026-12-19T17:00:00.000Z",
      to: "2026-12-20T17:00:00.000Z",
    }),
  );
  expect(address()).toEqual({ from: "2026-12-20", to: "2026-12-20" });

  await choose(user, "Data", "Staf");
  await waitFor(() =>
    expect(lastAsked(asked)).toMatchObject({ entityType: "staff" }),
  );
  await choose(user, "Aktivitas", "Mengatur PIN");
  await waitFor(() => expect(lastAsked(asked).action).toBe("staff.pin_set"));
  expect(lastAsked(asked)).not.toHaveProperty("entityType");
  expect(address()).toEqual({
    from: "2026-12-20",
    to: "2026-12-20",
    action: "staff.pin_set",
  });
  expect(field("Data")).toHaveTextContent("Staf");
  expect((await findRows()).map(([time]) => time)).toEqual(["20 Des, 13.20"]);

  // Another kind of data has other activities.
  await choose(user, "Data", "Diskon");
  await waitFor(() =>
    expect(lastAsked(asked)).toMatchObject({ entityType: "discount" }),
  );
  expect(lastAsked(asked)).not.toHaveProperty("action");
  expect(field("Aktivitas")).toHaveTextContent("Semua aktivitas");
  expect(router.history.length).toBe(1);
});

test("the log without sales stands in the address, in each part and goes away again", async () => {
  const events = Array.from({ length: 120 }, (_, index) =>
    auditEvent(index % 2 ? "sale.create" : "shift.open", {
      id: `entry ${index}`,
    }),
  );
  const { user, router, asked } = openLog("", { events });
  await findRows();

  await user.click(field("Aktivitas"));
  const options = await screen.findAllByRole("option");
  expect(options.slice(0, 2).map(textOf)).toEqual([
    "Semua aktivitas",
    "Tanpa penjualan",
  ]);
  await user.click(options[1]);

  await waitFor(() =>
    expect(lastAsked(asked)).toEqual({ excludeAction: "sale.create" }),
  );
  expect(router.state.location.search).toEqual({
    excludeAction: "sale.create",
  });
  expect(field("Aktivitas")).toHaveTextContent("Tanpa penjualan");
  await waitFor(() => expect(readRows()).toHaveLength(50));

  await user.click(screen.getByRole("button", { name: "Muat lebih banyak" }));
  await waitFor(() => expect(readRows()).toHaveLength(60));
  expect(lastAsked(asked)).toEqual({
    excludeAction: "sale.create",
    cursor: "50",
  });

  await user.click(screen.getByRole("button", { name: "Hapus filter" }));
  await waitFor(() =>
    expect(readRows().join()).toContain("mencatat penjualan"),
  );
  expect(router.state.location.search).toEqual({});
  expect(field("Aktivitas")).toHaveTextContent("Semua aktivitas");
});

test("the log without sales opens from its address", async () => {
  const { asked } = openLog("?excludeAction=sale.create");
  await findRows();

  expect(lastAsked(asked)).toEqual({ excludeAction: "sale.create" });
  expect(field("Aktivitas")).toHaveTextContent("Tanpa penjualan");
});

test("only the sales can be left out", async () => {
  const { asked } = openLog("?excludeAction=shift.open");
  await findRows();

  expect(lastAsked(asked)).toEqual({});
  expect(field("Aktivitas")).toHaveTextContent("Semua aktivitas");
});

test("a kind of data takes the choice without sales away", async () => {
  const { user, router, asked } = openLog("?excludeAction=sale.create");
  await findRows();

  await choose(user, "Data", "Staf");

  await waitFor(() =>
    expect(lastAsked(asked)).toEqual({ entityType: "staff" }),
  );
  expect(router.state.location.search).toEqual({ entityType: "staff" });
  expect(field("Aktivitas")).toHaveTextContent("Semua aktivitas");
  await user.click(field("Aktivitas"));
  await screen.findByRole("option", { name: "Mengatur PIN" });
  expect(
    screen.queryByRole("option", { name: "Tanpa penjualan" }),
  ).not.toBeInTheDocument();
});

test("a kind of data with a single activity leaves nothing to choose", async () => {
  const { user, asked } = openLog();
  await findRows();

  await choose(user, "Data", "Barang masuk");

  await waitFor(() =>
    expect(lastAsked(asked)).toEqual({ action: "stock_receipt.create" }),
  );
  expect(field("Aktivitas")).toHaveTextContent("Mencatat barang masuk");
  expect(field("Aktivitas")).toBeDisabled();
});

test("a locked PIN can be filtered among the entries of the staff", async () => {
  const { user, asked } = openLog("?entityType=staff");
  await findRows();

  await choose(user, "Aktivitas", "PIN staf terkunci");

  await waitFor(() =>
    expect(lastAsked(asked)).toEqual({ action: "staff.lock" }),
  );
});

test.each([
  ["expense", "Pengeluaran"],
  ["account", "Akun"],
])("the filter has a name for the entries of %s", async (entityType, name) => {
  const { asked } = openLog(`?entityType=${entityType}`);

  await waitFor(() => expect(lastAsked(asked)).toEqual({ entityType }));
  expect(field("Data")).toHaveTextContent(name);
});

const invitationId = "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8ce1";
const cancelled = auditEvent("invitation.cancel", {
  entityId: invitationId,
  before: { status: "pending" },
  after: { status: "cancelled" },
});
const invited = auditEvent("invitation.create", {
  id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b9520",
  entityId: invitationId,
  after: { staffId: yoga.id },
});
const lookups = (asked: string[]) =>
  asked.filter((url) => url.includes("action=invitation.create"));

test("a cancelled invitation is looked up to name its person", async () => {
  const { asked } = openLog("", { events: [cancelled, invited] });

  expect((await findRows()).map(([, activity]) => activity)).toEqual([
    "Rina Wijaya membatalkan undangan staf Yoga Saputra",
    "Rina Wijaya mengundang staf Yoga Saputra",
  ]);
  expect(lookups(asked)).toEqual([
    `/api/audit-events?entityId=${invitationId}&action=invitation.create&limit=1`,
  ]);
});

test("a cancelled invitation without its first entry names nobody", async () => {
  openLog("", { events: [cancelled] });

  expect((await findRows())[0]?.[1]).toBe(
    "Rina Wijaya membatalkan undangan staf",
  );
});

test("a row of a cancelled invitation waits, and stays when the lookup fails", async () => {
  const { released, release } = hold();
  openLog("", { events: [cancelled] });
  apiServer.use(
    http.get("/api/audit-events", async ({ request }) => {
      const asked = new URL(request.url).searchParams;
      if (!asked.has("entityId")) return ok([cancelled], { hasMore: false });
      await released;
      return fail(400, "E-100008");
    }),
  );

  const [row] = await screen.findAllByRole("rowheader");
  expect(row).toHaveTextContent("");
  release();
  expect((await findRows())[0]?.[1]).toBe(
    "Rina Wijaya membatalkan undangan staf",
  );
});

test("all activities again keep the kind of data", async () => {
  const { user, router, asked } = openLog("?action=staff.pin_set");
  await findRows();

  await choose(user, "Aktivitas", "Semua aktivitas");

  await waitFor(() =>
    expect(lastAsked(asked)).toEqual({ entityType: "staff" }),
  );
  expect(router.state.location.search).toEqual({ entityType: "staff" });
  expect(field("Data")).toHaveTextContent("Staf");
});

test("one filter finds a person or a tablet", async () => {
  const { user, asked, router } = openLog();
  await findRows();
  const filter = screen.getByRole("combobox", { name: "Staf dan tablet" });

  await user.type(filter, "yoga");
  await user.click(await screen.findByRole("option", { name: /Yoga Saputra/ }));
  await waitFor(() =>
    expect(lastAsked(asked)).toEqual({ actorStaffId: yoga.id }),
  );

  await user.clear(filter);
  await user.type(filter, "kasir utama");
  // Its outlet tells it from the tablet of the same name somewhere else.
  const tablet = await screen.findByRole("option", { name: /Kasir utama/ });
  expect(tablet).toHaveTextContent("Tablet di Kopi Senja · Kemang");
  await user.click(tablet);
  await waitFor(() =>
    expect(lastAsked(asked)).toEqual({ actorDeviceId: newTill.id }),
  );
  expect(router.state.location.search).toEqual({ deviceId: newTill.id });
  expect(filter).toHaveValue("Kasir utama");
});

test("the filters go away together and leave the focus at the title", async () => {
  const { user, router, asked } = openLog(
    `?staffId=${yoga.id}&entityType=staff&from=2026-12-01&to=2026-12-20`,
  );
  await screen.findByRole("heading", {
    name: "Tidak ada aktivitas yang cocok",
  });
  expect(
    screen.getByText(
      "Tidak ada catatan dengan filter ini. Coba filter lain atau hapus filter.",
    ),
  ).toBeVisible();

  const [inToolbar] = screen.getAllByRole("button", { name: "Hapus filter" });
  await user.click(inToolbar);

  expect(await findRows()).toHaveLength(auditEvents.length);
  expect(router.state.location.search).toEqual({});
  expect(lastAsked(asked)).toEqual({});
  expect(title()).toHaveFocus();
  expect(
    screen.queryByRole("button", { name: "Hapus filter" }),
  ).not.toBeInTheDocument();
});

test("no entry about a kind of data on some days names both", async () => {
  const { user, router } = openLog(
    "?entityType=discount&from=2026-12-14&to=2026-12-20",
  );

  expect(
    await screen.findByText(
      "Tidak ada catatan tentang diskon pada 14–20 Des 2026. Coba tanggal lain atau hapus filter.",
    ),
  ).toBeVisible();
  await user.click(
    within(table()).getByRole("button", { name: "Hapus filter" }),
  );
  await waitFor(() => expect(router.state.location.search).toEqual({}));
  expect(title()).toHaveFocus();
});

test("dates that cannot be are no filter", async () => {
  const { asked } = openLog("?from=2026-12-20&to=2026-12-14");

  expect(await findRows()).toHaveLength(auditEvents.length);
  expect(lastAsked(asked)).toEqual({});
  expect(field("Tanggal")).toHaveTextContent("Semua tanggal");
});

test("a business without an entry says so", async () => {
  openLog("", { events: [] });

  expect(
    await screen.findByRole("heading", { name: "Belum ada aktivitas" }),
  ).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Muat lebih banyak" }),
  ).not.toBeInTheDocument();
});

test("older entries come on demand, and again after a failure", async () => {
  const events = Array.from({ length: 60 }, (_, index) =>
    auditEvent("shift.open", { id: `entry ${index}` }),
  );
  const { user, asked } = openLog("", { events });
  expect(await findRows()).toHaveLength(50);
  apiServer.use(
    http.get("/api/audit-events", () => fail(400, "E-100008"), { once: true }),
  );

  await user.click(screen.getByRole("button", { name: "Muat lebih banyak" }));

  const again = await screen.findByRole("button", { name: "Coba lagi" });
  expect(again).toHaveAccessibleDescription("Belum bisa dimuat.");
  expect(readRows()).toHaveLength(50);
  await user.click(again);
  await waitFor(() => expect(readRows()).toHaveLength(60));
  expect(lastAsked(asked)).toEqual({ cursor: "50" });
  expect(
    screen.queryByRole("button", { name: "Muat lebih banyak" }),
  ).not.toBeInTheDocument();
});

test("what happened meanwhile is there when the log opens again", async () => {
  const events = [auditEvent("shift.open")];
  const { user } = openLog("", { events });
  expect(await findRows()).toHaveLength(1);

  await user.click(screen.getByRole("link", { name: "Usaha" }));
  await waitFor(() => expect(screen.queryByRole("table")).toBeNull());
  events.unshift(auditEvent("shift.close", { id: yoga.id }));
  await user.click(screen.getByRole("link", { name: "Riwayat aktivitas" }));

  await waitFor(() => expect(readRows()).toHaveLength(2));
});

test("a log that cannot be read keeps its filters and can be tried again", async () => {
  let isDown = true;
  const { user } = openLog("?entityType=staff");
  apiServer.use(
    http.get("/api/audit-events", ({ request }) => {
      if (isDown) return fail(400, "E-100008");
      const { result, meta } = listEvents(
        auditEvents,
        new URL(request.url).searchParams,
      );
      return ok(result, meta);
    }),
  );

  expect(
    await screen.findByRole("heading", { name: "Riwayat belum bisa dibuka" }),
  ).toBeVisible();
  expect(field("Data")).toHaveTextContent("Staf");
  expect(screen.queryByRole("table")).not.toBeInTheDocument();

  isDown = false;
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));
  expect(await findRows()).toHaveLength(2);
  expect(title()).toHaveFocus();
});

test("the rows stay when a list of names does not come", async () => {
  let isDown = true;
  const { user } = openLog("", { events: [auditEvent("shift.open")] });
  apiServer.use(
    http.get("/api/staff", () =>
      isDown ? fail(400, "E-100008") : ok([rina], { total: 1 }),
    ),
  );

  expect(
    await screen.findByText("Sebagian nama belum bisa dimuat."),
  ).toBeVisible();
  expect((await findRows())[0]?.[1]).toBe("Seorang staf membuka shift");

  isDown = false;
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));
  await waitFor(() =>
    expect(readRows()[0]?.[1]).toBe("Rina Wijaya membuka shift"),
  );
  expect(
    screen.queryByText("Sebagian nama belum bisa dimuat."),
  ).not.toBeInTheDocument();
});

test("a row waits for its names and shows no other text meanwhile", async () => {
  const { released, release } = hold();
  openLog("", {
    events: [auditEvent("item.update", { entityId: milkCoffee.id })],
  });
  apiServer.use(
    http.get("/api/items/:itemId", async () => {
      await released;
      return ok(milkCoffee);
    }),
  );

  const [row] = await screen.findAllByRole("rowheader");
  expect(row).toHaveTextContent("");
  release();
  expect((await findRows())[0]?.[1]).toBe(
    "Rina Wijaya mengubah produk Es Kopi Susu Gula Aren",
  );
});

test("a 404 that is not from the API deletes no record", async () => {
  openLog("", {
    events: [auditEvent("item_photo.upload", { entityId: milkCoffee.id })],
  });
  apiServer.use(
    http.get(
      "/api/items/:itemId",
      () => new HttpResponse("<h1>Not Found</h1>", { status: 404 }),
    ),
  );

  expect((await findRows())[0]?.[1]).toBe("Rina Wijaya mengunggah foto produk");
});

test("an address of an entry says nothing before the log is there", async () => {
  const { released, release } = hold();
  openLog(`?eventId=${yoga.id}`);
  apiServer.use(
    http.get("/api/audit-events", async () => {
      await released;
      return ok([], { hasMore: false });
    }),
  );
  await waitFor(() => expect(field("Tanggal")).toBeVisible());
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  release();
  expect(
    await screen.findByRole("dialog", { name: "Catatan tidak ditemukan" }),
  ).toBeVisible();
});

test("an entry of the address stays away once somebody filters", async () => {
  const { released, release } = hold();
  const photo = auditEvent("item_photo.upload", { entityId: milkCoffee.id });
  const { user, router, untilIdle } = openLog(`?eventId=${photo.id}`, {
    events: [photo],
  });
  apiServer.use(
    http.get("/api/items/:itemId", async () => {
      await released;
      return ok(milkCoffee);
    }),
  );
  await screen.findByRole("rowheader");

  await choose(user, "Data", "Staf");
  release();
  await untilIdle();
  expect(router.state.location.search).toEqual({ entityType: "staff" });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("a role without the right gets neither the part nor its data", async () => {
  const { asked, untilIdle } = openLog("", {
    permissions: without("audit.view"),
  });

  expect(
    await screen.findByText("Kamu tidak punya akses ke Riwayat aktivitas"),
  ).toBeVisible();
  await untilIdle();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(asked.filter((url) => url.startsWith("/api/audit-events"))).toEqual(
    [],
  );
});
