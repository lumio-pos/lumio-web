import { act, screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http } from "msw";
import { expect, test } from "vitest";
import type { StockCountCreate } from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { textOf } from "../../testing/open-home.tsx";
import { openStock } from "../../testing/open-stock.ts";
import { bintaro, kemang, sudirman } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import { session } from "../../testing/session.ts";
import { endSession, signIn } from "../../testing/signed-in.ts";
import {
  beans,
  bottledTea,
  caramel,
  cup,
  ice,
  items,
  level,
  levels,
  listLevels,
  milk,
  outlets,
  palmSugar,
  pastry,
  water,
} from "../../testing/stock.ts";

type Named = { name: string; unit: string };

const url = `/stock/counts/new?outletId=${kemang.id}`;
const addressOf = ({ id }: { id: string }) => `/api/outlets/${id}/stock-counts`;
const levelsAddress = "/api/outlets/:outletId/stock-levels";

const labelOf = ({ name, unit }: Named) => `Jumlah ${name} (${unit})`;
const field = (item: Named) =>
  screen.getByRole("textbox", { name: labelOf(item) });
const findField = (item: Named) =>
  screen.findByRole("textbox", { name: labelOf(item) });
const lineOf = (item: Named) =>
  textOf(field(item).closest("li") as HTMLElement);
/** The items that the list shows, from the top. */
const shown = () =>
  screen
    .getAllByRole("textbox", { name: /^Jumlah / })
    .map((input) => input.closest("li")?.querySelector("p")?.textContent);
const search = () => screen.getByRole("searchbox", { name: "Cari item" });
/** With Enter, which a scanner sends too, the list does not wait. */
async function searchFor(user: UserEvent, text: string) {
  await user.clear(search());
  await user.paste(text);
  await user.keyboard("{Enter}");
}

const apply = () => screen.getByRole("button", { name: "Terapkan opname" });
const findQuestion = (count: number) =>
  screen.findByRole("alertdialog", {
    name: `Terapkan opname ke ${count} item?`,
  });
async function confirm(user: UserEvent) {
  await user.click(apply());
  const question = await screen.findByRole("alertdialog");
  await user.click(within(question).getByRole("button", { name: "Terapkan" }));
}
const findResult = () => screen.findByText(/· diterapkan /);

async function fill(user: UserEvent, item: Named, quantity: string) {
  await user.clear(field(item));
  await user.paste(quantity);
}

/** Opens the page with two items counted: one less and one more than recorded. */
async function openFilled(
  ...[address = url, stock]: Parameters<typeof openStock> | []
) {
  const page = openStock(address, stock);
  await findField(beans);
  await fill(page.user, beans, "4.100");
  await fill(page.user, milk, "2000");
  return page;
}

test("replaces what is recorded with what was counted, and shows what it found", async () => {
  const { user, router, written } = openStock(
    `/stock/counts?outletId=${kemang.id}`,
  );
  await user.click(await screen.findByRole("link", { name: "Mulai opname" }));
  await findField(beans);
  expect(document.title).toBe("Stock opname · Lumio");
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
  // The ingredients first, as whoever counts them stands in the kitchen.
  expect(shown()).toEqual(
    [beans, cup, palmSugar, milk, water, pastry, bottledTea].map(
      ({ name }) => name,
    ),
  );

  await user.click(
    screen.getByRole("textbox", { name: "Nama opname (opsional)" }),
  );
  await user.paste(" Opname mingguan ");
  await fill(user, beans, "4.100");
  await fill(user, cup, "0");
  await fill(user, milk, "1.800,5");
  await fill(user, bottledTea, "30");

  expect(lineOf(beans)).toContain("Tercatat sekarang 4.250 g");
  expect(lineOf(beans)).toContain("Selisih −150 g");
  expect(lineOf(cup)).toContain("Selisih +24 pcs");
  expect(lineOf(milk)).toContain("Selisih +0,5 ml");
  expect(lineOf(bottledTea)).toMatch(/Selisih 0$/);
  expect(lineOf(water)).toMatch(/Selisih —$/);
  expect(screen.getByText("4 dari 7 item diisi")).toBeInTheDocument();
  expect(
    screen.getByText("4 item dihitung · 3 item tidak diubah"),
  ).toBeInTheDocument();
  expect(screen.getByText("−Rp 18.591")).toBeInTheDocument();

  await user.click(apply());
  const question = await findQuestion(4);
  expect(textOf(question)).toContain(
    "Stok tercatat diganti dengan jumlah yang kamu hitung. Selisih −Rp 18.591 dicatat di riwayat dan tidak bisa dibatalkan.",
  );
  expect(written).toEqual([]);
  await user.click(within(question).getByRole("button", { name: "Terapkan" }));

  expect(await findResult()).toBeInTheDocument();
  expect(written).toMatchObject([
    {
      path: addressOf(kemang),
      body: {
        name: "Opname mingguan",
        lines: [
          { itemId: beans.id, countedQuantity: "4100" },
          { itemId: cup.id, countedQuantity: "0" },
          { itemId: milk.id, countedQuantity: "1800.5" },
          { itemId: bottledTea.id, countedQuantity: "30" },
        ],
      },
    },
  ]);
  const { id } = written[0].body as StockCountCreate;
  expect(router.state.location.href).toBe(
    `/stock/counts/${id}?outletId=${kemang.id}`,
  );
  expect(
    screen.getByRole("heading", { level: 1, name: "Opname mingguan" }),
  ).toBeInTheDocument();

  // Back leads to the list with the new count, and not to an empty form.
  act(() => router.history.back());
  await waitFor(() => expect(screen.getAllByRole("rowheader")).toHaveLength(5));
  expect(router.state.location.href).toBe(
    `/stock/counts?outletId=${kemang.id}`,
  );
});

test("an item that is left empty does not change", async () => {
  const { user, router, written } = openStock(url);
  await findField(beans);
  await fill(user, pastry, "0");
  // Typed and taken out again.
  await fill(user, milk, "5");
  await user.clear(field(milk));
  await confirm(user);

  await findResult();
  expect(written).toMatchObject([
    { body: { lines: [{ itemId: pastry.id, countedQuantity: "0" }] } },
  ]);
  await act(() =>
    router.navigate({ to: "/stock", search: { outletId: kemang.id } }),
  );
  const findRow = ({ name }: Named) =>
    screen.findByRole("row", { name: new RegExp(name) });
  expect(textOf(await findRow(milk))).toContain("1.800 ml");
  expect(textOf(await findRow(beans))).toContain("4.250 g");
  expect(textOf(await findRow(pastry))).toContain("0 pcs");
});

test("what never came in can be counted, and what nobody tracks cannot", async () => {
  const { user, written } = openStock(url, {
    items: [...items, caramel, ice],
    levels: [...levels, level(ice, "900")],
  });
  await findField(caramel);
  expect(shown()).not.toContain(ice.name);
  expect(lineOf(caramel)).toContain("Tercatat sekarang 0 ml");

  await fill(user, caramel, "750");
  expect(lineOf(caramel)).toContain("Selisih +750 ml");
  await confirm(user);
  await findResult();
  expect(written).toMatchObject([
    { body: { lines: [{ itemId: caramel.id, countedQuantity: "750" }] } },
  ]);
});

test("both lists are read to their end, however long they are", async () => {
  openStock(url);
  // One row a page stands for 200, and the sixth page is the last.
  const isLast = (request: Request) =>
    new URL(request.url).searchParams.get("page") === "6";
  const total = 1200;
  apiServer.use(
    http.get("/api/items", ({ request }) =>
      ok(isLast(request) ? [caramel] : [], { total }),
    ),
    http.get(levelsAddress, ({ request }) =>
      ok(isLast(request) ? [level(milk, "1800")] : [], { total }),
    ),
  );

  expect(await findField(caramel)).toBeInTheDocument();
  expect(field(milk)).toBeInTheDocument();
});

test("the search only hides lines, and also takes a whole barcode", async () => {
  const { user, asked, untilIdle } = await openFilled();
  await untilIdle();
  const before = asked.length;

  await searchFor(user, "SUSU");
  expect(shown()).toEqual([milk.name]);
  expect(screen.getByText("2 dari 7 item diisi")).toBeInTheDocument();

  await searchFor(user, `${bottledTea.barcode}`);
  expect(shown()).toEqual([bottledTea.name]);

  await searchFor(user, "kopi luwak");
  expect(screen.queryByRole("textbox", { name: /^Jumlah / })).toBeNull();
  expect(
    screen.getByRole("heading", { name: "Item tidak ditemukan" }),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Hapus filter" }));

  expect(shown()).toHaveLength(7);
  expect(field(beans)).toHaveValue("4.100");
  expect(screen.getByRole("heading", { name: "Item" })).toHaveFocus();
  // The page has all lines already.
  expect(asked).toHaveLength(before);
});

test.each([
  ["1.5", "Pakai koma untuk desimal, misalnya 1,5."],
  ["-2", "Jumlah tidak bisa minus."],
])(
  "%s is shown where it stands, also when the search hides it",
  async (typed, message) => {
    const { user, asked } = await openFilled();
    await fill(user, beans, typed);
    await searchFor(user, "susu");
    await user.click(apply());

    expect(await findField(beans)).toHaveFocus();
    expect(field(beans)).toHaveValue(typed);
    expect(field(beans)).toHaveAccessibleDescription(message);
    expect(field(milk)).not.toHaveAccessibleDescription();
    expect(search()).toHaveValue("");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(asked).not.toContain(addressOf(kemang));

    await fill(user, beans, "1,5");
    expect(field(beans)).not.toHaveAccessibleDescription();
  },
);

test("a search that was just typed does not hide the line that is wrong", async () => {
  const { user } = await openFilled();
  await fill(user, beans, "1.5");
  await user.click(search());
  await user.paste("susu");
  await user.click(apply());
  await waitFor(() => expect(field(beans)).toHaveFocus());

  // Longer than the search waits for the next key.
  await act(() => new Promise((done) => setTimeout(done, 400)));
  expect(field(beans)).toHaveFocus();
  expect(search()).toHaveValue("");
});

test("a count without a number and a name that is too long are not sent", async () => {
  const { user, asked } = openStock(url);
  await findField(beans);
  await user.click(apply());
  expect(field(beans)).toHaveFocus();
  expect(field(beans)).toHaveAccessibleDescription(
    "Isi jumlah minimal satu item.",
  );

  const name = screen.getByRole("textbox", { name: "Nama opname (opsional)" });
  await user.click(name);
  await user.paste("a".repeat(101));
  await fill(user, milk, "5");
  await user.click(apply());
  await waitFor(() => expect(name).toHaveFocus());
  expect(name).toHaveAccessibleDescription(
    "Nama terlalu panjang. Pakai maksimal 100 karakter.",
  );
  expect(field(beans)).not.toHaveAccessibleDescription();
  expect(asked).not.toContain(addressOf(kemang));
});

test("Enter goes to the next line that is shown, and never applies the count", async () => {
  const { user, asked } = await openFilled();
  await user.click(field(palmSugar));
  // The number that stands there is replaced, and does not get one more digit.
  await user.keyboard("5{Enter}7");
  expect(field(milk)).toHaveFocus();
  expect(field(milk)).toHaveValue("7");

  await searchFor(user, "600 ml");
  expect(search()).toHaveFocus();
  await searchFor(user, "0 ml");
  expect(shown()).toEqual([water.name, bottledTea.name]);
  await user.click(field(water));
  await user.keyboard("{Enter}");
  expect(field(bottledTea)).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(field(bottledTea)).toHaveFocus();

  await user.click(
    screen.getByRole("textbox", { name: "Nama opname (opsional)" }),
  );
  await user.keyboard("Rak depan{Enter}");
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(asked).not.toContain(addressOf(kemang));
});

test("before the first goods the question says the same difference as the result", async () => {
  const { user } = await openFilled(url, {
    // The milk never came in.
    levels: [level({ ...beans, costAmount: "260" }, "4250")],
    items: [
      { ...beans, costAmount: "260" },
      { ...milk, costAmount: "18" },
      caramel,
    ],
  });
  // Nobody knows the cost of this one.
  await fill(user, caramel, "3");
  await user.click(apply());
  const question = await findQuestion(3);

  // 150 g less at Rp 260, and 2.000 ml more at Rp 18.
  expect(textOf(question)).toContain("Selisih −Rp 3.000");
  await user.click(within(question).getByRole("button", { name: "Terapkan" }));
  await findResult();
  expect(screen.getByText("−Rp 3.000")).toBeInTheDocument();
});

test("another outlet keeps what is typed and shows its own stock", async () => {
  const { user, router, written } = await openFilled(url, {
    levels: [
      ...levels,
      level(beans, "1000", { outlet: sudirman, averageCostAmount: "300" }),
    ],
  });
  await user.click(screen.getByRole("button", { name: /Outlet$/ }));
  await user.click(await screen.findByRole("option", { name: sudirman.name }));

  await waitFor(() =>
    expect(lineOf(beans)).toContain("Tercatat sekarang 1.000 g"),
  );
  expect(field(beans)).toHaveValue("4.100");
  expect(lineOf(beans)).toContain("Selisih +3.100 g");
  // Nothing of it ever came into this outlet.
  expect(lineOf(milk)).toContain("Selisih +2.000 ml");
  await confirm(user);

  await findResult();
  expect(written.map(({ path }) => path)).toEqual([addressOf(sudirman)]);
  expect(router.state.location.search).toEqual({ outletId: sudirman.id });
});

test("another outlet that comes first later does not get the count", async () => {
  const { user, comeBackAt, written } = await openFilled("/stock/counts/new");
  const ampera = {
    ...bintaro,
    id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c99",
    name: "Kopi Senja · Ampera",
  };
  const all = [ampera, ...outlets];
  apiServer.use(http.get("/api/outlets", () => ok(all, { total: all.length })));
  await comeBackAt("2026-12-20T09:00:00.000Z");
  expect(screen.getByRole("button", { name: /Outlet$/ })).toHaveTextContent(
    bintaro.name,
  );

  await confirm(user);
  await findResult();
  expect(written.map(({ path }) => path)).toEqual([addressOf(bintaro)]);
});

test("the question counts with the stock of now, and can be answered with no", async () => {
  const { user, written } = await openFilled();
  // One coffee was sold since the page has opened.
  const sold = levels.map((each) =>
    each.itemId === beans.id ? { ...each, onHand: "4232" } : each,
  );
  apiServer.use(
    http.get(levelsAddress, ({ request }) => {
      const { result, meta } = listLevels(sold, new URL(request.url));
      return ok(result, meta);
    }),
  );
  await user.click(apply());
  const question = await findQuestion(2);
  await waitFor(() => expect(textOf(question)).toContain("Selisih −Rp 30.720"));

  await user.click(within(question).getByRole("button", { name: "Batal" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(lineOf(beans)).toContain("Selisih −132 g");
  expect(field(beans)).toHaveValue("4.100");
  expect(written).toEqual([]);
});

test("an answer that gets lost never applies the count twice", async () => {
  const { user, written, loseNextAnswer } = await openFilled();
  loseNextAnswer();
  await confirm(user);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio.",
  );
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(field(beans)).toHaveValue("4.100");

  await confirm(user);
  await findResult();
  expect(written).toHaveLength(1);
});

test("what changed after a lost answer is not applied on top of it", async () => {
  const { user, written, loseNextAnswer } = await openFilled();
  loseNextAnswer();
  await confirm(user);
  await screen.findByRole("alert");
  await user.click(screen.getByRole("button", { name: /Outlet$/ }));
  await user.click(await screen.findByRole("option", { name: bintaro.name }));
  await findField(beans);
  await confirm(user);

  expect(
    await screen.findByText(
      "Catatan ini sudah tersimpan dengan isian sebelumnya. Periksa di Riwayat sebelum mencatat lagi.",
    ),
  ).toBeInTheDocument();
  // It stands in the history of the outlet that the first try was for.
  expect(screen.getByRole("link", { name: "Lihat riwayat" })).toHaveAttribute(
    "href",
    `/stock/history?outletId=${kemang.id}`,
  );
  expect(written.map(({ path }) => path)).toEqual([addressOf(kemang)]);
});

test.each([
  [
    "E-220003",
    "countedQuantity",
    "Jumlah ini tidak bisa dicatat. Periksa lagi angkanya.",
  ],
  [
    "E-220001",
    "itemId",
    "Item ini tidak ditemukan lagi. Kosongkan jumlahnya untuk melanjutkan.",
  ],
  [
    "E-220002",
    "itemId",
    "Item ini tidak dilacak stoknya. Nyalakan Lacak stok di halaman Produk. Kosongkan jumlahnya untuk melanjutkan.",
  ],
] as const)(
  "%s lands on its line, also with empty lines before it",
  async (code, part, message) => {
    const { user, written } = await openFilled();
    apiServer.use(
      http.post(
        addressOf(kemang),
        () => fail(409, code, { field: `lines.1.${part}` }),
        { once: true },
      ),
    );
    await searchFor(user, "biji");
    await confirm(user);

    // The second of the two that were sent, and the fourth on the page.
    await waitFor(() => expect(field(milk)).toHaveFocus());
    expect(field(milk)).toHaveAccessibleDescription(message);
    expect(field(beans)).toBeValid();
    expect(search()).toHaveValue("");
    expect(screen.queryByRole("alertdialog")).toBeNull();

    await user.clear(field(milk));
    expect(field(milk)).toBeValid();
    await confirm(user);
    await findResult();
    expect(written).toMatchObject([
      { body: { lines: [{ itemId: beans.id }] } },
    ]);
  },
);

test("a name that is refused says so at its field", async () => {
  const { user } = await openFilled();
  const name = screen.getByRole("textbox", { name: "Nama opname (opsional)" });
  await user.type(name, "Rak depan");
  apiServer.use(
    http.post(addressOf(kemang), () =>
      fail(400, "E-100005", { field: "name" }),
    ),
  );
  await confirm(user);

  await waitFor(() => expect(name).toHaveFocus());
  expect(name).toHaveAccessibleDescription(
    "Tulisan ini tidak bisa dipakai. Tulis ulang.",
  );
  expect(field(beans)).toBeValid();
});

test.each([
  [
    "E-220003",
    "lines",
    "Opname ini tidak bisa diterapkan. Periksa angka yang sangat besar.",
  ],
  [
    "E-220006",
    "lines.1.itemId",
    "Opname ini tidak bisa diterapkan. Periksa angka yang sangat besar.",
  ],
  [
    "E-180004",
    "outletId",
    "Outlet ini sudah diarsipkan, jadi stoknya tidak bisa diubah.",
  ],
] as const)(
  "%s on %s stands above the form, which keeps its input",
  async (code, at, message) => {
    const { user } = await openFilled();
    apiServer.use(
      http.post(addressOf(kemang), () => fail(409, code, { field: at })),
    );
    await confirm(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(field(beans)).toHaveValue("4.100");
    expect(field(milk)).toHaveValue("2.000");
  },
);

test("a role that lost the right keeps its input", async () => {
  const { user } = await openFilled();
  apiServer.use(
    http.post(addressOf(kemang), () => fail(403, "E-110011")),
    http.get("/api/auth/get-session", () =>
      ok({ ...siti, permissions: without("stock.manage") }),
    ),
  );
  await confirm(user);

  expect(
    await screen.findByText(
      "Peranmu tidak lagi bisa mencatat stok. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu.",
    ),
  ).toBeInTheDocument();
  expect(field(beans)).toHaveValue("4.100");
});

test("nobody sees a cost without the right to it", async () => {
  const { user } = await openFilled(url, {
    user: { permissions: without("costs.view") },
  });
  expect(lineOf(beans)).toContain("Selisih −150 g");
  await user.click(apply());
  const question = await findQuestion(2);
  expect(textOf(question)).toContain(
    "Stok tercatat diganti dengan jumlah yang kamu hitung. Selisihnya dicatat di riwayat dan tidak bisa dibatalkan.",
  );
  expect(document.body).not.toHaveTextContent(/Rp|nilai/);
  await user.click(within(question).getByRole("button", { name: "Terapkan" }));

  await findResult();
  expect(document.body).not.toHaveTextContent(/Rp|nilai/);
});

test("who may not see the catalogue counts what the outlet has", async () => {
  const { user, asked, written } = openStock(url, {
    items: [...items, caramel],
    levels: [
      level(milk, "1800"),
      level(milk, "300", { outlet: sudirman }),
      level(beans, "9"),
    ],
    user: { permissions: without("catalogue.view") },
  });
  await findField(milk);
  expect(shown()).toEqual([beans.name, milk.name]);
  await fill(user, milk, "1700");
  await fill(user, beans, "1.5");
  await user.click(apply());
  await waitFor(() => expect(field(beans)).toHaveFocus());

  // The other outlet has none of what lacked something, so nothing is wrong.
  await user.click(screen.getByRole("button", { name: /Outlet$/ }));
  await user.click(await screen.findByRole("option", { name: sudirman.name }));
  await waitFor(() => expect(shown()).toEqual([milk.name]));
  await confirm(user);

  await findResult();
  expect(written).toMatchObject([
    {
      path: addressOf(sudirman),
      body: { lines: [{ itemId: milk.id, countedQuantity: "1700" }] },
    },
  ]);
  expect(asked.filter((address) => address.startsWith("/api/items"))).toEqual(
    [],
  );
});

const siti = session({
  permissions: [...without()],
  outletIds: outlets.map(({ id }) => id),
});
const budi = {
  ...siti,
  accountId: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c00",
  email: "budi@warungsiti.example",
};

test("the same account finds its count again after the session ended", async () => {
  const page = await openFilled();
  const { user, written, loseNextAnswer } = page;
  loseNextAnswer();
  await confirm(user);
  await screen.findByRole("alert");
  await endSession();
  expect(await signIn(page, siti)).toBe(url);

  await findField(beans);
  expect(field(beans)).toHaveValue("4.100");
  expect(field(milk)).toHaveValue("2.000");
  expect(field(cup)).toHaveValue("");
  expect(screen.getByText("2 dari 7 item diisi")).toBeInTheDocument();
  // It is still the same count, so the lost answer does no harm either.
  await confirm(user);
  await findResult();
  expect(written).toHaveLength(1);
});

test("a new sign-in still knows for which outlet the first try can be stored", async () => {
  const page = await openFilled();
  const { user, loseNextAnswer } = page;
  loseNextAnswer();
  await confirm(user);
  await screen.findByRole("alert");
  await endSession();
  await signIn(page, siti);
  await findField(beans);
  await user.click(screen.getByRole("button", { name: /Outlet$/ }));
  await user.click(await screen.findByRole("option", { name: bintaro.name }));
  await findField(beans);
  await confirm(user);

  expect(
    await screen.findByRole("link", { name: "Lihat riwayat" }),
  ).toHaveAttribute("href", `/stock/history?outletId=${kemang.id}`);
});

test("a line that was typed before the session ended still shows its refusal", async () => {
  const page = await openFilled();
  await endSession();
  await signIn(page, siti);
  await findField(beans);
  apiServer.use(
    http.post(addressOf(kemang), () =>
      fail(409, "E-220002", { field: "lines.0.itemId" }),
    ),
  );
  await confirm(page.user);

  await waitFor(() => expect(field(beans)).toHaveFocus());
  expect(field(beans)).toHaveAccessibleDescription(
    /Kosongkan jumlahnya untuk melanjutkan\.$/,
  );
});

test("another account finds an empty form", async () => {
  const page = await openFilled();
  await endSession();
  await signIn(page, budi);
  await act(() => page.router.navigate({ href: url }));

  await findField(beans);
  expect(field(beans)).toHaveValue("");
  expect(screen.getByText("0 dari 7 item diisi")).toBeInTheDocument();
});

test("a count of an outlet that the account has lost does not go to another", async () => {
  const page = await openFilled();
  const { user } = page;
  await user.click(screen.getByRole("button", { name: /Outlet$/ }));
  await user.click(await screen.findByRole("option", { name: sudirman.name }));
  await endSession();
  apiServer.use(http.get("/api/outlets", () => ok([kemang], { total: 1 })));
  await signIn(page, { ...siti, outletIds: [kemang.id] });

  await findField(beans);
  expect(screen.getByText(kemang.name)).toBeInTheDocument();
  expect(field(beans)).toHaveValue("");
});

test("an answer that comes after the session has ended opens nothing", async () => {
  const page = await openFilled();
  const { user, router, asked, untilIdle } = page;
  const { released, release } = hold();
  apiServer.use(
    http.post(addressOf(kemang), async () => {
      await released;
      return undefined;
    }),
  );
  await confirm(user);
  await waitFor(() => expect(asked).toContain(addressOf(kemang)));
  await endSession();
  expect(await signIn(page, siti)).toBe(url);
  await findField(beans);

  release();
  await untilIdle();
  expect(router.state.location.href).toBe(url);
  expect(field(beans)).toHaveValue("4.100");
});

test("asks before a count is lost, and not while it is being saved", async () => {
  const { user, router, written } = openStock(url);
  await findField(beans);
  await user.click(screen.getByRole("link", { name: "Batal" }));
  await waitFor(() =>
    expect(router.state.location.href).toBe(
      `/stock/counts?outletId=${kemang.id}`,
    ),
  );
  act(() => router.history.back());
  await findField(beans);
  await fill(user, beans, "4100");
  await user.click(screen.getByRole("link", { name: "Batal" }));
  const question = await screen.findByRole("alertdialog", {
    name: "Buang perubahan?",
  });
  await user.click(
    within(question).getByRole("button", { name: "Lanjut mengisi" }),
  );
  expect(field(beans)).toHaveValue("4.100");

  const { released, release } = hold();
  apiServer.use(
    http.post(addressOf(kemang), async () => {
      await released;
      return undefined;
    }),
  );
  await confirm(user);
  // Not Back, because the history of the tests asks nobody about it.
  await act(async () => {
    void router.navigate({ to: "/stock" });
    // The question would come a moment later.
    await new Promise((done) => setTimeout(done));
  });
  expect(router.state.location.href).toBe(url);
  expect(screen.queryByText("Buang perubahan?")).toBeNull();
  release();
  await findResult();
  expect(written).toHaveLength(1);
});

test("the lines that did not come can be asked for again", async () => {
  const { user } = openStock(url);
  const { released, release } = hold();
  apiServer.use(
    http.get(
      levelsAddress,
      async () => {
        await released;
        return fail(400, "E-100008");
      },
      { once: true },
    ),
  );
  // There is nothing to send yet, and nothing says that a number is missing.
  await user.click(
    await screen.findByRole("button", { name: "Terapkan opname" }),
  );
  expect(screen.getByText("Memuat")).toBeInTheDocument();
  release();

  expect(
    await screen.findByText("Daftar item belum bisa dibuka"),
  ).toBeInTheDocument();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));
  await findField(beans);
  expect(screen.getByRole("heading", { name: "Item" })).toHaveFocus();
  expect(field(beans)).toBeValid();
});

test("an outlet with nothing to count says where the items come from", async () => {
  const { user } = openStock(url, { items: [ice], levels: [] });
  expect(
    await screen.findByRole("heading", {
      name: "Belum ada item untuk dihitung",
    }),
  ).toBeInTheDocument();
  await user.click(apply());
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("a role without the right gets no form, and nothing is asked", async () => {
  const { asked } = openStock(url, {
    user: { permissions: without("stock.manage") },
  });
  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Stock opname",
    }),
  ).toBeInTheDocument();
  expect(asked.filter((address) => /items|outlets/.test(address))).toEqual([]);
});

test("a business that has not paid sees the form and why it cannot apply", async () => {
  openStock(url, { isReadOnly: true });
  await findField(beans);
  expect(apply()).toHaveAccessibleDescription(
    /Bayar tagihan untuk mengubah data/,
  );
  expect(field(beans)).toHaveAttribute("readonly");
  expect(search()).not.toHaveAttribute("readonly");
});

test("an outlet of others gets no form", async () => {
  const { asked } = openStock(url, { outlets: [bintaro] });
  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke outlet ini",
    }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Terapkan/ })).toBeNull();
  expect(asked.filter((address) => address.includes(kemang.id))).toEqual([]);
});

test("with a single outlet its name stands there without a choice", async () => {
  const { user, written } = await openFilled("/stock/counts/new", {
    outlets: [kemang],
  });
  expect(screen.getByText(kemang.name)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Outlet$/ })).toBeNull();
  await confirm(user);
  await findResult();
  expect(written.map(({ path }) => path)).toEqual([addressOf(kemang)]);
});

test("the outlets that did not come can be asked for again", async () => {
  const { user } = openStock(url);
  apiServer.use(
    http.get("/api/outlets", () => fail(403, "E-110011"), { once: true }),
  );
  expect(
    await screen.findByRole("heading", {
      name: "Stock opname belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));
  expect(await findField(beans)).toBeInTheDocument();
});
