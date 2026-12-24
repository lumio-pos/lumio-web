import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type { LowStockThresholdUpdate } from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { textOf } from "../../testing/open-home.tsx";
import { openStock } from "../../testing/open-stock.ts";
import { kemang } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import {
  cup,
  items,
  level,
  levels,
  listLevels,
  milk,
  outlets,
  pastry,
} from "../../testing/stock.ts";

const atKemang = `/stock?outletId=${kemang.id}`;
const address = `/api/outlets/${kemang.id}/stock-levels/${milk.id}/low-stock-threshold`;

/** From the menu of its row. */
async function openThreshold(user: UserEvent, name = milk.name) {
  await user.click(
    await screen.findByRole("button", { name: `Aksi untuk ${name}` }),
  );
  await user.click(
    await screen.findByRole("menuitem", { name: "Ubah batas menipis" }),
  );
  const dialog = await screen.findByRole("dialog", {
    name: `Batas menipis ${name}`,
  });
  return { dialog, field: within(dialog).getByRole("textbox") };
}

/** What the menu of a row offers. */
async function actionsOf(user: UserEvent, name: string) {
  await user.click(
    await screen.findByRole("button", { name: `Aksi untuk ${name}` }),
  );
  const actions = await screen.findAllByRole("menuitem");
  return actions.map(({ textContent }) => textContent);
}

const thresholdOf = async (name: string) => {
  const row = (await screen.findByRole("rowheader", { name: new RegExp(name) }))
    .parentElement;
  return row && textOf(row.children[2]);
};

test("changes from how much on the stock counts as low", async () => {
  const { user, written } = openStock(atKemang);
  const { dialog, field } = await openThreshold(user);

  expect(dialog).toHaveAccessibleDescription(
    "Stok sekarang 1.800\u00a0ml di Kopi Senja · Kemang.",
  );
  expect(field).toHaveAccessibleName("Ingatkan saat stok tinggal (ml)");
  expect(field).toHaveAccessibleDescription(
    "Aplikasi Owner memberi notifikasi saat stok turun ke angka ini. Kosongkan untuk mematikan.",
  );
  expect(field).toHaveFocus();
  expect(field).toHaveValue("5.000");
  await user.clear(field);
  await user.type(field, "1.500,5{Enter}");

  expect(await screen.findByText("Batas menipis disimpan")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(written).toEqual([
    { path: address, body: { lowStockThreshold: "1500.5" } },
  ]);
  await waitFor(async () =>
    expect(await thresholdOf(milk.name)).toBe("1.500,5 ml"),
  );
  // It was one of the two that ran low.
  await waitFor(() =>
    expect(screen.getAllByRole("term")[0].parentElement).toHaveTextContent(
      "1 item",
    ),
  );
});

test("an empty field turns the reminder off", async () => {
  const { user, written } = openStock(atKemang);
  const { field } = await openThreshold(user);

  await user.clear(field);
  await user.click(screen.getByRole("button", { name: "Simpan" }));

  await screen.findByText("Batas menipis disimpan");
  expect(written).toEqual([
    { path: address, body: { lowStockThreshold: null } },
  ]);
});

test("a limit that did not change is not sent", async () => {
  const { user, written } = openStock(atKemang);
  const { field } = await openThreshold(user, pastry.name);
  expect(field).toHaveValue("");

  await user.click(screen.getByRole("button", { name: "Simpan" }));

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(written).toEqual([]);
  expect(screen.queryByText("Batas menipis disimpan")).toBeNull();
});

test("a point is never read as a decimal comma", async () => {
  const { user, written } = openStock(atKemang);
  const { field } = await openThreshold(user);

  await user.clear(field);
  await user.type(field, "1.5{Enter}");

  expect(field).toHaveAccessibleDescription(
    "Pakai koma untuk desimal, misalnya 1,5.",
  );
  expect(field).toHaveFocus();
  expect(written).toEqual([]);
});

test("goes to the outlet it was opened for, whatever the address says", async () => {
  const { user, router, written } = openStock(atKemang);
  const { field } = await openThreshold(user);

  await router.navigate({
    to: "/stock",
    search: { outletId: outlets[0].id },
    ignoreBlocker: true,
  });
  await user.clear(field);
  await user.type(field, "100{Enter}");

  await screen.findByText("Batas menipis disimpan");
  expect(written).toEqual([
    { path: address, body: { lowStockThreshold: "100" } },
  ]);
});

test("a refused limit stays in the field, which says so", async () => {
  const { user } = openStock(atKemang);
  apiServer.use(
    http.put(address, () =>
      fail(400, "E-220003", { field: "lowStockThreshold" }),
    ),
  );
  const { field } = await openThreshold(user);

  await user.clear(field);
  await user.type(field, "7{Enter}");

  await waitFor(() =>
    expect(field).toHaveAccessibleDescription(
      "Jumlah ini tidak bisa dicatat. Periksa lagi angkanya.",
    ),
  );
  expect(field).toHaveValue("7");
  expect(field).toHaveFocus();
});

test.each([
  [
    "E-220002",
    "Item ini tidak dilacak stoknya. Nyalakan Lacak stok di halaman Produk.",
  ],
  ["E-220001", "Item ini tidak ditemukan lagi."],
  ["E-180004", "Outlet ini sudah diarsipkan, jadi stoknya tidak bisa diubah."],
] as const)(
  "after %s the dialog says what is in the way",
  async (code, text) => {
    const { user } = openStock(atKemang);
    apiServer.use(http.put(address, () => fail(409, code)));
    const { dialog, field } = await openThreshold(user);

    await user.clear(field);
    await user.type(field, "7{Enter}");

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent(`Batas menipis belum tersimpan${text}`);
    expect(field).toHaveValue("7");
  },
);

test("a limit whose answer got lost shows once the dialog is closed", async () => {
  const { user, asked } = openStock(atKemang);
  const { released, release } = hold();
  let isStored = false;
  apiServer.use(
    http.put<never, LowStockThresholdUpdate>(address, () =>
      HttpResponse.error(),
    ),
    http.get("/api/outlets/:outletId/stock-levels", async ({ request }) => {
      await released;
      const rows = isStored
        ? [level(milk, "1800", { lowStockThreshold: "7" })]
        : levels;
      const { result, meta } = listLevels(rows, new URL(request.url));
      return ok(result, meta);
    }),
  );
  release();
  const { dialog, field } = await openThreshold(user);

  await user.clear(field);
  await user.type(field, "7{Enter}");
  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio.",
  );
  // The old limit is no longer known to be the one of the API.
  await user.clear(field);
  await user.type(field, "5000{Enter}");
  await waitFor(() =>
    expect(within(dialog).getByRole("alert")).toBeInTheDocument(),
  );
  isStored = true;
  asked.length = 0;
  await user.click(within(dialog).getByRole("button", { name: "Batal" }));

  await waitFor(async () => expect(await thresholdOf(milk.name)).toBe("7 ml"));
});

test("a role that only reads can still look at the history", async () => {
  const { user } = openStock(atKemang, {
    user: { permissions: without("stock.manage") },
  });

  expect(await actionsOf(user, milk.name)).toEqual(["Lihat riwayat"]);
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("link", { name: "Barang masuk" })).toBeNull();
});

test("an untracked ingredient has nothing to change", async () => {
  const { user, untilIdle } = openStock(atKemang, {
    items: items.map((item) =>
      item.id === milk.id ? { ...milk, isStocked: false } : item,
    ),
  });
  await screen.findAllByRole("rowheader");
  await untilIdle();

  expect(await actionsOf(user, milk.name)).toEqual(["Lihat riwayat"]);
  await user.keyboard("{Escape}");
  expect(await actionsOf(user, cup.name)).toEqual([
    "Ubah batas menipis",
    "Koreksi stok",
    "Catat terbuang",
    "Lihat riwayat",
  ]);
});

test("in a business that does not pay every action says why", async () => {
  const { user, written } = openStock(atKemang, { isReadOnly: true });

  await user.click(
    await screen.findByRole("button", { name: `Aksi untuk ${milk.name}` }),
  );
  const action = await screen.findByRole("menuitem", {
    name: "Ubah batas menipis",
  });
  const reason = "Langganan berhenti. Bayar tagihan untuk mengubah data.";
  expect(action).toHaveAccessibleDescription(reason);
  await user.click(action);

  expect(
    screen.queryByRole("dialog", { name: /^Batas menipis/ }),
  ).not.toBeInTheDocument();
  await user.keyboard("{Escape}");
  expect(
    screen.getByRole("button", { name: "Barang masuk" }),
  ).toHaveAccessibleDescription(reason);
  expect(written).toEqual([]);
});
