import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import type {
  Role,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { allRolesQuery } from "../../lib/roles.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { openPage } from "../../testing/open-page.tsx";
import { kemang } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import {
  andi,
  budi,
  cashierRole,
  dewi,
  holders,
  holdersInKemang,
  managerRole,
  ownerRole,
  rina,
  roles,
  sari,
  seniorCashierRole,
  yoga,
} from "../../testing/roles.ts";
import { session } from "../../testing/session.ts";

function openRole(
  shown: Role,
  user: Parameters<typeof openPage>[1] = { staffId: rina.id },
  staff: Staff[] = holders,
) {
  apiServer.use(
    http.get(`/api/roles/${shown.id}`, () => ok(shown)),
    http.get("/api/staff", () => ok(staff, { total: staff.length })),
    http.get("/api/staff/:staffId", ({ params }) =>
      ok(holders.find(({ id }) => id === params.staffId)!),
    ),
  );
  return openPage(`/roles/${shown.id}`, user);
}

const asManager = {
  staffId: budi.id,
  permissions: managerRole.permissions,
  outletIds: [kemang.id],
};

const findTitle = (name: string) =>
  screen.findByRole("heading", { level: 1, name });
const card = (name: string) => screen.getByRole("region", { name });
/** The titles of the cards, from top to bottom. */
const cards = () =>
  screen
    .getAllByRole("heading", { level: 2 })
    .map(({ textContent }) => textContent);
/** The rows beside the cards, as in "Di kasir6 dari 6". */
const areas = () =>
  within(card("Izin"))
    .getAllByRole("button", { name: /dari/ })
    .map(({ textContent }) => textContent);
/** What a card grants, without the notes. */
const granted = (name: string) =>
  within(card(name))
    .queryAllByRole("listitem")
    .map((item) => item.querySelector("span")?.textContent);

test("shows that the owner may do everything", async () => {
  openRole(ownerRole);

  await findTitle("Pemilik");
  expect(
    await screen.findByText("Dipakai 1 staf: Rina Wijaya."),
  ).toBeInTheDocument();
  expect(document.title).toBe("Pemilik · Lumio");
  expect(
    screen.getByText(
      "Peran Pemilik selalu punya semua izin dan tidak bisa diubah atau dihapus.",
    ),
  ).toBeInTheDocument();
  expect(within(card("Izin")).getByText("35 dari 35")).toBeInTheDocument();
  expect(areas()).toEqual([
    "Di kasir6 dari 6",
    "Penjualan dan laporan6 dari 6",
    "Produk dan stok6 dari 6",
    "Pengaturan jualan5 dari 5",
    "Staf dan perangkat7 dari 7",
    "Outlet dan usaha5 dari 5",
  ]);
  expect(granted("Staf dan perangkat")).toContain("Mengelola peran");
  expect(
    within(card("Dipegang")).getByText(
      "Rina Wijaya. Harus selalu ada satu Pemilik aktif yang punya akses back office.",
    ),
  ).toBeInTheDocument();
});

test("shows what another role may do, and where it may do nothing", async () => {
  openRole(seniorCashierRole);

  await findTitle("Kasir senior");
  expect(within(card("Izin")).getByText("8 dari 34")).toBeInTheDocument();
  expect(areas()).toContain("Staf dan perangkat0 dari 6");
  expect(granted("Penjualan dan laporan")).toEqual([
    "Melihat transaksi",
    "Melihat shift",
  ]);
  expect(
    within(card("Penjualan dan laporan")).getByText(
      "Daftar dan detail penjualan.",
    ),
  ).toBeInTheDocument();
  expect(granted("Produk dan stok")).toEqual([]);
  expect(
    within(card("Produk dan stok")).getByText("Tidak ada izin di area ini."),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Peran Pemilik selalu/)).toBeNull();
  expect(
    await screen.findByRole("region", { name: "Dipegang" }),
  ).toHaveTextContent("DipegangYoga Saputra.");
});

test("names three of many holders in the header, and all of them in the card", async () => {
  const inactive = { ...yoga, roleId: cashierRole.id, isActive: false };
  openRole(cashierRole, undefined, [andi, dewi, rina, sari, inactive]);

  expect(
    await screen.findByText(
      "Dipakai 4 staf: Andi Pratama, Dewi Lestari, Sari Dewi dan 1 lainnya.",
    ),
  ).toBeInTheDocument();
  expect(card("Dipegang")).toHaveTextContent(
    "Andi Pratama, Dewi Lestari, Sari Dewi, Yoga Saputra (nonaktif).",
  );
});

test("a role without a holder says so", async () => {
  openRole(cashierRole, undefined, [rina]);

  expect(await screen.findByText("Belum dipakai.")).toBeInTheDocument();
  expect(cards()).not.toContain("Dipegang");
});

test("a manager reads who holds the role in the own outlets", async () => {
  openRole(cashierRole, asManager, holdersInKemang);

  expect(
    await screen.findByText(
      "Dipakai 2 staf di outletmu: Andi Pratama, Sari Dewi.",
    ),
  ).toBeInTheDocument();
  expect(card("Dipegang di outletmu")).toHaveTextContent(
    "Andi Pratama, Sari Dewi.",
  );
});

test("a manager does not read that nobody holds a role of other outlets", async () => {
  const { untilIdle } = openRole(seniorCashierRole, asManager, holdersInKemang);

  await findTitle("Kasir senior");
  await untilIdle();
  expect(screen.queryByText(/Belum dipakai|Dipakai/)).toBeNull();
  expect(cards()).not.toContain("Dipegang di outletmu");
});

test("a role that may not see staff gets no holders and asks for none", async () => {
  const { asked, untilIdle } = openRole(cashierRole, {
    permissions: without("staff.view"),
  });

  await findTitle("Kasir");
  await untilIdle();
  expect(screen.queryByText(/Belum dipakai|Dipakai/)).toBeNull();
  expect(cards()).not.toContain("Dipegang");
  expect(asked.filter((url) => url.startsWith("/api/staff?"))).toEqual([]);
});

test("the search finds a permission by its name or its note", async () => {
  const { user } = openRole(ownerRole);
  const search = await screen.findByRole("searchbox", { name: "Cari izin" });

  await user.type(search, "PRINTER");
  await waitFor(() =>
    expect(cards()).toEqual(["Izin", "Dipegang", "Staf dan perangkat"]),
  );
  // One has it in its name, and the area only in its line.
  expect(granted("Staf dan perangkat")).toEqual(["Mengatur printer"]);
  // The count is about the role, not about the search.
  expect(areas()).toEqual(["Staf dan perangkat7 dari 7"]);

  await user.clear(search);
  await user.type(search, "refund");
  await waitFor(() => expect(granted("Di kasir")).toHaveLength(1));
  expect(granted("Di kasir")).toEqual(["Mengembalikan uang"]);
});

test("says when the search finds nothing, and the clear button brings all back", async () => {
  const { user } = openRole(ownerRole);
  await user.type(
    await screen.findByRole("searchbox", { name: "Cari izin" }),
    "gaji",
  );

  const nothing = await screen.findByRole("heading", {
    name: "Tidak ada izin yang cocok",
  });
  expect(nothing.closest("[role=status]")).toBeInTheDocument();
  expect(cards()).toEqual(["Izin", "Dipegang", "Tidak ada izin yang cocok"]);

  await user.click(screen.getByRole("button", { name: "Hapus pencarian" }));
  await waitFor(() => expect(areas()).toHaveLength(6));
  expect(nothing).not.toBeInTheDocument();
});

test("an area in the list leads to its card", async () => {
  const { user } = openRole(ownerRole);
  await findTitle("Pemilik");

  await user.click(screen.getByRole("button", { name: /^Produk dan stok/ }));

  expect(
    screen.getByRole("heading", { name: "Produk dan stok" }),
  ).toHaveFocus();
});

test("keeps its place while the role loads", async () => {
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/staff", () => ok(holders, { total: holders.length })),
    http.get("/api/roles/:roleId", async () => {
      await released;
      return ok(cashierRole);
    }),
  );
  openPage(`/roles/${cashierRole.id}`, { staffId: rina.id });

  await findTitle("Peran");
  expect(cards()).toEqual([
    "Izin",
    "Di kasir",
    "Penjualan dan laporan",
    "Produk dan stok",
    "Pengaturan jualan",
    "Staf dan perangkat",
    "Outlet dan usaha",
  ]);
  // Nothing is said about the role yet.
  expect(screen.queryByText(/dari|Tidak ada izin/)).toBeNull();

  release();
  await findTitle("Kasir");
  expect(granted("Di kasir")).toHaveLength(4);
});

test("a role from the list opens without waiting for its answer", async () => {
  apiServer.use(
    http.get("/api/roles", () => ok(roles, { total: roles.length })),
    http.get("/api/staff", () => ok(holders, { total: holders.length })),
  );
  const { user, asked } = openPage("/roles", { staffId: rina.id });

  await user.click(await screen.findByRole("link", { name: /^Kasir senior/ }));

  await findTitle("Kasir senior");
  expect(granted("Penjualan dan laporan")).toHaveLength(2);
  expect(asked).not.toContain(`/api/roles/${seniorCashierRole.id}`);
});

test("a role from an old list is read again", async () => {
  apiServer.use(
    http.get("/api/roles", () => ok(roles, { total: roles.length })),
    http.get("/api/staff", () => ok(holders, { total: holders.length })),
    http.get(`/api/roles/${seniorCashierRole.id}`, () =>
      ok({ ...seniorCashierRole, name: "Kepala kasir" }),
    ),
  );
  const { user, queryClient } = openPage("/roles");
  const link = await screen.findByRole("link", { name: /^Kasir senior/ });
  queryClient.setQueryData(allRolesQuery.queryKey, (list) => list, {
    updatedAt: Date.now() - 61_000,
  });
  await user.click(link);

  await findTitle("Kepala kasir");
});

test("another role starts with a search of its own", async () => {
  const { user, router } = openRole(cashierRole);
  apiServer.use(http.get(`/api/roles/${ownerRole.id}`, () => ok(ownerRole)));
  await findTitle("Kasir");
  await user.type(screen.getByRole("searchbox"), "shift");

  await router.navigate({ to: `/roles/${ownerRole.id}` });
  await findTitle("Pemilik");
  expect(screen.getByRole("searchbox")).toHaveValue("");
});

test("who holds the role goes with the right to see staff", async () => {
  const { queryClient } = openRole(cashierRole);
  await screen.findByRole("region", { name: /^Dipegang/ });

  apiServer.use(
    http.get("/api/auth/get-session", () =>
      ok(session({ staffId: rina.id, permissions: without("staff.view") })),
    ),
  );
  await invalidateReads(queryClient, "/api/auth");
  await waitFor(() =>
    expect(screen.queryByRole("region", { name: /^Dipegang/ })).toBeNull(),
  );
  expect(screen.queryByText(/^Dipakai/)).toBeNull();
});

test("asks again for a role that could not be read", async () => {
  const answer = hold();
  const { user } = openRole(cashierRole);
  apiServer.use(
    http.get(`/api/roles/${cashierRole.id}`, () => fail(400, "E-100005"), {
      once: true,
    }),
    http.get(`/api/roles/${cashierRole.id}`, async () => {
      await answer.released;
      return ok(cashierRole);
    }),
  );
  expect(
    await screen.findByRole("heading", { name: "Peran ini belum bisa dibuka" }),
  ).toBeInTheDocument();
  const retry = screen.getByRole("button", { name: "Coba lagi" });
  await user.click(retry);
  expect(retry).toHaveAttribute("aria-disabled", "true");

  answer.release();
  expect(await findTitle("Kasir")).toHaveFocus();
});

test("an address without a role leads back to the list", async () => {
  apiServer.use(
    http.get("/api/roles/:roleId", () => fail(404, "E-130003")),
    http.get("/api/staff", () => ok(holders, { total: holders.length })),
  );
  openPage(`/roles/${cashierRole.id}`);

  await findTitle("Peran tidak ditemukan");
  expect(document.title).toBe("Peran tidak ditemukan · Lumio");
  expect(screen.getByRole("link", { name: "Ke daftar peran" })).toHaveAttribute(
    "href",
    "/roles",
  );
});

test("a missing role stays missing while the page asks for it again", async () => {
  const again = hold();
  apiServer.use(
    http.get("/api/roles/:roleId", () => fail(404, "E-130003"), { once: true }),
    http.get("/api/roles/:roleId", async () => {
      await again.released;
      return fail(404, "E-130003");
    }),
    http.get("/api/staff", () => ok(holders, { total: holders.length })),
  );
  const { asked, queryClient } = openPage(`/roles/${cashierRole.id}`);
  const title = await findTitle("Peran tidak ditemukan");

  asked.length = 0;
  const answered = invalidateReads(queryClient, "/api/roles");
  await waitFor(() => expect(asked).toContain(`/api/roles/${cashierRole.id}`));
  expect(title).toBeInTheDocument();

  again.release();
  await answered;
  expect(title).toBeInTheDocument();
});

test("an address that no role can have asks for nothing", async () => {
  const { asked, untilIdle } = openPage("/roles/kasir");

  await findTitle("Peran tidak ditemukan");
  await untilIdle();
  expect(asked.filter((url) => url.startsWith("/api/roles"))).toEqual([]);
});

test("a role that somebody deletes goes away from its open page", async () => {
  const { queryClient } = openRole(cashierRole);
  await findTitle("Kasir");
  apiServer.use(
    http.get(`/api/roles/${cashierRole.id}`, () => fail(404, "E-130003")),
  );

  await invalidateReads(queryClient, "/api/roles");

  await findTitle("Peran tidak ditemukan");
});
