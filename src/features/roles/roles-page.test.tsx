import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import type {
  Role,
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { openPage } from "../../testing/open-page.tsx";
import { kemang } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import {
  budi,
  cashierRole,
  holders,
  holdersInKemang,
  managerRole,
  ownerRole,
  rina,
  role,
  roles,
  seniorCashierRole,
  yoga,
} from "../../testing/roles.ts";

function answerLists(rows: Role[] = roles, staff: Staff[] = holders) {
  apiServer.use(
    http.get("/api/roles", () => ok(rows, { total: rows.length })),
    http.get("/api/staff", () => ok(staff, { total: staff.length })),
    http.get("/api/staff/:staffId", ({ params }) =>
      ok(holders.find(({ id }) => id === params.staffId)!),
    ),
  );
}

const asOwner = { staffId: rina.id };
const asManager = {
  staffId: budi.id,
  permissions: managerRole.permissions,
  outletIds: [kemang.id],
};

/** The lines of each row, without the menu, once nothing loads any more. */
async function findRows() {
  const table = await screen.findByRole("table", { name: "Peran" });
  await waitFor(() => expect(table).toHaveAttribute("aria-busy", "false"));
  const [, ...rows] = within(table).getAllByRole<HTMLTableRowElement>("row");
  return rows.map(({ cells }) =>
    [...cells].slice(0, -1).map(({ textContent }) => textContent),
  );
}

const headers = () =>
  screen.getAllByRole("columnheader").map(({ textContent }) => textContent);

async function openMenu(user: ReturnType<typeof openPage>["user"], of: Role) {
  await user.click(
    await screen.findByRole("button", { name: `Aksi untuk ${of.name}` }),
  );
  return screen.getAllByRole("menuitem").map(({ textContent }) => textContent);
}

test("shows how much each role may do and who holds it, the owner first", async () => {
  answerLists([managerRole, cashierRole, ownerRole, seniorCashierRole]);
  openPage("/roles", asOwner);

  expect(await findRows()).toEqual([
    ["PemilikTidak bisa diubah", "Semua izin", "1 stafRina Wijaya"],
    ["ManajerSemua area, kecuali langganan", "31 izin", "1 stafBudi Santoso"],
    [
      "KasirHanya di kasir",
      "4 izin",
      "3 stafAndi Pratama, Dewi Lestari, Sari Dewi",
    ],
    [
      "Kasir seniorDi kasir, penjualan dan laporan",
      "8 izin",
      "1 stafYoga Saputra",
    ],
  ]);
  expect(headers()).toEqual(["Peran", "Izin", "Dipakai", "Aksi"]);
  expect(screen.getByText("4 peran")).toBeInTheDocument();
  expect(
    screen.getByText(
      "Atur apa yang bisa dilakukan staf di kasir dan back office.",
    ),
  ).toBeInTheDocument();
  expect(document.title).toBe("Peran · Lumio");
});

test("says in which areas a role may do something", async () => {
  answerLists([
    role({ id: "all", name: "Admin", permissions: without("roles.manage") }),
    role({
      id: "period",
      name: "Keuangan",
      permissions: without("roles.manage", "billing.view"),
    }),
    role({ id: "none", name: "Baru", permissions: [] }),
    role({
      id: "newer",
      name: "Loyalti",
      // Newer than the web app.
      permissions: ["loyalty.view"] as unknown as Role["permissions"],
    }),
    role({ id: "one", name: "Admin toko", permissions: ["staff.view"] }),
    role({
      id: "some",
      name: "Gudang",
      permissions: ["stock.view", "outlets.view", "catalogue.view"],
    }),
  ]);
  openPage("/roles", asOwner);

  const rows = await findRows();
  expect(rows.map(([name, permissions]) => [name, permissions])).toEqual([
    ["AdminSemua area", "34 izin"],
    ["KeuanganSemua area", "33 izin"],
    ["BaruBelum ada izin", "0 izin"],
    ["LoyaltiBelum ada izin", "1 izin"],
    ["Admin tokoStaf dan perangkat", "1 izin"],
    ["GudangProduk dan stok, outlet dan usaha", "3 izin"],
  ]);
});

test("a deactivated person still holds the role", async () => {
  answerLists(roles, [rina, { ...yoga, isActive: false }]);
  openPage("/roles", asOwner);

  const rows = await findRows();
  expect(rows.map(([, , holder]) => holder)).toEqual([
    "1 stafRina Wijaya",
    "Belum dipakai",
    "Belum dipakai",
    "1 stafYoga Saputra (nonaktif)",
  ]);
});

test("a manager sees the staff of the own outlets, and the column says so", async () => {
  answerLists(roles, holdersInKemang);
  const { user } = openPage("/roles", asManager);

  const rows = await findRows();
  expect(rows.map(([, , holder]) => holder)).toEqual([
    "—",
    "1 stafBudi Santoso (kamu)",
    "2 stafAndi Pratama, Sari Dewi",
    "—",
  ]);
  expect(headers()).toContain("Staf di outletmu");
  expect(
    screen.getByText(
      "Kamu bisa melihat izin tiap peran. Hanya Pemilik yang bisa mengubahnya.",
    ),
  ).toBeInTheDocument();
  expect(await openMenu(user, cashierRole)).toEqual(["Lihat izin"]);
});

test("a manager is told about the own outlets also when the staff cannot be read", async () => {
  answerLists();
  apiServer.use(http.get("/api/staff", () => fail(400, "E-100008")));
  openPage("/roles", asManager);

  expect(await findRows()).toContainEqual([
    "KasirHanya di kasir",
    "4 izin",
    "–",
  ]);
  expect(headers()).toContain("Staf di outletmu");
});

test("a role that may not see staff gets no holders and asks for none", async () => {
  answerLists();
  const { asked } = openPage("/roles", {
    ...asOwner,
    permissions: without("staff.view"),
  });

  expect(await findRows()).toContainEqual(["KasirHanya di kasir", "4 izin"]);
  expect(headers()).toEqual(["Peran", "Izin", "Aksi"]);
  expect(asked.filter((url) => url.startsWith("/api/staff?"))).toEqual([]);
});

test.each(["/roles", `/roles/${cashierRole.id}`])(
  "a role that may not see roles gets nothing at %s and asks for nothing",
  async (url) => {
    const { asked, untilIdle } = openPage(url, {
      permissions: without("roles.view"),
    });

    expect(
      await screen.findByRole("heading", {
        name: "Kamu tidak punya akses ke Peran",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Peran" })).toBeNull();
    await untilIdle();
    expect(
      asked.filter((each) => /^\/api\/(roles|staff\?)/.test(each)),
    ).toEqual([]);
  },
);

test.each([
  { reason: "cannot be read", answer: () => fail(400, "E-100008") },
  { reason: "is cut off", answer: () => ok(holders, { total: 1001 }) },
])("nobody counts as unused when the staff $reason", async ({ answer }) => {
  answerLists();
  apiServer.use(http.get("/api/staff", answer));
  openPage("/roles", asOwner);

  const rows = await findRows();
  expect(rows.map(([name, , holder]) => [name, holder])).toEqual([
    ["PemilikTidak bisa diubah", "–"],
    ["ManajerSemua area, kecuali langganan", "–"],
    ["KasirHanya di kasir", "–"],
    ["Kasir seniorDi kasir, penjualan dan laporan", "–"],
  ]);
});

test("shows the roles before the holders, and keeps its place until then", async () => {
  const rolesAnswer = hold();
  const staffAnswer = hold();
  answerLists();
  apiServer.use(
    http.get("/api/roles", async () => {
      await rolesAnswer.released;
      return ok(roles, { total: roles.length });
    }),
    http.get("/api/staff", async () => {
      await staffAnswer.released;
      return ok(holders, { total: holders.length });
    }),
  );
  openPage("/roles", asOwner);

  const table = await screen.findByRole("table", { name: "Peran" });
  expect(table).toHaveAttribute("aria-busy", "true");
  await waitFor(() =>
    expect(headers()).toEqual(["Peran", "Izin", "Dipakai", "Aksi"]),
  );
  expect(screen.queryByText(/^\d+ peran$/)).toBeNull();

  rolesAnswer.release();
  expect(
    await screen.findByRole("link", { name: /^Kasir senior/ }),
  ).toBeInTheDocument();
  expect(screen.getByText("4 peran")).toBeInTheDocument();
  expect(table).toHaveAttribute("aria-busy", "true");
  expect(screen.queryByText("Belum dipakai")).toBeNull();

  staffAnswer.release();
  expect(await screen.findByText("Yoga Saputra")).toBeInTheDocument();
  expect(table).toHaveAttribute("aria-busy", "false");
});

test("asks again for roles that could not be read", async () => {
  const answer = hold();
  answerLists();
  apiServer.use(
    http.get("/api/roles", () => fail(400, "E-100008"), { once: true }),
    http.get("/api/roles", async () => {
      await answer.released;
      return ok(roles, { total: roles.length });
    }),
  );
  const { user } = openPage("/roles", asOwner);

  expect(
    await screen.findByRole("heading", {
      name: "Daftar peran belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  const retry = screen.getByRole("button", { name: "Coba lagi" });
  await user.click(retry);
  expect(retry).toHaveAttribute("aria-disabled", "true");

  answer.release();
  expect(await findRows()).toHaveLength(4);
  expect(screen.getByRole("heading", { name: "Peran" })).toHaveFocus();
});

test("the menu of a row opens its role", async () => {
  answerLists();
  const { user, router } = openPage("/roles", asOwner);

  expect(await openMenu(user, cashierRole)).toEqual(["Lihat izin"]);
  expect(router.state.location.pathname).toBe("/roles");
  await user.click(screen.getByRole("menuitem"));

  expect(
    await screen.findByRole("heading", { level: 1, name: "Kasir" }),
  ).toBeInTheDocument();
  expect(router.state.location.pathname).toBe(`/roles/${cashierRole.id}`);
});

const withoutPaying: Partial<Session> = {
  subscriptionStatus: {
    state: "read_only",
    sellingAllowed: false,
    stateEndsAt: null,
    changedAt: "2026-12-19T09:00:00.000Z",
  },
};

test("without a paid subscription the menu says why a role stays as it is", async () => {
  answerLists();
  const { user } = openPage("/roles", { ...asOwner, ...withoutPaying });

  expect(await openMenu(user, ownerRole)).toEqual(["Lihat izin"]);
  await user.keyboard("{Escape}");
  await openMenu(user, cashierRole);
  const edit = screen.getByRole("menuitem", { name: "Ubah izin" });
  expect(edit).toHaveAttribute("aria-disabled", "true");
  expect(edit).toHaveAccessibleDescription(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );
});

test("without a paid subscription a manager still only looks at a role", async () => {
  answerLists();
  const { user } = openPage("/roles", { ...asManager, ...withoutPaying });

  expect(await openMenu(user, cashierRole)).toEqual(["Lihat izin"]);
});
