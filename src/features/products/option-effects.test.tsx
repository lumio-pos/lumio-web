import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type { ModifierGroup } from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import {
  beans,
  ingredient,
  ingredients,
  milk,
  palmSugar,
} from "../../testing/ingredients.ts";
import { textOf } from "../../testing/open-home.tsx";
import {
  findRows,
  openProducts,
  pickAction,
} from "../../testing/open-products.ts";
import { option, optionGroup, sizes } from "../../testing/products.ts";
import { quantity } from "../../testing/recipes.ts";

const url = "/products/option-groups";
const regular = option("60", "Regular");
const large = option("61", "Large", 5_000, {
  // The API can write an amount either way.
  ingredientDeltas: [quantity(beans, "9"), quantity(milk, "50.000")],
});
const cups = optionGroup("10", "Ukuran", [regular, large]);

const button = (name: string) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByRole("textbox", { name });
const effectsNote = /^Efek stok ditambahkan ke resep produk\./;

/** The row of an option, by its place. */
const rowOf = (place: number) =>
  field(`Nama pilihan ${place}`).closest("li") as HTMLElement;
const opener = (place: number) =>
  within(rowOf(place)).getByRole("button", { name: "Atur efek stok" });
const box = (name: string) =>
  screen.getByRole("group", { name: `Efek ke stok kalau ${name} dipilih` });
const selects = (name: string) =>
  within(box(name)).getAllByRole("combobox", { name: "Bahan baku" });
/** The ingredients and their amounts, as the fields of an option show them. */
const linesOf = (name: string) =>
  within(box(name))
    .getAllByRole("listitem")
    .map((line) =>
      [...line.querySelectorAll("input")].map(({ value }) => value).join(" "),
    );

async function openGroup(
  group: ModifierGroup = cups,
  options: Parameters<typeof openProducts>[1] = {},
) {
  const page = openProducts(url, {
    products: ingredients,
    optionGroups: [group],
    ...options,
  });
  await pickAction(page.user, group.name, "Ubah grup pilihan");
  return page;
}

test("every option says what it does to the stock", async () => {
  await openGroup();

  expect(rowOf(1)).toHaveTextContent("Tidak mengubah resep");
  expect(textOf(rowOf(2))).toContain(
    "Biji kopi house blend +9 g · Susu UHT full cream +50 ml",
  );
  // The buttons of all options have the same label.
  expect(opener(2)).toHaveAccessibleDescription(
    "Efek ke stok kalau Large dipilih",
  );
  expect(screen.getByText(effectsNote)).toBeInTheDocument();
});

test("an option takes away from the recipe, and the others stay as they are", async () => {
  const { user, sent } = await openGroup();
  await user.click(opener(1));

  const [select] = selects("Regular");
  await waitFor(() => expect(select).toHaveFocus());
  await user.keyboard("aren{ArrowDown}{Enter}");
  await user.type(field("Jumlah Gula aren cair"), "-30");
  await user.click(button("Simpan perubahan"));

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([
    {
      name: "Ukuran",
      minChoices: 1,
      maxChoices: 1,
      isActive: true,
      options: [
        { ...regular, ingredientDeltas: [quantity(palmSugar, "-30")] },
        large,
      ],
    },
  ]);
});

test("the effects of an option change, and the focus stays among them", async () => {
  const { user, sent } = await openGroup();
  await user.click(opener(2));

  expect(
    screen.getByRole("heading", { name: "Efek ke stok kalau Large dipilih" }),
  ).toHaveFocus();
  expect(linesOf("Large")).toEqual([
    "Biji kopi house blend +9",
    "Susu UHT full cream +50",
  ]);
  await user.click(button("Hapus Biji kopi house blend"));
  expect(button("Hapus Susu UHT full cream")).toHaveFocus();
  await user.clear(field("Jumlah Susu UHT full cream"));
  await user.type(field("Jumlah Susu UHT full cream"), "1.060,5");
  await user.click(button("Tambah bahan"));
  await user.click(button("Hapus bahan baru"));
  expect(button("Tambah bahan")).toHaveFocus();
  await user.click(button("Simpan perubahan"));

  await waitFor(() =>
    expect(sent).toMatchObject([
      {
        options: [
          { ingredientDeltas: [] },
          { ingredientDeltas: [quantity(milk, "1060.5")] },
        ],
      },
    ]),
  );
});

test("an option without a line does nothing to the stock", async () => {
  const { user, sent } = await openGroup();
  await user.click(opener(2));
  await user.click(button("Hapus Susu UHT full cream"));
  await user.click(button("Hapus Biji kopi house blend"));

  expect(rowOf(2)).toHaveTextContent("Tidak mengubah resep");
  expect(opener(2)).toHaveFocus();
  expect(screen.queryByText(effectsNote)).not.toBeInTheDocument();
  await user.click(button("Simpan perubahan"));

  await waitFor(() =>
    expect(sent).toMatchObject([
      { options: [regular, { ...large, ingredientDeltas: [] }] },
    ]),
  );
});

test("a line that is taken away again is no change", async () => {
  const { user, sent } = await openGroup();
  await user.click(opener(1));
  await user.click(button("Hapus bahan baru"));
  expect(opener(1)).toHaveFocus();

  await user.click(button("Simpan perubahan"));

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(sent).toEqual([]);
});

test("a line says what is missing", async () => {
  const { user, sent } = await openGroup();
  await user.click(opener(1));
  await user.click(opener(2));
  await user.clear(field("Jumlah Susu UHT full cream"));
  await user.type(field("Jumlah Susu UHT full cream"), "0");

  await user.click(button("Simpan perubahan"));

  const [select] = selects("Regular");
  expect(select).toHaveAccessibleDescription("Pilih bahan.");
  await waitFor(() => expect(select).toHaveFocus());
  for (const name of ["bahan baru", "Susu UHT full cream"]) {
    expect(field(`Jumlah ${name}`)).toHaveAccessibleDescription(
      /^Isi angka, misalnya 50 atau -30\./,
    );
  }
  expect(sent).toEqual([]);
});

test("an ingredient that the API refuses is marked in its line", async () => {
  const { user } = await openGroup();
  apiServer.use(
    http.put("/api/modifier-groups/:groupId", () =>
      fail(400, "E-210007", {
        field: "options.1.ingredientDeltas.1.ingredientId",
      }),
    ),
  );
  await user.click(opener(2));
  await user.type(field("Nama pilihan 2"), " panas");
  await user.click(button("Simpan perubahan"));

  await waitFor(() =>
    expect(selects("Large panas")[1]).toHaveAccessibleDescription(
      "Bahan ini tidak bisa dipakai lagi. Pilih bahan lain.",
    ),
  );
  expect(selects("Large panas")[1]).toHaveFocus();
});

test("an open option keeps its lines when it moves", async () => {
  const { user, sent } = await openGroup();
  await user.click(opener(2));
  await user.clear(field("Jumlah Susu UHT full cream"));
  await user.type(field("Jumlah Susu UHT full cream"), "60");

  await user.click(button("Naikkan Large"));

  expect(linesOf("Large")).toEqual([
    "Biji kopi house blend +9",
    "Susu UHT full cream +60",
  ]);
  expect(rowOf(2)).toHaveTextContent("Tidak mengubah resep");
  await user.click(button("Simpan perubahan"));
  const deltas = [quantity(beans, "9"), quantity(milk, "60")];
  await waitFor(() =>
    expect(sent).toMatchObject([
      { options: [{ ...large, ingredientDeltas: deltas }, regular] },
    ]),
  );
});

test("effects are not saved over those of somebody else", async () => {
  const { user, sent } = await openGroup();
  const changed = { ...large, ingredientDeltas: [quantity(milk, "70")] };
  apiServer.use(
    http.get("/api/modifier-groups/:groupId", () =>
      ok({ ...cups, options: [regular, changed] }),
    ),
  );
  await user.click(opener(2));
  await user.clear(field("Jumlah Susu UHT full cream"));
  await user.type(field("Jumlah Susu UHT full cream"), "60");
  await user.click(button("Simpan perubahan"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Grup ini sudah berubah sejak kamu membukanya.",
  );
  expect(sent).toEqual([]);

  // A new name leaves them as they are by now.
  await user.clear(field("Jumlah Susu UHT full cream"));
  await user.type(field("Jumlah Susu UHT full cream"), "50");
  await user.type(field("Nama grup"), " gelas");
  await user.click(button("Simpan perubahan"));
  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toMatchObject([
    { name: "Ukuran gelas", options: [regular, changed] },
  ]);
});

test("effects that were stored without an answer can be saved again", async () => {
  const { user, sent } = await openGroup();
  // The API sorts them, and writes an amount in its own way.
  const deltas = [quantity(beans, "9"), quantity(milk, "60.000")];
  apiServer.use(
    http.put("/api/modifier-groups/:groupId", () => HttpResponse.error(), {
      once: true,
    }),
    http.get("/api/modifier-groups/:groupId", () =>
      ok({
        ...cups,
        options: [regular, { ...large, ingredientDeltas: deltas }],
      }),
    ),
  );
  await user.click(opener(2));
  await user.click(button("Hapus Biji kopi house blend"));
  await user.clear(field("Jumlah Susu UHT full cream"));
  await user.type(field("Jumlah Susu UHT full cream"), "60");
  await user.click(button("Tambah bahan"));
  await user.keyboard("biji{ArrowDown}{Enter}");
  await user.type(field("Jumlah Biji kopi house blend"), "9{Enter}");
  await screen.findByText(/^Tidak bisa terhubung/);

  await user.click(button("Simpan perubahan"));

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toMatchObject([
    {
      options: [
        regular,
        { ingredientDeltas: [quantity(milk, "60"), quantity(beans, "9")] },
      ],
    },
  ]);
});

test("effects that were stored without an answer can be put back", async () => {
  const { user, sent } = await openGroup();
  const stored = { ...large, ingredientDeltas: [quantity(milk, "50")] };
  apiServer.use(
    http.put("/api/modifier-groups/:groupId", () => HttpResponse.error(), {
      once: true,
    }),
    http.get("/api/modifier-groups/:groupId", () =>
      ok({ ...cups, options: [regular, stored] }),
    ),
  );
  await user.click(opener(2));
  await user.click(button("Hapus Biji kopi house blend"));
  await user.click(button("Simpan perubahan"));
  await screen.findByRole("alert");

  await user.click(button("Tambah bahan"));
  await user.keyboard("biji{ArrowDown}{Enter}");
  await user.type(field("Jumlah Biji kopi house blend"), "9");
  await user.click(button("Simpan perubahan"));

  await waitFor(() =>
    expect(sent).toMatchObject([{ options: [regular, large] }]),
  );
});

test("effects that did not come can be asked for again", async () => {
  const page = openProducts(url, {
    products: ingredients,
    optionGroups: [cups],
  });
  let isDown = true;
  apiServer.use(
    http.get("/api/items", ({ request }) => {
      const { searchParams } = new URL(request.url);
      const isWanted = searchParams.get("isIngredient") === "true";
      return isWanted && isDown ? fail(500, "E-100001") : undefined;
    }),
  );
  const { user, sent } = page;
  await pickAction(user, cups.name, "Ubah grup pilihan");
  await screen.findByText("Efek stok belum bisa dibuka");
  expect(rowOf(2)).not.toHaveTextContent("Atur efek stok");
  await user.type(field("Nama pilihan 1"), " kecil");

  isDown = false;
  await user.click(button("Coba lagi"));

  await waitFor(() => expect(opener(2)).toBeInTheDocument());
  expect(screen.getByRole("heading", { name: "Pilihan" })).toHaveFocus();
  expect(field("Nama pilihan 1")).toHaveValue("Regular kecil");
  await user.click(button("Simpan perubahan"));
  await waitFor(() =>
    expect(sent).toMatchObject([
      { options: [{ name: "Regular kecil" }, large] },
    ]),
  );
});

test("an amount of 0 does nothing and is left alone", async () => {
  // No field takes it, and a closed row could not say so.
  const free = option("62", "Bawa gelas", 0, {
    ingredientDeltas: [quantity(milk, "0")],
  });
  const { user, sent } = await openGroup(
    optionGroup("10", "Ukuran", [regular, free]),
  );
  expect(rowOf(2)).toHaveTextContent("Tidak mengubah resep");

  await user.type(field("Nama pilihan 1"), " kecil");
  await user.click(button("Simpan perubahan"));

  await waitFor(() =>
    expect(sent).toMatchObject([
      { options: [{ name: "Regular kecil" }, free] },
    ]),
  );
});

test("an option takes at most 20 ingredients", async () => {
  const many = Array.from({ length: 21 }, (_, index) =>
    ingredient(String(index + 40), `Bahan ${index + 1}`, "g"),
  );
  const deltas = many.slice(0, 20).map((each) => quantity(each, "1"));
  const { user } = await openGroup(
    optionGroup("10", "Ukuran", [{ ...large, ingredientDeltas: deltas }]),
    { products: many },
  );
  await user.click(opener(1));

  expect(linesOf("Large")).toHaveLength(20);
  expect(button("Tambah bahan")).toBeDisabled();
});

test("a new group can do something to the stock", async () => {
  const { user, sent } = openProducts(url, { products: ingredients });
  await findRows();
  await user.click(button("Buat grup pilihan"));
  await user.type(field("Nama grup"), "Level gula");
  await user.type(field("Nama pilihan 1"), "Tanpa gula");
  await user.click(opener(1));
  await user.keyboard("aren{ArrowDown}{Enter}");
  await user.type(field("Jumlah Gula aren cair"), "-30{Enter}");

  await waitFor(() =>
    expect(sent).toMatchObject([
      {
        name: "Level gula",
        options: [
          {
            id: null,
            name: "Tanpa gula",
            ingredientDeltas: [quantity(palmSugar, "-30")],
          },
        ],
      },
    ]),
  );
});

test("a shop without ingredients sees nothing of the stock", async () => {
  await openGroup(sizes, { products: [] });

  expect(field("Nama pilihan 1")).toBeInTheDocument();
  expect(screen.queryByText("Tidak mengubah resep")).not.toBeInTheDocument();
  expect(screen.getByText(/^Harga tambahan boleh Rp 0\./)).toBeInTheDocument();
});
