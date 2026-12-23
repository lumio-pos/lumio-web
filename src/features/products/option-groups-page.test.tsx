import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import {
  findRows,
  openProducts,
  pickAction,
} from "../../testing/open-products.ts";
import { without } from "../../testing/permissions.ts";
import {
  heat,
  listOptionGroups,
  milkCoffee,
  option,
  optionGroup,
  optionGroups,
  product,
  sizes,
  toppings,
} from "../../testing/products.ts";

const url = "/products/option-groups";
const hundreds = Array.from({ length: 120 }, (_, index) =>
  optionGroup(`x${index}`, `Grup ${index + 1}`, [option("60", "Satu")]),
);

const title = () => screen.getByRole("heading", { level: 1 });
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const reads = (asked: string[]) =>
  asked.filter((address) => address.startsWith("/api/modifier-groups?"));

test("shows what the cashier picks from, the rule and the use", async () => {
  const { asked, untilIdle } = openProducts(url, {
    products: [
      milkCoffee,
      product("20", "Kue Kering", { modifierGroupIds: [toppings.id] }),
      // Not sold any more, so nobody misses the group there.
      product("21", "Es Teh", {
        isActive: false,
        modifierGroupIds: [heat.id],
      }),
    ],
  });
  await findRows();
  await untilIdle();

  expect(await findRows()).toEqual([
    [
      "Level gulaNormal, Kurang manis, Tanpa gula",
      "Wajib, pilih 1",
      "1 produk",
      "Aktif",
    ],
    [
      "Level pedasTidak pedas, Sedang, Pedas, Extra pedas",
      "Wajib, pilih 1",
      "Belum dipakai",
      "Aktif",
    ],
    ["SuhuPanas, Dingin", "Wajib, pilih 1", "Belum dipakai", "Aktif"],
    [
      "TambahanExtra shot +Rp 6.000, Oat milk +Rp 8.000, Sirup karamel +Rp 5.000",
      "Opsional, maks. 3",
      "Belum dipakai",
      "Aktif",
    ],
    [
      "Topping LebaranKacang mete +Rp 4.000, Kurma +Rp 3.000",
      "Opsional, maks. 2",
      "1 produk",
      "Diarsipkan",
    ],
    ["UkuranRegular, Large +Rp 5.000", "Wajib, pilih 1", "1 produk", "Aktif"],
  ]);
  expect(
    screen.getByRole("table", { name: "Grup pilihan" }),
  ).toBeInTheDocument();
  expect(screen.getByText("6 grup pilihan")).toBeInTheDocument();
  expect(
    screen.getByText("Pasang grup ke produk dari halaman produknya."),
  ).toBeInTheDocument();
  expect(document.title).toBe("Grup pilihan · Lumio");
  expect(reads(asked)).toEqual([
    "/api/modifier-groups?sort=name&page=1&pageSize=50",
  ]);
});

test("the tab leads to it, and pages and the status come from the API", async () => {
  const { user, router, asked } = openProducts("/products", {
    optionGroups: hundreds,
  });
  const tabs = await screen.findByRole("navigation", { name: "Bagian produk" });
  await user.click(within(tabs).getByRole("link", { name: "Grup pilihan" }));
  await screen.findByRole("rowheader", { name: /^Grup 1 Satu/ });

  await user.click(button("Halaman berikutnya"));
  await screen.findByRole("rowheader", { name: /^Grup 51 Satu/ });
  expect(router.state.location.href).toBe(`${url}?page=2`);

  await user.click(button(/Semua status/));
  await user.click(await screen.findByRole("option", { name: "Diarsipkan" }));

  expect(
    await screen.findByRole("heading", {
      name: "Grup pilihan tidak ditemukan",
    }),
  ).toBeInTheDocument();
  expect(router.state.location.search).toEqual({ status: "archived" });
  expect(reads(asked).at(-1)).toBe(
    "/api/modifier-groups?isActive=false&sort=name&page=1&pageSize=50",
  );
  await user.click(button("Hapus filter"));
  await screen.findByRole("rowheader", { name: /^Grup 1 Satu/ });
  expect(router.state.location.search).toEqual({});
  expect(title()).toHaveFocus();
});

test("a business without groups learns what they are for", async () => {
  openProducts(url, { optionGroups: [] });

  expect(
    await screen.findByRole("heading", { name: "Belum ada grup pilihan" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Buat grup seperti Ukuran, Suhu, atau Level gula, lalu pasang ke produk. Kasir memilihnya setiap kali produk dijual.",
    ),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /Semua status/ }),
  ).not.toBeInTheDocument();
  expect(
    screen.getAllByRole("button", { name: "Buat grup pilihan" }),
  ).toHaveLength(1);
});

test("a role that only reads is not told to make groups", async () => {
  openProducts(url, {
    optionGroups: [],
    user: { permissions: without("catalogue.manage") },
  });

  expect(
    await screen.findByRole("heading", { name: "Belum ada grup pilihan" }),
  ).toBeInTheDocument();
  expect(screen.queryByText(/^Buat grup seperti/)).not.toBeInTheDocument();
});

test.each([
  ["there are too many products", () => ok([], { total: 1001 })],
  ["the products cannot be read", () => fail(403, "E-110011")],
])("does not guess the use when %s", async (_, answer) => {
  openProducts(url, { optionGroups: [sizes] });
  apiServer.use(http.get("/api/items", answer));

  await waitFor(async () =>
    expect(await findRows()).toEqual([
      ["UkuranRegular, Large +Rp 5.000", "Wajib, pilih 1", "–", "Aktif"],
    ]),
  );
});

test("a list that failed can be asked for again", async () => {
  const { user } = openProducts(url);
  apiServer.use(http.get("/api/modifier-groups", () => fail(403, "E-110011")));

  expect(
    await screen.findByRole("heading", {
      name: "Daftar grup pilihan belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  apiServer.use(
    http.get("/api/modifier-groups", ({ request }) => {
      const answer = listOptionGroups(optionGroups, new URL(request.url));
      return ok(answer.result, answer.meta);
    }),
  );
  await user.click(button("Coba lagi"));

  expect(
    await screen.findByRole("rowheader", { name: /^Ukuran/ }),
  ).toBeVisible();
  expect(title()).toHaveFocus();
});

test("a group is archived after a question, and nothing else of it changes", async () => {
  const { user, sent } = openProducts(url);

  await pickAction(user, sizes.name, "Arsipkan");
  const question = screen.getByRole("alertdialog", {
    name: "Arsipkan Ukuran?",
  });
  expect(question).toHaveTextContent(
    "Grup ini hilang dari kasir setelah tablet sinkron, juga di produk yang memakainya.",
  );
  await user.click(within(question).getByRole("button", { name: "Arsipkan" }));

  expect(await screen.findByText("Ukuran diarsipkan")).toBeInTheDocument();
  expect(sent).toEqual([
    {
      name: "Ukuran",
      minChoices: 1,
      maxChoices: 1,
      isActive: false,
      options: sizes.options,
    },
  ]);
  await waitFor(() => expect(title()).toHaveFocus());
});

test("an archive that failed says so in its question, and not in the next one", async () => {
  const { user } = openProducts(url);
  apiServer.use(
    http.put("/api/modifier-groups/:groupId", () => fail(404, "E-210015"), {
      once: true,
    }),
  );

  await pickAction(user, sizes.name, "Arsipkan");
  const question = screen.getByRole("alertdialog");
  await user.click(within(question).getByRole("button", { name: "Arsipkan" }));
  expect(
    await within(question).findByText("Grup pilihan belum diarsipkan"),
  ).toBeInTheDocument();
  await user.click(within(question).getByRole("button", { name: "Batal" }));
  await waitFor(() => expect(question).not.toBeInTheDocument());

  await pickAction(user, heat.name, "Arsipkan");
  expect(screen.getByRole("alertdialog")).not.toHaveTextContent(
    "Grup pilihan belum diarsipkan",
  );
});

test("an archived group comes back with one press", async () => {
  const { user, sent } = openProducts(`${url}?status=archived`);

  await pickAction(user, toppings.name, "Aktifkan lagi");

  expect(
    await screen.findByText("Topping Lebaran diaktifkan lagi"),
  ).toBeInTheDocument();
  expect(sent).toMatchObject([{ isActive: true, options: toppings.options }]);
  expect(
    await screen.findByRole("heading", {
      name: "Grup pilihan tidak ditemukan",
    }),
  ).toBeInTheDocument();
  // The row went away with its menu.
  expect(title()).toHaveFocus();
});

test("a group that cannot come back says why", async () => {
  const { user } = openProducts(url);
  apiServer.use(
    http.put("/api/modifier-groups/:groupId", () => fail(403, "E-180002")),
  );

  await pickAction(user, toppings.name, "Aktifkan lagi");

  const dialog = await screen.findByRole("alertdialog", {
    name: "Aktifkan Topping Lebaran lagi?",
  });
  expect(dialog).toHaveTextContent("Grup pilihan belum diaktifkan");
  expect(dialog).toHaveTextContent(
    "Grup pilihan berlaku di semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
  );
});

test.each([
  [
    "a role that only reads",
    { user: { permissions: without("catalogue.manage") } },
    "Produk yang dijual kasir. Perubahan sampai ke tablet saat sinkron.",
  ],
  [
    "somebody of some outlets",
    { hasAllOutlets: false },
    "Grup pilihan berlaku di semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
  ],
])("%s can change nothing", async (_, options, subtitle) => {
  const { untilIdle } = openProducts(url, options);
  await findRows();
  await untilIdle();

  expect(screen.getByText(subtitle)).toBeInTheDocument();
  for (const name of [/^Aksi untuk/, "Buat grup pilihan"]) {
    expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  }
  expect(
    screen.queryByText("Pasang grup ke produk dari halaman produknya."),
  ).not.toBeInTheDocument();
});

test("in a business that does not pay the actions say why", async () => {
  const { user } = openProducts(url, { isReadOnly: true });
  const reason = "Langganan berhenti. Bayar tagihan untuk mengubah data.";
  await findRows();

  expect(button("Buat grup pilihan")).toHaveAccessibleDescription(reason);
  await user.click(button("Buat grup pilihan"));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await user.click(button("Aksi untuk Ukuran"));

  expect(
    screen.getAllByRole("menuitem").map(({ textContent }) => textContent),
  ).toEqual([`Ubah grup pilihan${reason}`, `Arsipkan${reason}`]);
});
