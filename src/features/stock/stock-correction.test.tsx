import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail } from "../../testing/api-server.ts";
import { textOf } from "../../testing/open-home.tsx";
import { openStock } from "../../testing/open-stock.ts";
import { kemang } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import { beans, outlets } from "../../testing/stock.ts";

const atKemang = `/stock?outletId=${kemang.id}`;
const address = `/api/outlets/${kemang.id}/stock-adjustments`;

/** From the menu of its row. */
async function openCorrection(user: UserEvent, name = beans.name) {
  await user.click(
    await screen.findByRole("button", { name: `Aksi untuk ${name}` }),
  );
  await user.click(
    await screen.findByRole("menuitem", { name: "Koreksi stok" }),
  );
  return screen.findByRole("dialog", { name: "Koreksi stok" });
}

const quantityField = () => screen.getByRole("textbox", { name: "Jumlah (g)" });
const noteField = () => screen.getByRole("textbox", { name: /^Catatan/ });
const save = () => screen.getByRole("button", { name: "Simpan koreksi" });
const reasonField = () => screen.getByRole("button", { name: /Alasan$/ });

async function chooseReason(user: UserEvent, name: string) {
  await user.click(reasonField());
  await user.click(await screen.findByRole("option", { name }));
}

async function fillIn(user: UserEvent, quantity: string) {
  await user.click(screen.getByRole("radio", { name: "Kurangi" }));
  await user.type(quantityField(), quantity);
  await chooseReason(user, "Salah hitung");
}

const onHand = async () => {
  const row = (
    await screen.findByRole("rowheader", { name: new RegExp(beans.name) })
  ).parentElement;
  return row && textOf(row.children[1]);
};

test("takes from the stock what was counted wrong", async () => {
  const { user, written } = openStock(atKemang);
  const drawer = await openCorrection(user);

  expect(within(drawer).getByText(beans.name)).toBeInTheDocument();
  expect(drawer).toHaveTextContent(
    "Stok tercatat 4.250 g di Kopi Senja · Kemang",
  );
  // Nothing is chosen for the person: a wrong sign would double the mistake.
  for (const card of screen.getAllByRole("radio")) {
    expect(card).not.toBeChecked();
  }
  await user.click(screen.getByRole("radio", { name: "Kurangi" }));
  await user.type(quantityField(), "250,5");
  expect(quantityField()).toHaveAccessibleDescription(
    "Stok jadi 3.999,5\u00a0g.",
  );
  await user.click(screen.getByRole("radio", { name: "Tambah" }));
  expect(quantityField()).toHaveAccessibleDescription(
    "Stok jadi 4.500,5\u00a0g.",
  );
  await user.click(screen.getByRole("radio", { name: "Kurangi" }));
  await chooseReason(user, "Salah hitung");
  await user.type(noteField(), "  timbangan kemarin salah ");
  await user.click(save());

  expect(await screen.findByText("Stok dikoreksi")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(written).toEqual([
    {
      path: address,
      body: {
        id: expect.stringMatching(/^[0-9a-f-]{36}$/) as string,
        itemId: beans.id,
        quantityDelta: "-250.5",
        reason: "correction",
        note: "timbangan kemarin salah",
      },
    },
  ]);
  await waitFor(async () => expect(await onHand()).toBe("3.999,5 g"));
});

test("adds the stock that was there before the first delivery", async () => {
  const { user, written } = openStock(atKemang);
  await openCorrection(user);

  await user.click(screen.getByRole("radio", { name: "Tambah" }));
  await user.type(quantityField(), "1.500");
  await chooseReason(user, "Stok awal");
  await user.click(save());

  await screen.findByText("Stok dikoreksi");
  expect(written).toMatchObject([
    {
      body: { quantityDelta: "1500", reason: "opening_balance", note: null },
    },
  ]);
});

test("says at every field what is missing, and goes to the first", async () => {
  const { user, written } = openStock(atKemang);
  await openCorrection(user);

  await user.click(save());

  expect(
    screen.getByRole("radiogroup", { name: "Ubah stok" }),
  ).toHaveAccessibleDescription("Pilih tambah atau kurangi.");
  expect(quantityField()).toHaveAccessibleDescription("Isi jumlahnya.");
  expect(reasonField()).toHaveAccessibleDescription("Pilih alasan.");
  await waitFor(() => expect(screen.getAllByRole("radio")[0]).toHaveFocus());

  // A point is no decimal comma, and never makes 15 of it.
  await user.type(quantityField(), "1.5");
  expect(quantityField()).toHaveAccessibleDescription(
    "Pakai koma untuk desimal, misalnya 1,5.",
  );
  await chooseReason(user, "Lainnya");
  expect(noteField()).toHaveAccessibleName("Catatan");
  expect(noteField()).toHaveAccessibleDescription(
    "Tulis catatan untuk alasan Lainnya.",
  );
  await chooseReason(user, "Salah hitung");
  expect(noteField()).toHaveAccessibleName("Catatan (opsional)");
  expect(noteField()).not.toHaveAccessibleDescription();
  expect(written).toEqual([]);
});

test("a correction whose answer got lost is stored once", async () => {
  const { user, written, loseNextAnswer } = openStock(atKemang);
  const drawer = await openCorrection(user);
  await fillIn(user, "250");

  loseNextAnswer();
  await user.click(save());
  expect(await within(drawer).findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio.",
  );
  expect(quantityField()).toHaveValue("250");
  await user.click(save());

  await screen.findByText("Stok dikoreksi");
  expect(written).toHaveLength(1);
  await waitFor(async () => expect(await onHand()).toBe("4.000 g"));
});

test("does not store a changed correction beside the one before", async () => {
  const { user, written, loseNextAnswer } = openStock(atKemang);
  const drawer = await openCorrection(user);
  await fillIn(user, "250");
  loseNextAnswer();
  await user.click(save());
  await within(drawer).findByRole("alert");

  await user.type(quantityField(), "0");
  await user.click(save());

  await waitFor(() =>
    expect(within(drawer).getByRole("alert")).toHaveTextContent(
      /^Catatan ini sudah tersimpan dengan isian sebelumnya\. Periksa di Riwayat sebelum mencatat lagi\.Lihat riwayat$/,
    ),
  );
  expect(
    within(drawer).getByRole("link", { name: "Lihat riwayat" }),
  ).toHaveAttribute("href", `/stock/history?outletId=${kemang.id}`);
  expect(written).toHaveLength(1);
  // The list behind it shows what is stored.
  await user.click(within(drawer).getByRole("button", { name: "Batal" }));
  await user.click(await screen.findByRole("button", { name: "Buang" }));
  await waitFor(async () => expect(await onHand()).toBe("4.000 g"));
});

test("goes to the outlet it was opened for, whatever the address says", async () => {
  const { user, router, written } = openStock(atKemang);
  await openCorrection(user);
  await fillIn(user, "250");

  await router.navigate({
    to: "/stock",
    search: { outletId: outlets[0].id },
    ignoreBlocker: true,
  });
  expect(screen.getByRole("dialog")).toHaveTextContent("Kopi Senja · Kemang");
  await user.click(save());

  await screen.findByText("Stok dikoreksi");
  expect(written).toMatchObject([{ path: address }]);
});

test("a role that lost its right keeps what it typed", async () => {
  const { user } = openStock(atKemang);
  const drawer = await openCorrection(user);
  await fillIn(user, "250");
  apiServer.use(http.post(address, () => fail(403, "E-110011")));
  await user.click(save());

  expect(await within(drawer).findByRole("alert")).toHaveTextContent(
    "Koreksi belum tersimpanPeranmu tidak lagi bisa mencatat stok. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu.",
  );
  expect(quantityField()).toHaveValue("250");
});

test.each([
  [
    "quantityDelta",
    "E-220003",
    "Jumlah ini tidak bisa dicatat. Periksa lagi angkanya.",
  ],
  ["note", "E-220005", "Tulis catatan untuk alasan Lainnya."],
  ["note", "E-100005", "Tulisan ini tidak bisa dipakai. Tulis ulang."],
] as const)("%s refused with %s is marked", async (field, code, text) => {
  const { user } = openStock(atKemang);
  await openCorrection(user);
  await fillIn(user, "250");
  apiServer.use(http.post(address, () => fail(400, code, { field })));
  await user.click(save());

  const refused = field === "note" ? noteField() : quantityField();
  await waitFor(() => expect(refused).toHaveAccessibleDescription(text));
  expect(refused).toHaveFocus();
});

test("shows no cost to a role without the right to it", async () => {
  const { user } = openStock(atKemang, {
    user: { permissions: without("costs.view") },
  });
  const drawer = await openCorrection(user);
  await fillIn(user, "250");

  expect(drawer).not.toHaveTextContent("Rp");
});
