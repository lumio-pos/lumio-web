import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type { ItemCreate } from "../../lib/api/generated/model/index.valibot.ts";
import type { ErrorCode } from "../../lib/api/request.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import {
  openProducts,
  photoFile,
  pickPhoto,
} from "../../testing/open-products.ts";
import { kemang, sudirman } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import { bottled, matcha, seasonal, water } from "../../testing/products.ts";
import { session } from "../../testing/session.ts";

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const field = (name: string) => screen.getByRole("textbox", { name });
const box = (name: string) => screen.getByRole("checkbox", { name });
const save = () => screen.getByRole("button", { name: "Simpan produk" });
const select = (label: string) =>
  screen.getByRole("button", { name: new RegExp(`${label}$`) });

async function openForm(options: Parameters<typeof openProducts>[1] = {}) {
  const page = openProducts("/products/new", options);
  await screen.findByRole("textbox", { name: "Nama produk" });
  return page;
}

/** Fills in what every product needs. */
async function fill(user: UserEvent, barcode = "") {
  await user.type(field("Nama produk"), "Teh Kotak");
  await user.type(field("Satuan"), "pcs");
  await user.type(field("Harga"), "5000");
  if (barcode) await user.type(field("Barcode (opsional)"), barcode);
}

function refuse(status: number, code: ErrorCode, name?: string) {
  apiServer.use(
    http.post("/api/items", () => fail(status, code, { field: name })),
  );
}

test("adds a product with all that the person chose, and shows the list", async () => {
  const { user, router, sent } = await openForm();
  expect(document.title).toBe("Tambah produk · Lumio");
  expect(field("Harga")).toHaveValue("");
  expect(box("Kena PBJT")).toBeChecked();
  expect(box("Lacak stok")).not.toBeChecked();
  expect(
    await screen.findByRole("checkbox", { name: kemang.name }),
  ).toBeChecked();

  await user.type(field("Nama produk"), "  Teh Kotak ");
  await user.click(select("Kategori"));
  await user.click(screen.getByRole("option", { name: bottled.name }));
  await user.type(field("Satuan"), "pcs");
  await user.type(field("Harga"), "5000");
  await user.type(field("Barcode (opsional)"), "8998866200301");
  await user.click(box("Kena PBJT"));
  await user.click(box("Lacak stok"));
  await user.click(box(sudirman.name));
  await user.click(box(kemang.name));
  await user.click(save());

  expect(await screen.findByText("Produk disimpan")).toBeInTheDocument();
  expect(sent).toEqual([
    {
      id: expect.stringMatching(uuid) as string,
      name: "Teh Kotak",
      categoryId: bottled.id,
      unit: "pcs",
      saleKind: "goods",
      price: 5_000,
      costAmount: null,
      barcode: "8998866200301",
      isTaxed: false,
      isStocked: true,
      isIngredient: false,
      isActive: true,
      modifierGroupIds: [],
      unavailableOutletIds: [kemang.id, sudirman.id].sort(),
    },
  ]);
  expect(router.state.location.href).toBe("/products");
  expect(
    await screen.findByRole("rowheader", { name: /^Teh Kotak/ }),
  ).toBeInTheDocument();
});

test("a product needs only a name, a unit and a price, which can be nothing", async () => {
  const { user, sent } = await openForm();

  await user.type(field("Nama produk"), "Air putih");
  await user.type(field("Satuan"), "gelas");
  await user.type(field("Harga"), "0");
  await user.click(save());

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatchObject({
    price: 0,
    categoryId: null,
    barcode: null,
    unavailableOutletIds: [],
  });
});

test("adds a service with its fee and its cost, without a tax or a stock", async () => {
  const { user, sent } = await openForm();
  await user.click(box("Lacak stok"));

  await user.click(screen.getByRole("radio", { name: "Titipan" }));
  for (const [name, reason] of [
    ["Kena PBJT", "Titipan dan tarik tunai tidak kena PBJT."],
    ["Lacak stok", "Titipan dan tarik tunai tidak punya stok."],
  ]) {
    expect(box(name)).not.toBeChecked();
    expect(box(name)).toHaveAttribute("aria-readonly", "true");
    expect(box(name)).toHaveAccessibleDescription(reason);
  }
  await user.type(field("Nama produk"), "Isi pulsa");
  await user.type(field("Satuan"), "kali");
  await user.click(save());
  expect(field("Biaya admin")).toHaveAccessibleDescription(
    "Tulis biaya admin. Boleh Rp 0.",
  );
  expect(sent).toEqual([]);

  await user.type(field("Biaya admin"), "2500");
  await user.type(field("Harga modal (opsional)"), "1.000,5");
  await user.click(save());

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatchObject({
    saleKind: "pass_through",
    price: 2_500,
    costAmount: "1000.5",
    isTaxed: false,
    isStocked: false,
    isIngredient: false,
  });
});

test("the tax and the stock come back when a service was a mistake", async () => {
  const { user, sent } = await openForm();
  await fill(user);
  await user.click(box("Lacak stok"));

  await user.click(screen.getByRole("radio", { name: "Tarik tunai" }));
  await user.click(screen.getByRole("radio", { name: "Harga diketik" }));
  await user.click(save());

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatchObject({
    saleKind: "open_price",
    isTaxed: true,
    isStocked: true,
  });
});

test("says at each field what is missing, and sends nothing", async () => {
  const { user, asked } = await openForm();
  asked.length = 0;

  await user.type(field("Barcode (opsional)"), "899 886");
  await user.click(save());

  expect(field("Nama produk")).toHaveAccessibleDescription(
    "Tulis nama produk.",
  );
  await waitFor(() => expect(field("Nama produk")).toHaveFocus());
  expect(field("Satuan")).toHaveAccessibleDescription(
    "Tulis satuannya, misalnya pcs.",
  );
  expect(field("Harga")).toHaveAccessibleDescription(
    "Tulis harga jual. Boleh Rp 0.",
  );
  expect(field("Barcode (opsional)")).toHaveAccessibleDescription(
    "Barcode hanya boleh huruf, angka, dan tanda baca, tanpa spasi.",
  );
  expect(asked).toEqual([]);

  await user.type(field("Satuan"), "gelas besar sekali");
  expect(field("Satuan")).toHaveAccessibleDescription(
    "Pakai maksimal 16 karakter.",
  );
});

test("a lost answer never makes a second product", async () => {
  const { user, sent } = await openForm();
  const tried: unknown[] = [];
  apiServer.use(
    http.post(
      "/api/items",
      async ({ request }) => {
        tried.push(await request.json());
        return HttpResponse.error();
      },
      { once: true },
    ),
  );

  await fill(user);
  await user.click(save());
  expect(
    await screen.findByText(
      "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
    ),
  ).toBeInTheDocument();
  expect(field("Nama produk")).toHaveValue("Teh Kotak");
  expect(field("Harga")).toHaveValue("Rp\u00a05.000");
  await user.click(save());

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent).toEqual(tried);
});

test("a second press while it is sent does not send again", async () => {
  const { user, sent } = await openForm();
  const { released, release } = hold();
  apiServer.use(http.post("/api/items", async () => void (await released)));

  await fill(user);
  const button = save();
  await user.click(button);
  expect(field("Nama produk")).toHaveAttribute("readonly");
  await user.click(button);
  release();

  await screen.findByText("Produk disimpan");
  expect(sent).toHaveLength(1);
});

test("nothing leads away while the product is sent", async () => {
  const { user, router } = await openForm();
  const { released, release } = hold();
  apiServer.use(http.post("/api/items", async () => void (await released)));
  await fill(user);
  await user.click(save());

  await user.click(screen.getByRole("link", { name: "Batal" }));

  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/products/new");
  release();
  await screen.findByText("Produk disimpan");
  expect(router.state.location.href).toBe("/products");
});

test("the photo is sent once the product is stored", async () => {
  const { user, router, sent, sentPhotos, asked } = await openForm();
  await pickPhoto(user, photoFile({ type: "image/webp" }));
  expect(
    await screen.findByRole("img", { name: "Foto yang dipilih" }),
  ).toBeInTheDocument();
  await fill(user);
  expect(sentPhotos).toEqual([]);

  await user.click(save());

  expect(await screen.findByText("Produk disimpan")).toBeInTheDocument();
  expect(sent).toHaveLength(1);
  expect(sentPhotos).toEqual(["image/webp"]);
  const { id } = sent[0] as ItemCreate;
  expect(asked).toContain(`/api/items/${id}/photo`);
  expect(router.state.location.href).toBe("/products");
});

test("a photo that fails does not lose the product", async () => {
  const { user, router, sent, sentPhotos } = await openForm();
  apiServer.use(
    http.put("/api/items/:itemId/photo", () => fail(503, "E-210019"), {
      once: true,
    }),
  );
  await pickPhoto(user, photoFile());
  await fill(user);
  await user.click(save());

  // The page of the product says what became of its photo.
  expect(
    await screen.findByRole("heading", { name: "Teh Kotak" }),
  ).toBeInTheDocument();
  expect(screen.getByText("Produk disimpan")).toBeInTheDocument();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Foto belum tersimpanFoto belum bisa disimpan sekarang. Coba lagi nanti.",
  );
  const { id } = sent[0] as ItemCreate;
  expect(router.state.location.pathname).toBe(`/products/${id}`);

  await pickPhoto(user, photoFile());

  expect(await screen.findByText("Foto disimpan")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(sentPhotos).toHaveLength(1);
  expect(sent).toHaveLength(1);
});

test.each([
  ["is refused", () => fail(400, "E-100005", { field: "name" })],
  ["gets no answer", () => HttpResponse.error()],
])("while the product %s its photo waits", async (_, answer) => {
  const { user, sentPhotos } = await openForm();
  apiServer.use(http.post("/api/items", answer, { once: true }));
  await pickPhoto(user, photoFile());
  await fill(user);
  await user.click(save());
  await waitFor(() => expect(save()).toBeEnabled());
  expect(sentPhotos).toEqual([]);

  await user.type(field("Nama produk"), " besar");
  await user.click(save());

  expect(await screen.findByText("Produk disimpan")).toBeInTheDocument();
  expect(sentPhotos).toHaveLength(1);
});

test("a chosen photo is not lost without a question, and can be taken away", async () => {
  const { user, router } = await openForm();
  await pickPhoto(user, photoFile());
  await screen.findByRole("img", { name: "Foto yang dipilih" });
  const leave = () => user.click(screen.getByRole("link", { name: "Batal" }));

  await leave();
  const question = await screen.findByRole("alertdialog", {
    name: "Buang perubahan?",
  });
  await user.click(
    within(question).getByRole("button", { name: "Lanjut mengisi" }),
  );
  await user.click(screen.getByRole("button", { name: "Hapus foto" }));
  expect(screen.getByRole("button", { name: "Pilih file" })).toHaveFocus();
  await leave();

  await waitFor(() => expect(router.state.location.href).toBe("/products"));
});

test("a barcode keeps the zeros in front", async () => {
  const { user, sent } = await openForm();

  await fill(user, " 0012345 ");
  await user.click(save());

  expect(await screen.findByText("Produk disimpan")).toBeInTheDocument();
  expect(sent).toMatchObject([{ barcode: "0012345" }]);
});

test("a taken barcode names the product that has it", async () => {
  const { user } = await openForm();
  refuse(409, "E-210006", "barcode");

  await fill(user, water.barcode ?? "");
  await user.click(save());

  await waitFor(() =>
    expect(field("Barcode (opsional)")).toHaveAccessibleDescription(
      "Sudah dipakai Aqua 600 ml. Pakai barcode lain.",
    ),
  );
  await waitFor(() => expect(field("Barcode (opsional)")).toHaveFocus());
  expect(field("Nama produk")).toHaveValue("Teh Kotak");
});

test("an archived product with the barcode is not the one in the way", async () => {
  const { user } = await openForm({
    products: [{ ...matcha, barcode: water.barcode }, water],
  });
  refuse(409, "E-210006", "barcode");

  await fill(user, water.barcode ?? "");
  await user.click(save());

  await waitFor(() =>
    expect(field("Barcode (opsional)")).toHaveAccessibleDescription(
      "Sudah dipakai Aqua 600 ml. Pakai barcode lain.",
    ),
  );
});

test.each([
  ["nobody has it any more", () => undefined],
  [
    "the search for it fails",
    () => apiServer.use(http.get("/api/items", () => fail(403, "E-110011"))),
  ],
])("a taken barcode is refused without a name when %s", async (_, prepare) => {
  const { user } = await openForm({ products: [] });
  refuse(409, "E-210006", "barcode");
  prepare();

  await fill(user, "8998866200301");
  await user.click(save());

  await waitFor(() =>
    expect(field("Barcode (opsional)")).toHaveAccessibleDescription(
      "Barcode ini sudah dipakai produk lain. Pakai barcode lain.",
    ),
  );
});

test("a scan does not save, and the next one takes its place", async () => {
  const { user, asked } = await openForm();
  await fill(user);
  asked.length = 0;

  await user.type(field("Barcode (opsional)"), "8998866200301{Enter}");
  expect(field("Barcode (opsional)")).toHaveFocus();
  await user.keyboard("8996001600146{Enter}");

  expect(field("Barcode (opsional)")).toHaveValue("8996001600146");
  expect(asked).toEqual([]);
});

test("a category that was archived meanwhile is refused at its field", async () => {
  const { user } = await openForm();
  refuse(409, "E-210005", "categoryId");

  await user.click(select("Kategori"));
  expect(
    screen.queryByRole("option", { name: new RegExp(seasonal.name) }),
  ).not.toBeInTheDocument();
  await user.click(screen.getByRole("option", { name: bottled.name }));
  await fill(user);
  await user.click(save());

  await waitFor(() => expect(select("Kategori")).toHaveFocus());
  expect(select("Kategori")).toHaveAccessibleDescription(
    "Kategori ini diarsipkan. Pilih kategori lain.",
  );
});

test("a text that the API refuses says so at its field", async () => {
  const { user } = await openForm();
  refuse(400, "E-100005", "name");

  await fill(user);
  await user.click(save());

  await waitFor(() =>
    expect(field("Nama produk")).toHaveAccessibleDescription(
      "Tulisan ini tidak bisa dipakai. Tulis ulang.",
    ),
  );
});

test("a product that an earlier try stored is not made again", async () => {
  const { user } = await openForm();
  refuse(409, "E-100009");

  await fill(user);
  await user.click(save());

  expect(
    await screen.findByText(
      "Produk ini sudah tersimpan dengan isian sebelumnya. Kembali ke daftar, lalu ubah dari sana.",
    ),
  ).toBeInTheDocument();
});

test("a right that went away keeps the input and says what to do", async () => {
  const { user, untilIdle } = await openForm();
  await fill(user);
  refuse(403, "E-110011");
  apiServer.use(
    http.get("/api/auth/get-session", () =>
      ok(session({ permissions: without("catalogue.manage") })),
    ),
  );
  await user.click(save());

  const { parentElement: banner } = await screen.findByText(
    "Produk belum tersimpan",
  );
  expect(banner).toHaveTextContent(
    "Peranmu tidak lagi bisa menambah produk. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Simpan produk lagi.",
  );
  await untilIdle();
  expect(field("Nama produk")).toHaveValue("Teh Kotak");
  expect(save()).toBeEnabled();
});

test("a role without the right to change the catalogue has no such page", async () => {
  const { asked } = openProducts("/products/new", {
    user: { permissions: without("catalogue.manage") },
  });

  expect(
    await screen.findByRole("heading", { name: "Tambah produk" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  expect(asked).not.toContain(expect.stringMatching("/api/items"));
});

test("a person of some outlets reads why there is no form", async () => {
  openProducts("/products/new", { hasAllOutlets: false });

  expect(
    await screen.findByText(
      "Produk berlaku di semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
    ),
  ).toBeInTheDocument();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
});

test("a business that does not pay can look at the form", async () => {
  await openForm({ isReadOnly: true });

  expect(field("Nama produk")).toHaveAttribute("readonly");
  expect(save()).toHaveAccessibleDescription(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );
});

test("a role that sees no outlets sells the product everywhere", async () => {
  const { user, asked, sent } = await openForm({
    user: { permissions: without("outlets.view") },
  });
  expect(
    screen.queryByRole("heading", { name: "Dijual di" }),
  ).not.toBeInTheDocument();

  await fill(user);
  await user.click(save());

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatchObject({ unavailableOutletIds: [] });
  expect(asked.filter((address) => address.startsWith("/api/outlets"))).toEqual(
    [],
  );
});

test("Batal leads back to the list as it was", async () => {
  const { user, router } = openProducts("/products?status=active");
  await user.click(await screen.findByRole("link", { name: "Tambah produk" }));
  await screen.findByRole("textbox", { name: "Nama produk" });

  await user.click(screen.getByRole("link", { name: "Batal" }));

  await waitFor(() =>
    expect(router.state.location.href).toBe("/products?status=active"),
  );
});

test("asks before typed input is lost", async () => {
  const { user, router } = await openForm();
  await user.type(field("Nama produk"), "Teh");

  await user.click(screen.getByRole("link", { name: "Batal" }));
  const question = await screen.findByRole("alertdialog", {
    name: "Buang perubahan?",
  });
  await user.click(
    within(question).getByRole("button", { name: "Lanjut mengisi" }),
  );

  expect(router.state.location.pathname).toBe("/products/new");
  expect(field("Nama produk")).toHaveValue("Teh");
});

test("categories that cannot be read can be asked for again", async () => {
  const { user } = openProducts("/products/new");
  apiServer.use(
    http.get("/api/categories", () => fail(403, "E-110011"), { once: true }),
  );

  await user.click(await screen.findByRole("button", { name: "Coba lagi" }));

  expect(
    await screen.findByRole("textbox", { name: "Nama produk" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});
