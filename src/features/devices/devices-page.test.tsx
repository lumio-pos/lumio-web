import { act, screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { delay, http } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { barTill, device, frontTill } from "../../testing/devices.ts";
import { hold } from "../../testing/hold.ts";
import { openDevices } from "../../testing/open-devices.ts";
import { bintaro, denpasar, kemang, sudirman } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";

const DEVICES = "/api/devices";
const OUTLETS = "/api/outlets";

const table = () => screen.getByRole("table", { name: "Perangkat" });
/** By what its cells say, from the first on. */
const findRow = (text: string) =>
  screen.findByRole("row", { name: (name) => name.startsWith(text) });
/** The names in the table, from top to bottom. */
const names = () =>
  within(table())
    .getAllByRole("rowheader")
    .map((cell) => cell.querySelector("[title]")?.textContent);
const listRequests = (asked: string[]) =>
  asked.filter((address) => address.startsWith(`${DEVICES}?`));
const title = () => screen.getByRole("heading", { level: 1 });
const connect = () =>
  screen.getByRole("button", { name: "Hubungkan perangkat" });

async function choose(user: UserEvent, select: string, option: string) {
  await user.click(
    await screen.findByRole("button", { name: new RegExp(`${select}$`) }),
  );
  await user.click(await screen.findByRole("option", { name: option }));
}

test("shows where each device is and when it last synced", async () => {
  const { asked } = openDevices();

  await findRow(
    "Kasir bar Huruf nota B Kopi Senja · Sudirman Aktif 40 menit lalu",
  );
  for (const row of [
    "Kasir depan Huruf nota A Kopi Senja · Sudirman Aktif 2 menit lalu",
    "Kasir lama Huruf nota C Kopi Senja · Sudirman Dicabut 3 Des, 21.15",
    "Kasir utama Huruf nota A Kopi Senja · Kemang Aktif Belum pernah Baru terhubung hari ini",
    "Tablet cadangan Huruf nota B Kopi Senja · Kemang Terkunci 12 Des, 18.40 Tidak tersambung 7 hari",
  ]) {
    expect(await findRow(row)).toBeVisible();
  }
  expect(names()).toHaveLength(5);
  expect(screen.getByText("5 perangkat")).toBeVisible();
  expect(document.title).toBe("Perangkat · Lumio");
  expect(listRequests(asked)).toEqual([`${DEVICES}?page=1&pageSize=50`]);
});

test("a device that never synced says since when only on its first day", async () => {
  openDevices({ devices: [device(kemang, { lastSyncAt: null })] });

  await findRow(
    "Kasir A Huruf nota A Kopi Senja · Kemang Aktif Belum pernah Aksi untuk",
  );
});

test("the filters go to the API and stand in the address", async () => {
  const { user, router, asked } = openDevices();
  await findRow("Kasir bar");

  await choose(user, "Status", "Aktif");
  await waitFor(() =>
    expect(names()).toEqual(["Kasir bar", "Kasir depan", "Kasir utama"]),
  );
  await choose(user, "Outlet", kemang.name);
  await waitFor(() => expect(names()).toEqual(["Kasir utama"]));

  expect(screen.getByText("1 perangkat")).toBeVisible();
  expect(router.state.location.search).toEqual({
    status: "active",
    outletId: kemang.id,
  });
  expect(listRequests(asked).at(-1)).toBe(
    `${DEVICES}?page=1&pageSize=50&outletId=${kemang.id}&state=active`,
  );

  await choose(user, "Status", "Semua status");
  await choose(user, "Outlet", "Semua outlet");
  await waitFor(() => expect(names()).toHaveLength(5));
  expect(router.state.location.search).toEqual({});
});

const manyTills = Array.from({ length: 100 }, (_, index) =>
  device(sudirman, { name: `Kasir ${index + 1}` }),
);

test("a shop with 100 devices reads them by the page, and a filter starts at the first", async () => {
  const { user, router, asked } = openDevices({
    devices: [...manyTills, device(kemang, { name: "Tablet kemang" })],
  });
  await findRow("Kasir 1 ");
  expect(names()).toHaveLength(50);
  expect(screen.getByText("Menampilkan 1–50 dari 101 perangkat")).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Halaman berikutnya" }));
  await user.click(screen.getByRole("button", { name: "Halaman berikutnya" }));
  await findRow("Tablet kemang");
  expect(names()).toEqual(["Tablet kemang"]);
  expect(router.state.location.search).toEqual({ page: 3 });

  await choose(user, "Outlet", sudirman.name);
  await findRow("Kasir 1 ");
  expect(router.state.location.search).toEqual({ outletId: sudirman.id });
  expect(listRequests(asked).at(-1)).toContain("page=1");
});

test("a page of the address opens, and past the end the last one", async () => {
  const { router } = openDevices({
    url: "/devices?page=2",
    devices: manyTills,
  });
  await findRow("Kasir 51 ");
  expect(router.state.location.search).toEqual({ page: 2 });

  await act(() => router.navigate({ to: "/devices", search: { page: 9 } }));
  await waitFor(() =>
    expect(router.state.location.search).toEqual({ page: 2 }),
  );
  await findRow("Kasir 51 ");
});

test("keeps the rows until those of the next filter are there", async () => {
  const { user } = openDevices();
  await findRow("Kasir bar");
  const answer = hold();
  apiServer.use(
    http.get(DEVICES, async () => {
      await answer.released;
      return ok([barTill], { total: 1 });
    }),
  );

  await choose(user, "Outlet", sudirman.name);
  expect(table()).toHaveAttribute("aria-busy", "true");
  expect(names()).toHaveLength(5);

  answer.release();
  await waitFor(() => expect(names()).toEqual(["Kasir bar"]));
  expect(table()).toHaveAttribute("aria-busy", "false");
});

test("waits with the rows until it knows the outlets in them", async () => {
  const answer = hold();
  openDevices();
  apiServer.use(
    http.get(OUTLETS, async () => {
      await answer.released;
      return ok([kemang, sudirman], { total: 2 });
    }),
  );

  expect(
    await screen.findByRole("table", { name: "Perangkat" }),
  ).toHaveAttribute("aria-busy", "true");
  expect(screen.queryByRole("rowheader")).not.toBeInTheDocument();
  expect(screen.queryByText(/\d perangkat$/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Outlet$/ })).toBeDisabled();
  expect(connect()).toBeDisabled();

  answer.release();
  await findRow("Kasir bar");
  expect(connect()).toBeEnabled();
});

test("a list that failed can be read again", async () => {
  const { user } = openDevices();
  apiServer.use(http.get(DEVICES, () => fail(403, "E-110011"), { once: true }));

  await screen.findByRole("heading", {
    name: "Daftar perangkat belum bisa dibuka",
  });
  // Another filter can work.
  expect(screen.getByRole("button", { name: /Status$/ })).toBeEnabled();

  await user.click(screen.getByRole("button", { name: "Coba lagi" }));
  await findRow("Kasir bar");
  expect(title()).toHaveFocus();
});

test("shows the devices without the names of the outlets when those failed", async () => {
  const { user } = openDevices();
  apiServer.use(http.get(OUTLETS, () => fail(403, "E-110011"), { once: true }));

  await findRow("Kasir bar Huruf nota B – Aktif 40 menit lalu");
  // The button beside the title has the same words as its reason.
  expect(
    screen.getByText("Nama outlet belum bisa dimuat.", { ignore: "[hidden]" }),
  ).toBeVisible();
  expect(screen.getByRole("button", { name: /Outlet$/ })).toBeDisabled();
  expect(connect()).toHaveAccessibleDescription(
    "Nama outlet belum bisa dimuat.",
  );

  await user.click(screen.getByRole("button", { name: "Coba lagi" }));
  await findRow("Kasir bar Huruf nota B Kopi Senja · Sudirman");
  expect(
    screen.queryByText("Nama outlet belum bisa dimuat."),
  ).not.toBeInTheDocument();
  expect(title()).toHaveFocus();
});

test("takes the filters off that leave no device", async () => {
  const { user, router } = openDevices({
    url: `/devices?status=revoked&outletId=${kemang.id}`,
  });
  await screen.findByRole("heading", { name: "Perangkat tidak ditemukan" });
  expect(screen.getByText("0 perangkat")).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Hapus filter" }));

  await findRow("Kasir bar");
  expect(router.state.location.search).toEqual({});
  expect(title()).toHaveFocus();
});

test("asks nothing about an outlet of others", async () => {
  const { user, asked, untilIdle } = openDevices({
    url: `/devices?outletId=${bintaro.id}`,
  });

  await screen.findByRole("heading", {
    name: "Kamu tidak punya akses ke outlet ini",
  });
  await untilIdle();
  expect(listRequests(asked)).toEqual([]);

  await choose(user, "Outlet", kemang.name);
  await findRow("Kasir utama");
});

test("says the same when only the API knows that the outlet is one of others", async () => {
  const { user, asked } = openDevices({
    url: `/devices?outletId=${kemang.id}`,
  });
  apiServer.use(http.get(DEVICES, () => fail(403, "E-180002")));

  const noAccess = await screen.findByRole("heading", {
    name: "Kamu tidak punya akses ke outlet ini",
  });

  // It stays while the page asks again for a person who comes back to the tab.
  apiServer.use(http.get(DEVICES, () => delay("infinite")));
  window.dispatchEvent(new Event("visibilitychange"));
  await waitFor(() => expect(listRequests(asked)).toHaveLength(2));
  expect(noAccess).toBeVisible();

  apiServer.use(http.get(DEVICES, () => ok([frontTill], { total: 1 })));
  await choose(user, "Outlet", sudirman.name);
  await findRow("Kasir depan");
});

test("an archived outlet in the address is no filter", async () => {
  const closed = { ...bintaro, isActive: false };
  openDevices({
    url: `/devices?outletId=${closed.id}`,
    outlets: [closed, kemang, sudirman],
    devices: [
      frontTill,
      device(closed, { name: "Kasir tutup", state: "revoked" }),
    ],
  });

  await waitFor(() => expect(names()).toEqual(["Kasir depan", "Kasir tutup"]));
  // Its name still stands in the rows.
  expect(screen.getByText(closed.name)).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Semua outlet Outlet" }),
  ).toBeVisible();
});

test("with one outlet there is nothing to choose", async () => {
  openDevices({ outlets: [sudirman], devices: [barTill] });

  await findRow("Kasir bar");
  expect(
    screen.queryByRole("button", { name: /Outlet$/ }),
  ).not.toBeInTheDocument();
});

test("a time in another zone than here names its zone", async () => {
  const till = device(denpasar, { lastSyncAt: "2026-12-18T04:05:00.000Z" });
  openDevices({ outlets: [denpasar], devices: [till] });

  await findRow(
    "Kasir A Huruf nota A Kopi Senja · Denpasar Aktif 18 Des, 12.05 WITA",
  );
});

test("a tenant without an outlet is told to make one first", async () => {
  openDevices({ outlets: [], devices: [] });

  await screen.findByRole("heading", { name: "Buat outlet dulu" });
  expect(
    screen.getByText("Tiap perangkat kasir terhubung ke satu outlet."),
  ).toBeVisible();
  expect(connect()).toHaveAccessibleDescription("Buat outlet dulu");
  expect(screen.getByRole("link", { name: "Buka Outlet" })).toHaveAttribute(
    "href",
    "/outlets",
  );
});

test("a role that cannot make an outlet is not sent to do so", async () => {
  openDevices({
    outlets: [],
    devices: [],
    user: { permissions: without("outlets.manage") },
  });

  await screen.findByRole("heading", { name: "Buat outlet dulu" });
  expect(
    screen.queryByRole("link", { name: "Buka Outlet" }),
  ).not.toBeInTheDocument();
});

test("a role that cannot connect a device reads where they will be", async () => {
  openDevices({
    devices: [],
    user: { permissions: without("devices.manage") },
  });

  await screen.findByRole("heading", { name: "Belum ada perangkat" });
});

test("reads the list again when the person comes back, however young it is", async () => {
  const { asked, comeBackAt } = openDevices();
  await findRow("Kasir bar");
  const more = device(kemang, { name: "Kasir baru" });
  apiServer.use(http.get(DEVICES, () => ok([barTill, more], { total: 2 })));

  await comeBackAt("2026-12-20T07:32:10.000Z");

  await findRow("Kasir baru");
  expect(listRequests(asked)).toHaveLength(1);
});

test.each(["devices.view", "outlets.view"] as const)(
  "a role without %s has no such page",
  async (permission) => {
    const { asked } = openDevices({
      user: { permissions: without(permission) },
    });

    await screen.findByRole("heading", { name: /tidak punya akses/ });
    expect(
      screen.queryByRole("link", { name: "Perangkat" }),
    ).not.toBeInTheDocument();
    expect(listRequests(asked)).toEqual([]);
  },
);
