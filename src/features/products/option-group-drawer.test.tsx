import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type {
  ModifierGroup,
  ModifierGroupInput,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import {
  findRows,
  openProducts,
  pickAction,
} from "../../testing/open-products.ts";
import {
  extras,
  option,
  optionGroup,
  replaceOptionGroup,
  sizes,
} from "../../testing/products.ts";

const url = "/products/option-groups";
const groupUrl = "/api/modifier-groups/:groupId";
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const milk = [
  { ingredientId: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b9033", quantity: "50" },
];
const small = option("60", "Kecil");
const big = option("61", "Besar", 5_000, { ingredientDeltas: milk });
const huge = option("62", "Jumbo", 9_000, { isActive: false });
/** With an option that uses more milk, and one that is not sold any more. */
const cups = optionGroup("10", "Gelas", [small, big, huge]);

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByRole("textbox", { name });
const optionNames = () =>
  screen
    .getAllByRole<HTMLInputElement>("textbox", { name: /^Nama pilihan/ })
    .map(({ value }) => value);

async function openNew(options?: Parameters<typeof openProducts>[1]) {
  const page = openProducts(url, options);
  await findRows();
  await page.user.click(button("Buat grup pilihan"));
  const drawer = screen.getByRole("dialog", { name: "Buat grup pilihan" });
  return { ...page, drawer };
}

async function openStored(group: ModifierGroup) {
  const page = openProducts(url, { optionGroups: [group] });
  await pickAction(page.user, group.name, "Ubah grup pilihan");
  const drawer = screen.getByRole("dialog", { name: "Ubah grup pilihan" });
  return { ...page, drawer };
}

/** Somebody else changes the group while its drawer is open. */
function changeElsewhere(group: ModifierGroup) {
  apiServer.use(http.get(groupUrl, () => ok(group)));
}

/** The next write is stored, and its answer gets lost. */
function loseAnswer(group: ModifierGroup) {
  apiServer.use(
    http.put<{ groupId: string }, ModifierGroupInput>(
      groupUrl,
      async ({ request }) => {
        changeElsewhere(replaceOptionGroup(group, await request.json()));
        return HttpResponse.error();
      },
      { once: true },
    ),
  );
}

async function fill(user: UserEvent, name: string, text: string) {
  await user.clear(field(name));
  if (text) await user.type(field(name), text);
}

test("makes a group with its options in their order", async () => {
  const { user, sent, drawer } = await openNew();
  await waitFor(() => expect(field("Nama grup")).toHaveFocus());
  expect(field("Nama grup")).toHaveAccessibleDescription(
    "Tampil ke kasir, misalnya Ukuran atau Level gula.",
  );
  // The most common group: the cashier picks one.
  expect(field("Minimal dipilih")).toHaveValue("1");
  expect(field("Maksimal dipilih")).toHaveValue("1");

  await user.keyboard("  Gelas ");
  await fill(user, "Minimal dipilih", "0");
  await fill(user, "Maksimal dipilih", "2x");
  await user.type(field("Nama pilihan 1"), "Bawa sendiri");
  await user.type(field("Harga tambahan pilihan 1"), "-2000");
  await user.click(button("Tambah pilihan"));
  expect(field("Nama pilihan 2")).toHaveFocus();
  await user.keyboard("Gelas kaca");
  await user.type(field("Harga tambahan pilihan 2"), "15000");
  await user.click(button("Tambah pilihan"));
  await user.keyboard("Gelas kertas");
  await user.click(button("Simpan grup"));

  expect(await screen.findByText("Grup pilihan disimpan")).toBeInTheDocument();
  const active = { id: null, isActive: true, ingredientDeltas: [] };
  expect(sent).toEqual([
    {
      id: expect.stringMatching(uuid) as string,
      name: "Gelas",
      minChoices: 0,
      maxChoices: 2,
      isActive: true,
      options: [
        { ...active, name: "Bawa sendiri", priceDelta: -2_000 },
        { ...active, name: "Gelas kaca", priceDelta: 15_000 },
        { ...active, name: "Gelas kertas", priceDelta: 0 },
      ],
    },
  ]);
  expect(drawer).not.toBeInTheDocument();
  expect(
    await screen.findByRole("rowheader", { name: /^Gelas/ }),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus(),
  );
});

test("a new group takes off the filter that could hide it", async () => {
  const { user, router } = openProducts(`${url}?status=archived`);
  await screen.findByRole("rowheader", { name: /^Topping/ });

  await user.click(button("Buat grup pilihan"));
  await user.type(field("Nama grup"), "Gelas");
  await user.type(field("Nama pilihan 1"), "Kaca{Enter}");

  expect(
    await screen.findByRole("rowheader", { name: /^Gelas/ }),
  ).toBeInTheDocument();
  expect(router.state.location.search).toEqual({});
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  await waitFor(() =>
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus(),
  );
});

test("a rule that cannot work is refused at its field", async () => {
  const { user, sent } = await openNew();
  await user.type(field("Nama grup"), "Tambahan");
  await fill(user, "Minimal dipilih", "2");
  await user.type(field("Nama pilihan 1"), "Extra shot");
  await user.click(button("Tambah pilihan"));
  await user.keyboard("Oat milk");
  await user.click(button("Simpan grup"));

  const maximum = field("Maksimal dipilih");
  expect(maximum).toHaveAccessibleDescription(/^Tidak boleh di bawah 2\./);
  expect(maximum).toBeInvalid();
  await waitFor(() => expect(maximum).toHaveFocus());
  expect(sent).toEqual([]);

  await fill(user, "Maksimal dipilih", "2");
  expect(maximum).toBeValid();
  await user.click(button("Simpan grup"));
  await waitFor(() =>
    expect(sent).toMatchObject([{ minChoices: 2, maxChoices: 2 }]),
  );
});

test("a group has at least the options that the cashier has to pick", async () => {
  const { user, sent } = await openNew();
  await user.type(field("Nama grup"), "Tambahan");
  await fill(user, "Minimal dipilih", "2");
  await fill(user, "Maksimal dipilih", "2");
  await user.type(field("Nama pilihan 1"), "Extra shot");
  await user.click(button("Simpan grup"));

  const add = button("Tambah pilihan");
  expect(add).toHaveAccessibleDescription(
    "Tambah pilihan. Grup ini butuh minimal 2.",
  );
  await waitFor(() => expect(add).toHaveFocus());

  await user.click(button("Hapus Extra shot"));
  expect(add).toHaveFocus();
  await fill(user, "Minimal dipilih", "0");
  // The cashier would have nothing to pick from.
  expect(add).toHaveAccessibleDescription(
    "Tambah pilihan. Grup ini butuh minimal 1.",
  );
  await user.click(add);
  expect(add).not.toHaveAccessibleDescription();
  await user.keyboard("Oat milk{Enter}");

  await waitFor(() =>
    expect(sent).toMatchObject([{ options: [{ name: "Oat milk" }] }]),
  );
});

test("every field says what is missing", async () => {
  const { user, sent } = await openNew();
  await fill(user, "Minimal dipilih", "");
  await fill(user, "Maksimal dipilih", "0");
  await user.click(button("Simpan grup"));

  expect(field("Nama grup")).toHaveAccessibleDescription("Tulis nama grup.");
  expect(field("Minimal dipilih")).toHaveAccessibleDescription(
    /^Isi angka, 0 atau lebih\./,
  );
  expect(field("Maksimal dipilih")).toHaveAccessibleDescription(
    /^Isi angka, 1 atau lebih\./,
  );
  expect(field("Nama pilihan 1")).toHaveAccessibleDescription(
    "Tulis nama pilihan.",
  );
  await waitFor(() => expect(field("Nama grup")).toHaveFocus());
  expect(sent).toEqual([]);

  await user.type(field("Nama pilihan 1"), "x".repeat(81));
  expect(field("Nama pilihan 1")).toHaveAccessibleDescription(
    "Nama terlalu panjang. Pakai maksimal 80 karakter.",
  );
});

test("an option keeps what it does to the stock when its name changes", async () => {
  const { user, sent } = await openStored(cups);
  // Without the one that is not sold any more.
  expect(optionNames()).toEqual(["Kecil", "Besar"]);
  expect(field("Harga tambahan pilihan 2")).toHaveDisplayValue(
    /^\+Rp\s5\.000$/,
  );

  await fill(user, "Nama pilihan 2", "Large");
  await user.click(button("Simpan perubahan"));

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([
    {
      name: "Gelas",
      minChoices: 1,
      maxChoices: 1,
      isActive: true,
      options: [small, { ...big, name: "Large" }],
    },
  ]);
});

test("what somebody else has changed meanwhile stays", async () => {
  const { user, sent } = await openStored(cups);
  const options = [...cups.options, option("63", "Gelas kaca", 15_000)];
  changeElsewhere({ ...cups, maxChoices: 2, options });

  await fill(user, "Nama grup", "Ukuran gelas");
  await user.keyboard("{Enter}");

  await waitFor(() =>
    expect(sent).toMatchObject([
      {
        name: "Ukuran gelas",
        maxChoices: 2,
        options: options.filter(({ isActive }) => isActive),
      },
    ]),
  );
});

test.each([
  ["added one", [...cups.options, option("63", "Gelas kaca", 15_000)]],
  ["took one off", [small, { ...big, isActive: false }, huge]],
  ["changed a price", [small, { ...big, priceDelta: 7_000 }, huge]],
  ["changed the order", [big, small, huge]],
])(
  "options are not saved over those of somebody who %s",
  async (_, options) => {
    const { user, sent } = await openStored(cups);
    changeElsewhere({ ...cups, options });
    await user.type(field("Harga tambahan pilihan 1"), "1000");
    await user.click(button("Simpan perubahan"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Grup pilihan belum tersimpanGrup ini sudah berubah sejak kamu membukanya. Tutup, lalu ubah lagi dari daftar.",
    );
    expect(sent).toEqual([]);

    // The rest can still be saved, once the options are as they were.
    await fill(user, "Harga tambahan pilihan 1", "");
    await fill(user, "Nama grup", "Ukuran gelas");
    await user.click(button("Simpan perubahan"));
    expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
    expect(sent).toMatchObject([
      {
        name: "Ukuran gelas",
        options: options.filter(({ isActive }) => isActive),
      },
    ]);
  },
);

test("an option that was stored without an answer can be saved again", async () => {
  const { user, sent } = await openStored(cups);
  const noAnswer = /^Tidak bisa terhubung/;
  loseAnswer(cups);
  await user.click(button("Tambah pilihan"));
  await user.keyboard("Gelas kaca{Enter}");
  expect(await screen.findByRole("alert")).toHaveTextContent(noAnswer);

  // This one does not even read the group.
  apiServer.use(http.get(groupUrl, () => HttpResponse.error(), { once: true }));
  await user.type(field("Harga tambahan pilihan 3"), "15000{Enter}");
  expect(await screen.findByRole("alert")).toHaveTextContent(noAnswer);

  await user.click(button("Simpan perubahan"));

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toMatchObject([
    { options: [small, big, { name: "Gelas kaca", priceDelta: 15_000 }] },
  ]);
});

test("the buttons of a row move it, and the order is saved", async () => {
  const { user, sent } = await openStored(extras);
  await user.click(button("Turunkan Extra shot"));

  expect(optionNames()).toEqual(["Oat milk", "Extra shot", "Sirup karamel"]);
  expect(button("Turunkan Extra shot")).toHaveFocus();
  // For screen readers alone.
  expect(
    screen.getByRole("img", { name: "Extra shot sekarang urutan 2 dari 3." }),
  ).toBeInTheDocument();
  await user.click(button("Naikkan Sirup karamel"));
  await user.click(button("Naikkan Sirup karamel"));
  // The price goes with its name.
  expect(field("Harga tambahan pilihan 1")).toHaveDisplayValue(/5\.000$/);
  expect(field("Harga tambahan pilihan 2")).toHaveDisplayValue(/8\.000$/);
  await user.click(button("Simpan perubahan"));

  const [shot, oat, syrup] = extras.options;
  await waitFor(() =>
    expect(sent).toMatchObject([{ options: [syrup, oat, shot] }]),
  );
});

test("the focus stays near an option that is taken off", async () => {
  const { user, sent } = await openStored(extras);

  await user.click(button("Hapus Oat milk"));
  expect(optionNames()).toEqual(["Extra shot", "Sirup karamel"]);
  expect(button("Hapus Sirup karamel")).toHaveFocus();
  await user.click(button("Hapus Sirup karamel"));
  expect(button("Hapus Extra shot")).toHaveFocus();
  await user.click(button("Simpan perubahan"));

  await waitFor(() =>
    expect(sent).toMatchObject([{ options: [extras.options[0]] }]),
  );
});

test("an error stays with its option when the places change", async () => {
  const { user } = await openStored(extras);
  const missing = "Tulis nama pilihan.";
  await fill(user, "Nama pilihan 3", "");
  await user.click(button("Simpan perubahan"));
  expect(field("Nama pilihan 3")).toHaveAccessibleDescription(missing);

  await user.click(button("Hapus Extra shot"));
  expect(field("Nama pilihan 2")).toHaveAccessibleDescription(missing);

  await user.click(button("Naikkan pilihan tanpa nama"));
  expect(field("Nama pilihan 1")).toHaveAccessibleDescription(missing);
  expect(field("Nama pilihan 2")).toHaveValue("Oat milk");
  expect(field("Nama pilihan 2")).not.toHaveAccessibleDescription();
});

test("a form without a change closes and sends nothing", async () => {
  const { user, drawer, asked, sent } = await openStored(extras);
  await user.click(button("Turunkan Extra shot"));
  await user.click(button("Naikkan Extra shot"));
  asked.length = 0;

  await user.click(button("Simpan perubahan"));

  await waitFor(() => expect(drawer).not.toBeInTheDocument());
  expect(asked).toEqual([]);
  expect(sent).toEqual([]);
});

test("a name that was stored without an answer can be put back", async () => {
  const { user, sent } = await openStored(extras);
  apiServer.use(
    http.put("/api/modifier-groups/:groupId", () => HttpResponse.error(), {
      once: true,
    }),
  );
  await fill(user, "Nama grup", "Topping");
  await user.keyboard("{Enter}");
  await screen.findByRole("alert");

  await fill(user, "Nama grup", extras.name);
  await user.keyboard("{Enter}");

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toMatchObject([{ name: extras.name }]);
});

test("closing asks once something has changed", async () => {
  const { user, drawer } = await openStored(extras);
  await user.click(button("Hapus Oat milk"));

  await user.click(within(drawer).getByRole("button", { name: "Batal" }));

  const question = await screen.findByRole("alertdialog", {
    name: "Buang perubahan?",
  });
  await user.click(within(question).getByRole("button", { name: "Buang" }));
  await waitFor(() => expect(drawer).not.toBeInTheDocument());
});

test("a lost answer never makes a second group", async () => {
  const { user, sent } = await openNew();
  const tried: unknown[] = [];
  apiServer.use(
    http.post(
      "/api/modifier-groups",
      async ({ request }) => {
        tried.push(await request.json());
        return HttpResponse.error();
      },
      { once: true },
    ),
  );
  await user.type(field("Nama grup"), "Gelas");
  await user.type(field("Nama pilihan 1"), "Kecil{Enter}");
  expect(
    await screen.findByText(
      "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
    ),
  ).toBeInTheDocument();

  await user.click(button("Simpan grup"));

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent).toEqual(tried);
});

test("a name that the API refuses is shown at its option", async () => {
  const { user } = await openStored(sizes);
  apiServer.use(
    http.put("/api/modifier-groups/:groupId", () =>
      fail(400, "E-100005", { field: "options.1.name" }),
    ),
  );
  await fill(user, "Nama pilihan 2", "Besar");
  await user.click(button("Simpan perubahan"));

  await waitFor(() =>
    expect(field("Nama pilihan 2")).toHaveAccessibleDescription(
      "Tulisan ini tidak bisa dipakai. Tulis ulang.",
    ),
  );
  expect(field("Nama pilihan 2")).toHaveFocus();
});

test.each(["E-210012", "E-210013"] as const)(
  "%s means that somebody else changed the rule meanwhile",
  async (code) => {
    const { user, drawer } = await openStored(sizes);
    apiServer.use(
      http.put("/api/modifier-groups/:groupId", () => fail(400, code)),
    );
    await fill(user, "Maksimal dipilih", "2");
    await user.click(button("Simpan perubahan"));

    expect(
      await screen.findByText(
        "Grup ini sudah berubah sejak kamu membukanya. Tutup, lalu ubah lagi dari daftar.",
      ),
    ).toBeInTheDocument();
    expect(drawer).toHaveTextContent("Grup pilihan belum tersimpan");
  },
);

test("a group with 50 options takes no more, and says why", async () => {
  const { user } = await openStored(
    optionGroup(
      "10",
      "Rasa",
      Array.from({ length: 50 }, (_, index) =>
        option(`x${index}`, `Rasa ${index + 1}`),
      ),
    ),
  );

  expect(button("Tambah pilihan")).toHaveAccessibleDescription(
    "Satu grup paling banyak 50 pilihan.",
  );
  await user.click(button("Tambah pilihan"));
  expect(optionNames()).toHaveLength(50);
});
