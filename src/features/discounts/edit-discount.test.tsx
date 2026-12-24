import { screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type {
  Discount,
  DiscountUpdate,
} from "../../lib/api/generated/model/index.valibot.ts";
import type { ErrorCode } from "../../lib/api/request.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import {
  discount,
  employeeDiscount,
  happyHour,
  memberDiscount,
  openingDiscount,
} from "../../testing/discounts.ts";
import { hold } from "../../testing/hold.ts";
import { openDiscounts } from "../../testing/open-discounts.ts";

const button = (name: string) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByRole("textbox", { name });
const card = (name: string) => screen.getByRole("radio", { name });
const form = (name: string) => screen.queryByRole("dialog", { name });
const title = () => screen.getByRole("heading", { level: 1 });

/**
 * Opens the form of a discount, and stores a change the way the API does. The
 * first answers can get lost.
 */
async function openForm(first: Discount, { lostAnswers = 0 } = {}) {
  const discounts = [first];
  const page = openDiscounts({ discounts });
  const sent: DiscountUpdate[] = [];
  apiServer.use(
    http.patch<never, DiscountUpdate>(
      `/api/discounts/${first.id}`,
      async ({ request }) => {
        const changes = await request.json();
        sent.push(changes);
        discounts[0] = { ...discounts[0], ...changes } as Discount;
        return sent.length <= lostAnswers
          ? HttpResponse.error()
          : ok(discounts[0]);
      },
    ),
  );
  await openFromRow(page.user, first.name);
  return { ...page, sent };
}

async function openFromRow(
  user: ReturnType<typeof openDiscounts>["user"],
  name: string,
) {
  await user.click(
    await screen.findByRole("button", { name: `Aksi untuk ${name}` }),
  );
  await user.click(screen.getByRole("menuitem", { name: "Ubah diskon" }));
  await waitFor(() => expect(field("Nama diskon")).toHaveFocus());
}

function refuse(status: number, code: ErrorCode, name?: string) {
  apiServer.use(
    http.patch("/api/discounts/:discountId", () =>
      fail(status, code, { field: name }),
    ),
  );
}

test("sends only what differs, and the list shows it", async () => {
  const { user, sent } = await openForm(employeeDiscount);
  expect(form("Diskon karyawan")).toBeInTheDocument();
  expect(field("Nama diskon")).toHaveValue("Diskon karyawan");
  expect(field("Besar diskon (%)")).toHaveValue("30");
  expect(card("Per pesanan")).toBeChecked();
  expect(screen.getByRole("checkbox")).toBeChecked();

  await user.type(field("Nama diskon"), " toko");
  await user.clear(field("Besar diskon (%)"));
  await user.type(field("Besar diskon (%)"), "7,5");
  await user.click(button("Simpan"));

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([{ name: "Diskon karyawan toko", percent: "7.5" }]);
  expect(
    await screen.findByRole("row", { name: /^Diskon karyawan toko.*7,5%/ }),
  ).toBeInTheDocument();
  await waitFor(() => expect(title()).toHaveFocus());
});

test("the list and the form have the new value before the list has answered", async () => {
  const { user } = await openForm(happyHour);
  const list = hold();
  apiServer.use(
    http.get("/api/discounts", () => list.released.then(() => undefined)),
  );
  await user.clear(field("Besar diskon (%)"));
  await user.type(field("Besar diskon (%)"), "30{Enter}");

  expect(
    await screen.findByRole("row", { name: /^Happy hour.*30%/ }),
  ).toBeInTheDocument();
  await openFromRow(user, "Happy hour");
  expect(field("Besar diskon (%)")).toHaveValue("30");
  list.release();
});

test("changes the amount, what it applies to and who has to be chosen", async () => {
  const { user, sent } = await openForm(memberDiscount);
  expect(field("Besar potongan (Rp)")).toHaveValue("5.000");

  await user.clear(field("Besar potongan (Rp)"));
  await user.type(field("Besar potongan (Rp)"), "7500");
  await user.click(card("Per produk"));
  await user.click(screen.getByRole("checkbox", { name: "Diskon karyawan" }));
  await user.click(button("Simpan"));

  await waitFor(() =>
    expect(sent).toEqual([
      { amount: 7500, scope: "line", requiresBeneficiary: true },
    ]),
  );
});

test.each([
  { first: employeeDiscount, kind: "Persen" },
  { first: memberDiscount, kind: "Potongan harga" },
])("the kind $kind can be read and not changed", async ({ first, kind }) => {
  await openForm(first);

  expect(field("Jenis")).toHaveValue(kind);
  expect(field("Jenis")).toHaveAttribute("readonly");
  expect(field("Jenis")).toHaveAccessibleDescription(
    "Jenis tidak bisa diubah. Buat diskon baru kalau perlu jenis lain.",
  );
  expect(screen.queryByRole("radio", { name: kind })).not.toBeInTheDocument();
});

test("with nothing changed it sends nothing and closes", async () => {
  const { user, sent } = await openForm(discount("teman", { percent: "7.5" }));
  const percent = field("Besar diskon (%)");
  expect(percent).toHaveValue("7,5");

  // The same number.
  await user.clear(percent);
  await user.type(percent, "7.50{Enter}");

  await waitFor(() => expect(form("Diskon teman")).not.toBeInTheDocument());
  expect(sent).toEqual([]);
  expect(screen.queryByText("Perubahan disimpan")).not.toBeInTheDocument();
});

test("a change that was stored without an answer can be taken back", async () => {
  const { user, sent } = await openForm(happyHour, { lostAnswers: 1 });
  await user.type(field("Nama diskon"), " 2{Enter}");
  await screen.findByRole("alert");

  await user.type(field("Nama diskon"), "{Backspace}{Backspace}{Enter}");

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([{ name: "Happy hour 2" }, { name: "Happy hour" }]);
  expect(
    await screen.findByRole("rowheader", { name: "Happy hour" }),
  ).toBeInTheDocument();
});

test("a change that was stored without an answer shows in the list", async () => {
  const { user } = await openForm(happyHour, { lostAnswers: 1 });
  await user.type(field("Nama diskon"), " 2{Enter}");
  await screen.findByRole("alert");

  await user.click(button("Batal"));
  await user.click(button("Buang"));

  expect(
    await screen.findByRole("rowheader", { name: "Happy hour 2" }),
  ).toBeInTheDocument();
});

test("the next press takes the last failure away", async () => {
  const { user } = await openForm(happyHour, { lostAnswers: 1 });
  await user.type(field("Nama diskon"), " 2{Enter}");
  await screen.findByRole("alert");

  await user.clear(field("Nama diskon"));
  await user.click(button("Simpan"));

  await waitFor(() =>
    expect(field("Nama diskon")).toHaveAccessibleDescription(
      "Tulis nama diskon.",
    ),
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("a value out of range is refused here too", async () => {
  const { user, sent } = await openForm(happyHour);

  await user.clear(field("Besar diskon (%)"));
  await user.type(field("Besar diskon (%)"), "150{Enter}");

  await waitFor(() =>
    expect(field("Besar diskon (%)")).toHaveAccessibleDescription(
      "Isi angka 1 sampai 100, misalnya 10 atau 7,5.",
    ),
  );
  expect(field("Besar diskon (%)")).toHaveValue("150");
  expect(sent).toEqual([]);
});

test("a taken name is refused on its field", async () => {
  const { user } = await openForm(happyHour);
  refuse(409, "E-140007", "name");

  await user.clear(field("Nama diskon"));
  await user.type(field("Nama diskon"), `${memberDiscount.name}{Enter}`);

  await waitFor(() =>
    expect(field("Nama diskon")).toHaveAccessibleDescription(
      "Nama ini sudah dipakai diskon lain.",
    ),
  );
  expect(field("Nama diskon")).toHaveFocus();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test.each<{ status: number; code: ErrorCode; text: string }>([
  {
    status: 403,
    code: "E-110011",
    text: "Peranmu tidak lagi bisa mengubah diskon. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Simpan lagi.",
  },
  {
    status: 403,
    code: "E-180002",
    text: "Diskon berlaku di semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
  },
  {
    status: 404,
    code: "E-140009",
    text: "Data ini tidak ditemukan lagi.",
  },
])(
  "says why it was refused with $code and keeps what was typed",
  async ({ status, code, text }) => {
    const { user } = await openForm(happyHour);
    refuse(status, code);

    await user.type(field("Nama diskon"), " 2{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      `Diskon belum tersimpan${text}`,
    );
    expect(field("Nama diskon")).toHaveValue("Happy hour 2");
  },
);

test.each([
  { first: happyHour, action: "Nonaktifkan" },
  { first: openingDiscount, action: "Aktifkan lagi" },
])(
  "$action waits until what is typed is saved or dropped",
  async ({ first, action }) => {
    const { user, sent } = await openForm(first);
    await user.type(field("Nama diskon"), " 2");

    await user.click(button(action));

    expect(button(action)).toHaveAccessibleDescription(
      "Simpan atau batalkan dulu perubahanmu.",
    );
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(field("Nama diskon")).toHaveValue(`${first.name} 2`);
    expect(sent).toEqual([]);

    await user.type(field("Nama diskon"), "{Backspace}{Backspace}");
    expect(button(action)).not.toHaveAttribute("aria-disabled");
  },
);

test("unsaved input is lost only after a question, and the row has the focus again", async () => {
  const { user, sent } = await openForm(happyHour);
  await user.type(field("Nama diskon"), " 2{Escape}");

  await user.click(button("Lanjut mengisi"));
  expect(field("Nama diskon")).toHaveValue("Happy hour 2");

  await user.click(button("Batal"));
  await user.click(button("Buang"));
  await waitFor(() => expect(button("Aksi untuk Happy hour")).toHaveFocus());
  expect(sent).toEqual([]);
});
