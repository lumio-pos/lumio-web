import { screen, waitFor, within } from "@testing-library/react";
import { delay, http } from "msw";
import { expect, test, vi } from "vitest";
import type { AuditEvent } from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import {
  barTill,
  frontTill,
  lockedTill,
  revokedTill,
} from "../../testing/devices.ts";
import { hold } from "../../testing/hold.ts";
import { minutesAgo } from "../../testing/now.ts";
import { openDevices } from "../../testing/open-devices.ts";
import {
  denpasar,
  kemang,
  sudirman,
  withPrefix,
} from "../../testing/outlets.ts";
import { budi } from "../../testing/people.ts";
import { without } from "../../testing/permissions.ts";

const DEVICES = "/api/devices";
const DEVICE = `${DEVICES}/:id`;
const OUTLETS = "/api/outlets";
const LOG = "/api/audit-events";

const addressOf = ({ id }: { id: string }) => `/devices?deviceId=${id}`;
const findDrawer = (name: string) => screen.findByRole("dialog", { name });
const facts = () => {
  const drawer = within(screen.getByRole("dialog"));
  return drawer
    .getAllByRole("term")
    .map((term, index) => [
      term.textContent,
      drawer.getAllByRole("definition")[index]?.textContent,
    ]);
};
const allIn = "Semua penjualan dari perangkat ini sudah masuk.";
const lateSales = /^Penjualan yang belum terkirim masih bisa masuk/;

test("opens a device beside the list and closes to the same row", async () => {
  const { user, router } = openDevices();
  const link = await screen.findByRole("link", { name: "Kasir depan" });

  await user.click(link);

  const drawer = within(await findDrawer("Kasir depan"));
  expect(
    drawer.getByText("Kopi Senja · Sudirman · Huruf nota A"),
  ).toBeVisible();
  expect(facts()).toEqual([
    ["Nama", "Kasir depan"],
    ["Outlet", "Kopi Senja · Sudirman"],
    ["Huruf nota", "A"],
    ["Terhubung sejak", "2 Des 2026, 09.12"],
    ["Kontak terakhir", "2 menit lalu"],
    ["Sinkron terakhir", "2 menit lalu"],
  ]);
  expect(drawer.getByText("Aktif")).toBeVisible();
  expect(drawer.getByText(allIn)).toBeVisible();
  expect(router.state.location.search).toEqual({ deviceId: frontTill.id });

  await user.click(drawer.getByRole("button", { name: "Tutup" }));

  await waitFor(() => expect(link).toHaveFocus());
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(router.state.location.search).toEqual({});
});

test.each([
  { prefix: "SDR", text: "A (seperti SDR-A-000001)" },
  { prefix: null, text: "A" },
])(
  "tells where the letter stands when the front part is $prefix",
  async ({ prefix, text }) => {
    openDevices({
      url: addressOf(frontTill),
      outlets: [withPrefix(sudirman, prefix)],
    });

    await findDrawer("Kasir depan");

    await waitFor(() => expect(facts()).toContainEqual(["Huruf nota", text]));
  },
);

test("opens a device from the menu of its row", async () => {
  const { user } = openDevices();

  await user.click(
    await screen.findByRole("button", { name: "Aksi untuk Kasir bar" }),
  );
  await user.click(
    await screen.findByRole("menuitem", { name: "Lihat detail" }),
  );

  await findDrawer("Kasir bar");
});

test("says that a silent device is locked", async () => {
  openDevices({ url: addressOf(lockedTill) });

  const drawer = within(await findDrawer("Tablet cadangan"));
  expect(drawer.getByText("Tidak tersambung 7 hari")).toBeVisible();
  expect(
    drawer.getByText(
      "Jualan di perangkat ini terkunci sampai perangkat online lagi.",
    ),
  ).toBeVisible();
  expect(drawer.getByText("Terkunci")).toBeVisible();
  // It can hold sales that nobody knows of.
  expect(drawer.queryByText(allIn)).not.toBeInTheDocument();
});

test.each([
  { why: "never synced", changes: { lastSyncAt: null } },
  {
    why: "holds sales that it could not send",
    changes: { lastContactAt: minutesAgo(0), lastSyncAt: minutesAgo(3) },
  },
  {
    why: "can be offline and go on selling",
    changes: { lastContactAt: minutesAgo(6), lastSyncAt: minutesAgo(6) },
  },
  {
    why: "was heard of later than the clock here says",
    changes: { lastContactAt: minutesAgo(-2), lastSyncAt: minutesAgo(-2) },
  },
  {
    why: "was connected again since",
    changes: { enrolledAt: minutesAgo(1), lastSyncAt: minutesAgo(2) },
  },
])(
  "does not say that all sales are in for a device that $why",
  async ({ changes }) => {
    const till = { ...frontTill, ...changes };
    openDevices({ url: addressOf(till), devices: [till] });

    const drawer = within(await findDrawer("Kasir depan"));
    expect(drawer.queryByText(allIn)).not.toBeInTheDocument();
  },
);

test("says that all sales are in for five minutes after a contact", async () => {
  openDevices({ url: addressOf(frontTill) });
  await screen.findByText(allIn);

  // Nobody touches the page, and it asks for nothing.
  vi.setSystemTime(minutesAgo(-2.9));
  await screen.findAllByText("4 menit lalu");
  expect(screen.getByText(allIn)).toBeVisible();

  vi.setSystemTime(minutesAgo(-3));
  await waitFor(() =>
    expect(screen.queryByText(allIn)).not.toBeInTheDocument(),
  );
});

test("says that all sales are in although the clock here is a little slow", async () => {
  const time = minutesAgo(-0.9);
  const till = { ...frontTill, lastContactAt: time, lastSyncAt: time };
  openDevices({ url: addressOf(till), devices: [till] });

  await screen.findByText(allIn);
});

test("a revoked device can send its sales for seven days", async () => {
  const till = { ...revokedTill, revokedAt: "2026-12-13T07:33:00.000Z" };
  openDevices({ url: addressOf(till), devices: [till] });

  const drawer = within(await findDrawer("Kasir lama"));
  expect(
    drawer.getByText(
      "Penjualan yang belum terkirim masih bisa masuk sampai 20 Des.",
    ),
  ).toBeVisible();
  expect(drawer.getByRole("heading", { name: "Akses dicabut" })).toBeVisible();
  expect(
    drawer.getByText(
      "Dicabut 13 Des 2026, 14.33. Perangkat ini tidak bisa dihubungkan ulang; hubungkan sebagai perangkat baru.",
    ),
  ).toBeVisible();
});

test("says nothing about sales once they can no longer come in", async () => {
  openDevices({ url: addressOf(revokedTill) });

  const drawer = within(await findDrawer("Kasir lama"));
  expect(drawer.getByText(/^Dicabut 3 Des 2026, 21\.20\./)).toBeVisible();
  expect(drawer.queryByText(lateSales)).not.toBeInTheDocument();
  expect(drawer.queryByText(allIn)).not.toBeInTheDocument();
});

const revocation: AuditEvent = {
  id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8e99",
  at: "2026-12-03T14:20:00.000Z",
  actorStaffId: budi.id,
  actorDeviceId: null,
  action: "device.revoke",
  entityType: "device",
  entityId: revokedTill.id,
  before: { state: "active" },
  after: { state: "revoked" },
};

test("names who cut off a device", async () => {
  const { asked } = openDevices({ url: addressOf(revokedTill) });
  apiServer.use(
    http.get(LOG, () => ok([revocation], { hasMore: true })),
    http.get(`/api/staff/${budi.id}`, () => ok(budi)),
  );

  await screen.findByText(
    "Dicabut 3 Des 2026, 21.20 oleh Budi Santoso. Perangkat ini tidak bisa dihubungkan ulang; hubungkan sebagai perangkat baru.",
  );
  expect(asked).toContain(
    `${LOG}?entityType=device&entityId=${revokedTill.id}&action=device.revoke&limit=1`,
  );
});

test.each([
  { why: "may not see the profile", answer: () => ok([revocation]) },
  {
    why: "finds a till in the log",
    answer: () => ok([{ ...revocation, actorStaffId: null }]),
  },
  { why: "may no longer read the log", answer: () => fail(403, "E-110011") },
])("names nobody to a person who $why", async ({ answer }) => {
  const { untilIdle } = openDevices({ url: addressOf(revokedTill) });
  apiServer.use(
    http.get(LOG, answer),
    http.get("/api/staff/:id", () => fail(404, "E-160001")),
  );

  await screen.findByText(/^Dicabut 3 Des 2026, 21\.20\./);
  await untilIdle();
  expect(screen.getByText(/^Dicabut 3 Des 2026, 21\.20\./)).toBeVisible();
});

test.each(["audit.view", "staff.view"] as const)(
  "reads nothing from the log without the right %s",
  async (permission) => {
    const { asked, untilIdle } = openDevices({
      url: addressOf(revokedTill),
      user: { permissions: without(permission) },
    });

    await screen.findByText(/^Dicabut 3 Des 2026, 21\.20\./);
    await untilIdle();
    expect(asked.join()).not.toContain(LOG);
  },
);

test("opens by its address and closes to the list", async () => {
  const answer = hold();
  const { user, router } = openDevices({
    url: `${addressOf(lockedTill)}&status=active`,
  });
  apiServer.use(
    http.get(DEVICE, async () => {
      await answer.released;
      return ok(lockedTill);
    }),
  );

  const drawer = await findDrawer("Perangkat");
  expect(within(drawer).getByText("Memuat")).toBeInTheDocument();
  expect(within(drawer).queryByRole("term")).not.toBeInTheDocument();

  answer.release();
  expect(await findDrawer("Tablet cadangan")).toBe(drawer);

  await user.keyboard("{Escape}");
  await waitFor(() =>
    expect(router.state.location.search).toEqual({ status: "active" }),
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("shows what the list knows until the device is there", async () => {
  const { user } = openDevices();
  const answer = hold();
  apiServer.use(
    http.get(DEVICE, async () => {
      await answer.released;
      return ok({ ...barTill, name: "Kasir baru" });
    }),
  );

  await user.click(await screen.findByRole("link", { name: "Kasir bar" }));
  await findDrawer("Kasir bar");
  expect(facts()).toContainEqual(["Kontak terakhir", "40 menit lalu"]);

  answer.release();
  await findDrawer("Kasir baru");
});

test("a device that cannot be read can be asked for again", async () => {
  const { user } = openDevices({ url: `${addressOf(lockedTill)}&page=1` });
  apiServer.use(
    http.get(DEVICES, () => fail(403, "E-110011")),
    http.get(DEVICE, () => fail(403, "E-110011"), { once: true }),
  );

  const drawer = within(await findDrawer("Perangkat"));
  await drawer.findByText("Detail perangkat belum bisa dibuka");
  await user.click(drawer.getByRole("button", { name: "Coba lagi" }));

  await findDrawer("Tablet cadangan");
  expect(drawer.getByRole("heading", { name: "Perangkat" })).toHaveFocus();
});

test("shows the device without its outlet when the outlets failed", async () => {
  const { user } = openDevices({ url: addressOf(barTill) });
  apiServer.use(http.get(OUTLETS, () => fail(403, "E-110011"), { once: true }));

  const drawer = within(await findDrawer("Kasir bar"));
  expect(drawer.getByText("Huruf nota B")).toBeVisible();
  expect(facts()).toContainEqual(["Outlet", "–"]);
  // The button for a code has the same words as its reason.
  expect(
    drawer.getByText("Nama outlet belum bisa dimuat.", { ignore: "[hidden]" }),
  ).toBeVisible();
  expect(
    drawer.getByRole("button", { name: "Buat kode hubungkan ulang" }),
  ).toHaveAccessibleDescription("Nama outlet belum bisa dimuat.");

  await user.click(drawer.getByRole("button", { name: "Coba lagi" }));
  await drawer.findByText("Kopi Senja · Sudirman · Huruf nota B");
  expect(drawer.getByRole("heading", { name: "Perangkat" })).toHaveFocus();
});

test("a device that is gone leads back to the list, which is read again", async () => {
  const { user, router, asked } = openDevices({ url: addressOf(barTill) });
  apiServer.use(http.get(DEVICE, () => fail(404, "E-170001")));

  const drawer = within(await findDrawer("Perangkat ini tidak ditemukan"));
  expect(
    drawer.getByText(
      "Tautannya mungkin salah, atau perangkat ini dari outlet yang tidak bisa kamu buka.",
    ),
  ).toBeVisible();
  await vi.waitFor(() =>
    expect(
      asked.filter((address) => address.startsWith(`${DEVICES}?`)),
    ).toHaveLength(2),
  );

  await user.click(
    drawer.getByRole("button", { name: "Lihat semua perangkat" }),
  );
  await waitFor(() => expect(router.state.location.search).toEqual({}));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("a device stays gone while the page asks for it again", async () => {
  const { asked } = openDevices({ url: addressOf(barTill), devices: [] });
  const gone = "Perangkat ini tidak ditemukan";
  await findDrawer(gone);
  apiServer.use(http.get(DEVICE, () => delay("infinite")));

  // The person comes back to the tab.
  vi.setSystemTime("2026-12-20T07:34:00.000Z");
  window.dispatchEvent(new Event("visibilitychange"));

  await waitFor(() =>
    expect(
      asked.filter((address) => address === `${DEVICES}/${barTill.id}`),
    ).toHaveLength(2),
  );
  expect(await findDrawer(gone)).toBeVisible();
});

test("the next device takes the place of the one before", async () => {
  const { router } = openDevices({ url: addressOf(barTill) });
  await findDrawer("Kasir bar");

  router.history.push(addressOf(frontTill));

  await findDrawer("Kasir depan");
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
});

test("times stand in the zone of the outlet of the device", async () => {
  openDevices({
    url: addressOf(lockedTill),
    outlets: [{ ...denpasar, id: kemang.id }, sudirman],
  });

  await findDrawer("Tablet cadangan");
  expect(facts()).toContainEqual([
    "Terhubung sejak",
    "28 Nov 2026, 15.05 WITA",
  ]);
  expect(facts()).toContainEqual(["Kontak terakhir", "12 Des, 19.40 WITA"]);
});

test("the last day for sales is that of the outlet", async () => {
  // The 19th in Denpasar, the 18th here.
  const till = {
    ...revokedTill,
    outletId: denpasar.id,
    revokedAt: "2026-12-18T16:30:00.000Z",
  };
  openDevices({ url: addressOf(till), devices: [till], outlets: [denpasar] });

  await screen.findByText(
    "Penjualan yang belum terkirim masih bisa masuk sampai 26 Des.",
  );
});
