import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type { RecipeVersionCreate } from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import {
  beans,
  ice,
  ingredients,
  milk,
  palmSugar,
} from "../../testing/ingredients.ts";
import { textOf } from "../../testing/open-home.tsx";
import { openProducts } from "../../testing/open-products.ts";
import { without } from "../../testing/permissions.ts";
import { milkCoffee } from "../../testing/products.ts";
import {
  coffeeWithRecipe,
  quantity,
  recipeVersion,
  versions,
} from "../../testing/recipes.ts";

const card = () => screen.getByRole("region", { name: "Resep" });
const drawer = () => screen.getByRole("dialog", { name: "Riwayat resep" });
const button = (name: string) => screen.getByRole("button", { name });
const toast = "Versi 2 dipakai lagi sebagai versi 4";

type Options = Parameters<typeof openProducts>[1];

/** Opens the history of the recipe of the coffee. */
async function openHistory(options: Options = {}) {
  const page = openProducts(`/products/${milkCoffee.id}`, {
    products: [coffeeWithRecipe, ...ingredients],
    versions,
    ...options,
  });
  await page.user.click(
    await screen.findByRole("button", { name: "Riwayat versi" }),
  );
  return page;
}

/** What a card says, without the time, which is that of the browser. */
const cards = () =>
  within(drawer())
    .queryAllByRole("listitem")
    .map((item) => {
      const [title, _time, ...rest] = [...item.children].map(textOf);
      return [title, ...rest];
    });

const findCard = async (version: number) =>
  within(
    (
      await within(drawer()).findByRole("heading", { name: `Versi ${version}` })
    ).closest("li") as HTMLElement,
  );

test("shows every version with what it changed", async () => {
  await openHistory();
  await findCard(1);

  expect(cards()).toEqual([
    [
      "Versi 3Dipakai",
      "Biji kopi house blend 18 g · Cup plastik 16 oz 1 pcs · Es batu 120 g · Gula aren cair 30 ml · Susu UHT full cream 150 ml",
      "Perubahan: Susu UHT full cream 180 ml jadi 150 ml",
    ],
    [
      "Versi 2",
      "Biji kopi house blend 18 g · Cup plastik 16 oz 1 pcs · Es batu 120 g · Gula aren cair 30 ml · Susu UHT full cream 180 ml",
      "Perubahan: Tambah Cup plastik 16 oz 1 pcs",
      "Pakai lagi",
    ],
    [
      "Versi 1",
      "Biji kopi house blend 18 g · Es batu 120 g · Gula aren cair 30 ml · Susu UHT full cream 180 ml",
      "Perubahan: Resep pertama",
      "Pakai lagi",
    ],
  ]);
  expect(drawer()).toHaveTextContent(
    "Es Kopi Susu Gula Aren. Versi lama tidak bisa diubah. Untuk kembali, pakai lagi versi lama sebagai versi baru.",
  );
  expect(drawer()).toHaveTextContent("18 Des 2026,");
});

test("an old version comes back as a new one", async () => {
  const { user, sent } = await openHistory();
  const reuse = (await findCard(2)).getByRole("button");
  expect(reuse).toHaveAccessibleDescription("Versi 2");

  await user.click(reuse);

  expect(await screen.findByText(toast)).toBeInTheDocument();
  expect(sent).toEqual([
    { id: expect.any(String) as string, lines: versions[1]?.lines },
  ]);
  await waitFor(() => expect(cards()).toHaveLength(4));
  expect(cards()[0][0]).toBe("Versi 4Dipakai");
  await user.click(within(drawer()).getAllByRole("button").at(-1)!);
  await waitFor(() => expect(button("Riwayat versi")).toHaveFocus());
  expect(card()).toHaveTextContent("Versi 4");
  expect(
    screen.getByRole("textbox", { name: `Jumlah ${milk.name}` }),
  ).toHaveValue("180");
});

test("a version that got no answer is not made twice", async () => {
  const { user, sent } = await openHistory();
  const tried: RecipeVersionCreate[] = [];
  apiServer.use(
    http.post<never, RecipeVersionCreate>(
      "/api/items/:itemId/recipe-versions",
      async ({ request }) => {
        tried.push(await request.json());
        return HttpResponse.error();
      },
      { once: true },
    ),
  );

  await user.click((await findCard(2)).getByRole("button"));
  expect(
    await within(drawer()).findByText(
      "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
    ),
  ).toBeInTheDocument();
  await user.click((await findCard(2)).getByRole("button"));

  expect(await screen.findByText(toast)).toBeInTheDocument();
  expect(sent).toEqual(tried);
});

/** From now on the versions are not read again before the test says so. */
function holdVersions() {
  const answer = hold();
  apiServer.use(
    http.get("/api/items/:itemId/recipe-versions", () =>
      answer.released.then(() => undefined),
    ),
  );
  return answer;
}

const titles = () => cards().map(([title]) => title);

test("the new version stands on top before the list is read again", async () => {
  const { user } = await openHistory();
  const reuse = (await findCard(2)).getByRole("button");
  const answer = holdVersions();

  await user.click(reuse);

  await screen.findByText(toast);
  expect(titles()).toEqual(["Versi 4Dipakai", "Versi 3", "Versi 2", "Versi 1"]);
  answer.release();
});

test("a version that was stored without an answer keeps its place", async () => {
  const { user, saveVersion } = await openHistory();
  const itemId = milkCoffee.id;
  apiServer.use(
    http.post<never, RecipeVersionCreate>(
      "/api/items/:itemId/recipe-versions",
      async ({ request }) => {
        saveVersion({ ...(await request.json()), itemId });
        // Somebody else follows at once.
        const { id } = recipeVersion(5, "", []);
        saveVersion({ id, itemId, lines: [quantity(beans, "20")] });
        return HttpResponse.error();
      },
      { once: true },
    ),
  );
  await user.click((await findCard(2)).getByRole("button"));
  const inOrder = [
    "Versi 5Dipakai",
    "Versi 4",
    "Versi 3",
    "Versi 2",
    "Versi 1",
  ];
  await waitFor(() => expect(titles()).toEqual(inOrder));
  const answer = holdVersions();

  await user.click((await findCard(2)).getByRole("button"));

  await screen.findByText(toast);
  expect(titles()).toEqual(inOrder);
  answer.release();
});

test("another version waits until the first one has its answer", async () => {
  const { user, sent } = await openHistory();
  const answer = hold();
  apiServer.use(
    http.post("/api/items/:itemId/recipe-versions", () =>
      answer.released.then(() => undefined),
    ),
  );

  await user.click((await findCard(2)).getByRole("button"));
  await user.click((await findCard(1)).getByRole("button"));
  answer.release();

  expect(await screen.findByText(toast)).toBeInTheDocument();
  expect(sent).toMatchObject([{ lines: versions[1]?.lines }]);
});

test("a version with an ingredient that is gone says why it cannot come back", async () => {
  const { user } = await openHistory();
  apiServer.use(
    http.post("/api/items/:itemId/recipe-versions", () =>
      fail(400, "E-210007", { field: "lines.0.ingredientId" }),
    ),
  );

  await user.click((await findCard(1)).getByRole("button"));

  const alert = await within(drawer()).findByRole("alert");
  expect(alert).toHaveTextContent("Versi ini belum dipakai lagi");
  expect(alert).toHaveTextContent(
    "Ada bahan di versi ini yang tidak bisa dipakai lagi.",
  );
});

test("lines that are typed come first", async () => {
  const page = openProducts(`/products/${milkCoffee.id}`, {
    products: [coffeeWithRecipe, ...ingredients],
    versions,
  });
  const { user, sent } = page;
  await user.click(
    await screen.findByRole("button", { name: `Hapus ${ice.name}` }),
  );
  await user.click(button("Riwayat versi"));

  const reuse = (await findCard(2)).getByRole("button");
  await user.click(reuse);

  expect(reuse).toHaveAccessibleDescription(
    "Versi 2 Simpan dulu perubahan resepnya.",
  );
  expect(sent).toEqual([]);
});

test("a price that is typed stays when an old version comes back", async () => {
  const { user } = await openHistory();
  await user.click(within(drawer()).getAllByRole("button")[0]);
  const price = screen.getByRole("textbox", { name: "Harga" });
  await user.clear(price);
  await user.type(price, "24000");
  await user.click(button("Riwayat versi"));

  await user.click((await findCard(2)).getByRole("button"));

  await screen.findByText(toast);
  expect(price).toHaveValue("Rp\u00a024.000");
});

test("says when a recipe went away and came back", async () => {
  await openHistory({
    versions: [
      recipeVersion(3, "2026-12-18T03:12:00.000Z", [quantity(palmSugar, "5")]),
      recipeVersion(2, "2026-12-02T01:40:00.000Z", []),
      recipeVersion(1, "2026-11-20T12:05:00.000Z", [quantity(beans, "18")]),
    ],
  });
  await findCard(1);

  expect(cards()).toEqual([
    [
      "Versi 3Dipakai",
      "Gula aren cair 5 ml",
      "Perubahan: Tambah Gula aren cair 5 ml",
    ],
    ["Versi 2", "Tanpa bahan", "Perubahan: Resep dihapus", "Pakai lagi"],
    [
      "Versi 1",
      "Biji kopi house blend 18 g",
      "Perubahan: Resep pertama",
      "Pakai lagi",
    ],
  ]);
});

test("the last card of a part waits for the version before it", async () => {
  const many = Array.from({ length: 45 }, (_, index) =>
    recipeVersion(45 - index, "2026-12-18T03:12:00.000Z", [
      quantity(beans, String(45 - index)),
    ]),
  );
  const { user } = await openHistory({ versions: many });
  await findCard(45);
  expect(cards()).toHaveLength(19);

  await user.click(button("Muat lebih banyak"));
  await waitFor(() => expect(cards()).toHaveLength(39));
  expect(cards()[19]).toContain(
    "Perubahan: Biji kopi house blend 25 g jadi 26 g",
  );
  await user.click(button("Muat lebih banyak"));
  await waitFor(() => expect(cards()).toHaveLength(45));
  expect(cards().at(-1)).toContain("Perubahan: Resep pertama");
  expect(
    screen.queryByRole("button", { name: "Muat lebih banyak" }),
  ).not.toBeInTheDocument();
});

test("a history that did not come can be asked for again", async () => {
  const page = openProducts(`/products/${milkCoffee.id}`, {
    products: [coffeeWithRecipe, ...ingredients],
    versions,
  });
  const { user } = page;
  const open = await screen.findByRole("button", { name: "Riwayat versi" });
  await page.untilIdle();
  apiServer.use(
    http.get(
      "/api/items/:itemId/recipe-versions",
      () => fail(403, "E-110011"),
      { once: true },
    ),
  );

  await user.click(open);
  await within(drawer()).findByText("Riwayat resep belum bisa dibuka");
  await user.click(button("Coba lagi"));

  await findCard(1);
  expect(cards()).toHaveLength(3);
  // The button is gone. The text above the versions has the focus.
  expect(screen.getByText(/Versi lama tidak bisa diubah/)).toHaveFocus();
});

test.each([
  [
    "a role that only reads",
    { user: { permissions: without("recipes.manage") } },
  ],
  ["a business that does not pay", { isReadOnly: true }],
])("%s reads the history", async (_, options) => {
  await openHistory(options);
  await findCard(1);

  expect(cards()).toHaveLength(3);
  expect(
    screen.queryByRole("button", { name: "Pakai lagi" }),
  ).not.toBeInTheDocument();
});
