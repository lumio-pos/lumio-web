import {
  defineMessages,
  type MessageDescriptor,
  type TypedMessageDescriptor,
} from "react-intl";
import type { RecordKind } from "./entry-records.ts";

/** The record that an entry is about. */
export type Subject = {
  kind: RecordKind;
  /**
   * Where the entry holds the id of the record: in this field, or in each of
   * its lines. Left out when it is the `entityId`.
   */
  idField?: "staffId" | "itemId" | "outletId" | "lines";
  /**
   * What was written has no id of its own in the API, such as the receipt of an
   * outlet. The `entityId` is then worth a try when the field is not there.
   */
  hasNoOtherId?: boolean;
};

/** What an action did, behind the name of who did it. */
type ActionTexts = Record<
  string,
  {
    /** The record with its noun, such as "staf Yoga Saputra". */
    subject: string;
    /** Its name alone. */
    name: string;
    /** The outlet that the entry names. */
    outlet: string;
  }
>;

type DataGroup = {
  /** The choice in the filter. */
  name: MessageDescriptor;
  /** Left out when there is nothing to name, as for a shift. */
  subject?: Subject;
  actions: Record<string, TypedMessageDescriptor<ActionTexts[string]>>;
};

const names = defineMessages({
  staff: { id: "settings.activity.data.staff", defaultMessage: "Staf" },
  invitation: {
    id: "settings.activity.data.invitation",
    defaultMessage: "Undangan",
  },
  account: { id: "settings.activity.data.account", defaultMessage: "Akun" },
  role: { id: "settings.activity.data.role", defaultMessage: "Peran" },
  item: { id: "settings.activity.data.item", defaultMessage: "Produk" },
  category: {
    id: "settings.activity.data.category",
    defaultMessage: "Kategori",
  },
  modifier_group: {
    id: "settings.activity.data.modifier_group",
    defaultMessage: "Grup pilihan",
  },
  recipe_version: {
    id: "settings.activity.data.recipe_version",
    defaultMessage: "Resep",
  },
  discount: { id: "settings.activity.data.discount", defaultMessage: "Diskon" },
  stock_receipt: {
    id: "settings.activity.data.stock_receipt",
    defaultMessage: "Barang masuk",
  },
  stock_adjustment: {
    id: "settings.activity.data.stock_adjustment",
    defaultMessage: "Koreksi stok",
  },
  stock_count: {
    id: "settings.activity.data.stock_count",
    defaultMessage: "Opname",
  },
  waste_entry: {
    id: "settings.activity.data.waste_entry",
    defaultMessage: "Barang terbuang",
  },
  stock_level: {
    id: "settings.activity.data.stock_level",
    defaultMessage: "Batas menipis",
  },
  sale: { id: "settings.activity.data.sale", defaultMessage: "Penjualan" },
  refund: { id: "settings.activity.data.refund", defaultMessage: "Refund" },
  shift: { id: "settings.activity.data.shift", defaultMessage: "Shift" },
  cash_movement: {
    id: "settings.activity.data.cash_movement",
    defaultMessage: "Kas masuk dan keluar",
  },
  expense: {
    id: "settings.activity.data.expense",
    defaultMessage: "Pengeluaran",
  },
  device: { id: "settings.activity.data.device", defaultMessage: "Perangkat" },
  enrolment_code: {
    id: "settings.activity.data.enrolment_code",
    defaultMessage: "Kode tablet",
  },
  device_printer: {
    id: "settings.activity.data.device_printer",
    defaultMessage: "Printer",
  },
  outlet: { id: "settings.activity.data.outlet", defaultMessage: "Outlet" },
  legal_entity: {
    id: "settings.activity.data.legal_entity",
    defaultMessage: "Badan usaha",
  },
  tenant: { id: "settings.activity.data.tenant", defaultMessage: "Usaha" },
  tender: {
    id: "settings.activity.data.tender",
    defaultMessage: "Metode bayar",
  },
  outlet_tenders: {
    id: "settings.activity.data.outlet_tenders",
    defaultMessage: "Metode bayar outlet",
  },
  bill_settings: {
    id: "settings.activity.data.bill_settings",
    defaultMessage: "Pajak",
  },
  outlet_bill_settings: {
    id: "settings.activity.data.outlet_bill_settings",
    defaultMessage: "Pajak outlet",
  },
  receipt_settings: {
    id: "settings.activity.data.receipt_settings",
    defaultMessage: "Struk",
  },
  subscription: {
    id: "settings.activity.data.subscription",
    defaultMessage: "Langganan",
  },
  support_access: {
    id: "settings.activity.data.support_access",
    defaultMessage: "Akses tim Lumio",
  },
});

/**
 * All that the web app knows of the actions, in the order of the filter. The
 * filter, the sentences and the details read it here. The key is the
 * `entityType` of a group with several actions. An action of a newer API stands
 * in no group and has its row all the same.
 */
const groups = {
  staff: {
    name: names.staff,
    subject: { kind: "staff" },
    actions: defineMessages<ActionTexts>({
      "staff.create": {
        id: "settings.activity.staff.create",
        defaultMessage: "menambah {subject}",
      },
      "staff.update": {
        id: "settings.activity.staff.update",
        defaultMessage: "mengubah data {subject}",
      },
      "staff.deactivate": {
        id: "settings.activity.staff.deactivate",
        defaultMessage: "menonaktifkan {subject}",
      },
      "staff.reactivate": {
        id: "settings.activity.staff.reactivate",
        defaultMessage: "mengaktifkan lagi {name}",
      },
      "staff.delete": {
        id: "settings.activity.staff.delete",
        defaultMessage: "menghapus {subject}",
      },
      "staff.pin_set": {
        id: "settings.activity.staff.pin_set",
        defaultMessage: "mengatur PIN baru untuk {name}",
      },
      "staff.lock": {
        id: "settings.activity.staff.lock",
        defaultMessage: "mencatat PIN {name} terkunci",
      },
    }),
  },
  invitation: {
    name: names.invitation,
    subject: { kind: "staff", idField: "staffId" },
    actions: defineMessages<ActionTexts>({
      "invitation.create": {
        id: "settings.activity.invitation.create",
        defaultMessage: "mengundang {subject}",
      },
      "invitation.accept": {
        id: "settings.activity.invitation.accept",
        defaultMessage: "menerima undangan",
      },
      "invitation.cancel": {
        id: "settings.activity.invitation.cancel",
        defaultMessage: "membatalkan undangan {subject}",
      },
    }),
  },
  account: {
    name: names.account,
    actions: defineMessages<ActionTexts>({
      "account.password_change": {
        id: "settings.activity.account.password_change",
        defaultMessage: "mengganti kata sandi",
      },
      "account.password_reset": {
        id: "settings.activity.account.password_reset",
        defaultMessage: "membuat kata sandi baru lewat email",
      },
    }),
  },
  role: {
    name: names.role,
    subject: { kind: "role" },
    actions: defineMessages<ActionTexts>({
      "role.create": {
        id: "settings.activity.role.create",
        defaultMessage: "membuat {subject}",
      },
      "role.update": {
        id: "settings.activity.role.update",
        defaultMessage: "mengubah {subject}",
      },
      "role.delete": {
        id: "settings.activity.role.delete",
        defaultMessage: "menghapus {subject}",
      },
    }),
  },
  item: {
    name: names.item,
    subject: { kind: "product" },
    actions: defineMessages<ActionTexts>({
      "item.create": {
        id: "settings.activity.item.create",
        defaultMessage: "menambah {subject}",
      },
      "item.update": {
        id: "settings.activity.item.update",
        defaultMessage: "mengubah {subject}",
      },
      "item_photo.upload": {
        id: "settings.activity.item_photo.upload",
        defaultMessage: "mengunggah foto {subject}",
      },
      "item_photo.delete": {
        id: "settings.activity.item_photo.delete",
        defaultMessage: "menghapus foto {subject}",
      },
    }),
  },
  category: {
    name: names.category,
    subject: { kind: "category" },
    actions: defineMessages<ActionTexts>({
      "category.create": {
        id: "settings.activity.category.create",
        defaultMessage: "menambah {subject}",
      },
      "category.update": {
        id: "settings.activity.category.update",
        defaultMessage: "mengubah {subject}",
      },
    }),
  },
  modifier_group: {
    name: names.modifier_group,
    subject: { kind: "optionGroup" },
    actions: defineMessages<ActionTexts>({
      "modifier_group.create": {
        id: "settings.activity.modifier_group.create",
        defaultMessage: "membuat {subject}",
      },
      "modifier_group.update": {
        id: "settings.activity.modifier_group.update",
        defaultMessage: "mengubah {subject}",
      },
    }),
  },
  recipe_version: {
    name: names.recipe_version,
    subject: { kind: "product", idField: "itemId" },
    actions: defineMessages<ActionTexts>({
      "recipe_version.create": {
        id: "settings.activity.recipe_version.create",
        defaultMessage: "mengubah resep {subject}",
      },
    }),
  },
  discount: {
    name: names.discount,
    subject: { kind: "discount" },
    actions: defineMessages<ActionTexts>({
      "discount.create": {
        id: "settings.activity.discount.create",
        defaultMessage: "membuat {subject}",
      },
      "discount.update": {
        id: "settings.activity.discount.update",
        defaultMessage: "mengubah {subject}",
      },
    }),
  },
  stock_receipt: {
    name: names.stock_receipt,
    subject: { kind: "item", idField: "lines" },
    actions: defineMessages<ActionTexts>({
      "stock_receipt.create": {
        id: "settings.activity.stock_receipt.create",
        defaultMessage: "mencatat barang masuk {name}",
      },
    }),
  },
  stock_adjustment: {
    name: names.stock_adjustment,
    subject: { kind: "item", idField: "itemId" },
    actions: defineMessages<ActionTexts>({
      "stock_adjustment.create": {
        id: "settings.activity.stock_adjustment.create",
        defaultMessage: "mengoreksi stok {name}",
      },
    }),
  },
  stock_count: {
    name: names.stock_count,
    subject: { kind: "item", idField: "lines" },
    actions: defineMessages<ActionTexts>({
      "stock_count.create": {
        id: "settings.activity.stock_count.create",
        defaultMessage: "menghitung stok {name}",
      },
    }),
  },
  waste_entry: {
    name: names.waste_entry,
    subject: { kind: "item", idField: "itemId" },
    actions: defineMessages<ActionTexts>({
      "waste_entry.create": {
        id: "settings.activity.waste_entry.create",
        defaultMessage: "mencatat {name} terbuang",
      },
    }),
  },
  stock_level: {
    name: names.stock_level,
    subject: { kind: "item", idField: "itemId", hasNoOtherId: true },
    actions: defineMessages<ActionTexts>({
      "stock_level.update": {
        id: "settings.activity.stock_level.update",
        defaultMessage: "mengubah batas menipis {name}",
      },
    }),
  },
  sale: {
    name: names.sale,
    subject: { kind: "sale" },
    actions: defineMessages<ActionTexts>({
      "sale.create": {
        id: "settings.activity.sale.create",
        defaultMessage: "mencatat {subject}",
      },
    }),
  },
  refund: {
    name: names.refund,
    actions: defineMessages<ActionTexts>({
      "refund.create": {
        id: "settings.activity.refund.create",
        defaultMessage: "mencatat refund",
      },
    }),
  },
  shift: {
    name: names.shift,
    actions: defineMessages<ActionTexts>({
      "shift.open": {
        id: "settings.activity.shift.open",
        defaultMessage: "membuka shift",
      },
      "shift.close": {
        id: "settings.activity.shift.close",
        defaultMessage: "menutup shift",
      },
      "shift.force_close": {
        id: "settings.activity.shift.force_close",
        defaultMessage: "menutup shift dari back office",
      },
    }),
  },
  cash_movement: {
    name: names.cash_movement,
    actions: defineMessages<ActionTexts>({
      "cash_movement.create": {
        id: "settings.activity.cash_movement.create",
        defaultMessage: "mencatat kas masuk atau keluar",
      },
    }),
  },
  expense: {
    name: names.expense,
    actions: defineMessages<ActionTexts>({
      "expense.create": {
        id: "settings.activity.expense.create",
        defaultMessage: "mencatat pengeluaran",
      },
      "expense.delete": {
        id: "settings.activity.expense.delete",
        defaultMessage: "menghapus pengeluaran",
      },
    }),
  },
  device: {
    name: names.device,
    subject: { kind: "device" },
    actions: defineMessages<ActionTexts>({
      "device.enrol": {
        id: "settings.activity.device.enrol",
        defaultMessage: "terhubung ke {outlet}",
      },
      "device.reenrol": {
        id: "settings.activity.device.reenrol",
        defaultMessage: "terhubung lagi ke {outlet}",
      },
      "device.update": {
        id: "settings.activity.device.update",
        defaultMessage: "mengubah {subject}",
      },
      "device.revoke": {
        id: "settings.activity.device.revoke",
        defaultMessage: "mencabut akses {subject}",
      },
    }),
  },
  enrolment_code: {
    name: names.enrolment_code,
    subject: { kind: "outlet", idField: "outletId" },
    actions: defineMessages<ActionTexts>({
      "enrolment_code.create": {
        id: "settings.activity.enrolment_code.create",
        defaultMessage: "membuat kode tablet untuk {subject}",
      },
    }),
  },
  device_printer: {
    name: names.device_printer,
    subject: { kind: "printer" },
    actions: defineMessages<ActionTexts>({
      "device_printer.create": {
        id: "settings.activity.device_printer.create",
        defaultMessage: "menambah {subject}",
      },
      "device_printer.update": {
        id: "settings.activity.device_printer.update",
        defaultMessage: "mengubah {subject}",
      },
      "device_printer.delete": {
        id: "settings.activity.device_printer.delete",
        defaultMessage: "menghapus {subject}",
      },
    }),
  },
  outlet: {
    name: names.outlet,
    subject: { kind: "outlet" },
    actions: defineMessages<ActionTexts>({
      "outlet.create": {
        id: "settings.activity.outlet.create",
        defaultMessage: "menambah {subject}",
      },
      "outlet.update": {
        id: "settings.activity.outlet.update",
        defaultMessage: "mengubah {subject}",
      },
      "outlet.archive": {
        id: "settings.activity.outlet.archive",
        defaultMessage: "mengarsipkan {subject}",
      },
    }),
  },
  legal_entity: {
    name: names.legal_entity,
    subject: { kind: "legalEntity" },
    actions: defineMessages<ActionTexts>({
      "legal_entity.create": {
        id: "settings.activity.legal_entity.create",
        defaultMessage: "menambah {subject}",
      },
      "legal_entity.update": {
        id: "settings.activity.legal_entity.update",
        defaultMessage: "mengubah {subject}",
      },
    }),
  },
  tenant: {
    name: names.tenant,
    actions: defineMessages<ActionTexts>({
      "tenant.create": {
        id: "settings.activity.tenant.create",
        defaultMessage: "mendaftarkan usaha",
      },
      "tenant.update": {
        id: "settings.activity.tenant.update",
        defaultMessage: "mengubah nama usaha",
      },
    }),
  },
  tender: {
    name: names.tender,
    subject: { kind: "tender" },
    actions: defineMessages<ActionTexts>({
      "tender.create": {
        id: "settings.activity.tender.create",
        defaultMessage: "menambah {subject}",
      },
      "tender.update": {
        id: "settings.activity.tender.update",
        defaultMessage: "mengubah {subject}",
      },
    }),
  },
  outlet_tenders: {
    name: names.outlet_tenders,
    subject: { kind: "outlet", idField: "outletId", hasNoOtherId: true },
    actions: defineMessages<ActionTexts>({
      "outlet_tenders.replace": {
        id: "settings.activity.outlet_tenders.replace",
        defaultMessage: "mengubah metode bayar {subject}",
      },
    }),
  },
  bill_settings: {
    name: names.bill_settings,
    actions: defineMessages<ActionTexts>({
      "bill_settings.update": {
        id: "settings.activity.bill_settings.update",
        defaultMessage: "mengubah pajak",
      },
    }),
  },
  outlet_bill_settings: {
    name: names.outlet_bill_settings,
    subject: { kind: "outlet", idField: "outletId", hasNoOtherId: true },
    actions: defineMessages<ActionTexts>({
      "outlet_bill_settings.update": {
        id: "settings.activity.outlet_bill_settings.update",
        defaultMessage: "mengubah pajak {subject}",
      },
    }),
  },
  receipt_settings: {
    name: names.receipt_settings,
    subject: { kind: "outlet", idField: "outletId", hasNoOtherId: true },
    actions: defineMessages<ActionTexts>({
      "receipt_settings.update": {
        id: "settings.activity.receipt_settings.update",
        defaultMessage: "mengubah struk {subject}",
      },
    }),
  },
  subscription: {
    name: names.subscription,
    actions: defineMessages<ActionTexts>({
      "subscription.update": {
        id: "settings.activity.subscription.update",
        defaultMessage: "mengubah langganan",
      },
    }),
  },
  support_access: {
    name: names.support_access,
    actions: defineMessages<ActionTexts>({
      "support_access.allow": {
        id: "settings.activity.support_access.allow",
        defaultMessage: "mengizinkan akses tim Lumio",
      },
      "support_access.refuse": {
        id: "settings.activity.support_access.refuse",
        defaultMessage: "menolak akses tim Lumio",
      },
      "support_access.end": {
        id: "settings.activity.support_access.end",
        defaultMessage: "mengakhiri akses tim Lumio",
      },
    }),
  },
} satisfies Record<string, DataGroup>;

export type DataName = keyof typeof groups;

export const dataGroups: Record<DataName, DataGroup> = groups;

export const dataNames = Object.keys(groups) as DataName[];

export const actionNames = dataNames.flatMap(actionsOf);

export function actionsOf(data: DataName): string[] {
  return Object.keys(dataGroups[data].actions);
}

const dataByAction = new Map(
  dataNames.flatMap((data) =>
    actionsOf(data).map((action) => [action, data] as const),
  ),
);

/** Undefined for an action that the web app does not know. */
export function dataOf(action: string): DataName | undefined {
  return dataByAction.get(action);
}
