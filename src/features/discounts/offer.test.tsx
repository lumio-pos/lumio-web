import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import type {
  Discount,
  DiscountCreate,
  Item,
} from "../../lib/api/generated/model/index.valibot.ts";
import type { ErrorCode } from "../../lib/api/request.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { discount, happyHour } from "../../testing/discounts.ts";
import { hold } from "../../testing/hold.ts";
import {
  openDiscountForm,
  openDiscounts,
} from "../../testing/open-discounts.ts";
import { without } from "../../testing/permissions.ts";
import {
  americano,
  listProducts,
  matcha,
  milkCoffee,
  product,
  products,
  water,
} from "../../testing/products.ts";
import { changesTo } from "./discount-input.ts";

type Page = ReturnType<typeof openDiscounts>;

const button = (name: string) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByRole("textbox", { name });
const search = () => screen.getByRole("combobox", { name: "Produk" });
const chosen = () =>
  within(screen.getByRole("list", { name: "Produk yang dipilih" }))
    .getAllByRole("listitem")
    .map(({ textContent }) => textContent?.replace(/Hapus .*$/, ""));

const topUp = product("10", "Air galon isi ulang", {
  saleKind: "pass_through",
});
const sugarSack = product("11", "Air gula", { isIngredient: true });

function answerItems(items: Item[] = [...products, topUp, sugarSack]) {
  apiServer.use(
    http.get("/api/items", ({ request }) => {
      const { result, meta } = listProducts(items, new URL(request.url));
      return ok(result, meta);
    }),
  );
}

async function openCreate(options: Parameters<typeof openDiscounts>[0] = {}) {
  const page = openDiscounts({ discounts: [happyHour], ...options });
  answerItems();
  const sent: DiscountCreate[] = [];
  apiServer.use(
    http.post<never, DiscountCreate>("/api/discounts", async ({ request }) => {
      sent.push(await request.json());
      return ok(happyHour);
    }),
  );
  await page.user.click(
    await screen.findByRole("button", { name: "Buat diskon" }),
  );
  return { ...page, sent };
}

async function pick({ user }: Pick<Page, "user">, text: string, name: string) {
  await user.type(search(), text);
  await user.click(await screen.findByRole("option", { name }));
}

const buyTwo = discount("buy-two", {
  name: "Beli 2 kopi",
  kind: "buy_get",
  percent: null,
  buyQuantity: 2,
  getQuantity: 1,
  itemIds: [milkCoffee.id, matcha.id],
});

async function openEdit(
  first: Discount = buyTwo,
  options: Parameters<typeof openDiscountForm>[1] = {},
) {
  answerItems();
  return openDiscountForm(first, options);
}

function refuse(code: ErrorCode, name: string) {
  apiServer.use(
    http.patch("/api/discounts/:discountId", () =>
      fail(400, code, { field: name }),
    ),
  );
}

test("makes an offer for the products that were picked", async () => {
  const page = await openCreate();
  const { user, sent } = page;
  await user.type(field("Nama diskon"), "Beli 2 gratis 1");
  await user.type(field("Besar diskon (%)"), "150");
  await user.click(screen.getByRole("radio", { name: "Beli dan gratis" }));

  expect(field("Nama diskon")).toHaveAccessibleDescription(
    "Nama ini muncul di struk.",
  );
  expect(
    screen.getByRole("radiogroup", { name: "Jenis" }),
  ).toHaveAccessibleDescription(
    "Tablet harus memakai aplikasi kasir versi terbaru untuk memberi diskon ini.",
  );
  expect(
    screen.queryByRole("radiogroup", { name: "Berlaku untuk" }),
  ).not.toBeInTheDocument();
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(field("Jumlah beli")).toHaveValue("2");
  expect(field("Jumlah gratis")).toHaveValue("1");
  expect(field("Jumlah beli")).toHaveAccessibleDescription(
    /Contoh: ambil 3 produk yang sama, bayar 2\.$/,
  );

  await pick(page, "susu", milkCoffee.name);
  expect(search()).toHaveValue("");
  await pick(page, "ameri", americano.name);
  expect(chosen()).toEqual([americano.name, milkCoffee.name]);
  expect(screen.getByText("2 produk dipilih")).toBeInTheDocument();
  await user.click(button("Buat diskon"));

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent).toEqual([
    {
      id: sent[0].id,
      name: "Beli 2 gratis 1",
      kind: "buy_get",
      scope: "line",
      requiresBeneficiary: false,
      buyQuantity: 2,
      getQuantity: 1,
      itemIds: [milkCoffee.id, americano.id],
    },
  ]);
});

test("what was typed for another kind comes back with it", async () => {
  const page = await openCreate();
  const { user } = page;
  await user.type(field("Besar diskon (%)"), "15");
  await user.click(screen.getByRole("radio", { name: "Beli dan gratis" }));
  await pick(page, "susu", milkCoffee.name);
  await user.click(screen.getByRole("radio", { name: "Persen" }));
  expect(field("Besar diskon (%)")).toHaveValue("15");

  await user.click(screen.getByRole("radio", { name: "Beli dan gratis" }));
  expect(chosen()).toEqual([milkCoffee.name]);
});

test("offers only what the API accepts, and nothing twice", async () => {
  const page = await openCreate();
  const { user } = page;
  await user.click(screen.getByRole("radio", { name: "Beli dan gratis" }));

  await user.type(search(), "a");
  await screen.findByRole("option", { name: water.name });
  const names = screen
    .getAllByRole("option")
    .map(({ textContent }) => textContent);
  expect(names).not.toContain(topUp.name);
  expect(names).not.toContain(sugarSack.name);
  expect(names).not.toContain(matcha.name);

  await user.click(screen.getByRole("option", { name: water.name }));
  await user.type(search(), "aqua");
  expect(
    await screen.findByText("Produk ini sudah dipilih."),
  ).toBeInTheDocument();
});

test("says all that is missing, and takes whole numbers from 1 to 99", async () => {
  const { user, sent } = await openCreate();
  await user.type(field("Nama diskon"), "Promo");
  await user.click(screen.getByRole("radio", { name: "Beli dan gratis" }));

  for (const wrong of ["0", "100", "1,5"]) {
    await user.clear(field("Jumlah beli"));
    await user.type(field("Jumlah beli"), wrong);
    await user.click(button("Buat diskon"));
    expect(field("Jumlah beli")).toHaveAccessibleDescription(
      /Isi angka bulat 1 sampai 99\./,
    );
    expect(screen.queryByText(/Contoh:/)).not.toBeInTheDocument();
  }
  expect(search()).toHaveAccessibleDescription("Pilih minimal satu produk.");
  expect(sent).toEqual([]);

  await user.clear(field("Jumlah beli"));
  await user.type(field("Jumlah beli"), "99");
  expect(
    screen.getByText(/Contoh: ambil 100 produk yang sama, bayar 99\./),
  ).toBeInTheDocument();
});

test("changes only what differs, and an archived product stays with its name", async () => {
  const page = await openEdit();
  const { user, sent } = page;
  expect(field("Jenis")).toHaveValue("Beli dan gratis");
  await screen.findByText(matcha.name);
  expect(chosen()).toEqual([milkCoffee.name, `${matcha.name}Diarsipkan`]);

  await user.clear(field("Jumlah gratis"));
  await user.type(field("Jumlah gratis"), "2");
  await user.click(button("Simpan"));

  await waitFor(() => expect(sent).toEqual([{ getQuantity: 2 }]));
  expect(await screen.findByText("Beli 2 gratis 2")).toBeInTheDocument();
  expect(screen.getByText("2 produk")).toBeInTheDocument();
});

test("a product can be taken off, and the focus stays in the list", async () => {
  const page = await openEdit();
  const { user, sent } = page;
  await user.click(
    await screen.findByRole("button", { name: `Hapus ${matcha.name}` }),
  );
  expect(button(`Hapus ${milkCoffee.name}`)).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(search()).toHaveFocus();

  await pick(page, "ameri", americano.name);
  await user.click(button("Simpan"));

  await waitFor(() => expect(sent).toEqual([{ itemIds: [americano.id] }]));
});

test("a product that was taken off and picked again is no change", async () => {
  const page = await openEdit({
    ...buyTwo,
    itemIds: [americano.id, milkCoffee.id],
  });
  const { user, sent } = page;
  await user.click(
    await screen.findByRole("button", { name: `Hapus ${americano.name}` }),
  );
  await pick(page, "ameri", americano.name);
  await user.click(button("Simpan"));

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(sent).toEqual([]);
});

test("another order of the products is no change", () => {
  const values = {
    name: buyTwo.name,
    kind: "buy_get" as const,
    percent: null,
    amount: null,
    scope: "line" as const,
    requiresBeneficiary: false,
    buyQuantity: 2,
    getQuantity: 1,
    itemIds: [matcha.id, milkCoffee.id],
    startsOn: null,
    endsOn: null,
  };

  expect(changesTo(buyTwo, values)).toEqual({});
  expect(changesTo(buyTwo, { ...values, itemIds: [matcha.id] })).toEqual({
    itemIds: [matcha.id],
  });
});

test("a refused product is named at the products", async () => {
  const { user } = await openEdit();
  await screen.findByText(matcha.name);
  await user.click(button(`Hapus ${milkCoffee.name}`));
  refuse("E-210007", "itemIds.0");
  await user.click(button("Simpan"));

  await waitFor(() =>
    expect(search()).toHaveAccessibleDescription(
      `${matcha.name} tidak bisa ikut diskon ini. Hapus dari pilihan.`,
    ),
  );
  await waitFor(() => expect(search()).toHaveFocus());
});

test.each([
  ["E-140008", "buyQuantity", "Jumlah beli"],
  ["E-100005", "getQuantity", "Jumlah gratis"],
] as const)("%s on %s is said on its field", async (code, name, label) => {
  const { user } = await openEdit();
  refuse(code, name);
  await user.type(field("Nama diskon"), " susu");
  await user.click(button("Simpan"));

  await waitFor(() =>
    expect(field(label)).toHaveAccessibleDescription(
      /Isi angka bulat 1 sampai 99\./,
    ),
  );
});

test("E-100005 on the products is said at the products", async () => {
  const { user } = await openEdit();
  refuse("E-100005", "itemIds");
  await user.type(field("Nama diskon"), " susu");
  await user.click(button("Simpan"));

  await waitFor(() =>
    expect(search()).toHaveAccessibleDescription(
      "Daftar produk ini tidak bisa dipakai. Pilih lagi.",
    ),
  );
});

const many = Array.from({ length: 401 }, (_, index) =>
  product(`many-${index}`, `Produk ${String(index).padStart(3, "0")}`),
);

test("finds the names in a catalogue with many pages, and takes no more than 200", async () => {
  const last = many[400];
  const page = openEdit({
    ...buyTwo,
    itemIds: [...many.slice(0, 199), last].map(({ id }) => id),
  });
  answerItems(many);
  const { user } = await page;

  expect(
    await screen.findByRole("button", { name: `Hapus ${last.name}` }),
  ).toBeInTheDocument();
  expect(search()).toHaveAttribute("readonly");
  expect(search()).toHaveAccessibleDescription(
    "Sudah 200 produk. Hapus satu untuk memilih yang lain.",
  );

  await user.click(button(`Hapus ${last.name}`));
  expect(search()).not.toHaveAttribute("readonly");
}, 20_000);

test("names that did not come can be asked for again", async () => {
  const opened = openEdit();
  let isDown = true;
  apiServer.use(
    http.get("/api/items", ({ request }) => {
      const { result, meta } = listProducts(products, new URL(request.url));
      return isDown ? fail(400, "E-100005") : ok(result, meta);
    }),
  );
  const { user } = await opened;
  const failure = await screen.findByText("Nama produk belum bisa dimuat");
  expect(failure).toBeInTheDocument();

  isDown = false;
  await user.click(button("Coba lagi"));

  expect(await screen.findByText(matcha.name)).toBeInTheDocument();
  await waitFor(() => expect(search()).toHaveFocus());
});

test("the focus stays where the person went while the names are read again", async () => {
  const opened = openEdit();
  const names = hold();
  let isDown = true;
  apiServer.use(
    http.get("/api/items", async ({ request }) => {
      if (isDown) return fail(400, "E-100005");
      await names.released;
      const { result, meta } = listProducts(products, new URL(request.url));
      return ok(result, meta);
    }),
  );
  const { user } = await opened;
  await screen.findByText("Nama produk belum bisa dimuat");

  isDown = false;
  await user.click(button("Coba lagi"));
  await user.click(field("Nama diskon"));
  names.release();

  expect(await screen.findByText(matcha.name)).toBeInTheDocument();
  expect(field("Nama diskon")).toHaveFocus();
});

test("a product that was typed and not picked is not dropped without a word", async () => {
  const { user, sent } = await openEdit();
  await screen.findByText(matcha.name);
  await user.type(search(), "amer{Escape}");
  await user.click(button("Simpan"));

  expect(search()).toHaveAccessibleDescription(
    "Pilih produk dari daftar, atau kosongkan pencarian.",
  );
  expect(search()).toHaveValue("amer");
  expect(sent).toEqual([]);

  await user.clear(search());
  await pick({ user }, "amer", americano.name);
  expect(search()).toHaveValue("");
  await user.click(button("Simpan"));
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0].itemIds).toHaveLength(3);
});

test("Enter takes no other product when the typed one is chosen already", async () => {
  const hotMilkCoffee = product("12", "Kopi Susu Panas");
  const opened = openEdit();
  answerItems([...products, hotMilkCoffee]);
  const { user } = await opened;
  await screen.findByText(matcha.name);
  const before = chosen();

  await user.type(search(), "susu{Enter}");
  expect(
    await screen.findByRole("option", { name: hotMilkCoffee.name }),
  ).toBeInTheDocument();
  await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(1));
  await user.keyboard("{Escape}");
  expect(chosen()).toEqual(before);

  await user.clear(search());
  await user.type(search(), "panas{Enter}");
  await waitFor(() => expect(chosen()).toContain(hotMilkCoffee.name));
});

test("a role that may not see products gets no card for the offer", async () => {
  const { asked } = await openCreate({
    user: { permissions: without("catalogue.view") },
  });

  expect(
    screen.getAllByRole("radio").map((radio) => radio.getAttribute("value")),
  ).toEqual(["percent", "amount", "line", "order"]);
  expect(asked.some((url) => url.startsWith("/api/items"))).toBe(false);
});

test("such a role can still change the rest of an offer", async () => {
  const { user, sent, asked } = await openEdit(buyTwo, {
    user: { permissions: without("catalogue.view") },
  });
  expect(
    screen.getByText(
      "Peranmu tidak bisa melihat produk, jadi pilihan produk tidak bisa diubah di sini.",
    ),
  ).toBeInTheDocument();

  await user.clear(field("Jumlah beli"));
  await user.type(field("Jumlah beli"), "3");
  await user.click(button("Simpan"));

  await waitFor(() => expect(sent).toEqual([{ buyQuantity: 3 }]));
  expect(asked.some((url) => url.startsWith("/api/items"))).toBe(false);
});

test("the filter knows the offers", async () => {
  openDiscounts({
    url: "/discounts?kind=buy_get",
    discounts: [happyHour, buyTwo],
  });

  expect(await screen.findAllByRole("rowheader")).toHaveLength(1);
  expect(
    screen.getByRole("button", { name: /^Beli dan gratis/ }),
  ).toBeInTheDocument();
});
