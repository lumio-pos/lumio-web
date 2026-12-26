import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { openStaff } from "../../testing/open-staff.tsx";
import { bintaro, kemang, sudirman } from "../../testing/outlets.ts";
import { andi, budi, dewi, rina, sari } from "../../testing/people.ts";
import { without } from "../../testing/permissions.ts";
import { managerRole, roles } from "../../testing/roles.ts";

const STAFF = "/api/staff";
const ROLES = "/api/roles";
const INVITATIONS = "/api/invitations";

/** More than one page of people, all of them at Sudirman. */
const cashiers = Array.from({ length: 60 }, (_, index) => ({
  ...sari,
  id: `person-${index}`,
  name: `Kasir ${index + 1}`,
}));

const table = () => screen.getByRole("table", { name: "Staf" });
const findRow = (name: string | RegExp) => screen.findByRole("row", { name });
/** The names of the people in the table, from top to bottom. */
const names = () =>
  within(table())
    .getAllByRole("rowheader")
    .map((cell) => cell.querySelector("[title]")?.textContent);
const listRequests = (asked: string[]) =>
  asked.filter((address) => address.startsWith(`${STAFF}?`));

async function choose(
  user: ReturnType<typeof openStaff>["user"],
  select: string,
  option: string,
) {
  await user.click(
    await screen.findByRole("button", { name: new RegExp(`${select}$`) }),
  );
  await user.click(await screen.findByRole("option", { name: option }));
}

test("shows who works where, with which role", async () => {
  openStaff();

  await findRow(
    "Rina Wijaya Kamu Pemilik Semua outlet Sudah diatur Punya akses Aksi untuk Rina Wijaya",
  );
  expect(names()).toEqual([
    "Andi Pratama",
    "Budi Santoso",
    "Dewi Lestari",
    "Rina Wijaya",
    "Sari Dewi",
    "Yoga Saputra",
  ]);
  for (const row of [
    /^Andi Pratama Kasir Kopi Senja · Kemang, Kopi Senja · Sudirman Terkunci —/,
    /^Budi Santoso Manajer Kopi Senja · Sudirman Sudah diatur Diundang/,
    /^Dewi Lestari Kasir Kopi Senja · Kemang Belum diatur —/,
    /^Yoga Saputra Kasir senior Kopi Senja · Kemang Sudah diatur —/,
  ]) {
    expect(screen.getByRole("row", { name: row })).toBeVisible();
  }
  expect(screen.getByText("6 staf")).toBeVisible();
  expect(
    screen.getByText(
      "Atur siapa saja yang bisa masuk ke kasir dan back office.",
    ),
  ).toBeVisible();
  expect(document.title).toBe("Staf · Lumio");
});

test("shows those who left, and that their access has stopped", async () => {
  const { user, router, asked } = openStaff();
  await findRow(/^Rina/);

  await choose(user, "Status", "Nonaktif");

  await findRow(/^Maya Anggraini Manajer .* Sudah diatur Akses berhenti/);
  expect(names()).toEqual(["Fajar Nugroho", "Maya Anggraini"]);
  expect(screen.getByText("2 staf")).toBeVisible();
  expect(router.state.location.search).toEqual({ status: "inactive" });
  expect(listRequests(asked).at(-1)).toContain("isActive=false");
});

test("opens the page that the address names", async () => {
  const { router, asked } = openStaff({
    url: "/staff?page=2",
    people: cashiers,
  });

  await findRow(/^Kasir 60 /);
  expect(screen.getByText("Menampilkan 51–60 dari 60 staf")).toBeVisible();
  expect(router.state.location.search).toEqual({ page: 2 });
  expect(listRequests(asked)).toHaveLength(1);
});

test("a new outlet starts at the first page", async () => {
  const { user, router, asked } = openStaff({ people: [...cashiers, dewi] });
  await findRow(/^Kasir 1 /);
  expect(screen.getByText("Menampilkan 1–50 dari 61 staf")).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Halaman berikutnya" }));
  await findRow(/^Dewi/);
  expect(names()).toHaveLength(11);
  expect(router.state.location.search).toEqual({ page: 2 });

  await choose(user, "Outlet", sudirman.name);
  await screen.findByText("Menampilkan 1–50 dari 60 staf");
  expect(router.state.location.search).toEqual({ outletId: sudirman.id });
  expect(listRequests(asked).at(-1)).toContain(`outletId=${sudirman.id}`);

  await choose(user, "Outlet", kemang.name);
  await waitFor(() => expect(names()).toEqual(["Dewi Lestari"]));
  expect(screen.queryByText(/^Menampilkan/)).not.toBeInTheDocument();
});

test("an old address past the last page opens that page", async () => {
  const { router } = openStaff({ url: "/staff?page=9" });

  await findRow(/^Rina/);
  expect(router.state.location.search).toEqual({});
});

test("keeps the rows until those of the next filter are there", async () => {
  const { user } = openStaff();
  await findRow(/^Rina/);
  const answer = hold();
  apiServer.use(
    http.get(STAFF, async () => {
      await answer.released;
      return ok([sari], { total: 1 });
    }),
  );

  await choose(user, "Outlet", sudirman.name);
  expect(table()).toHaveAttribute("aria-busy", "true");
  expect(names()).toHaveLength(6);

  answer.release();
  await waitFor(() => expect(names()).toEqual(["Sari Dewi"]));
  expect(table()).toHaveAttribute("aria-busy", "false");
});

test("waits with the rows until it knows the names in them", async () => {
  const answer = hold();
  openStaff();
  apiServer.use(
    http.get(ROLES, async () => {
      await answer.released;
      return ok(roles, { total: roles.length });
    }),
  );

  expect(await screen.findByRole("table", { name: "Staf" })).toHaveAttribute(
    "aria-busy",
    "true",
  );
  await screen.findByText("Rina Wijaya");
  expect(screen.queryByRole("rowheader")).not.toBeInTheDocument();
  expect(screen.queryByText(/\d staf$/)).not.toBeInTheDocument();

  answer.release();
  await findRow(/^Rina Wijaya Kamu Pemilik/);
});

test("a list that failed can be read again", async () => {
  const { user } = openStaff();
  apiServer.use(http.get(STAFF, () => fail(403, "E-110011"), { once: true }));

  await screen.findByRole("heading", { name: "Daftar staf belum bisa dibuka" });
  // Another filter can work.
  expect(screen.getByRole("button", { name: /Status$/ })).toBeEnabled();

  await user.click(screen.getByRole("button", { name: "Coba lagi" }));
  await findRow(/^Rina/);
  expect(screen.getByRole("heading", { name: "Staf" })).toHaveFocus();
});

test("shows the list without the names that failed", async () => {
  const { user } = openStaff();
  apiServer.use(http.get(ROLES, () => fail(403, "E-110011"), { once: true }));

  await findRow(/^Sari Dewi – Kopi Senja · Sudirman/);
  // The session names the own role.
  await findRow(/^Rina Wijaya Kamu Pemilik/);
  expect(screen.getByText("Sebagian belum bisa dimuat.")).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Coba lagi" }));
  await findRow(/^Sari Dewi Kasir/);
  expect(
    screen.queryByText("Sebagian belum bisa dimuat."),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Staf" })).toHaveFocus();
});

test("nobody passes for uninvited when the invitations failed", async () => {
  const { user } = openStaff();
  apiServer.use(
    http.get(INVITATIONS, () => fail(403, "E-110011"), { once: true }),
  );

  await findRow(/^Budi Santoso .* Sudah diatur –/);
  await findRow(/^Rina Wijaya .* Punya akses/);
  expect(screen.getByText("Sebagian belum bisa dimuat.")).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Coba lagi" }));
  await findRow(/^Budi Santoso .* Diundang/);
  await findRow(/^Sari Dewi .* Sudah diatur —/);
});

test("asks once for the open invitations of everybody", async () => {
  const { asked } = openStaff();
  await findRow(/^Budi Santoso .* Diundang/);
  expect(asked.filter((address) => address.startsWith(INVITATIONS))).toEqual([
    `${INVITATIONS}?status=pending&page=1&pageSize=200`,
  ]);
});

test("a role that only looks asks for no invitations", async () => {
  const { asked } = openStaff({
    user: { permissions: without("staff.manage") },
  });

  await findRow(/^Budi Santoso .* Sudah diatur —/);
  expect(asked.some((address) => address.startsWith(INVITATIONS))).toBe(false);
});

test("says where those who leave will be", async () => {
  openStaff({ url: "/staff?status=inactive", people: [rina, sari] });

  await screen.findByRole("heading", { name: "Belum ada staf nonaktif" });
  expect(screen.getByText("0 staf")).toBeVisible();
});

test("takes the filters off that leave nobody", async () => {
  const { user, router } = openStaff({
    url: `/staff?status=inactive&outletId=${kemang.id}`,
    people: [rina, sari],
  });
  await screen.findByRole("heading", { name: "Staf tidak ditemukan" });

  await user.click(screen.getByRole("button", { name: "Hapus filter" }));

  await findRow(/^Sari/);
  expect(router.state.location.search).toEqual({});
  expect(screen.getByRole("heading", { name: "Staf" })).toHaveFocus();
});

test("asks nothing about an outlet of others", async () => {
  const { user, asked } = openStaff({ url: `/staff?outletId=${bintaro.id}` });

  await screen.findByRole("heading", {
    name: "Kamu tidak punya akses ke outlet ini",
  });
  expect(listRequests(asked)).toEqual([]);

  await choose(user, "Outlet", kemang.name);
  await findRow(/^Dewi/);
});

test("an archived outlet in the address is no filter", async () => {
  const closed = { ...bintaro, isActive: false };
  openStaff({
    url: `/staff?outletId=${closed.id}`,
    outlets: [closed, kemang, sudirman],
  });

  await findRow(/^Rina/);
  await waitFor(() => expect(names()).toHaveLength(6));
  expect(
    screen.getByRole("button", { name: "Semua outlet Outlet" }),
  ).toBeVisible();
});

test("with one outlet there is nothing to choose", async () => {
  openStaff({ outlets: [kemang] });

  await findRow(/^Rina/);
  expect(
    screen.queryByRole("button", { name: /Outlet$/ }),
  ).not.toBeInTheDocument();
});

test("counts the outlets from three on and names them all on hover", async () => {
  const closed = { ...bintaro, isActive: false };
  openStaff({
    people: [{ ...sari, outletIds: [closed.id, kemang.id, sudirman.id] }],
    outlets: [closed, kemang, sudirman],
  });

  await findRow(/^Sari Dewi Kasir 3 outlet/);
  expect(screen.getByText("3 outlet")).toHaveAttribute(
    "title",
    "Kopi Senja · Bintaro (diarsipkan), Kopi Senja · Kemang, Kopi Senja · Sudirman",
  );
});

test("a manager of some outlets reads whom the page is about", async () => {
  openStaff({
    people: [{ ...andi, outletIds: [sudirman.id] }, budi, sari],
    outlets: [sudirman],
    user: {
      staffId: budi.id,
      role: managerRole,
      permissions: managerRole.permissions,
      hasAllOutlets: false,
    },
  });

  await findRow(/^Budi Santoso Kamu Manajer/);
  expect(
    screen.getByText("Atur staf di outlet yang kamu kelola."),
  ).toBeVisible();
});

test("asks for no names that the role may not read", async () => {
  const { asked } = openStaff({
    user: { permissions: without("roles.view", "outlets.view") },
  });

  await findRow(/^Rina Wijaya Kamu Pemilik Semua outlet/);
  await findRow(/^Andi Pratama – 2 outlet/);
  expect(
    screen.queryByRole("button", { name: /Outlet$/ }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByText("Sebagian belum bisa dimuat."),
  ).not.toBeInTheDocument();
  expect(asked.some((address) => /roles|outlets/.test(address))).toBe(false);
});

test("a role without staff.view has no such page", async () => {
  const { asked } = openStaff({
    user: { permissions: without("staff.view") },
  });

  await screen.findByRole("heading", { name: /tidak punya akses/ });
  expect(screen.queryByRole("link", { name: "Staf" })).not.toBeInTheDocument();
  expect(listRequests(asked)).toEqual([]);
});
