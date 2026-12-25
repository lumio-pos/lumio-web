import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type { RecipeVersionCreate } from "../../lib/api/generated/model/index.valibot.ts";
import type { ErrorCode } from "../../lib/api/request.ts";
import { apiServer, fail } from "../../testing/api-server.ts";
import {
  beans,
  caramel,
  cup,
  ice,
  ingredients,
  matchaPowder,
  milk,
  palmSugar,
} from "../../testing/ingredients.ts";
import { hold } from "../../testing/hold.ts";
import { textOf } from "../../testing/open-home.tsx";
import { openProducts } from "../../testing/open-products.ts";
import { bintaro, kemang } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import { milkCoffee } from "../../testing/products.ts";
import {
  coffeeWithRecipe,
  quantity,
  recipeVersion,
  versions,
} from "../../testing/recipes.ts";
import { level, levels } from "../../testing/stock.ts";

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const anyId = expect.stringMatching(uuid) as string;
const notSaved = "Produk tersimpan, resepnya belum. Coba simpan lagi.";

const card = () => screen.getByRole("region", { name: "Resep" });
const inCard = () => within(card());
const button = (name: string) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByRole("textbox", { name });
const amount = ({ name }: { name: string }) => field(`Jumlah ${name}`);
const selects = () => inCard().getAllByRole("combobox", { name: "Bahan baku" });
const save = () => button("Simpan perubahan");

type Options = Parameters<typeof openProducts>[1];

/** Opens the coffee with its recipe, for a person with one outlet. */
async function openRecipe(options: Options = {}) {
  const page = openProducts(`/products/${milkCoffee.id}`, {
    products: [coffeeWithRecipe, ...ingredients],
    versions,
    outlets: [kemang],
    stockLevels: levels,
    ...options,
  });
  await screen.findByRole("region", { name: "Resep" });
  await page.untilIdle();
  return page;
}

/** The costs come last, after the outlets. */
const findShare = () => screen.findByText(/dari harga jual|tidak dilacak/);

/** What the lines show: the ingredient, its amount, and the unit with the cost. */
const lines = () =>
  inCard()
    .queryAllByRole("listitem")
    .map((line) => {
      const [name, typed] = [...line.querySelectorAll("input")].map(
        ({ value }) => value,
      );
      // The field draws the amount once more, to put the unit behind it.
      const rest = textOf(line)
        .replace(typed, "")
        .replace("Biaya", " ")
        .replace(/Hapus .*/, "");
      return [name, typed, rest];
    });

async function retype(user: UserEvent, control: HTMLElement, value: string) {
  await user.clear(control);
  await user.type(control, value);
}

const later = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000).toISOString();

/** Adds a line for an ingredient, and leaves the focus in its amount. */
async function addLine(user: UserEvent, { name }: { name: string }) {
  await user.click(button("Tambah bahan"));
  await user.keyboard(name);
  await user.click(await screen.findByRole("option", { name: RegExp(name) }));
  await user.click(field(`Jumlah ${name}`));
}

/** Refuses the next version, or lets its answer get lost. */
function refuseRecipe(answer: () => Response) {
  const tried: RecipeVersionCreate[] = [];
  apiServer.use(
    http.post<never, RecipeVersionCreate>(
      "/api/items/:itemId/recipe-versions",
      async ({ request }) => {
        tried.push(await request.json());
        return answer();
      },
      { once: true },
    ),
  );
  return tried;
}

const refusal = (code: ErrorCode, name?: string) => () =>
  fail(400, code, { field: name });

test("shows the recipe with what it costs", async () => {
  await openRecipe();
  await findShare();

  expect(inCard().getByText("Versi 3")).toBeInTheDocument();
  expect(card()).toHaveTextContent(
    "Bahan untuk 1 gelas. Setiap produk ini terjual, stok bahan baku berkurang sesuai resep. Versi 3 berlaku sejak 18 Des 2026,",
  );
  expect(lines()).toEqual([
    ["Biji kopi house blend", "18", "g Rp 4.680"],
    ["Cup plastik 16 oz", "1", "pcs Rp 850"],
    ["Es batu", "120", "g —"],
    ["Gula aren cair", "30", "ml Rp 1.350"],
    ["Susu UHT full cream", "150", "ml Rp 2.700"],
  ]);
  expect(card()).toHaveTextContent(
    "Biaya bahan per gelas44% dari harga jual Rp 22.000. Es batu tidak dilacak, jadi tidak dihitung.Rp 9.580",
  );
  expect(card()).toHaveTextContent(
    "Menyimpan perubahan resep membuat versi 4. Penjualan sebelumnya tetap memakai versi lama.",
  );
  const stock = screen.getByRole("checkbox", { name: "Lacak stok" });
  expect(stock).not.toBeChecked();
  expect(stock).toHaveAccessibleDescription(
    "Produk ini memakai resep, jadi stok bahan bakunya yang berkurang saat terjual.",
  );
});

test("nothing can be saved before the recipe has come", async () => {
  const answer = hold();
  openProducts(`/products/${milkCoffee.id}`, {
    products: [coffeeWithRecipe, ...ingredients],
    versions,
  });
  apiServer.use(
    http.get("/api/items/:itemId/recipe-versions", async () => {
      await answer.released;
    }),
  );
  const title = { level: 1, name: coffeeWithRecipe.name };
  await screen.findByRole("heading", title);

  expect(screen.getByText("Memuat")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Simpan perubahan" }),
  ).not.toBeInTheDocument();
  answer.release();

  await screen.findByRole("region", { name: "Resep" });
  expect(save()).toBeEnabled();
  expect(screen.queryByText("Memuat")).not.toBeInTheDocument();
});

test("a change of the recipe makes a version, and sends nothing else", async () => {
  const { user, sent } = await openRecipe();

  await retype(user, amount(milk), "1.150,5");
  await user.click(save());

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([
    {
      id: anyId,
      lines: [
        quantity(beans, "18"),
        quantity(cup, "1"),
        quantity(ice, "120"),
        quantity(palmSugar, "30"),
        quantity(milk, "1150.5"),
      ],
    },
  ]);
  expect(await inCard().findByText("Versi 4")).toBeInTheDocument();
  expect(card()).toHaveTextContent("membuat versi 5.");
  expect(amount(milk)).toHaveValue("1.150,5");
});

test("a change of the product makes no version", async () => {
  const { user, sent } = await openRecipe({
    products: [{ ...coffeeWithRecipe, isStocked: true }, ...ingredients],
  });

  await retype(user, field("Harga"), "24000");
  expect(card()).toHaveTextContent("40% dari harga jual Rp 24.000.");
  await user.click(save());

  await screen.findByText("Perubahan disimpan");
  // The box says that the ingredients count, and the stored value goes back.
  expect(sent).toMatchObject([{ price: 24_000, isStocked: true }]);
  expect(inCard().getByText("Versi 3")).toBeInTheDocument();
});

test("the product goes first and the recipe second", async () => {
  const { user, sent } = await openRecipe();

  await retype(user, field("Harga"), "24000");
  await retype(user, amount(beans), "20");
  await user.click(save());

  await waitFor(() => expect(sent).toHaveLength(2));
  expect(sent).toMatchObject([
    { price: 24_000 },
    { lines: expect.arrayContaining([quantity(beans, "20")]) as unknown },
  ]);
  expect(await screen.findAllByText("Perubahan disimpan")).toHaveLength(1);
});

test("a recipe without an answer stays as it was typed, and the product is not sent again", async () => {
  const { user, sent } = await openRecipe();
  const tried = refuseRecipe(() => HttpResponse.error());

  await retype(user, field("Harga"), "24000");
  await retype(user, amount(beans), "20,50");
  await user.click(save());

  expect(await screen.findByText(notSaved)).toBeInTheDocument();
  expect(field("Harga")).toHaveValue("Rp\u00a024.000");
  expect(amount(beans)).toHaveValue("20,5");
  await user.click(save());

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(screen.queryByText(notSaved)).not.toBeInTheDocument();
  expect(sent).toHaveLength(2);
  expect(sent[0]).toMatchObject({ price: 24_000 });
  // The same id, so that the API knows a version that it has stored already.
  expect(sent[1]).toEqual(tried[0]);
});

test("other lines after a lost answer are another version", async () => {
  const { user, sent } = await openRecipe();
  const tried = refuseRecipe(() => HttpResponse.error());
  await retype(user, amount(beans), "20");
  await user.click(save());
  await screen.findByText(notSaved);

  await retype(user, amount(beans), "21");
  await user.click(save());

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).not.toMatchObject({ id: tried[0]?.id });
});

test("a recipe that was stored without an answer can be taken back", async () => {
  const { user, sent, saveVersion } = await openRecipe();
  const tried = refuseRecipe(() => {
    saveVersion({ ...tried[0], itemId: milkCoffee.id });
    return HttpResponse.error();
  });
  await retype(user, amount(beans), "20");
  await user.click(save());
  await screen.findByText(notSaved);

  await retype(user, amount(beans), "18");
  await user.click(save());

  expect(await inCard().findByText("Versi 5")).toBeInTheDocument();
  expect(sent).toMatchObject([
    { lines: expect.arrayContaining([quantity(beans, "18")]) as unknown },
  ]);
});

test("an ingredient that is refused is marked in its line", async () => {
  const { user, sent } = await openRecipe();
  refuseRecipe(refusal("E-210007", "lines.3.ingredientId"));

  await retype(user, field("Harga"), "24000");
  await retype(user, amount(milk), "160");
  await user.click(save());

  const refused = selects()[3];
  await waitFor(() =>
    expect(refused).toHaveAccessibleDescription(
      "Bahan ini tidak bisa dipakai lagi. Pilih bahan lain.",
    ),
  );
  expect(refused).toHaveValue(palmSugar.name);
  await waitFor(() => expect(refused).toHaveFocus());
  await user.click(button(`Hapus ${palmSugar.name}`));
  await user.click(save());

  await screen.findByText("Perubahan disimpan");
  expect(sent).toMatchObject([
    { price: 24_000 },
    {
      lines: [
        quantity(beans, "18"),
        quantity(cup, "1"),
        quantity(ice, "120"),
        quantity(milk, "160"),
      ],
    },
  ]);
});

test.each<[ErrorCode, string]>([
  ["E-110011", "Peranmu tidak lagi bisa melakukan ini."],
  ["E-210007", "Ada bahan yang tidak bisa dipakai lagi. Pilih bahan lain."],
])("%s for the whole recipe keeps the lines", async (code, text) => {
  const { user } = await openRecipe();
  refuseRecipe(refusal(code));

  await retype(user, amount(beans), "20");
  await user.click(save());

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Produk tersimpan, resepnya belum");
  expect(alert).toHaveTextContent(text);
  expect(amount(beans)).toHaveValue("20");
  expect(screen.queryByText("Perubahan disimpan")).not.toBeInTheDocument();
});

test("a new line takes the focus and offers what is not used yet", async () => {
  const { user, sent } = await openRecipe();

  await user.click(button("Tambah bahan"));
  const added = selects().at(-1) as HTMLElement;
  await waitFor(() => expect(added).toHaveFocus());
  await user.keyboard("{ArrowDown}");
  // Not what other lines hold, and not what is archived.
  expect(
    screen.getAllByRole("option").map(({ textContent }) => textContent),
  ).toEqual(["Sirup karamel · ml"]);
  await user.click(screen.getByRole("option"));
  await user.type(amount(caramel), "0,5");
  await user.click(save());

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent).toMatchObject([
    { lines: expect.arrayContaining([quantity(caramel, "0.5")]) as unknown },
  ]);
  // By name, and not where it was added.
  expect(lines().map(([name]) => name)).toEqual([
    beans.name,
    cup.name,
    ice.name,
    palmSugar.name,
    caramel.name,
    milk.name,
  ]);
});

test("an archived ingredient stays in the recipe that has it", async () => {
  const { user, sent } = await openRecipe({
    versions: [
      recipeVersion(1, "2026-12-18T03:12:00.000Z", [
        quantity(matchaPowder, "12"),
      ]),
    ],
  });

  expect(lines()[0].slice(0, 2)).toEqual(["Bubuk matcha", "12"]);
  await retype(user, amount(matchaPowder), "15");
  await user.click(save());

  await waitFor(() =>
    expect(sent).toEqual([
      { id: anyId, lines: [quantity(matchaPowder, "15")] },
    ]),
  );
});

test("the focus stays among the lines when one goes away", async () => {
  const { user } = await openRecipe();

  await user.click(button(`Hapus ${palmSugar.name}`));
  expect(button(`Hapus ${milk.name}`)).toHaveFocus();
  await user.click(button(`Hapus ${milk.name}`));
  expect(button("Tambah bahan")).toHaveFocus();
  expect(lines()).toHaveLength(3);
});

test("a recipe without lines is a version too", async () => {
  const { user, sent } = await openRecipe({
    products: [{ ...coffeeWithRecipe, isStocked: true }, ...ingredients],
    versions: [
      recipeVersion(1, "2026-12-18T03:12:00.000Z", [quantity(beans, "18")]),
    ],
  });

  await user.click(button(`Hapus ${beans.name}`));
  expect(screen.getByRole("checkbox", { name: "Lacak stok" })).toBeChecked();
  await user.click(save());

  await screen.findByText("Perubahan disimpan");
  expect(sent).toEqual([{ id: anyId, lines: [] }]);
  expect(card()).toHaveTextContent("Belum ada resep.");
  expect(inCard().queryByText(/^Versi/)).not.toBeInTheDocument();
  expect(button("Riwayat versi")).toBeInTheDocument();
});

test("the first recipe of a product is version 1", async () => {
  const { user, sent } = await openRecipe({
    products: [milkCoffee, ...ingredients],
    versions: [],
  });
  expect(card()).toHaveTextContent(
    "Belum ada resep. Tambahkan bahan kalau produk ini dibuat dari bahan baku.",
  );
  expect(
    screen.queryByRole("button", { name: "Riwayat versi" }),
  ).not.toBeInTheDocument();

  await addLine(user, beans);
  await user.keyboard("18");
  expect(card()).toHaveTextContent(
    "Menyimpan resep ini membuat versi 1. Penjualan sebelumnya tidak ikut berubah.",
  );
  await user.click(save());

  await waitFor(() =>
    expect(sent).toEqual([{ id: anyId, lines: [quantity(beans, "18")] }]),
  );
  expect(await inCard().findByText("Versi 1")).toBeInTheDocument();
});

test("lines that are wrong send neither the product nor the recipe", async () => {
  const { user, sent } = await openRecipe();
  await retype(user, field("Harga"), "24000");
  await retype(user, amount(beans), "1.5");
  await user.clear(amount(cup));
  await user.click(button("Tambah bahan"));
  await user.click(save());

  await waitFor(() =>
    expect(amount(beans)).toHaveAccessibleDescription(
      /^Pakai koma untuk desimal/,
    ),
  );
  expect(amount(cup)).toHaveAccessibleDescription(/^Isi lebih dari 0\./);
  expect(selects().at(-1)).toHaveAccessibleDescription("Pilih bahan.");
  await waitFor(() => expect(amount(beans)).toHaveFocus());
  expect(sent).toEqual([]);
});

test("wrong lines show together with wrong fields", async () => {
  const { user, sent } = await openRecipe();
  await user.clear(field("Nama produk"));
  await user.clear(amount(cup));
  await user.click(save());

  await waitFor(() =>
    expect(field("Nama produk")).toHaveAccessibleDescription(
      "Tulis nama produk.",
    ),
  );
  expect(amount(cup)).toHaveAccessibleDescription(/^Isi lebih dari 0\./);
  await waitFor(() => expect(field("Nama produk")).toHaveFocus());
  expect(sent).toEqual([]);
});

test("the same amount in another way of writing makes no version", async () => {
  const { user, sent } = await openRecipe();

  await retype(user, amount(beans), "18,00");
  await user.click(save());

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([]);
  expect(amount(beans)).toHaveValue("18");
});

test("a line that is taken away and added again makes no version", async () => {
  const { user, sent } = await openRecipe();

  await user.click(button(`Hapus ${beans.name}`));
  await addLine(user, beans);
  await user.keyboard("18");
  await user.click(save());

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([]);
});

// So many lines take jsdom some seconds on a busy machine.
test(
  "a recipe takes at most 100 ingredients",
  { timeout: 20_000 },
  async () => {
    const many = Array.from({ length: 100 }, (_, index) => ({
      ingredientId: `x${index}`,
      quantity: "1",
    }));
    await openRecipe({
      versions: [recipeVersion(1, "2026-12-18T03:12:00.000Z", many)],
    });

    expect(button("Tambah bahan")).toBeDisabled();
  },
);

test("speaks of the unit that stands in the form", async () => {
  const { user } = await openRecipe();

  await retype(user, field("Satuan"), "porsi");

  expect(card()).toHaveTextContent("Bahan untuk 1 porsi.");
  expect(card()).toHaveTextContent("Biaya bahan per porsi");
});

test("a newer version replaces lines that nobody has touched", async () => {
  const { user, comeBackAt, saveVersion } = await openRecipe();
  const theirs = (milkAmount: string) => ({
    id: recipeVersion(Number(milkAmount), "", []).id,
    itemId: milkCoffee.id,
    lines: [quantity(milk, milkAmount)],
  });
  await retype(user, field("Harga"), "24000");
  saveVersion(theirs("60"));
  await comeBackAt(later(2));
  expect(lines()).toEqual([[milk.name, "60", "ml Rp 1.080"]]);
  expect(field("Harga")).toHaveValue("Rp\u00a024.000");

  await retype(user, amount(milk), "65");
  saveVersion(theirs("70"));
  await comeBackAt(later(2));
  expect(lines()).toEqual([[milk.name, "65", "ml Rp 1.170"]]);
  expect(field("Harga")).toHaveValue("Rp\u00a024.000");
});

test.each([
  ["a recipe", versions, "membuat versi 5."],
  ["a product without a recipe", [], "membuat versi 2."],
])(
  "%s counts on from what somebody else has saved meanwhile",
  async (_, stored, text) => {
    const { user, comeBackAt, saveVersion } = await openRecipe({
      versions: stored,
    });
    await addLine(user, caramel);
    saveVersion({
      id: recipeVersion(9, "", []).id,
      itemId: milkCoffee.id,
      lines: [quantity(milk, "70")],
    });
    await comeBackAt(later(2));

    expect(card()).toHaveTextContent(text);
  },
);

test.each([
  ["two outlets", { outlets: [bintaro, kemang] }],
  ["no right to see stock", { user: { permissions: without("stock.view") } }],
  ["no right to see costs", { user: { permissions: without("costs.view") } }],
  [
    "no right to see outlets",
    { user: { permissions: without("outlets.view") } },
  ],
])("with %s the recipe has no cost", async (_, options) => {
  const { asked } = await openRecipe(options);

  expect(lines()[0]).toEqual(["Biji kopi house blend", "18", "g"]);
  expect(card()).not.toHaveTextContent("Biaya");
  expect(asked.join()).not.toContain("stock-levels");
});

test("an outlet that is archived does not take the cost away", async () => {
  await openRecipe({ outlets: [{ ...bintaro, isActive: false }, kemang] });

  expect(await findShare()).toHaveTextContent(/^44% dari harga jual/);
});

test("counts only the ingredients that have a cost, and names the others", async () => {
  await openRecipe({
    stockLevels: [
      level(beans, "4250", { averageCostAmount: "260.5555" }),
      level(cup, "0"),
    ],
  });
  await findShare();

  expect(lines().map((line) => line.at(-1))).toEqual([
    "g Rp 4.690",
    "pcs —",
    "g —",
    "ml —",
    "ml —",
  ]);
  expect(card()).toHaveTextContent(
    "21% dari harga jual Rp 22.000. Es batu tidak dilacak, jadi tidak dihitung. Cup plastik 16 oz, Gula aren cair, dan Susu UHT full cream belum punya harga beli, jadi tidak dihitung.Rp 4.690",
  );
});

test("the typed cost counts for an ingredient before its first goods", async () => {
  const typed = new Map([
    [beans.id, "200"],
    [cup.id, "850"],
    [milk.id, "0"],
  ]);
  const typedIngredients = ingredients.map((item) => ({
    ...item,
    costAmount: typed.get(item.id) ?? null,
  }));
  await openRecipe({
    products: [coffeeWithRecipe, ...typedIngredients],
    // The cup and the milk have no level yet.
    stockLevels: [level({ ...beans, costAmount: "200" }, "0")],
  });
  await findShare();

  expect(lines().map((line) => line.at(-1))).toEqual([
    "g Rp 3.600",
    "pcs Rp 850",
    "g —",
    "ml —",
    "ml Rp 0",
  ]);
  expect(card()).toHaveTextContent(
    "Gula aren cair belum punya harga beli, jadi tidak dihitung.Rp 4.450",
  );
});

const noSum =
  "Biaya bahan per gelasEs batu tidak dilacak, jadi tidak dihitung.–";

test("there is no sum while an amount that counts cannot be read", async () => {
  const { user } = await openRecipe();
  await findShare();

  await user.clear(amount(beans));
  expect(lines()[0]).toEqual(["Biji kopi house blend", "", "g –"]);
  expect(card()).toHaveTextContent(noSum);
  await user.type(amount(beans), "18.5");
  await user.tab();
  expect(card()).toHaveTextContent(noSum);

  await retype(user, amount(beans), "18");
  // Neither an ingredient that is not tracked nor a line without one counts.
  await user.clear(amount(ice));
  await user.click(button("Tambah bahan"));
  expect(card()).toHaveTextContent("tidak dihitung.Rp 9.580");
});

test("there is no sum with an ingredient beyond those that are read", async () => {
  await openRecipe({
    products: [
      coffeeWithRecipe,
      ...ingredients.filter(({ id }) => id !== beans.id),
    ],
  });
  await findShare();

  expect(card()).toHaveTextContent(noSum);
});

test("an ingredient without goods stays without a cost while the page asks again", async () => {
  const answer = hold();
  const { asked, comeBackAt } = await openRecipe({
    stockLevels: [level(beans, "4250", { averageCostAmount: "260" })],
  });
  await findShare();
  const address = `/api/outlets/${kemang.id}/stock-levels/${cup.id}`;
  apiServer.use(
    http.get(address, async () => {
      await answer.released;
      return fail(404, "E-220001");
    }),
  );

  asked.length = 0;
  void comeBackAt(later(2));
  await waitFor(() => expect(asked).toContain(address));

  expect(lines()[1]).toEqual(["Cup plastik 16 oz", "1", "pcs —"]);
  expect(await findShare()).toHaveTextContent(/Cup plastik 16 oz.*harga beli/);
  answer.release();
});

test("a cost that did not come is no cost of zero", async () => {
  const opening = openRecipe();
  apiServer.use(
    http.get(`/api/outlets/:outletId/stock-levels/${beans.id}`, () =>
      fail(403, "E-110011"),
    ),
  );
  await opening;

  expect(await findShare()).toHaveTextContent(/^Es batu/);
  expect(lines()[0]).toEqual(["Biji kopi house blend", "18", "g –"]);
});

test("a free product has a cost and no share", async () => {
  await openRecipe({
    products: [{ ...coffeeWithRecipe, price: 0 }, ...ingredients],
  });

  expect(await findShare()).toHaveTextContent(/^Es batu/);
  expect(card()).toHaveTextContent("Rp 9.580");
});

test.each(["/api/items/:itemId/recipe-versions", "/api/items"])(
  "a recipe can be asked for again without losing input: %s",
  async (url) => {
    const { user, sent } = openProducts(`/products/${milkCoffee.id}`, {
      products: [coffeeWithRecipe, ...ingredients],
      versions,
    });
    apiServer.use(http.get(url, () => fail(403, "E-110011"), { once: true }));
    await screen.findByText("Resep belum bisa dibuka");
    expect(
      screen.getByRole("checkbox", { name: "Lacak stok" }),
    ).toHaveAccessibleDescription(/^Produk ini memakai resep/);
    await retype(user, field("Harga"), "24000");
    await user.click(inCard().getByRole("button", { name: "Coba lagi" }));

    await waitFor(() =>
      expect(lines().map(([name]) => name)).toEqual([
        beans.name,
        cup.name,
        ice.name,
        palmSugar.name,
        milk.name,
      ]),
    );
    expect(inCard().getByRole("heading", { name: "Resep" })).toHaveFocus();
    expect(field("Harga")).toHaveValue("Rp\u00a024.000");
    await retype(user, field("Harga"), "22000");
    // Nothing is typed any more, so nobody is asked.
    const page = within(screen.getByRole("main"));
    await user.click(page.getByRole("link", { name: "Produk" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Produk" }),
    ).toBeInTheDocument();
    expect(sent).toEqual([]);
  },
);

test("a product that never had a recipe tracks its stock without the answer", async () => {
  openProducts(`/products/${milkCoffee.id}`);
  apiServer.use(
    http.get("/api/items/:itemId/recipe-versions", () => fail(403, "E-110011")),
  );
  await screen.findByText("Resep belum bisa dibuka");

  expect(
    screen.getByRole("checkbox", { name: "Lacak stok" }),
  ).toHaveAccessibleDescription(/^Stok berkurang/);
});

test("a role for recipes changes them and nothing else", async () => {
  const { user, sent } = await openRecipe({
    user: { permissions: without("catalogue.manage") },
  });

  expect(field("Harga")).toHaveAttribute("readonly");
  expect(
    screen.queryByRole("button", { name: "Arsipkan" }),
  ).not.toBeInTheDocument();
  await retype(user, amount(beans), "20");
  await user.click(save());

  await screen.findByText("Perubahan disimpan");
  expect(sent).toMatchObject([
    { lines: expect.arrayContaining([quantity(beans, "20")]) as unknown },
  ]);
});

test.each([
  [
    "a role for products",
    { user: { permissions: without("recipes.manage") } },
    false,
  ],
  ["somebody of some outlets", { hasAllOutlets: false }, true],
])("%s reads the recipe and cannot change it", async (_, options, isLocked) => {
  await openRecipe(options);

  expect(amount(beans)).toHaveAttribute("readonly");
  expect(field("Harga").hasAttribute("readonly")).toBe(isLocked);
  for (const name of ["Tambah bahan", `Hapus ${beans.name}`]) {
    expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  }
  expect(card()).not.toHaveTextContent("Menyimpan");
  expect(button("Riwayat versi")).toBeInTheDocument();
});

test("in a business that does not pay the recipe is locked", async () => {
  await openRecipe({ isReadOnly: true });

  expect(amount(beans)).toHaveAttribute("readonly");
  expect(button("Tambah bahan")).toBeDisabled();
  expect(button(`Hapus ${beans.name}`)).toBeDisabled();
});
