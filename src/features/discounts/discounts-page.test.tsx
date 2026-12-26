import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import {
  birthdayDiscount,
  discount,
  employeeDiscount,
  happyHour,
  memberDiscount,
  openingDiscount,
} from "../../testing/discounts.ts";
import { hold } from "../../testing/hold.ts";
import { openDiscounts } from "../../testing/open-discounts.ts";
import { allPermissions, without } from "../../testing/permissions.ts";

const DISCOUNTS = "/api/discounts";

const findTable = () => screen.findByRole("table", { name: "Diskon" });

/** What stands in the rows, once they are there. */
async function findRows() {
  const table = await findTable();
  await within(table).findAllByRole("rowheader");
  const [, ...rows] = within(table).getAllByRole<HTMLTableRowElement>("row");
  return rows.map(({ cells }) =>
    [...cells].map(({ textContent }) => textContent),
  );
}

const findNames = async () => (await findRows()).map(([name]) => name);

const filter = (name: RegExp) => screen.getByRole("button", { name });

async function choose(
  { user }: { user: ReturnType<typeof openDiscounts>["user"] },
  name: RegExp,
  option: string,
) {
  await user.click(filter(name));
  await user.click(screen.getByRole("option", { name: option }));
}

test("lists every discount with its value, what it applies to and its status", async () => {
  openDiscounts();

  expect(await findRows()).toEqual([
    [
      "Diskon karyawanKasir memilih staf penerima",
      "Per pesanan",
      "30%",
      "Aktif",
      "Aksi untuk Diskon karyawan",
    ],
    [
      "Gratis croissant ulang tahun",
      "Per produk",
      "100%",
      "Aktif",
      "Aksi untuk Gratis croissant ulang tahun",
    ],
    ["Happy hour", "Per produk", "20%", "Aktif", "Aksi untuk Happy hour"],
    [
      "Member Kopi Senja",
      "Per pesanan",
      "Rp\u00a05.000",
      "Aktif",
      "Aksi untuk Member Kopi Senja",
    ],
    [
      "Promo pembukaan Kemang",
      "Per pesanan",
      "15%",
      "Nonaktif",
      "Aksi untuk Promo pembukaan Kemang",
    ],
  ]);
  expect(screen.getByText("5 diskon")).toBeInTheDocument();
  expect(document.title).toBe("Diskon · Lumio");
});

test("a percent with decimals has a comma", async () => {
  openDiscounts({ discounts: [discount("member", { percent: "7.5" })] });

  expect((await findRows())[0][2]).toBe("7,5%");
});

const buyTwo = discount("buy-two", {
  name: "Beli 2 kopi",
  kind: "buy_get",
  percent: null,
  buyQuantity: 2,
  getQuantity: 1,
  itemIds: ["coffee"],
});

test("a discount that gives an item free says how many to buy", async () => {
  openDiscounts({ discounts: [buyTwo] });

  expect((await findRows())[0][2]).toBe("Beli 2 gratis 1");
});

test("a discount that gives an item free can be turned off, not changed", async () => {
  const { user } = openDiscounts({ discounts: [buyTwo] });
  await findRows();

  await user.click(
    screen.getByRole("button", { name: "Aksi untuk Beli 2 kopi" }),
  );
  expect(
    screen.getByRole("menuitem", { name: "Ubah diskon" }),
  ).toHaveAccessibleDescription("Diskon jenis ini belum bisa diubah.");

  await user.click(screen.getByRole("menuitem", { name: "Nonaktifkan" }));
  expect(
    screen.getByRole("alertdialog", { name: "Nonaktifkan Beli 2 kopi?" }),
  ).toBeInTheDocument();
});

test("reads a long list to its end", async () => {
  const discounts = Array.from({ length: 201 }, (_, index) =>
    discount(String(index)),
  );
  const { asked } = openDiscounts();
  apiServer.use(
    http.get(DISCOUNTS, ({ request }) => {
      const page = Number(new URL(request.url).searchParams.get("page"));
      return ok(discounts.slice((page - 1) * 200, page * 200), { total: 201 });
    }),
  );

  expect(await findRows()).toHaveLength(201);
  expect(screen.getByText("201 diskon")).toBeInTheDocument();
  expect(asked.filter((address) => address.startsWith(DISCOUNTS))).toEqual([
    `${DISCOUNTS}?page=1&pageSize=200&sort=name`,
    `${DISCOUNTS}?page=2&pageSize=200&sort=name`,
  ]);
});

test.each([
  {
    address: "?kind=percent",
    names: [employeeDiscount, birthdayDiscount, happyHour, openingDiscount],
    count: "4 diskon",
  },
  { address: "?kind=amount", names: [memberDiscount], count: "1 diskon" },
  { address: "?status=inactive", names: [openingDiscount], count: "1 diskon" },
  {
    address: "?kind=percent&status=active",
    names: [employeeDiscount, birthdayDiscount, happyHour],
    count: "3 diskon",
  },
  {
    // No choice of the filter.
    address: "?kind=free&status=active",
    names: [employeeDiscount, birthdayDiscount, happyHour, memberDiscount],
    count: "4 diskon",
  },
])(
  "the address $address filters the list",
  async ({ address, names, count }) => {
    openDiscounts({ url: `/discounts${address}` });

    const shown = await findNames();
    expect(shown).toHaveLength(names.length);
    for (const [index, { name }] of names.entries()) {
      expect(shown[index]).toContain(name);
    }
    expect(screen.getByText(count)).toBeInTheDocument();
  },
);

test("a filter stands in the address and replaces the last one", async () => {
  const app = openDiscounts();
  await findRows();
  const entries = app.router.history.length;

  await choose(app, /Jenis$/, "Persen");
  await waitFor(() => expect(filter(/Jenis$/)).toHaveTextContent("Persen"));
  await choose(app, /Status$/, "Nonaktif");

  await waitFor(async () =>
    expect(await findNames()).toEqual([openingDiscount.name]),
  );
  expect(app.router.state.location.search).toEqual({
    kind: "percent",
    status: "inactive",
  });
  expect(app.router.history.length).toBe(entries);

  await choose(app, /Jenis$/, "Semua jenis");
  await choose(app, /Status$/, "Semua status");

  await waitFor(async () => expect(await findNames()).toHaveLength(5));
  expect(app.router.state.location.search).toEqual({});
});

test("filters that leave nothing can be taken off", async () => {
  const { user, router } = openDiscounts({
    url: "/discounts?kind=amount&status=inactive",
  });
  expect(
    await screen.findByRole("heading", { name: "Diskon tidak ditemukan" }),
  ).toBeInTheDocument();
  expect(screen.getByText("0 diskon")).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Hapus filter" }));

  expect(await findNames()).toHaveLength(5);
  expect(router.state.location.search).toEqual({});
  // The button is gone.
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test("while the list loads its head stands there and nothing can be chosen", async () => {
  const { released, release } = hold();
  openDiscounts();
  apiServer.use(
    http.get(DISCOUNTS, async () => {
      await released;
      return ok([happyHour], { total: 1 });
    }),
  );

  const table = await findTable();
  expect(table).toHaveAttribute("aria-busy", "true");
  expect(
    within(table)
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent),
  ).toEqual(["Nama", "Berlaku untuk", "Nilai", "Status", "Aksi"]);
  expect(filter(/Jenis$/)).toBeDisabled();
  expect(filter(/Status$/)).toBeDisabled();
  expect(screen.queryByText(/\d diskon/)).not.toBeInTheDocument();

  release();

  expect(await findNames()).toEqual([happyHour.name]);
  expect(table).toHaveAttribute("aria-busy", "false");
  expect(filter(/Jenis$/)).toBeEnabled();
});

test("a list that failed can be asked for again", async () => {
  const { user } = openDiscounts();
  apiServer.use(
    http.get(DISCOUNTS, () => fail(403, "E-110011"), { once: true }),
  );
  expect(
    await screen.findByRole("heading", {
      name: "Daftar diskon belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(await findRows()).toHaveLength(5);
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test("a business without a discount says so under the head of the table", async () => {
  openDiscounts({ discounts: [] });

  expect(
    await within(await findTable()).findByRole("heading", {
      name: "Belum ada diskon",
    }),
  ).toBeInTheDocument();
  expect(screen.getByText("0 diskon")).toBeInTheDocument();
});

test("a role that may not change discounts sees the list alone", async () => {
  openDiscounts({
    discounts: [],
    user: { permissions: without("discounts.manage") },
  });

  expect(
    await screen.findByText("Diskon yang bisa dipilih kasir tampil di sini."),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /Buat/ }),
  ).not.toBeInTheDocument();
});

test("a person of some outlets reads why nothing can be changed", async () => {
  openDiscounts({ hasAllOutlets: false });

  expect(
    await screen.findByText(
      "Diskon berlaku di semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
    ),
  ).toBeInTheDocument();
  expect(await findRows()).toHaveLength(5);
  expect(
    screen.queryByRole("button", { name: /Buat/ }),
  ).not.toBeInTheDocument();
});

test("without the right to change them, the outlets of the person are no reason", async () => {
  const { untilIdle } = openDiscounts({
    hasAllOutlets: false,
    user: { permissions: without("discounts.manage") },
  });
  await findRows();
  await untilIdle();

  expect(
    screen.getByText(
      "Diskon yang bisa dipilih kasir saat jualan. Berlaku di semua outlet.",
    ),
  ).toBeInTheDocument();
});

test("a person of some outlets reads the reason also without a look at the staff", async () => {
  openDiscounts({
    hasAllOutlets: false,
    user: { permissions: without("staff.view") },
  });
  await findRows();

  expect(
    screen.getByText(
      "Diskon berlaku di semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
    ),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /Buat/ }),
  ).not.toBeInTheDocument();
});

test.each([
  {
    who: "who sees the bills",
    permissions: allPermissions,
    reason: "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  },
  {
    who: "who does not see the bills",
    permissions: without("billing.view"),
    reason: "Minta pemilik membayar langganan.",
  },
])(
  "after the subscription ended a person $who reads why nothing can be changed",
  async ({ permissions, reason }) => {
    const { user } = openDiscounts({
      user: {
        permissions,
        subscriptionStatus: {
          state: "read_only",
          sellingAllowed: false,
          stateEndsAt: null,
          changedAt: "2027-01-08T02:00:00.000Z",
        },
      },
    });
    await findRows();
    expect(filter(/Jenis$/)).toBeEnabled();

    const create = screen.getByRole("button", { name: "Buat diskon" });
    await user.click(create);

    expect(create).toHaveAccessibleDescription(reason);

    for (const [name, action] of [
      [happyHour.name, "Nonaktifkan"],
      [openingDiscount.name, "Aktifkan lagi"],
    ]) {
      await user.click(
        screen.getByRole("button", { name: `Aksi untuk ${name}` }),
      );
      for (const item of ["Ubah diskon", action]) {
        const menuItem = screen.getByRole("menuitem", { name: item });
        expect(menuItem).toHaveAccessibleDescription(reason);
        await user.click(menuItem);
      }
      await user.keyboard("{Escape}");
    }
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  },
);

test("a role without selling-settings.view sees no page and asks for no discount", async () => {
  const { asked, untilIdle } = openDiscounts({
    user: { permissions: without("selling-settings.view") },
  });

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Diskon",
    }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(asked.filter((address) => address.startsWith(DISCOUNTS))).toEqual([]);
  expect(
    screen.queryByRole("link", { name: "Diskon" }),
  ).not.toBeInTheDocument();
});
