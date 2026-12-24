import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test, vi } from "vitest";
import type {
  Discount,
  DiscountCreate,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import {
  discount,
  happyHour,
  memberDiscount,
  openingDiscount,
} from "../../testing/discounts.ts";
import { hold } from "../../testing/hold.ts";
import { openDiscounts } from "../../testing/open-discounts.ts";
import { without } from "../../testing/permissions.ts";
import { session } from "../../testing/session.ts";

const DISCOUNTS = "/api/discounts";
const student = "Diskon pelajar";

const button = (name: string) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByRole("textbox", { name });
const card = (name: string) => screen.getByRole("radio", { name });
const form = () => screen.queryByRole("dialog", { name: "Buat diskon" });
const title = () => screen.getByRole("heading", { level: 1 });

async function openForm(options: Parameters<typeof openDiscounts>[0] = {}) {
  const page = openDiscounts({ discounts: [happyHour], ...options });
  await page.user.click(
    await screen.findByRole("button", { name: "Buat diskon" }),
  );
  return page;
}

/** The names in the list, once it has so many. */
async function findNames(count: number) {
  const table = await screen.findByRole("table", { name: "Diskon" });
  await waitFor(() =>
    expect(within(table).getAllByRole("rowheader")).toHaveLength(count),
  );
  return within(table)
    .getAllByRole("rowheader")
    .map(({ textContent }) => textContent);
}

/**
 * Stores what it is sent, as the API does: a repeat changes nothing, and the
 * same id with other values is refused. The first answers can get lost.
 */
function storeIn(discounts: Discount[], { lostAnswers = 0 } = {}) {
  const sent: DiscountCreate[] = [];
  apiServer.use(
    http.post<never, DiscountCreate>(DISCOUNTS, async ({ request }) => {
      const body = await request.json();
      sent.push(body);
      const first = sent.find(({ id }) => id === body.id);
      if (JSON.stringify(first) !== JSON.stringify(body)) {
        return fail(409, "E-100009");
      }
      const { id, name, kind, percent = null, amount = null, scope } = body;
      const made = discount(id, { name, kind, percent, amount, scope });
      if (first === body) discounts.push(made);
      return sent.length <= lostAnswers ? HttpResponse.error() : ok(made);
    }),
  );
  return sent;
}

test("creates a discount in percent, and the list shows it", async () => {
  const discounts = [happyHour];
  const { user } = await openForm({ discounts });
  const sent = storeIn(discounts);
  expect(field("Nama diskon")).toHaveFocus();
  expect(field("Nama diskon")).toHaveAccessibleDescription(
    "Nama ini yang dipilih kasir dan muncul di struk.",
  );
  expect(card("Persen")).toBeChecked();
  expect(card("Per produk")).toBeChecked();

  await user.keyboard(` ${student} `);
  await user.type(field("Besar diskon (%)"), "15");
  await user.click(screen.getByRole("checkbox", { name: "Diskon karyawan" }));
  await user.click(button("Buat diskon"));

  expect(await screen.findByText("Diskon dibuat")).toBeInTheDocument();
  expect(sent).toEqual([
    {
      id: sent[0].id,
      name: student,
      kind: "percent",
      percent: "15",
      scope: "line",
      requiresBeneficiary: true,
    },
  ]);
  expect(form()).not.toBeInTheDocument();
  expect(await findNames(2)).toEqual([happyHour.name, student]);
  await waitFor(() => expect(title()).toHaveFocus());
});

test("creates one in rupiah without the percent that was typed before", async () => {
  const { user } = await openForm();
  const sent = storeIn([]);

  await user.keyboard(student);
  await user.type(field("Besar diskon (%)"), "150");
  await user.click(card("Potongan harga"));
  expect(
    screen.queryByRole("textbox", { name: "Besar diskon (%)" }),
  ).not.toBeInTheDocument();
  await user.type(field("Besar potongan (Rp)"), "7500");
  expect(field("Besar potongan (Rp)")).toHaveValue("7.500");
  await user.click(card("Per pesanan"));

  // What was typed for the other kind is still there.
  await user.click(card("Persen"));
  expect(field("Besar diskon (%)")).toHaveValue("150");
  await user.click(card("Potongan harga"));
  expect(field("Besar potongan (Rp)")).toHaveValue("7.500");
  await user.click(button("Buat diskon"));

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toEqual({
    id: sent[0].id,
    name: student,
    kind: "amount",
    amount: 7500,
    scope: "order",
    requiresBeneficiary: false,
  });
});

test.each([
  { typed: "7,5", percent: "7.5" },
  { typed: "7.5", percent: "7.5" },
  { typed: "12,25", percent: "12.25" },
  { typed: "1", percent: "1" },
  { typed: "100", percent: "100" },
  { typed: "100,0", percent: "100" },
  { typed: "05", percent: "5" },
])("$typed goes out as $percent percent", async ({ typed, percent }) => {
  const { user } = await openForm();
  const sent = storeIn([]);

  await user.keyboard(student);
  await user.type(field("Besar diskon (%)"), `${typed}{Enter}`);

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0].percent).toBe(percent);
});

const wrongPercent = "Isi angka 1 sampai 100, misalnya 10 atau 7,5.";

test.each([
  { typed: "150", error: wrongPercent },
  { typed: "100,01", error: wrongPercent },
  { typed: "0", error: wrongPercent },
  { typed: "0,99", error: wrongPercent },
  { typed: "-10", error: wrongPercent },
  { typed: "7,555", error: wrongPercent },
  { typed: "10%", error: wrongPercent },
  { typed: " ", error: "Tulis besar diskon." },
])(
  "'$typed' percent is refused and stays as it was typed",
  async ({ typed, error }) => {
    const { user } = await openForm();
    const sent = storeIn([]);
    const percent = field("Besar diskon (%)");

    await user.keyboard(student);
    await user.type(percent, typed);
    // The field shows how it reads the text when the focus leaves it.
    await user.click(button("Buat diskon"));

    expect(percent).toHaveAccessibleDescription(error);
    await waitFor(() => expect(percent).toHaveFocus());
    expect(percent).toHaveValue(typed);
    expect(sent).toEqual([]);

    await user.clear(percent);
    await user.type(percent, "10{Enter}");
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].percent).toBe("10");
  },
);

test("an amount has to be written, and at least 1 rupiah", async () => {
  const { user } = await openForm();
  const sent = storeIn([]);
  await user.keyboard(student);
  await user.click(card("Potongan harga"));
  const amount = field("Besar potongan (Rp)");

  await user.click(button("Buat diskon"));
  expect(amount).toHaveAccessibleDescription("Tulis besar potongan.");
  await waitFor(() => expect(amount).toHaveFocus());

  await user.keyboard("0");
  expect(amount).toHaveAccessibleDescription("Potongan paling kecil Rp 1.");
  expect(sent).toEqual([]);

  await user.keyboard("{Backspace}1{Enter}");
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0].amount).toBe(1);
});

test("says at once all that is missing", async () => {
  const { user } = await openForm();
  const sent = storeIn([]);

  await user.click(button("Buat diskon"));

  expect(field("Nama diskon")).toHaveAccessibleDescription(
    "Tulis nama diskon.",
  );
  expect(field("Besar diskon (%)")).toHaveAccessibleDescription(
    "Tulis besar diskon.",
  );
  await waitFor(() => expect(field("Nama diskon")).toHaveFocus());

  // The API counts an emoji as one, and JavaScript as two.
  await user.paste("🍩".repeat(61));
  expect(field("Nama diskon")).toHaveAccessibleDescription(
    "Nama diskon terlalu panjang. Pakai maksimal 60 karakter.",
  );
  await user.clear(field("Nama diskon"));
  await user.paste("🍩".repeat(60));
  expect(field("Nama diskon")).toBeValid();
  expect(sent).toEqual([]);
});

test("the helper of the percent goes with what the discount applies to", async () => {
  const { user } = await openForm();
  const percent = field("Besar diskon (%)");
  expect(percent).toHaveAccessibleDescription(
    "1 sampai 100. 100% membuat item gratis.",
  );

  await user.click(card("Per pesanan"));

  expect(percent).toHaveAccessibleDescription(
    "1 sampai 100. 100% membuat seluruh pesanan gratis.",
  );
});

test.each([
  {
    twin: "one that is on",
    name: memberDiscount.name,
    error: "Nama ini sudah dipakai diskon lain.",
  },
  {
    // Sent without the blanks, and compared without the case.
    twin: "one that is off",
    name: ` ${openingDiscount.name.toUpperCase()} `,
    error: "Nama ini sudah dipakai diskon lain. Diskon itu sedang nonaktif.",
  },
  {
    twin: "one that the list does not have yet",
    name: student,
    error: "Nama ini sudah dipakai diskon lain.",
  },
])(
  "a name of $twin is refused on its field",
  async ({ name, error: expected }) => {
    const { user } = await openForm({
      discounts: [memberDiscount, openingDiscount],
    });
    const sent: DiscountCreate[] = [];
    apiServer.use(
      http.post<never, DiscountCreate>(DISCOUNTS, async ({ request }) => {
        sent.push(await request.json());
        return sent.length === 1
          ? fail(409, "E-140007", { field: "name" })
          : ok(happyHour);
      }),
    );
    await user.keyboard(name);
    await user.type(field("Besar diskon (%)"), "10{Enter}");

    await waitFor(() =>
      expect(field("Nama diskon")).toHaveAccessibleDescription(expected),
    );
    expect(field("Nama diskon")).toHaveFocus();
    expect(field("Besar diskon (%)")).toHaveValue("10");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await user.type(field("Nama diskon"), " 2{Enter}");
    expect(await screen.findByText("Diskon dibuat")).toBeInTheDocument();
    expect(sent.map(({ name: each }) => each)).toEqual([
      name.trim(),
      `${name} 2`.trim(),
    ]);
    expect(sent[1].id).toBe(sent[0].id);
  },
);

test.each([
  {
    code: "E-100005",
    name: "name",
    label: "Nama diskon",
    error: "Tulisan ini tidak bisa dipakai. Tulis ulang.",
  },
  {
    code: "E-100005",
    name: "percent",
    label: "Besar diskon (%)",
    error: wrongPercent,
  },
  {
    code: "E-140008",
    name: "percent",
    label: "Besar diskon (%)",
    error: wrongPercent,
  },
] as const)(
  "$code on $name is said on its field",
  async ({ code, name, label, error }) => {
    const { user } = await openForm();
    apiServer.use(http.post(DISCOUNTS, () => fail(400, code, { field: name })));

    await user.keyboard(student);
    await user.type(field("Besar diskon (%)"), "10{Enter}");

    await waitFor(() =>
      expect(field(label)).toHaveAccessibleDescription(error),
    );
    expect(field(label)).toHaveFocus();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  },
);

test("a refused amount is said on its field", async () => {
  const { user } = await openForm();
  apiServer.use(
    http.post(DISCOUNTS, () => fail(400, "E-140008", { field: "amount" })),
  );

  await user.keyboard(student);
  await user.click(card("Potongan harga"));
  await user.type(field("Besar potongan (Rp)"), "5000{Enter}");

  await waitFor(() =>
    expect(field("Besar potongan (Rp)")).toHaveAccessibleDescription(
      "Potongan paling kecil Rp 1.",
    ),
  );
});

test.each([
  {
    code: "E-110011",
    text: "Peranmu tidak lagi bisa mengubah diskon. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Buat diskon lagi.",
  },
  {
    code: "E-180002",
    text: "Diskon berlaku di semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
  },
  {
    code: "E-100010",
    text: "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  },
  { code: "E-110007", text: "Coba sekali lagi." },
] as const)("says why it was refused with $code", async ({ code, text }) => {
  const { user } = await openForm();
  apiServer.use(http.post(DISCOUNTS, () => fail(403, code)));

  await user.keyboard(student);
  await user.type(field("Besar diskon (%)"), "10{Enter}");

  expect(await screen.findByRole("alert")).toHaveTextContent(
    `Diskon belum tersimpan${text}`,
  );
  expect(field("Nama diskon")).toHaveValue(student);
  expect(field("Besar diskon (%)")).toHaveValue("10");
  expect(button("Buat diskon")).toBeEnabled();
});

test("after a lost answer the next try repeats the first", async () => {
  const discounts = [happyHour];
  const { user } = await openForm({ discounts });
  const sent = storeIn(discounts, { lostAnswers: 1 });
  await user.keyboard(student);
  await user.type(field("Besar diskon (%)"), "10{Enter}");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );

  await user.click(button("Buat diskon"));

  expect(await screen.findByText("Diskon dibuat")).toBeInTheDocument();
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
  expect(await findNames(2)).toEqual([happyHour.name, student]);
});

test("a correction after a lost answer makes no second discount", async () => {
  const discounts = [happyHour];
  const { user } = await openForm({ discounts });
  const sent = storeIn(discounts, { lostAnswers: 1 });
  await user.keyboard(student);
  await user.type(field("Besar diskon (%)"), "10{Enter}");
  await screen.findByRole("alert");

  await user.type(field("Besar diskon (%)"), "{Backspace}5{Enter}");

  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      /^Diskon ini sudah tersimpan dengan isian sebelumnya\. Tutup, lalu ubah dari daftar\.$/,
    ),
  );
  expect(sent.map(({ percent }) => percent)).toEqual(["10", "15"]);
  expect(sent[1].id).toBe(sent[0].id);

  await user.click(button("Batal"));
  await user.click(button("Buang"));
  expect(await findNames(2)).toEqual([happyHour.name, student]);
});

test("a second press while it is sent sends nothing", async () => {
  const answer = hold();
  const { user } = await openForm();
  const send = vi.fn(async () => {
    await answer.released;
    return ok(happyHour);
  });
  apiServer.use(http.post(DISCOUNTS, send));

  await user.keyboard(student);
  await user.type(field("Besar diskon (%)"), "10{Enter}{Enter}");

  expect(field("Nama diskon")).toHaveAttribute("readonly");
  await user.click(card("Potongan harga"));
  expect(card("Persen")).toBeChecked();
  await user.keyboard("{Enter}{Escape}");
  expect(form()).toBeInTheDocument();
  answer.release();
  await waitFor(() => expect(form()).not.toBeInTheDocument());
  expect(send).toHaveBeenCalledOnce();
});

test("the form stays open when the role has lost the right", async () => {
  const { user } = await openForm();
  apiServer.use(
    http.post(DISCOUNTS, () => fail(403, "E-110011")),
    http.get("/api/auth/get-session", () =>
      ok(session({ permissions: without("discounts.manage") })),
    ),
  );
  await user.keyboard(student);
  await user.type(field("Besar diskon (%)"), "10{Enter}");
  await screen.findByRole("alert");
  // The page below has read the session by now: its button is gone, and the one
  // of the form is left.
  await waitFor(() =>
    expect(
      screen.getAllByRole("button", { name: "Buat diskon", hidden: true }),
    ).toHaveLength(1),
  );
  expect(field("Nama diskon")).toHaveValue(student);

  await user.click(button("Batal"));
  await user.click(button("Buang"));

  await waitFor(() => expect(title()).toHaveFocus());
  expect(form()).not.toBeInTheDocument();
});

test("a new discount takes off the filters that could hide it", async () => {
  const discounts = [openingDiscount];
  const { user, router } = await openForm({
    url: "/discounts?kind=percent&status=inactive",
    discounts,
  });
  storeIn(discounts);

  await user.keyboard(student);
  await user.type(field("Besar diskon (%)"), "10{Enter}");

  expect(await findNames(2)).toEqual([openingDiscount.name, student]);
  expect(router.state.location.search).toEqual({});
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

test("the first discount comes in place of the empty list", async () => {
  const discounts: Discount[] = [];
  const { user } = openDiscounts({ discounts });
  expect(
    await screen.findByText(
      "Buat diskon yang sering dipakai, seperti diskon karyawan atau member, supaya kasir tinggal memilih.",
    ),
  ).toBeInTheDocument();
  storeIn(discounts);

  const [, inTheList] = screen.getAllByRole("button", { name: "Buat diskon" });
  await user.click(inTheList);
  await user.keyboard(student);
  await user.type(field("Besar diskon (%)"), "10{Enter}");

  expect(await findNames(1)).toEqual([student]);
  await waitFor(() => expect(title()).toHaveFocus());
});
