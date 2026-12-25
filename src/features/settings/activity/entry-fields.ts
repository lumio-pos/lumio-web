import {
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
} from "react-intl";
import type { AuditEvent } from "../../../lib/api/generated/model/index.valibot.ts";
import { permissionTexts } from "../../../lib/permissions.ts";
import { type Watched, watched } from "./entry-records.ts";
import {
  change,
  choice,
  day,
  empty,
  type Format,
  hidden,
  isEmpty,
  lines,
  moment,
  money,
  percent,
  plain,
  quantity,
  readOwn,
  recordOf,
  recordsOf,
  type ValueContext,
  zoneName,
} from "./entry-values.ts";

const otherMessages = defineMessages<
  Record<"field" | "permission", { name: string }>
>({
  field: {
    id: "settings.activity.field.other",
    defaultMessage: "Data lain ({name})",
  },
  permission: {
    id: "settings.activity.permission.other",
    defaultMessage: "Izin lain ({name})",
  },
});

/**
 * The fields of the API that the web app has words for, in the order in which
 * they show. One that it does not know still shows, by its name in the API.
 */
const labels = defineMessages({
  price: { id: "settings.activity.field.price", defaultMessage: "Harga jual" },
  name: { id: "settings.activity.field.name", defaultMessage: "Nama" },
  roleId: { id: "settings.activity.field.roleId", defaultMessage: "Peran" },
  hasAllOutlets: {
    id: "settings.activity.field.hasAllOutlets",
    defaultMessage: "Cakupan outlet",
  },
  outletIds: {
    id: "settings.activity.field.outletIds",
    defaultMessage: "Outlet",
  },
  hasBackOfficeAccess: {
    id: "settings.activity.field.hasBackOfficeAccess",
    defaultMessage: "Akses back office",
  },
  permissions: {
    id: "settings.activity.field.permissions",
    defaultMessage: "Izin",
  },
  sourceRoleId: {
    id: "settings.activity.field.sourceRoleId",
    defaultMessage: "Disalin dari",
  },
  categoryId: {
    id: "settings.activity.field.categoryId",
    defaultMessage: "Kategori",
  },
  unit: { id: "settings.activity.field.unit", defaultMessage: "Satuan" },
  barcode: { id: "settings.activity.field.barcode", defaultMessage: "Barcode" },
  isActive: {
    id: "settings.activity.field.isActive",
    defaultMessage: "Status",
  },
  isTaxed: {
    id: "settings.activity.field.isTaxed",
    defaultMessage: "Kena PBJT",
  },
  isStocked: {
    id: "settings.activity.field.isStocked",
    defaultMessage: "Lacak stok",
  },
  isIngredient: {
    id: "settings.activity.field.isIngredient",
    defaultMessage: "Bahan baku",
  },
  modifierGroupIds: {
    id: "settings.activity.field.modifierGroupIds",
    defaultMessage: "Grup pilihan",
  },
  unavailableOutletIds: {
    id: "settings.activity.field.unavailableOutletIds",
    defaultMessage: "Tidak dijual di",
  },
  sortOrder: {
    id: "settings.activity.field.sortOrder",
    defaultMessage: "Urutan",
  },
  minChoices: {
    id: "settings.activity.field.minChoices",
    defaultMessage: "Minimal dipilih",
  },
  maxChoices: {
    id: "settings.activity.field.maxChoices",
    defaultMessage: "Maksimal dipilih",
  },
  options: { id: "settings.activity.field.options", defaultMessage: "Pilihan" },
  kind: { id: "settings.activity.field.kind", defaultMessage: "Jenis" },
  percent: { id: "settings.activity.field.percent", defaultMessage: "Persen" },
  amount: { id: "settings.activity.field.amount", defaultMessage: "Nominal" },
  scope: {
    id: "settings.activity.field.scope",
    defaultMessage: "Berlaku untuk",
  },
  requiresBeneficiary: {
    id: "settings.activity.field.requiresBeneficiary",
    defaultMessage: "Diskon karyawan",
  },
  quantity: {
    id: "settings.activity.field.quantity",
    defaultMessage: "Jumlah",
  },
  quantityDelta: {
    id: "settings.activity.field.quantityDelta",
    defaultMessage: "Perubahan stok",
  },
  lowStockThreshold: {
    id: "settings.activity.field.lowStockThreshold",
    defaultMessage: "Batas menipis",
  },
  lines: { id: "settings.activity.field.lines", defaultMessage: "Rincian" },
  versionNumber: {
    id: "settings.activity.field.versionNumber",
    defaultMessage: "Versi",
  },
  validFrom: {
    id: "settings.activity.field.validFrom",
    defaultMessage: "Berlaku sejak",
  },
  reason: { id: "settings.activity.field.reason", defaultMessage: "Alasan" },
  reference: {
    id: "settings.activity.field.reference",
    defaultMessage: "No. faktur atau nota",
  },
  receiptNumber: {
    id: "settings.activity.field.receiptNumber",
    defaultMessage: "No. struk",
  },
  orderNumber: {
    id: "settings.activity.field.orderNumber",
    defaultMessage: "No. pesanan",
  },
  itemsAmount: {
    id: "settings.activity.field.itemsAmount",
    defaultMessage: "Subtotal",
  },
  discountAmount: {
    id: "settings.activity.field.discountAmount",
    defaultMessage: "Diskon",
  },
  taxAmount: {
    id: "settings.activity.field.taxAmount",
    defaultMessage: "PBJT",
  },
  totalAmount: {
    id: "settings.activity.field.totalAmount",
    defaultMessage: "Total",
  },
  businessDate: {
    id: "settings.activity.field.businessDate",
    defaultMessage: "Tanggal bisnis",
  },
  tenders: {
    id: "settings.activity.field.tenders",
    defaultMessage: "Pembayaran",
  },
  changeAmount: {
    id: "settings.activity.field.changeAmount",
    defaultMessage: "Kembalian",
  },
  orderNote: {
    id: "settings.activity.field.orderNote",
    defaultMessage: "Catatan pesanan",
  },
  soldAt: {
    id: "settings.activity.field.soldAt",
    defaultMessage: "Waktu penjualan",
  },
  referenceNumber: {
    id: "settings.activity.field.referenceNumber",
    defaultMessage: "No. referensi",
  },
  openingFloat: {
    id: "settings.activity.field.openingFloat",
    defaultMessage: "Modal awal",
  },
  countedCash: {
    id: "settings.activity.field.countedCash",
    defaultMessage: "Kas dihitung",
  },
  openedAt: {
    id: "settings.activity.field.openedAt",
    defaultMessage: "Waktu buka",
  },
  closedAt: {
    id: "settings.activity.field.closedAt",
    defaultMessage: "Waktu tutup",
  },
  countedAt: {
    id: "settings.activity.field.countedAt",
    defaultMessage: "Waktu hitung",
  },
  note: { id: "settings.activity.field.note", defaultMessage: "Catatan" },
  deviceLetter: {
    id: "settings.activity.field.deviceLetter",
    defaultMessage: "Huruf nota",
  },
  state: {
    id: "settings.activity.field.state",
    defaultMessage: "Status tablet",
  },
  connection: {
    id: "settings.activity.field.connection",
    defaultMessage: "Sambungan",
  },
  address: { id: "settings.activity.field.address", defaultMessage: "Alamat" },
  isDefault: {
    id: "settings.activity.field.isDefault",
    defaultMessage: "Printer utama",
  },
  paperWidth: {
    id: "settings.activity.field.paperWidth",
    defaultMessage: "Lebar kertas",
  },
  phone: {
    id: "settings.activity.field.phone",
    defaultMessage: "Nomor telepon",
  },
  timeZone: {
    id: "settings.activity.field.timeZone",
    defaultMessage: "Zona waktu",
  },
  businessDayCutoff: {
    id: "settings.activity.field.businessDayCutoff",
    defaultMessage: "Pergantian hari",
  },
  businessDayEffectiveFrom: {
    id: "settings.activity.field.businessDayEffectiveFrom",
    defaultMessage: "Berlaku mulai",
  },
  legalEntityId: {
    id: "settings.activity.field.legalEntityId",
    defaultMessage: "Badan usaha",
  },
  tenderId: {
    id: "settings.activity.field.tenderId",
    defaultMessage: "Dibayar lewat",
  },
  tenderIds: {
    id: "settings.activity.field.tenderIds",
    defaultMessage: "Metode bayar",
  },
  pbjtRate: {
    id: "settings.activity.field.pbjtRate",
    defaultMessage: "Tarif PBJT",
  },
  isTaxInclusive: {
    id: "settings.activity.field.isTaxInclusive",
    defaultMessage: "Cara hitung",
  },
  headerText: {
    id: "settings.activity.field.headerText",
    defaultMessage: "Teks atas struk",
  },
  footerText: {
    id: "settings.activity.field.footerText",
    defaultMessage: "Teks bawah struk",
  },
  orderTicketEnabled: {
    id: "settings.activity.field.orderTicketEnabled",
    defaultMessage: "Cetak tiket pesanan setelah struk",
  },
  billingInterval: {
    id: "settings.activity.field.billingInterval",
    defaultMessage: "Cara bayar",
  },
  staffId: { id: "settings.activity.field.staffId", defaultMessage: "Staf" },
  itemId: { id: "settings.activity.field.itemId", defaultMessage: "Item" },
  outletId: {
    id: "settings.activity.field.outletId",
    defaultMessage: "Di outlet",
  },
  deviceId: {
    id: "settings.activity.field.deviceId",
    defaultMessage: "Tablet",
  },
  email: { id: "settings.activity.field.email", defaultMessage: "Email" },
  status: {
    id: "settings.activity.field.status",
    defaultMessage: "Keadaan",
  },
  expiresAt: {
    id: "settings.activity.field.expiresAt",
    defaultMessage: "Berlaku sampai",
  },
  isPinSet: { id: "settings.activity.field.isPinSet", defaultMessage: "PIN" },
  lockState: {
    id: "settings.activity.field.lockState",
    defaultMessage: "Kunci PIN",
  },
  event: { id: "settings.activity.field.event", defaultMessage: "Kejadian" },
  failedAttempts: {
    id: "settings.activity.field.failedAttempts",
    defaultMessage: "Salah PIN",
  },
});

/** For a sentence that says what changed: "mengubah harga Es Kopi Susu". */
const words = defineMessages({
  price: { id: "settings.activity.word.price", defaultMessage: "harga" },
  name: { id: "settings.activity.word.name", defaultMessage: "nama" },
  roleId: { id: "settings.activity.word.roleId", defaultMessage: "peran" },
  hasAllOutlets: {
    id: "settings.activity.word.hasAllOutlets",
    defaultMessage: "outlet",
  },
  outletIds: {
    id: "settings.activity.word.outletIds",
    defaultMessage: "outlet",
  },
  permissions: {
    id: "settings.activity.word.permissions",
    defaultMessage: "izin",
  },
  categoryId: {
    id: "settings.activity.word.categoryId",
    defaultMessage: "kategori",
  },
  unit: { id: "settings.activity.word.unit", defaultMessage: "satuan" },
  barcode: { id: "settings.activity.word.barcode", defaultMessage: "barcode" },
  isActive: { id: "settings.activity.word.isActive", defaultMessage: "status" },
  modifierGroupIds: {
    id: "settings.activity.word.modifierGroupIds",
    defaultMessage: "grup pilihan",
  },
  options: { id: "settings.activity.word.options", defaultMessage: "pilihan" },
  address: { id: "settings.activity.word.address", defaultMessage: "alamat" },
  phone: {
    id: "settings.activity.word.phone",
    defaultMessage: "nomor telepon",
  },
  timeZone: {
    id: "settings.activity.word.timeZone",
    defaultMessage: "zona waktu",
  },
  legalEntityId: {
    id: "settings.activity.word.legalEntityId",
    defaultMessage: "badan usaha",
  },
});

const scopes = defineMessages({
  true: { id: "settings.activity.scope.true", defaultMessage: "Semua outlet" },
  false: {
    id: "settings.activity.scope.false",
    defaultMessage: "Outlet tertentu",
  },
});

const activeStates = defineMessages({
  true: { id: "settings.activity.active.true", defaultMessage: "Aktif" },
  false: { id: "settings.activity.active.false", defaultMessage: "Nonaktif" },
});

const kinds = defineMessages({
  percent: { id: "settings.activity.kind.percent", defaultMessage: "Persen" },
  amount: {
    id: "settings.activity.kind.amount",
    defaultMessage: "Potongan harga",
  },
  cash: { id: "settings.activity.kind.cash", defaultMessage: "Tunai" },
  edc_card: {
    id: "settings.activity.kind.edc_card",
    defaultMessage: "Kartu di mesin EDC",
  },
  edc_qris: {
    id: "settings.activity.kind.edc_qris",
    defaultMessage: "QRIS di mesin EDC",
  },
  static_qris: {
    id: "settings.activity.kind.static_qris",
    defaultMessage: "QRIS statis",
  },
  bank_transfer: {
    id: "settings.activity.kind.bank_transfer",
    defaultMessage: "Transfer bank",
  },
  pay_in: { id: "settings.activity.kind.pay_in", defaultMessage: "Kas masuk" },
  pay_out: {
    id: "settings.activity.kind.pay_out",
    defaultMessage: "Kas keluar",
  },
  cash_refund: {
    id: "settings.activity.kind.cash_refund",
    defaultMessage: "Refund tunai",
  },
  rent: { id: "settings.activity.kind.rent", defaultMessage: "Sewa" },
  wages: { id: "settings.activity.kind.wages", defaultMessage: "Gaji" },
  utilities: {
    id: "settings.activity.kind.utilities",
    defaultMessage: "Listrik, air, internet",
  },
  other: { id: "settings.activity.kind.other", defaultMessage: "Lainnya" },
});

const discountScopes = defineMessages({
  line: {
    id: "settings.activity.discountScope.line",
    defaultMessage: "Per produk",
  },
  order: {
    id: "settings.activity.discountScope.order",
    defaultMessage: "Per pesanan",
  },
});

const reasons = defineMessages({
  expired: {
    id: "settings.activity.reason.expired",
    defaultMessage: "Kedaluwarsa",
  },
  spoiled: { id: "settings.activity.reason.spoiled", defaultMessage: "Basi" },
  damaged: { id: "settings.activity.reason.damaged", defaultMessage: "Rusak" },
  mistake: {
    id: "settings.activity.reason.mistake",
    defaultMessage: "Salah buat",
  },
  staff_meal: {
    id: "settings.activity.reason.staff_meal",
    defaultMessage: "Makan staf",
  },
  opening_balance: {
    id: "settings.activity.reason.opening_balance",
    defaultMessage: "Stok awal",
  },
  correction: {
    id: "settings.activity.reason.correction",
    defaultMessage: "Salah hitung",
  },
  refund: { id: "settings.activity.reason.refund", defaultMessage: "Refund" },
  customer_returned: {
    id: "settings.activity.reason.customer_returned",
    defaultMessage: "Pelanggan mengembalikan",
  },
  wrong_item: {
    id: "settings.activity.reason.wrong_item",
    defaultMessage: "Item salah",
  },
  quality_issue: {
    id: "settings.activity.reason.quality_issue",
    defaultMessage: "Kualitas buruk",
  },
  cashier_error: {
    id: "settings.activity.reason.cashier_error",
    defaultMessage: "Salah input kasir",
  },
  other: { id: "settings.activity.reason.other", defaultMessage: "Lainnya" },
});

const deviceStates = defineMessages({
  active: {
    id: "settings.activity.deviceState.active",
    defaultMessage: "Aktif",
  },
  locked: {
    id: "settings.activity.deviceState.locked",
    defaultMessage: "Terkunci",
  },
  revoked: {
    id: "settings.activity.deviceState.revoked",
    defaultMessage: "Dicabut",
  },
});

const connections = defineMessages({
  bluetooth: {
    id: "settings.activity.connection.bluetooth",
    defaultMessage: "Bluetooth",
  },
  usb: { id: "settings.activity.connection.usb", defaultMessage: "USB" },
  network: {
    id: "settings.activity.connection.network",
    defaultMessage: "Jaringan",
  },
});

const papers = defineMessages({
  mm58: { id: "settings.activity.paper.mm58", defaultMessage: "58 mm" },
  mm80: { id: "settings.activity.paper.mm80", defaultMessage: "80 mm" },
});

const taxModes = defineMessages({
  true: {
    id: "settings.activity.taxMode.true",
    defaultMessage: "Sudah termasuk di harga",
  },
  false: {
    id: "settings.activity.taxMode.false",
    defaultMessage: "Ditambahkan di struk",
  },
});

const intervals = defineMessages({
  monthly: {
    id: "settings.activity.interval.monthly",
    defaultMessage: "Bulanan",
  },
  yearly: {
    id: "settings.activity.interval.yearly",
    defaultMessage: "Tahunan",
  },
});

const statuses = defineMessages({
  pending: {
    id: "settings.activity.status.pending",
    defaultMessage: "Menunggu diterima",
  },
  accepted: {
    id: "settings.activity.status.accepted",
    defaultMessage: "Diterima",
  },
  cancelled: {
    id: "settings.activity.status.cancelled",
    defaultMessage: "Dibatalkan",
  },
  expired: {
    id: "settings.activity.status.expired",
    defaultMessage: "Kedaluwarsa",
  },
  paid: { id: "settings.activity.status.paid", defaultMessage: "Lunas" },
  partially_refunded: {
    id: "settings.activity.status.partially_refunded",
    defaultMessage: "Refund sebagian",
  },
  refunded: {
    id: "settings.activity.status.refunded",
    defaultMessage: "Direfund",
  },
  open: { id: "settings.activity.status.open", defaultMessage: "Dibuka" },
  closed: { id: "settings.activity.status.closed", defaultMessage: "Ditutup" },
});

const pinStates = defineMessages({
  true: {
    id: "settings.activity.pinState.true",
    defaultMessage: "Sudah diatur",
  },
  false: {
    id: "settings.activity.pinState.false",
    defaultMessage: "Belum diatur",
  },
});

const lockStates = defineMessages({
  none: {
    id: "settings.activity.lockState.none",
    defaultMessage: "Tidak terkunci",
  },
  hard: { id: "settings.activity.lockState.hard", defaultMessage: "Terkunci" },
});

const lockEvents = defineMessages({
  hard_lock: {
    id: "settings.activity.lockEvent.hard_lock",
    defaultMessage: "Terkunci sampai PIN diganti",
  },
  timed_lock: {
    id: "settings.activity.lockEvent.timed_lock",
    defaultMessage: "Terkunci 15 menit",
  },
});

const permissionNames: Format = (value, { intl }) =>
  Array.isArray(value)
    ? value.map((permission) => permissionName(intl, String(permission)))
    : undefined;

function permissionName(intl: IntlShape, permission: string): string {
  const texts = readOwn<{ name: MessageDescriptor }>(
    permissionTexts,
    permission,
  );
  return texts
    ? intl.formatMessage(texts.name)
    : intl.formatMessage(otherMessages.permission, { name: permission });
}

/** How a value is written that is more than a text, a number, or yes or no. */
const formats: Record<string, Format> = {
  price: money,
  roleId: recordOf("role"),
  hasAllOutlets: choice(scopes),
  outletIds: recordsOf("outlet"),
  permissions: permissionNames,
  sourceRoleId: recordOf("role"),
  categoryId: recordOf("category"),
  isActive: choice(activeStates),
  modifierGroupIds: recordsOf("optionGroup"),
  unavailableOutletIds: recordsOf("outlet"),
  options: lines,
  kind: choice(kinds),
  percent,
  amount: money,
  scope: choice(discountScopes),
  quantity,
  quantityDelta: change,
  lowStockThreshold: quantity,
  lines,
  validFrom: moment,
  reason: choice(reasons),
  itemsAmount: money,
  discountAmount: money,
  taxAmount: money,
  totalAmount: money,
  businessDate: day,
  tenders: lines,
  changeAmount: money,
  soldAt: moment,
  openingFloat: money,
  countedCash: money,
  openedAt: moment,
  closedAt: moment,
  countedAt: moment,
  state: choice(deviceStates),
  connection: choice(connections),
  paperWidth: choice(papers),
  timeZone: zoneName,
  businessDayEffectiveFrom: moment,
  legalEntityId: recordOf("legalEntity"),
  tenderId: recordOf("tender"),
  tenderIds: recordsOf("tender"),
  pbjtRate: percent,
  isTaxInclusive: choice(taxModes),
  billingInterval: choice(intervals),
  staffId: recordOf("staff"),
  itemId: recordOf("item"),
  outletId: recordOf("outlet"),
  deviceId: recordOf("device"),
  status: choice(statuses),
  expiresAt: moment,
  isPinSet: choice(pinStates),
  lockState: choice(lockStates),
  // An event of a newer API is a code, which nobody should have to read.
  event: (value, context) =>
    choice(lockEvents)(value, context) ?? hidden(context.intl),
};

/** What it means when there is no value. */
const emptyTexts: Record<string, MessageDescriptor> = defineMessages({
  paperWidth: {
    id: "settings.activity.empty.paperWidth",
    defaultMessage: "Ikut outlet",
  },
  pbjtRate: {
    id: "settings.activity.empty.pbjtRate",
    defaultMessage: "Ikut tarif usaha",
  },
});

// What nobody has to read: the times that the entry has itself, ids that lead to
// nothing with a name, and who did it, which the entry says already.
const silentFields = [
  "id",
  "version",
  "createdAt",
  "updatedAt",
  "receivedAt",
  "enrolledAt",
  "revokedAt",
  "photo",
  "saleId",
  "shiftId",
  "movementId",
  "currentRecipeVersionId",
  "createdByStaffId",
  "openedByStaffId",
  "closedByStaffId",
];

/** A name that the web app does not know can still give a secret away. */
const secretName = /pin|password|secret|token|code|hash|key|proof|cost/i;

export function fieldLabel(intl: IntlShape, field: string): string {
  const label = readOwn<MessageDescriptor>(labels, field);
  return label
    ? intl.formatMessage(label)
    : intl.formatMessage(otherMessages.field, { name: field });
}

export function isKnownField(field: string): boolean {
  return Object.hasOwn(labels, field);
}

/** Undefined for a field that a sentence cannot name. */
export function fieldWord(intl: IntlShape, field: string): string | undefined {
  const word = readOwn<MessageDescriptor>(words, field);
  return word && intl.formatMessage(word);
}

/** A text for each part of the value. Never an id, and never a secret. */
export function describeValue(
  field: string,
  value: unknown,
  context: ValueContext,
): Watched<string[]> {
  return watched(context, (watching) => textsOf(field, value, watching));
}

function textsOf(
  field: string,
  value: unknown,
  context: ValueContext,
): string[] {
  const { intl } = context;
  if (isEmpty(value)) {
    const meaning = readOwn(emptyTexts, field);
    return [meaning ? intl.formatMessage(meaning) : empty(intl)];
  }
  if (!isKnownField(field) && secretName.test(field)) return [hidden(intl)];
  const text =
    readOwn(formats, field)?.(value, context) ??
    plain(value, context) ??
    hidden(intl);
  return [text].flat();
}

export type Change = {
  field: string;
  /** Of the field, or the name of a permission. */
  label: string;
  before: Watched<string[]>;
  after: Watched<string[]>;
};

/** What the write changed, field by field. A role has a line per permission. */
export function changesOf(
  { before, after }: AuditEvent,
  context: ValueContext,
): Change[] {
  if (!before || !after) return [];
  return fieldsOf(before, after)
    .filter((field) => !isSame(before[field], after[field]))
    .flatMap((field) =>
      field === "permissions"
        ? permissionChanges(before[field], after[field], context)
        : {
            field,
            label: fieldLabel(context.intl, field),
            before: describeValue(field, before[field], context),
            after: describeValue(field, after[field], context),
          },
    );
}

function permissionChanges(
  before: unknown,
  after: unknown,
  context: ValueContext,
): Change[] {
  const [held, holds] = [before, after].map((value) =>
    Array.isArray(value) ? value.map(String) : [],
  );
  const say = (isHeld: boolean) => describeValue("permission", isHeld, context);
  return [...new Set([...held, ...holds])]
    .map((permission) => ({
      field: "permissions",
      label: permissionName(context.intl, permission),
      before: say(held.includes(permission)),
      after: say(holds.includes(permission)),
    }))
    .filter(({ before, after }) => !isSame(before, after));
}

type Fact = { field: string; label: string } & Watched<string[]>;

/** What the entry holds besides its changes. */
export function factsOf(
  { before, after }: AuditEvent,
  context: ValueContext,
): Fact[] {
  const values = { ...before, ...after };
  return (
    fieldsOf(values)
      .filter(
        (field) => !before || !after || isSame(before[field], after[field]),
      )
      // An empty recipe says that there is none any more.
      .filter((field) => !isEmpty(values[field]) || field === "lines")
      .map((field) => ({
        field,
        label: fieldLabel(context.intl, field),
        ...describeValue(field, values[field], context),
      }))
  );
}

/** Those with a label in the order of the labels, and then the others. */
function fieldsOf(...sides: Record<string, unknown>[]): string[] {
  const fields = [...new Set(sides.flatMap(Object.keys))];
  const known = Object.keys(labels);
  return [
    ...known.filter((field) => fields.includes(field)),
    ...fields.filter(
      (field) => !known.includes(field) && !silentFields.includes(field),
    ),
  ];
}

function isSame(one: unknown, other: unknown): boolean {
  if (isEmpty(one) && isEmpty(other)) return true;
  return JSON.stringify(one) === JSON.stringify(other);
}
