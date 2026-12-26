import { expect, test } from "vitest";
import type { Permission } from "./api/generated/model/index.valibot.ts";
import { allPermissions, without } from "../testing/permissions.ts";
import { areasOf, permissionTexts } from "./permissions.ts";

// The names that were agreed. A wrong one would give somebody another right than
// the page says.
const names: Record<Permission, string> = {
  "sales.sell": "Melayani penjualan",
  "sales.manual-discount": "Memberi diskon manual",
  "sales.manual-price": "Mengisi harga manual",
  "sales.refund": "Mengembalikan uang",
  "shifts.open": "Membuka shift",
  "shifts.close": "Menutup shift",
  "shifts.cash-movement": "Mencatat uang masuk dan keluar",
  "sales.view": "Melihat transaksi",
  "shifts.view": "Melihat shift",
  "shifts.force-close": "Menutup shift dari back office",
  "day-close-reports.view": "Melihat tutup hari",
  "reports.view": "Melihat laporan penjualan",
  "reports.export": "Mengunduh laporan",
  "expenses.manage": "Mengelola biaya toko",
  "catalogue.view": "Melihat produk",
  "catalogue.manage": "Mengubah produk",
  "recipes.manage": "Mengubah resep",
  "stock.view": "Melihat stok",
  "stock.manage": "Mencatat stok",
  "costs.view": "Melihat modal dan margin",
  "selling-settings.view": "Melihat pengaturan jualan",
  "tenders.manage": "Mengatur metode pembayaran",
  "bill-settings.manage": "Mengatur pajak",
  "discounts.manage": "Mengatur diskon",
  "receipt-settings.manage": "Mengatur struk",
  "staff.view": "Melihat staf",
  "staff.manage": "Mengelola staf",
  "roles.view": "Melihat peran",
  "devices.view": "Melihat perangkat",
  "devices.manage": "Mengelola perangkat",
  "printers.manage": "Mengatur printer",
  "roles.manage": "Mengelola peran",
  "outlets.view": "Melihat outlet",
  "outlets.manage": "Mengelola outlet",
  "billing.view": "Melihat langganan",
  "billing.manage": "Mengganti periode langganan",
  "audit.view": "Melihat riwayat aktivitas",
  "support-access.manage": "Mengizinkan akses tim Lumio",
};

test("a permission has the name that says what it allows", () => {
  const shown = Object.entries(permissionTexts).map(([permission, texts]) => [
    permission,
    texts.name.defaultMessage,
  ]);

  expect(Object.fromEntries(shown)).toEqual(names);
});

test("every permission of the API stands in one area", () => {
  const areas = areasOf({ isOwner: true, permissions: allPermissions });

  expect(areas.flatMap(({ held }) => held).toSorted()).toEqual(
    allPermissions.toSorted(),
  );
});

test("the owner lacks nothing when the API is older than the web app", () => {
  const permissions = without("expenses.manage");
  const areas = areasOf({ isOwner: true, permissions });

  expect(areas.flatMap((area) => area.permissions).toSorted()).toEqual(
    permissions.toSorted(),
  );
});

test("only the role of the owner can hold the right to change roles", () => {
  const areas = areasOf({ isOwner: false, permissions: allPermissions });

  expect(areas.flatMap(({ permissions }) => permissions).toSorted()).toEqual(
    without("roles.manage").toSorted(),
  );
});

test("a permission that is newer than the web app belongs to no area", () => {
  const permissions = ["sales.sell", "loyalty.view"] as Permission[];
  const areas = areasOf({ isOwner: false, permissions });

  expect(areas.flatMap(({ held }) => held)).toEqual(["sales.sell"]);
});
