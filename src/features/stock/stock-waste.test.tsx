import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { textOf } from "../../testing/open-home.tsx";
import { openStock } from "../../testing/open-stock.ts";
import { bintaro, kemang } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import { product } from "../../testing/products.ts";
import { session } from "../../testing/session.ts";
import { items, level, listLevels, milk, water } from "../../testing/stock.ts";

const atKemang = `/stock?outletId=${kemang.id}`;
const address = `/api/outlets/${kemang.id}/waste-entries`;

const findDrawer = () =>
  screen.findByRole("dialog", { name: "Catat terbuang" });

/** From the menu of the row of milk, of which 1.800 ml are there. */
async function openForMilk(user: UserEvent) {
  await user.click(
    await screen.findByRole("button", { name: `Aksi untuk ${milk.name}` }),
  );
  await user.click(
    await screen.findByRole("menuitem", { name: "Catat terbuang" }),
  );
  return findDrawer();
}

/** From the button of the page, without an item. */
async function openEmpty(user: UserEvent) {
  await screen.findAllByRole("rowheader");
  await user.click(screen.getByRole("button", { name: "Catat terbuang" }));
  return findDrawer();
}

const itemField = () => screen.getByRole("combobox", { name: "Item" });
const quantityField = () =>
  screen.getByRole("textbox", { name: /^Jumlah terbuang/ });
const reasonField = () => screen.getByRole("radiogroup", { name: "Alasan" });
const noteField = () => screen.getByRole("textbox", { name: /^Catatan/ });
const save = () =>
  within(screen.getByRole("dialog")).getByRole("button", {
    name: "Catat terbuang",
  });

async function chooseItem(user: UserEvent, name: string) {
  await user.click(itemField());
  await user.keyboard("{ArrowDown}");
  await user.click(
    await screen.findByRole("option", { name: new RegExp(name) }),
  );
}

async function fillIn(user: UserEvent, quantity: string, reason = "Basi") {
  await user.click(quantityField());
  await user.paste(quantity);
  await user.click(screen.getByRole("radio", { name: reason }));
}

const onHand = async (name = milk.name) => {
  const row = (await screen.findByRole("rowheader", { name: new RegExp(name) }))
    .parentElement;
  return row && textOf(row.children[1]);
};

test("takes from the stock of a row, and says what it was worth", async () => {
  const { user, written } = openStock(atKemang);
  const drawer = await openForMilk(user);

  expect(itemField()).toHaveValue(milk.name);
  expect(itemField()).toHaveAccessibleDescription(
    "Stok sekarang 1.800\u00a0ml di Kopi Senja · Kemang.",
  );
  await waitFor(() => expect(quantityField()).toHaveFocus());
  expect(quantityField()).toHaveAccessibleName("Jumlah terbuang (ml)");
  for (const card of within(reasonField()).getAllByRole("radio")) {
    expect(card).not.toBeChecked();
  }
  expect(drawer).not.toHaveTextContent("Nilai yang hilang");
  await fillIn(user, "500", "Kedaluwarsa");
  expect(drawer).toHaveTextContent("Nilai yang hilangRp 9.000");
  await user.type(noteField(), " 1 karton lewat tanggal ");
  await user.click(save());

  expect(await screen.findByText("Terbuang tercatat")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(written).toEqual([
    {
      path: address,
      body: {
        id: expect.stringMatching(/^[0-9a-f-]{36}$/) as string,
        itemId: milk.id,
        quantity: "500",
        reason: "expired",
        note: "1 karton lewat tanggal",
      },
    },
  ]);
  await waitFor(async () => expect(await onHand()).toBe("1.300 ml"));
});

test("takes from an item that never came in, below zero", async () => {
  const syrup = product("40", "Sirup vanila", { unit: "ml", isStocked: true });
  const { user, written } = openStock(atKemang, { items: [...items, syrup] });
  const drawer = await openEmpty(user);

  await waitFor(() => expect(itemField()).toHaveFocus());
  // The outlet is named before anything is chosen.
  expect(itemField()).toHaveAccessibleDescription(
    "Dari stok Kopi Senja · Kemang.",
  );
  expect(quantityField()).toHaveAccessibleName("Jumlah terbuang");
  await chooseItem(user, syrup.name);
  await waitFor(() =>
    expect(itemField()).toHaveAccessibleDescription(
      "Stok sekarang 0\u00a0ml di Kopi Senja · Kemang.",
    ),
  );
  await fillIn(user, "0,5", "Makan staf");
  expect(quantityField()).toHaveAccessibleDescription(
    "Stok jadi -0,5\u00a0ml.",
  );
  // Nobody has typed its cost, so nobody knows what it was worth.
  expect(drawer).not.toHaveTextContent("Nilai yang hilang");
  await user.click(save());

  await screen.findByText("Terbuang tercatat");
  expect(written).toMatchObject([
    { body: { itemId: syrup.id, quantity: "0.5", reason: "staff_meal" } },
  ]);
  await waitFor(async () => expect(await onHand(syrup.name)).toBe("-0,5 ml"));
});

test.each([
  ["has a level", [level({ ...milk, costAmount: "7.5" }, "1800")]],
  ["never came in", []],
])("the typed cost counts for an item that %s", async (_, levels) => {
  const { user } = openStock(atKemang, {
    levels: [...levels, level(water, "48")],
    items: [{ ...milk, costAmount: "7.5" }],
  });
  const drawer = await openEmpty(user);
  await chooseItem(user, milk.name);
  await fillIn(user, "500");

  await waitFor(() =>
    expect(drawer).toHaveTextContent("Nilai yang hilangRp 3.750"),
  );
});

test("says at every field what is missing, and goes to the first", async () => {
  const { user, written } = openStock(atKemang);
  await openEmpty(user);

  await user.click(save());

  expect(itemField()).toHaveAccessibleDescription("Pilih item.");
  expect(quantityField()).toHaveAccessibleDescription("Isi jumlahnya.");
  expect(reasonField()).toHaveAccessibleDescription("Pilih alasan.");
  await waitFor(() => expect(itemField()).toHaveFocus());
  await fillIn(user, "1.5", "Lainnya");
  expect(quantityField()).toHaveAccessibleDescription(
    "Pakai koma untuk desimal, misalnya 1,5.",
  );
  expect(noteField()).toHaveAccessibleName("Catatan");
  expect(noteField()).toHaveAccessibleDescription(
    "Tulis catatan untuk alasan Lainnya.",
  );
  expect(written).toEqual([]);
});

test("waste whose answer got lost is stored once", async () => {
  const { user, written, loseNextAnswer } = openStock(atKemang);
  const drawer = await openForMilk(user);
  await fillIn(user, "1000");

  loseNextAnswer();
  await user.click(save());
  expect(await within(drawer).findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio.",
  );
  await waitFor(() =>
    expect(itemField()).toHaveAccessibleDescription(
      "Stok sekarang 800\u00a0ml di Kopi Senja · Kemang.",
    ),
  );
  // The 1.000 are gone from it already, and go only once.
  expect(quantityField()).not.toHaveAccessibleDescription();
  await user.click(save());

  await screen.findByText("Terbuang tercatat");
  expect(written).toHaveLength(1);
  await waitFor(async () => expect(await onHand()).toBe("800 ml"));
});

test("closing after a lost answer reads the stock again, which can be stored by then", async () => {
  const { user, untilIdle } = openStock(atKemang);
  const drawer = await openForMilk(user);
  await fillIn(user, "500");
  apiServer.use(http.post(address, () => HttpResponse.error()));
  await user.click(save());
  await within(drawer).findByRole("alert");
  await untilIdle();

  // It arrives after all.
  apiServer.use(
    http.get("/api/outlets/:outletId/stock-levels", ({ request }) => {
      const { result, meta } = listLevels(
        [level(milk, "1300")],
        new URL(request.url),
      );
      return ok(result, meta);
    }),
  );
  await user.click(within(drawer).getByRole("button", { name: "Batal" }));
  await user.click(await screen.findByRole("button", { name: "Buang" }));

  await waitFor(async () => expect(await onHand()).toBe("1.300 ml"));
});

test("nothing changes and nothing closes while the entry is sent", async () => {
  const { user, written } = openStock(atKemang);
  const drawer = await openForMilk(user);
  await fillIn(user, "500");
  const { released, release } = hold();
  apiServer.use(
    http.post(address, async () => {
      await released;
      return undefined;
    }),
  );
  await user.click(save());

  await waitFor(() => expect(quantityField()).toHaveAttribute("readonly"));
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(drawer).toBeInTheDocument();
  release();
  await screen.findByText("Terbuang tercatat");
  expect(written).toMatchObject([{ body: { quantity: "500" } }]);
});

test("stays with its outlet, whatever the address says", async () => {
  const { user, router, written } = openStock(atKemang);
  await openEmpty(user);
  await chooseItem(user, milk.name);
  await fillIn(user, "500");

  await router.navigate({
    to: "/stock",
    search: { outletId: bintaro.id },
    ignoreBlocker: true,
  });
  await waitFor(() =>
    expect(itemField()).toHaveAccessibleDescription(
      "Stok sekarang 1.800\u00a0ml di Kopi Senja · Kemang.",
    ),
  );
  await user.click(save());

  await screen.findByText("Terbuang tercatat");
  expect(written).toMatchObject([{ path: address }]);
});

test("stays open with its input when the role loses the right", async () => {
  const { user } = openStock(atKemang);
  const drawer = await openEmpty(user);
  await chooseItem(user, milk.name);
  await fillIn(user, "500");
  apiServer.use(
    http.post(address, () => fail(403, "E-110011")),
    http.get("/api/auth/get-session", () =>
      ok(
        session({
          permissions: without("stock.manage"),
          outletIds: [kemang.id],
        }),
      ),
    ),
  );
  await user.click(save());

  expect(await within(drawer).findByRole("alert")).toHaveTextContent(
    "Catatan terbuang belum tersimpanPeranmu tidak lagi bisa mencatat stok. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu.",
  );
  await waitFor(() =>
    expect(
      screen.queryByRole("link", { name: "Barang masuk", hidden: true }),
    ).toBeNull(),
  );
  expect(quantityField()).toHaveValue("500");
});

test.each([
  ["itemId", "E-220001", "Item ini tidak ditemukan lagi."],
  [
    "itemId",
    "E-220002",
    "Item ini tidak dilacak stoknya. Nyalakan Lacak stok di halaman Produk.",
  ],
  [
    "quantity",
    "E-220003",
    "Jumlah ini tidak bisa dicatat. Periksa lagi angkanya.",
  ],
  ["note", "E-220005", "Tulis catatan untuk alasan Lainnya."],
  ["note", "E-100005", "Tulisan ini tidak bisa dipakai. Tulis ulang."],
] as const)("%s refused with %s is marked", async (field, code, text) => {
  const { user } = openStock(atKemang);
  await openForMilk(user);
  await fillIn(user, "500");
  apiServer.use(http.post(address, () => fail(400, code, { field })));
  await user.click(save());

  const refused = {
    itemId: itemField,
    quantity: quantityField,
    note: noteField,
  }[field]();
  await waitFor(() => expect(refused).toHaveAccessibleDescription(text));
  expect(refused).toHaveFocus();
});

test("can be entered when the stock of now does not load", async () => {
  const { user, written } = openStock(atKemang);
  await openEmpty(user);
  apiServer.use(
    http.get("/api/outlets/:outletId/stock-levels/:itemId", () =>
      fail(400, "E-100008"),
    ),
  );
  await chooseItem(user, milk.name);
  await fillIn(user, "5.000");

  expect(itemField()).toHaveAccessibleDescription(
    "Dari stok Kopi Senja · Kemang.",
  );
  await user.click(save());
  await screen.findByText("Terbuang tercatat");
  expect(written).toMatchObject([{ body: { quantity: "5000" } }]);
});

test("shows no cost to a role without the right to it", async () => {
  const { user } = openStock(atKemang, {
    user: { permissions: without("costs.view") },
  });
  const drawer = await openForMilk(user);
  await fillIn(user, "500");

  expect(drawer).not.toHaveTextContent("Rp");
});

test("a business that has not paid learns why nothing can be entered", async () => {
  const { user } = openStock(atKemang, { isReadOnly: true });
  await screen.findAllByRole("rowheader");

  const button = screen.getByRole("button", { name: "Catat terbuang" });
  expect(button).toHaveAccessibleDescription(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );
  await user.click(button);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("nothing is offered without the right to it", async () => {
  openStock(atKemang, {
    levels: [level(milk, "1800")],
    user: { permissions: without("stock.manage") },
  });
  await screen.findAllByRole("rowheader");

  expect(screen.queryByRole("button", { name: "Catat terbuang" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Barang masuk" })).toBeNull();
});
