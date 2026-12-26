import { defineMessages, type MessageDescriptor } from "react-intl";
import type { Permission, Role } from "./api/generated/model/index.valibot.ts";

export type AreaId =
  "cashier" | "sales" | "products" | "selling" | "staff" | "business";

type Texts = { name: MessageDescriptor; note: MessageDescriptor };

/** The cards of the page. The API groups its permissions in another way. */
const areas: (Texts & { id: AreaId })[] = [
  {
    id: "cashier",
    ...defineMessages({
      name: { id: "roles.area.cashier.name", defaultMessage: "Di kasir" },
      note: {
        id: "roles.area.cashier.note",
        defaultMessage: "Yang boleh dilakukan di tablet kasir.",
      },
    }),
  },
  {
    id: "sales",
    ...defineMessages({
      name: {
        id: "roles.area.sales.name",
        defaultMessage: "Penjualan dan laporan",
      },
      note: {
        id: "roles.area.sales.note",
        defaultMessage: "Dibuka lewat back office.",
      },
    }),
  },
  {
    id: "products",
    ...defineMessages({
      name: {
        id: "roles.area.products.name",
        defaultMessage: "Produk dan stok",
      },
      note: {
        id: "roles.area.products.note",
        defaultMessage: "Menu, resep, dan barang.",
      },
    }),
  },
  {
    id: "selling",
    ...defineMessages({
      name: {
        id: "roles.area.selling.name",
        defaultMessage: "Pengaturan jualan",
      },
      note: {
        id: "roles.area.selling.note",
        defaultMessage: "Pembayaran, pajak, diskon, dan struk.",
      },
    }),
  },
  {
    id: "staff",
    ...defineMessages({
      name: {
        id: "roles.area.staff.name",
        defaultMessage: "Staf dan perangkat",
      },
      note: {
        id: "roles.area.staff.note",
        defaultMessage: "Orang, tablet, dan printer.",
      },
    }),
  },
  {
    id: "business",
    ...defineMessages({
      name: {
        id: "roles.area.business.name",
        defaultMessage: "Outlet dan usaha",
      },
      note: {
        id: "roles.area.business.note",
        defaultMessage: "Biasanya hanya untuk pemilik.",
      },
    }),
  },
];

/**
 * In the order of the page. A new permission of the API stops the type check
 * until it has its place and its texts here.
 */
export const permissionTexts: Record<Permission, Texts & { area: AreaId }> = {
  "sales.sell": {
    area: "cashier",
    ...defineMessages({
      name: {
        id: "roles.permission.sales.sell.name",
        defaultMessage: "Melayani penjualan",
      },
      note: {
        id: "roles.permission.sales.sell.note",
        defaultMessage: "Masuk ke kasir dan terima pembayaran.",
      },
    }),
  },
  "sales.manual-discount": {
    area: "cashier",
    ...defineMessages({
      name: {
        id: "roles.permission.sales.manual-discount.name",
        defaultMessage: "Memberi diskon manual",
      },
      note: {
        id: "roles.permission.sales.manual-discount.note",
        defaultMessage: "Ketik sendiri jumlah atau persen diskonnya.",
      },
    }),
  },
  "sales.manual-price": {
    area: "cashier",
    ...defineMessages({
      name: {
        id: "roles.permission.sales.manual-price.name",
        defaultMessage: "Mengisi harga manual",
      },
      note: {
        id: "roles.permission.sales.manual-price.note",
        defaultMessage:
          "Ketik sendiri harga produk tanpa harga tetap. Tanpa izin ini, produk itu tidak bisa dijual.",
      },
    }),
  },
  "sales.refund": {
    area: "cashier",
    ...defineMessages({
      name: {
        id: "roles.permission.sales.refund.name",
        defaultMessage: "Mengembalikan uang",
      },
      note: {
        id: "roles.permission.sales.refund.note",
        defaultMessage:
          "Refund di kasir. Di back office perlu Melihat transaksi juga.",
      },
    }),
  },
  "shifts.open": {
    area: "cashier",
    ...defineMessages({
      name: {
        id: "roles.permission.shifts.open.name",
        defaultMessage: "Membuka shift",
      },
      note: {
        id: "roles.permission.shifts.open.note",
        defaultMessage: "Isi modal awal di laci.",
      },
    }),
  },
  "shifts.close": {
    area: "cashier",
    ...defineMessages({
      name: {
        id: "roles.permission.shifts.close.name",
        defaultMessage: "Menutup shift",
      },
      note: {
        id: "roles.permission.shifts.close.note",
        defaultMessage: "Hitung uang di laci.",
      },
    }),
  },
  "shifts.cash-movement": {
    area: "cashier",
    ...defineMessages({
      name: {
        id: "roles.permission.shifts.cash-movement.name",
        defaultMessage: "Mencatat uang masuk dan keluar",
      },
      note: {
        id: "roles.permission.shifts.cash-movement.note",
        defaultMessage: "Di luar penjualan, misalnya beli es batu.",
      },
    }),
  },
  "sales.view": {
    area: "sales",
    ...defineMessages({
      name: {
        id: "roles.permission.sales.view.name",
        defaultMessage: "Melihat transaksi",
      },
      note: {
        id: "roles.permission.sales.view.note",
        defaultMessage: "Daftar dan detail penjualan.",
      },
    }),
  },
  "shifts.view": {
    area: "sales",
    ...defineMessages({
      name: {
        id: "roles.permission.shifts.view.name",
        defaultMessage: "Melihat shift",
      },
      note: {
        id: "roles.permission.shifts.view.note",
        defaultMessage: "Termasuk laporan shift.",
      },
    }),
  },
  "shifts.force-close": {
    area: "sales",
    ...defineMessages({
      name: {
        id: "roles.permission.shifts.force-close.name",
        defaultMessage: "Menutup shift dari back office",
      },
      note: {
        id: "roles.permission.shifts.force-close.note",
        defaultMessage: "Untuk shift yang lupa ditutup. Perlu Melihat shift.",
      },
    }),
  },
  "day-close-reports.view": {
    area: "sales",
    ...defineMessages({
      name: {
        id: "roles.permission.day-close-reports.view.name",
        defaultMessage: "Melihat tutup hari",
      },
      note: {
        id: "roles.permission.day-close-reports.view.note",
        defaultMessage: "Termasuk daftar pembayaran non-tunai.",
      },
    }),
  },
  "reports.view": {
    area: "sales",
    ...defineMessages({
      name: {
        id: "roles.permission.reports.view.name",
        defaultMessage: "Melihat laporan penjualan",
      },
      note: {
        id: "roles.permission.reports.view.note",
        defaultMessage: "Termasuk angka di Beranda.",
      },
    }),
  },
  "reports.export": {
    area: "sales",
    ...defineMessages({
      name: {
        id: "roles.permission.reports.export.name",
        defaultMessage: "Mengunduh laporan",
      },
      note: {
        id: "roles.permission.reports.export.note",
        defaultMessage: "Perlu Melihat laporan penjualan.",
      },
    }),
  },
  "expenses.manage": {
    area: "sales",
    ...defineMessages({
      name: {
        id: "roles.permission.expenses.manage.name",
        defaultMessage: "Mengelola biaya toko",
      },
      note: {
        id: "roles.permission.expenses.manage.note",
        defaultMessage: "Yang tidak dibayar dari laci, misalnya sewa dan gaji.",
      },
    }),
  },
  "catalogue.view": {
    area: "products",
    ...defineMessages({
      name: {
        id: "roles.permission.catalogue.view.name",
        defaultMessage: "Melihat produk",
      },
      note: {
        id: "roles.permission.catalogue.view.note",
        defaultMessage: "Produk, kategori, dan grup pilihan.",
      },
    }),
  },
  "catalogue.manage": {
    area: "products",
    ...defineMessages({
      name: {
        id: "roles.permission.catalogue.manage.name",
        defaultMessage: "Mengubah produk",
      },
      note: {
        id: "roles.permission.catalogue.manage.note",
        defaultMessage: "Termasuk harga dan foto. Perlu Melihat produk.",
      },
    }),
  },
  "recipes.manage": {
    area: "products",
    ...defineMessages({
      name: {
        id: "roles.permission.recipes.manage.name",
        defaultMessage: "Mengubah resep",
      },
      note: {
        id: "roles.permission.recipes.manage.note",
        defaultMessage: "Perlu Melihat produk.",
      },
    }),
  },
  "stock.view": {
    area: "products",
    ...defineMessages({
      name: {
        id: "roles.permission.stock.view.name",
        defaultMessage: "Melihat stok",
      },
      note: {
        id: "roles.permission.stock.view.note",
        defaultMessage: "Jumlah, riwayat, dan hitung stok.",
      },
    }),
  },
  "stock.manage": {
    area: "products",
    ...defineMessages({
      name: {
        id: "roles.permission.stock.manage.name",
        defaultMessage: "Mencatat stok",
      },
      note: {
        id: "roles.permission.stock.manage.note",
        defaultMessage:
          "Barang masuk, terbuang, dan hitung stok. Perlu Melihat stok.",
      },
    }),
  },
  "costs.view": {
    area: "products",
    ...defineMessages({
      name: {
        id: "roles.permission.costs.view.name",
        defaultMessage: "Melihat modal dan margin",
      },
      note: {
        id: "roles.permission.costs.view.note",
        defaultMessage: "Tanpa izin ini, angka modal disembunyikan.",
      },
    }),
  },
  "selling-settings.view": {
    area: "selling",
    ...defineMessages({
      name: {
        id: "roles.permission.selling-settings.view.name",
        defaultMessage: "Melihat pengaturan jualan",
      },
      note: {
        id: "roles.permission.selling-settings.view.note",
        defaultMessage: "Diperlukan oleh semua izin di kartu ini.",
      },
    }),
  },
  "tenders.manage": {
    area: "selling",
    ...defineMessages({
      name: {
        id: "roles.permission.tenders.manage.name",
        defaultMessage: "Mengatur metode pembayaran",
      },
      note: {
        id: "roles.permission.tenders.manage.note",
        defaultMessage: "Tunai, EDC, QRIS, dan transfer.",
      },
    }),
  },
  "bill-settings.manage": {
    area: "selling",
    ...defineMessages({
      name: {
        id: "roles.permission.bill-settings.manage.name",
        defaultMessage: "Mengatur pajak",
      },
      note: {
        id: "roles.permission.bill-settings.manage.note",
        defaultMessage: "Tarif PBJT dan cara harga ditampilkan.",
      },
    }),
  },
  "discounts.manage": {
    area: "selling",
    ...defineMessages({
      name: {
        id: "roles.permission.discounts.manage.name",
        defaultMessage: "Mengatur diskon",
      },
      note: {
        id: "roles.permission.discounts.manage.note",
        defaultMessage: "Diskon yang tinggal dipilih kasir.",
      },
    }),
  },
  "receipt-settings.manage": {
    area: "selling",
    ...defineMessages({
      name: {
        id: "roles.permission.receipt-settings.manage.name",
        defaultMessage: "Mengatur struk",
      },
      note: {
        id: "roles.permission.receipt-settings.manage.note",
        defaultMessage: "Struk dan tiket pesanan.",
      },
    }),
  },
  "staff.view": {
    area: "staff",
    ...defineMessages({
      name: {
        id: "roles.permission.staff.view.name",
        defaultMessage: "Melihat staf",
      },
      note: {
        id: "roles.permission.staff.view.note",
        defaultMessage: "Profil staf di outletnya.",
      },
    }),
  },
  "staff.manage": {
    area: "staff",
    ...defineMessages({
      name: {
        id: "roles.permission.staff.manage.name",
        defaultMessage: "Mengelola staf",
      },
      note: {
        id: "roles.permission.staff.manage.note",
        defaultMessage:
          "Tambah, ubah, PIN, dan undangan. Perlu Melihat staf dan Melihat peran.",
      },
    }),
  },
  "roles.view": {
    area: "staff",
    ...defineMessages({
      name: {
        id: "roles.permission.roles.view.name",
        defaultMessage: "Melihat peran",
      },
      note: {
        id: "roles.permission.roles.view.note",
        defaultMessage: "Diperlukan untuk memilih peran staf.",
      },
    }),
  },
  "devices.view": {
    area: "staff",
    ...defineMessages({
      name: {
        id: "roles.permission.devices.view.name",
        defaultMessage: "Melihat perangkat",
      },
      note: {
        id: "roles.permission.devices.view.note",
        defaultMessage: "Tablet yang terhubung.",
      },
    }),
  },
  "devices.manage": {
    area: "staff",
    ...defineMessages({
      name: {
        id: "roles.permission.devices.manage.name",
        defaultMessage: "Mengelola perangkat",
      },
      note: {
        id: "roles.permission.devices.manage.note",
        defaultMessage:
          "Hubungkan, ganti nama, cabut. Perlu Melihat perangkat.",
      },
    }),
  },
  "printers.manage": {
    area: "staff",
    ...defineMessages({
      name: {
        id: "roles.permission.printers.manage.name",
        defaultMessage: "Mengatur printer",
      },
      note: {
        id: "roles.permission.printers.manage.note",
        defaultMessage:
          "Perlu Melihat perangkat dan Melihat pengaturan jualan.",
      },
    }),
  },
  "roles.manage": {
    area: "staff",
    ...defineMessages({
      name: {
        id: "roles.permission.roles.manage.name",
        defaultMessage: "Mengelola peran",
      },
      note: {
        id: "roles.permission.roles.manage.note",
        defaultMessage: "Hanya untuk Pemilik.",
      },
    }),
  },
  "outlets.view": {
    area: "business",
    ...defineMessages({
      name: {
        id: "roles.permission.outlets.view.name",
        defaultMessage: "Melihat outlet",
      },
      note: {
        id: "roles.permission.outlets.view.note",
        defaultMessage: "Outlet dan badan usaha.",
      },
    }),
  },
  "outlets.manage": {
    area: "business",
    ...defineMessages({
      name: {
        id: "roles.permission.outlets.manage.name",
        defaultMessage: "Mengelola outlet",
      },
      note: {
        id: "roles.permission.outlets.manage.note",
        defaultMessage: "Termasuk nama usaha. Perlu Melihat outlet.",
      },
    }),
  },
  "billing.view": {
    area: "business",
    ...defineMessages({
      name: {
        id: "roles.permission.billing.view.name",
        defaultMessage: "Melihat langganan",
      },
      note: {
        id: "roles.permission.billing.view.note",
        defaultMessage: "Paket, harga, dan tagihan.",
      },
    }),
  },
  "billing.manage": {
    area: "business",
    ...defineMessages({
      name: {
        id: "roles.permission.billing.manage.name",
        defaultMessage: "Mengganti periode langganan",
      },
      note: {
        id: "roles.permission.billing.manage.note",
        defaultMessage: "Bulanan atau tahunan. Perlu Melihat langganan.",
      },
    }),
  },
  "audit.view": {
    area: "business",
    ...defineMessages({
      name: {
        id: "roles.permission.audit.view.name",
        defaultMessage: "Melihat riwayat aktivitas",
      },
      note: {
        id: "roles.permission.audit.view.note",
        defaultMessage: "Mencakup semua outlet.",
      },
    }),
  },
  "support-access.manage": {
    area: "business",
    ...defineMessages({
      name: {
        id: "roles.permission.support-access.manage.name",
        defaultMessage: "Mengizinkan akses tim Lumio",
      },
      note: {
        id: "roles.permission.support-access.manage.note",
        defaultMessage:
          "Izinkan, tolak, akhiri, dan lihat riwayatnya. Hanya untuk yang bekerja di semua outlet.",
      },
    }),
  },
};

// The keys of an object are only texts to TypeScript.
const allPermissions = Object.keys(permissionTexts) as Permission[];

export type RoleArea = Texts & {
  id: AreaId;
  /** Those that such a role can hold. */
  permissions: Permission[];
  /** Those that it holds. */
  held: Permission[];
};

/**
 * What a role may do, area by area. A permission that is not in the table above
 * is left out: the API can be newer than this app.
 */
export function areasOf({
  isOwner,
  permissions: held,
}: Pick<Role, "isOwner" | "permissions">): RoleArea[] {
  return areas.map((area) => {
    const permissions = allPermissions.filter(
      (permission) =>
        permissionTexts[permission].area === area.id &&
        // The owner holds all that the API knows, and no other role can hold
        // `roles.manage`.
        (isOwner ? held.includes(permission) : permission !== "roles.manage"),
    );
    return {
      ...area,
      permissions,
      held: permissions.filter((permission) => held.includes(permission)),
    };
  });
}
