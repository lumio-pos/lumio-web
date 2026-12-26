import { createIntl } from "react-intl";
import { expect, test } from "vitest";
import type { AuditEvent } from "../../../lib/api/generated/model/index.valibot.ts";
import { auditEvent, auditEvents, pinLock } from "../../../testing/activity.ts";
import { barTill, tills } from "../../../testing/devices.ts";
import { kemang, sudirman } from "../../../testing/outlets.ts";
import { andi, budi, dewi, everybody } from "../../../testing/people.ts";
import { milkCoffee } from "../../../testing/products.ts";
import { cashierRole, managerRole, roles } from "../../../testing/roles.ts";
import { beans, milk } from "../../../testing/stock.ts";
import { actionNames } from "./entry-actions.ts";
import type { KnownRecord, LookUp, NamedRecord } from "./entry-records.ts";
import {
  actionTitle,
  describeActor,
  describeEntry,
  describeWay,
} from "./entry-texts.ts";

const intl = createIntl({ locale: "id", defaultLocale: "id" });
const zone = { timeZone: "Asia/Jakarta", hasZoneLabel: false };

const business: (NamedRecord & { id: string })[] = [
  ...everybody,
  ...tills,
  ...roles,
  kemang,
  sudirman,
  milkCoffee,
  milk,
  beans,
];
/** What is not in the business is deleted. */
const inBusiness: LookUp = (_, id) => {
  const record = business.find((each) => each.id === id);
  return record ? { ...record, state: "found" } : { state: "deleted" };
};
const always =
  (record: KnownRecord): LookUp =>
  () =>
    record;

function tell(entry: AuditEvent, lookUp = inBusiness) {
  const { sentence, detail } = describeEntry(entry, { intl, lookUp, zone });
  return [sentence, detail].map((text) => text?.replaceAll("\u00a0", " "));
}

test("the entries of the design read as they are drawn", () => {
  expect(auditEvents.map((entry) => tell(entry))).toEqual([
    ["Rina Wijaya mencatat Susu UHT full cream terbuang", "500 ml"],
    ["Sari Dewi mencatat penjualan SDR-A-001204", "Rp 52.000"],
    [
      "Rina Wijaya mengubah harga Es Kopi Susu Gula Aren",
      "Rp 22.000 menjadi Rp 23.000",
    ],
    ["PIN Andi Pratama terkunci di tablet Kasir bar", "10 kali salah PIN"],
    [
      "Rina Wijaya mengatur PIN baru untuk Yoga Saputra",
      "Angka PIN tidak dicatat",
    ],
    ["Tablet Kasir utama terhubung ke Kopi Senja · Kemang", "Huruf nota A"],
    ["Rina Wijaya mencatat barang masuk Susu UHT full cream", "12.000 ml"],
    ["Rina Wijaya mengoreksi stok Biji kopi house blend", "−250 g"],
    [
      "Rina Wijaya mengubah izin peran yang sudah dihapus",
      "Nama peran tidak ditemukan lagi",
    ],
  ]);
});

test("the entries about staff read as they are drawn", () => {
  const change = (id: string, field: string, before: unknown, after: unknown) =>
    auditEvent("staff.update", {
      entityId: id,
      before: { [field]: before },
      after: { [field]: after },
    });

  expect(
    tell(change(andi.id, "outletIds", [sudirman.id], [sudirman.id, kemang.id])),
  ).toEqual([
    "Rina Wijaya mengubah outlet Andi Pratama",
    "Kopi Senja · Sudirman menjadi Kopi Senja · Sudirman dan Kopi Senja · Kemang",
  ]);
  expect(
    tell(change(budi.id, "roleId", cashierRole.id, managerRole.id)),
  ).toEqual([
    "Rina Wijaya mengubah peran Budi Santoso",
    "Kasir menjadi Manajer",
  ]);
  const { id, name, roleId, outletIds, hasAllOutlets } = dewi;
  const added = auditEvent("staff.create", {
    entityId: id,
    after: { name, roleId, outletIds, hasAllOutlets },
  });
  expect(tell(added)).toEqual([
    "Rina Wijaya menambah staf Dewi Lestari",
    "Kasir di Kopi Senja · Kemang",
  ]);
});

const oddStates: KnownRecord[] = [
  { state: "deleted" },
  { state: "elsewhere" },
  { state: "unknown" },
];

test.each(actionNames)(
  "%s is a whole sentence with and without names",
  (action) => {
    const entry = auditEvent(action, {
      actorDeviceId: barTill.id,
      entityId: andi.id,
      after: {
        staffId: andi.id,
        outletId: kemang.id,
        itemId: milk.id,
        lines: [{ itemId: milk.id, quantity: "2" }],
      },
    });

    const texts = [inBusiness, ...oddStates.map(always)].flatMap((lookUp) => [
      ...tell(entry, lookUp),
      describeWay(entry, { intl, lookUp, zone }),
    ]);

    expect(texts[0]).toMatch(/^Rina Wijaya [a-z]/);
    for (const text of [...texts, actionTitle(intl, action)]) {
      expect(text ?? "").not.toMatch(/[\da-f]{8}-|undefined|[{}]| {2}| $/);
    }
  },
);

test("an action that the web app does not know shows what it changed", () => {
  expect(tell(auditEvent("loyalty_rule.create"))).toEqual([
    "Rina Wijaya mengubah data",
    undefined,
  ]);
  expect(
    tell(
      auditEvent("loyalty_rule.update", {
        before: { pointsPerVisit: 1, name: "Lama" },
        after: { pointsPerVisit: 2, name: "Baru" },
      }),
    ),
  ).toEqual([
    "Rina Wijaya mengubah data",
    "Nama: Lama menjadi Baru, dan 1 perubahan lainnya",
  ]);
  // Every object has a member of such a name.
  expect(tell(auditEvent("constructor"))[0]).toBe("Rina Wijaya mengubah data");
});

test("a sentence without a name says what kind of record it is", () => {
  const entry = auditEvent("item.update", {
    entityId: milkCoffee.id,
    before: { price: 22_000 },
    after: { price: 23_000 },
  });
  const said = oddStates.map((state) => tell(entry, always(state)));

  expect(said).toEqual([
    [
      "Staf yang sudah dihapus mengubah harga produk yang sudah dihapus",
      "Nama produk tidak ditemukan lagi",
    ],
    [
      "Staf dari outlet lain mengubah harga produk dari outlet lain",
      "Rp 22.000 menjadi Rp 23.000",
    ],
    ["Seorang staf mengubah harga produk", "Rp 22.000 menjadi Rp 23.000"],
  ]);
});

test("a sentence calls an ingredient by its own word", () => {
  const added = auditEvent("item.create", {
    entityId: beans.id,
    after: { name: beans.name, isIngredient: true },
  });
  const photo = auditEvent("item_photo.upload", { entityId: beans.id });

  expect(tell(added)[0]).toBe(
    "Rina Wijaya menambah bahan baku Biji kopi house blend",
  );
  // Here only the item says what it is.
  expect(tell(photo)[0]).toBe(
    "Rina Wijaya mengunggah foto bahan baku Biji kopi house blend",
  );
});

test("an entry keeps the name that its record had then", () => {
  const renamed = auditEvent("item.update", {
    entityId: milkCoffee.id,
    before: { name: "Kopi Susu" },
    after: { name: "Kopi Susu Aren" },
  });

  expect(tell(renamed)).toEqual([
    "Rina Wijaya mengubah nama Kopi Susu Aren",
    "Kopi Susu menjadi Kopi Susu Aren",
  ]);
  expect(
    tell(
      auditEvent("discount.create", {
        after: { name: "Promo sore", percent: "12.5", amount: null },
      }),
      always({ state: "deleted" }),
    ),
  ).toEqual(["Staf yang sudah dihapus membuat diskon Promo sore", "12,5%"]);
});

test("the front of receipt numbers is named, and without one the tablet makes it", () => {
  const change = (before: string | null, after: string | null) =>
    auditEvent("outlet.update", {
      entityId: kemang.id,
      before: { receiptPrefix: before },
      after: { receiptPrefix: after },
    });

  expect(tell(change(null, "FUTURA"))).toEqual([
    "Rina Wijaya mengubah awalan nomor nota Kopi Senja · Kemang",
    "Dibuat tablet menjadi FUTURA",
  ]);
  expect(tell(change("FUTURA", null))[1]).toBe("FUTURA menjadi Dibuat tablet");
});

test("several changes show the first one and how many there are besides", () => {
  expect(
    tell(
      auditEvent("item.update", {
        entityId: milkCoffee.id,
        before: { price: 22_000, isActive: true, unit: "gelas" },
        after: { price: 23_000, isActive: false, unit: "cup" },
      }),
    )[1],
  ).toBe("Rp 22.000 menjadi Rp 23.000, dan 2 perubahan lainnya");
  expect(
    tell(
      auditEvent("role.update", {
        entityId: cashierRole.id,
        before: { permissions: ["sales.sell"] },
        after: { permissions: ["sales.sell", "shifts.view", "audit.view"] },
      }),
    ),
  ).toEqual([
    "Rina Wijaya mengubah izin Kasir",
    "Melihat shift: Tidak menjadi Ya, dan 1 perubahan lainnya",
  ]);
});

test("a delivery of several items names the first one", () => {
  const delivery = auditEvent("stock_receipt.create", {
    after: {
      lines: [
        { itemId: milk.id, quantity: "12000" },
        { itemId: beans.id, quantity: "2000" },
        { itemId: beans.id, quantity: "500" },
      ],
    },
  });

  expect(tell(delivery)).toEqual([
    "Rina Wijaya mencatat barang masuk Susu UHT full cream dan 1 item lain",
    undefined,
  ]);
  expect(tell(delivery, always({ state: "unknown" }))[0]).toBe(
    "Seorang staf mencatat barang masuk 2 item",
  );
});

test("a lock of 15 minutes is not one that waits for a new PIN", () => {
  expect(tell({ ...pinLock, after: { event: "timed_lock" } })).toEqual([
    "PIN Andi Pratama terkunci di tablet Kasir bar",
    "5 kali salah PIN",
  ]);
});

test("a lock that changed nothing does not say that the PIN was locked", () => {
  const entry = { ...pinLock, after: { event: "hard_lock", applied: false } };

  expect(tell(entry)).toEqual([
    "PIN Andi Pratama salah 10 kali di tablet Kasir bar",
    "Tidak ada yang berubah",
  ]);
});

test("the account, the business and the costs say what happened", () => {
  const rent = { kind: "rent", amount: 2_000_000, note: null };

  expect(tell(auditEvent("account.password_change"))).toEqual([
    "Rina Wijaya mengganti kata sandi",
    undefined,
  ]);
  expect(tell(auditEvent("account.password_reset"))).toEqual([
    "Rina Wijaya membuat kata sandi baru lewat email",
    undefined,
  ]);
  expect(
    tell(auditEvent("tenant.create", { after: { name: "Kopi Senja" } })),
  ).toEqual(["Rina Wijaya mendaftarkan usaha", "Kopi Senja"]);
  expect(tell(auditEvent("expense.create", { after: rent }))).toEqual([
    "Rina Wijaya mencatat pengeluaran",
    "Sewa · Rp 2.000.000",
  ]);
  expect(
    tell(
      auditEvent("expense.delete", {
        before: { kind: "utilities", amount: 350_000 },
      }),
    ),
  ).toEqual([
    "Rina Wijaya menghapus pengeluaran",
    "Listrik, air, internet · Rp 350.000",
  ]);
});

test.each([
  ["expense.create", "after", "mencatat pengeluaran"],
  ["expense.delete", "before", "menghapus pengeluaran"],
])(
  "a hidden cost of %s has no amount in its line",
  (action, side, activity) => {
    const tellCost = (outletId: string | null, lookUp = inBusiness) =>
      tell(
        auditEvent(action, {
          [side]: { outletId, businessDate: "2026-12-01", isCostHidden: true },
        }),
        lookUp,
      );
    const sentence = `Rina Wijaya ${activity}`;
    const elsewhere: LookUp = (kind, id) =>
      kind === "outlet" ? { state: "elsewhere" } : inBusiness(kind, id);

    expect(tellCost(kemang.id)).toEqual([
      sentence,
      "Kopi Senja · Kemang · 1 Des 2026 · Rincian disembunyikan",
    ]);
    expect(tellCost(kemang.id, elsewhere)).toEqual([
      sentence,
      "Outlet lain · 1 Des 2026 · Rincian disembunyikan",
    ]);
    expect(tellCost(null)).toEqual([
      sentence,
      "1 Des 2026 · Rincian disembunyikan",
    ]);
  },
);

test.each([undefined, false, null, "true", 1])(
  "a cost whose isCostHidden is %j shows its amount in the line",
  (isCostHidden) => {
    const cost = {
      outletId: null,
      businessDate: "2026-12-01",
      kind: "rent",
      amount: 2_000_000,
      isCostHidden,
    };

    expect(tell(auditEvent("expense.create", { after: cost }))[1]).toBe(
      "Sewa · Rp 2.000.000",
    );
    expect(tell(auditEvent("expense.delete", { before: cost }))[1]).toBe(
      "Sewa · Rp 2.000.000",
    );
  },
);

test("a lock of an event that the web app does not know still says what it is", () => {
  const entry = { ...pinLock, after: { event: "soft_lock", applied: false } };

  expect(tell(entry)).toEqual([
    "Tablet Kasir bar mencatat PIN Andi Pratama terkunci",
    undefined,
  ]);
  expect(actionTitle(intl, "staff.lock")).toBe("PIN staf terkunci");
});

test("a cancelled invitation names the person that it was for", () => {
  const cancel = auditEvent("invitation.cancel", {
    before: { status: "pending" },
    after: { status: "cancelled" },
  });
  const found: LookUp = (kind, id) =>
    kind === "invitee" ? { ...andi, state: "found" } : inBusiness(kind, id);

  expect(tell(cancel, found)[0]).toBe(
    "Rina Wijaya membatalkan undangan staf Andi Pratama",
  );
  expect(tell(cancel, always({ state: "unknown" }))[0]).toBe(
    "Seorang staf membatalkan undangan staf",
  );
});

test("a person at a tablet is the one who acted, and the tablet the way", () => {
  const context = { intl, lookUp: inBusiness, zone };
  const alone = auditEvent("shift.open", {
    actorStaffId: null,
    actorDeviceId: barTill.id,
  });
  const byPerson = { ...alone, actorStaffId: andi.id };

  expect(describeActor(alone, context)).toMatchObject({
    text: "Tablet Kasir bar",
    isPerson: false,
  });
  expect(describeActor(byPerson, context)).toMatchObject({
    text: "Andi Pratama",
    isPerson: true,
  });
  expect(describeWay(byPerson, context)).toBe("Kasir bar");
  expect(describeWay(auditEvent("shift.open"), context)).toBe("Back office");
});

test("a tablet that the person may not see is the outlet it is in", () => {
  const entry = auditEvent("staff.lock", {
    entityId: andi.id,
    actorStaffId: null,
    actorDeviceId: barTill.id,
  });
  const lookUp = always({ state: "elsewhere" });

  expect(describeWay(entry, { intl, lookUp, zone })).toBe("Outlet lain");
  expect(tell(entry, lookUp)[0]).toMatch(/tablet dari outlet lain/i);
});
