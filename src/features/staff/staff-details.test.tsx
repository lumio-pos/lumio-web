import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { afterEach, expect, test, vi } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { now } from "../../testing/now.ts";
import { openStaff } from "../../testing/open-staff.tsx";
import { bintaro, kemang, sudirman } from "../../testing/outlets.ts";
import {
  andi,
  budi,
  everybody,
  maya,
  rina,
  sari,
} from "../../testing/people.ts";
import { without } from "../../testing/permissions.ts";
import { managerRole, ownerRole, roles } from "../../testing/roles.ts";
import { tenant } from "../../testing/tenant.ts";

const PROFILE = "/api/staff/:staffId";
const ROLES = "/api/roles";

const addressOf = ({ id }: typeof rina) => `/staff?staffId=${id}`;
const findDrawer = (name: string) => screen.findByRole("dialog", { name });
const facts = () => {
  const list = within(screen.getByRole("dialog"));
  return list
    .getAllByRole("term")
    .map((term, index) => [
      term.textContent,
      list.getAllByRole("definition")[index]?.textContent,
    ]);
};

afterEach(() => {
  vi.useRealTimers();
});

test("opens a person beside the list and closes to the same row", async () => {
  const { user, router } = openStaff();
  const link = await screen.findByRole("link", { name: "Andi Pratama" });

  await user.click(link);

  const drawer = within(await findDrawer("Andi Pratama"));
  expect(
    drawer.getByText("Kasir · Kopi Senja · Kemang, Kopi Senja · Sudirman"),
  ).toBeVisible();
  expect(facts()).toEqual([
    ["Nama", "Andi Pratama"],
    ["Peran", "Kasir"],
    ["Outlet", "Kopi Senja · Kemang, Kopi Senja · Sudirman"],
  ]);
  expect(router.state.location.search).toEqual({ staffId: andi.id });

  await user.click(drawer.getByRole("button", { name: "Tutup" }));

  await waitFor(() => expect(link).toHaveFocus());
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(router.state.location.search).toEqual({});
});

test("after the form, closing the details leads back to where they were opened", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now });
  const { user, comeBackAt } = openStaff({ url: addressOf(andi) });
  const title = () => screen.getByRole("heading", { name: "Staf" });
  const visitForm = async () => {
    await user.click(
      await screen.findByRole("button", { name: "Ubah profil" }),
    );
    await findDrawer("Ubah profil");
    await user.keyboard("{Escape}");
    await findDrawer("Andi Pratama");
  };

  // Opened by their address, they have no row to go back to.
  await visitForm();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(title()).toHaveFocus());

  const link = screen.getByRole("link", { name: "Andi Pratama" });
  await user.click(link);
  await visitForm();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(link).toHaveFocus());

  await user.click(link);
  await visitForm();
  apiServer.use(http.get("/api/staff", () => ok([rina], { total: 1 })));
  await comeBackAt("2026-12-20T07:34:00.000Z");
  await waitFor(() => expect(link).not.toBeInTheDocument());
  await user.keyboard("{Escape}");
  await waitFor(() => expect(title()).toHaveFocus());
});

test("a press on the row opens the person too", async () => {
  const { user } = openStaff();

  await user.click(await screen.findByText("Terkunci"));

  await findDrawer("Andi Pratama");
});

test("says that a PIN is locked", async () => {
  openStaff({ url: addressOf(andi) });

  const drawer = within(await findDrawer("Andi Pratama"));
  expect(drawer.getByText("PIN terkunci")).toBeVisible();
  expect(drawer.getByText("Terkunci")).toBeVisible();
});

test("says what a person who left has kept", async () => {
  openStaff({
    url: addressOf(maya),
    people: [{ ...maya, lockState: "hard" }],
  });

  const drawer = within(await findDrawer("Maya Anggraini"));
  expect(drawer.getByText("Staf nonaktif")).toBeVisible();
  expect(
    drawer.getByText(
      "Maya tidak bisa masuk ke kasir atau back office. Riwayatnya tetap ada.",
    ),
  ).toBeVisible();
  // One banner is enough, and the PIN does not matter now.
  expect(drawer.queryByText("PIN terkunci")).not.toBeInTheDocument();
  expect(drawer.getByText("Akses berhenti")).toBeVisible();
  expect(
    drawer.getByText(
      "Akun Maya masih tersimpan. Aksesnya kembali setelah Maya aktif, tapi Maya perlu masuk lagi.",
    ),
  ).toBeVisible();
});

test("says who got an invitation and how long it works", async () => {
  openStaff({ url: addressOf(budi) });

  const drawer = within(await findDrawer("Budi Santoso"));
  expect(drawer.getByText("Diundang")).toBeVisible();
  expect(
    drawer.getByText(
      "Undangan dikirim ke budi.santoso@gmail.com, berlaku sampai 27 Desember 2026.",
    ),
  ).toBeVisible();
});

test.each([
  [
    "has accepted it",
    { hasBackOfficeAccess: true },
    "Budi bisa masuk ke back office dengan email dan kata sandinya.",
  ],
  [
    "was deactivated",
    { isActive: false },
    "Belum punya akses. Aktifkan Budi dulu sebelum mengundang.",
  ],
])("an invitation is over for somebody who %s", async (_, changes, text) => {
  openStaff({ url: addressOf(budi), people: [{ ...budi, ...changes }] });

  const drawer = within(await findDrawer("Budi Santoso"));
  expect(drawer.getByText(text)).toBeVisible();
  expect(drawer.queryByText("Diundang")).not.toBeInTheDocument();
  expect(drawer.queryByText(/^Undangan dikirim/)).not.toBeInTheDocument();
  expect(
    drawer.queryByRole("button", { name: "Undang" }),
  ).not.toBeInTheDocument();
});

test("offers no invitation while nobody knows whether there is one", async () => {
  const { user } = openStaff({ url: addressOf(sari) });
  apiServer.use(
    http.get("/api/invitations", () => fail(403, "E-110011"), { once: true }),
  );

  const drawer = within(await findDrawer("Sari Dewi"));
  expect(drawer.getByText("–")).toBeVisible();
  expect(
    drawer.queryByRole("button", { name: "Undang" }),
  ).not.toBeInTheDocument();

  await user.click(drawer.getByRole("button", { name: "Coba lagi" }));
  await drawer.findByText(
    "Belum punya akses. Undang lewat email kalau Sari perlu membuka back office.",
  );
  expect(drawer.getByRole("button", { name: "Undang" })).toBeVisible();
});

test("asks nobody to invite a person with more rights", async () => {
  openStaff({
    url: addressOf(sari),
    people: [{ ...sari, roleId: ownerRole.id }],
    user: { role: managerRole, permissions: managerRole.permissions },
  });

  const drawer = within(await findDrawer("Sari Dewi"));
  expect(drawer.getByText("—")).toBeVisible();
  expect(
    drawer.queryByRole("button", { name: "Undang" }),
  ).not.toBeInTheDocument();
});

test("names every outlet, the archived ones too", async () => {
  const closed = { ...bintaro, isActive: false };
  openStaff({
    url: addressOf(sari),
    people: [{ ...sari, outletIds: [sudirman.id, closed.id, kemang.id] }],
    outlets: [closed, kemang, sudirman],
  });

  const drawer = within(await findDrawer("Sari Dewi"));
  expect(drawer.getByText("Kasir · 3 outlet")).toBeVisible();
  expect(facts()).toContainEqual([
    "Outlet",
    "Kopi Senja · Bintaro (diarsipkan), Kopi Senja · Kemang, Kopi Senja · Sudirman",
  ]);
});

test.each([
  ["", () => ok(tenant())],
  [", also when the business cannot be read", () => fail(403, "E-110011")],
])(
  "calls an owner without a name of their own by the whole name%s",
  async (_, answer) => {
    const { name } = tenant();
    openStaff({ url: addressOf(rina), people: [{ ...rina, name }] });
    apiServer.use(http.get("/api/tenant", answer));

    await findDrawer(name);
    await screen.findByText(
      `${name} bisa masuk ke back office dengan email dan kata sandinya.`,
    );
  },
);

test("opens by its address and closes to the list", async () => {
  const answer = hold();
  const { user, router } = openStaff({ url: `${addressOf(maya)}&page=1` });
  apiServer.use(
    http.get(ROLES, async () => {
      await answer.released;
      return ok(roles, { total: roles.length });
    }),
  );

  const drawer = await findDrawer("Profil staf");
  expect(within(drawer).getByText("Memuat")).toBeInTheDocument();
  expect(within(drawer).queryByRole("term")).not.toBeInTheDocument();

  answer.release();
  expect(await findDrawer("Maya Anggraini")).toBe(drawer);

  await user.keyboard("{Escape}");
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Staf" })).toHaveFocus(),
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(router.state.location.search).toEqual({});
});

test("says that a person is gone and reads the list again", async () => {
  const { user, asked } = openStaff();
  await user.click(await screen.findByRole("link", { name: "Sari Dewi" }));
  await findDrawer("Sari Dewi");
  await user.keyboard("{Escape}");

  apiServer.use(http.get(PROFILE, () => fail(404, "E-160001")));
  asked.length = 0;
  await user.click(await screen.findByRole("link", { name: "Budi Santoso" }));

  const drawer = await findDrawer("Profil staf ini tidak ditemukan");
  expect(
    within(drawer).getByText(
      "Mungkin sudah dihapus atau pindah ke outlet yang tidak kamu kelola.",
    ),
  ).toBeVisible();
  await waitFor(() =>
    expect(asked.some((address) => address.startsWith("/api/staff?"))).toBe(
      true,
    ),
  );
  // Once, although the profile stays unknown.
  expect(asked.filter((address) => address.endsWith(budi.id))).toHaveLength(1);
});

test("a person who is gone stays gone while the page asks again", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now });
  const answer = hold();
  const { user, asked } = openStaff({ url: addressOf(sari), people: [rina] });
  const title = "Profil staf ini tidak ditemukan";
  const drawer = await findDrawer(title);
  const button = within(drawer).getByRole("button", { name: "Tutup" });
  button.focus();
  apiServer.use(
    http.get(`/api/staff/${sari.id}`, async () => {
      await answer.released;
      return fail(404, "E-160001");
    }),
  );

  asked.length = 0;
  vi.setSystemTime(now.getTime() + 2 * 60_000);
  window.dispatchEvent(new Event("visibilitychange"));
  await waitFor(() => expect(asked).toContain(`/api/staff/${sari.id}`));

  expect(screen.getByRole("dialog", { name: title })).toBe(drawer);
  expect(button).toHaveFocus();
  answer.release();
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("a profile that failed can be read again", async () => {
  const { user } = openStaff({ url: addressOf(maya) });
  apiServer.use(
    http.get(`/api/staff/${maya.id}`, () => fail(403, "E-110011"), {
      once: true,
    }),
  );

  const drawer = await findDrawer("Profil staf");
  await within(drawer).findByRole("heading", {
    name: "Profil staf belum bisa dibuka",
  });

  await user.click(within(drawer).getByRole("button", { name: "Coba lagi" }));

  await findDrawer("Maya Anggraini");
  expect(within(drawer).getByRole("heading", { name: "Profil" })).toHaveFocus();
});

test("shows a person without the names that failed", async () => {
  const { user } = openStaff({ url: addressOf(sari) });
  apiServer.use(http.get(ROLES, () => fail(403, "E-110011"), { once: true }));

  const drawer = within(await findDrawer("Sari Dewi"));
  expect(facts()).toContainEqual(["Peran", "–"]);
  expect(drawer.getByText("Sebagian belum bisa dimuat.")).toBeVisible();

  await user.click(drawer.getByRole("button", { name: "Coba lagi" }));

  await drawer.findByText("Kasir");
  expect(drawer.getByRole("heading", { name: "Profil" })).toHaveFocus();
  expect(
    drawer.queryByText("Sebagian belum bisa dimuat."),
  ).not.toBeInTheDocument();
});

test("asks for no names that the role may not read", async () => {
  const { asked } = openStaff({
    url: addressOf(andi),
    user: { permissions: without("roles.view", "outlets.view") },
  });

  await findDrawer("Andi Pratama");
  expect(facts()).toEqual([
    ["Nama", "Andi Pratama"],
    ["Peran", "–"],
    ["Outlet", "2 outlet"],
  ]);
  expect(asked.some((address) => /roles|outlets/.test(address))).toBe(false);
});

test("knows everybody by the row of the list, without a wait", async () => {
  const answer = hold();
  const { user } = openStaff();
  await screen.findByRole("link", { name: "Yoga Saputra" });
  apiServer.use(
    http.get(PROFILE, async ({ params }) => {
      await answer.released;
      const person = everybody.find(({ id }) => id === params.staffId);
      return person ? ok(person) : fail(404, "E-160001");
    }),
  );

  await user.click(screen.getByRole("link", { name: "Yoga Saputra" }));

  await findDrawer("Yoga Saputra");
  expect(facts()).toContainEqual(["Peran", "Kasir senior"]);
  answer.release();
});
