import { act, screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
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
  cup,
  items,
  milk,
  outlets,
  palmSugar,
} from "../../testing/stock.ts";

const url = `/stock/goods-in?outletId=${kemang.id}`;
const addressOf = ({ id }: { id: string }) =>
  `/api/outlets/${id}/stock-receipts`;

const save = () => screen.getByRole("button", { name: "Simpan barang masuk" });
const findSave = () =>
  screen.findByRole("button", { name: "Simpan barang masuk" });
const itemField = (line: number) =>
  screen.getByRole("combobox", { name: `Item, baris ${line}` });
const quantityField = (line: number) =>
  screen.getByRole("textbox", { name: `Jumlah, baris ${line}` });
const totalField = (line: number) =>
  screen.getByRole("textbox", { name: `Total harga, baris ${line}` });
const addLine = () => screen.getByRole("button", { name: "Tambah baris" });
const rows = () => {
  const list = itemField(1).closest("ol");
  return [...(list?.children ?? [])] as HTMLElement[];
};

async function fillLine(
  user: UserEvent,
  line: number,
  { name, unit }: { name: string; unit: string },
  quantity: string,
  total: string,
) {
  await user.click(itemField(line));
  await user.keyboard("{ArrowDown}");
  await user.click(
    await screen.findByRole("option", { name: `${name} · ${unit}` }),
  );
  await user.click(quantityField(line));
  await user.paste(quantity);
  await user.click(totalField(line));
  await user.paste(total);
}

/** Opens the page with one line for milk. */
async function openFilled(
  ...[address = url, stock]: Parameters<typeof openStock> | []
) {
  const page = openStock(address, stock);
  await findSave();
  await fillLine(page.user, 1, milk, "12000", "216000");
  return page;
}

test("enters a delivery, then shows the stock of its outlet", async () => {
  const { user, router, written, queryClient } = openStock(
    `/stock?outletId=${kemang.id}&search=susu`,
  );
  await user.click(await screen.findByRole("link", { name: "Barang masuk" }));
  await findSave();
  expect(document.title).toBe("Barang masuk · Lumio");
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();

  await user.click(
    screen.getByRole("textbox", { name: "No. faktur atau nota (opsional)" }),
  );
  await user.paste("INV/2026/12/0412");
  await fillLine(user, 1, milk, "12000", "216000");
  await user.click(addLine());
  expect(itemField(2)).toHaveFocus();
  await fillLine(user, 2, beans, "1,5", "100");
  // The line is not needed, and nothing asks for it.
  await user.click(addLine());

  expect(textOf(rows()[0])).toContain("Rp 18 / ml");
  // Half a rupiah of a cost counts too.
  expect(textOf(rows()[1])).toContain("Rp 66,67 / g");
  expect(textOf(rows()[2])).toContain("—");
  expect(screen.getByText("2 item")).toBeInTheDocument();
  expect(screen.getByText("Rp 216.100")).toBeInTheDocument();
  await user.click(save());

  expect(await screen.findByText("Barang masuk tercatat")).toBeInTheDocument();
  expect(written).toMatchObject([
    {
      path: addressOf(kemang),
      body: {
        reference: "INV/2026/12/0412",
        note: null,
        lines: [
          { itemId: milk.id, quantity: "12000", unitCostAmount: "18" },
          { itemId: beans.id, quantity: "1.5", unitCostAmount: "66.6667" },
        ],
      },
    },
  ]);
  expect(router.state.location.href).toBe(`/stock?outletId=${kemang.id}`);
  const row = await screen.findByRole("row", { name: new RegExp(milk.name) });
  await waitFor(() => expect(textOf(row)).toContain("13.800 ml"));

  // Back leads to the list and not to an empty form.
  act(() => router.history.back());
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  expect(router.state.location.href).toBe(
    `/stock?outletId=${kemang.id}&search=susu`,
  );
});

test("an answer that gets lost never enters the goods twice", async () => {
  const { user, written, loseNextAnswer } = await openFilled();
  loseNextAnswer();
  await user.click(save());
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio.",
  );
  expect(totalField(1)).toHaveValue("Rp\u00a0216.000");

  await user.click(save());

  expect(await screen.findByText("Barang masuk tercatat")).toBeInTheDocument();
  expect(written).toHaveLength(1);
});

test("the list shows goods whose answer got lost, also after the form was left", async () => {
  const { user, loseNextAnswer } = openStock(`/stock?outletId=${kemang.id}`);
  const findRow = () =>
    screen.findByRole("row", { name: new RegExp(milk.name) });
  expect(textOf(await findRow())).toContain("1.800 ml");
  await user.click(screen.getByRole("link", { name: "Barang masuk" }));
  await findSave();
  await fillLine(user, 1, milk, "12000", "216000");
  loseNextAnswer();
  await user.click(save());
  await screen.findByRole("alert");

  await user.click(screen.getByRole("link", { name: "Batal" }));
  await user.click(await screen.findByRole("button", { name: "Buang" }));
  const row = await findRow();
  await waitFor(() => expect(textOf(row)).toContain("13.800 ml"));
});

test("what changed after a lost answer is not entered on top of it", async () => {
  const { user, written, loseNextAnswer } = await openFilled();
  loseNextAnswer();
  await user.click(save());
  await screen.findByRole("alert");

  await user.click(screen.getByRole("button", { name: /Outlet$/ }));
  await user.click(await screen.findByRole("option", { name: bintaro.name }));
  await user.click(save());

  expect(
    await screen.findByText(
      "Catatan ini sudah tersimpan dengan isian sebelumnya. Periksa di Riwayat sebelum mencatat lagi.",
    ),
  ).toBeInTheDocument();
  // Nor with another try, as a new number would make it a second delivery.
  await user.click(save());
  await waitFor(() => expect(save()).toBeEnabled());
  expect(written.map(({ path }) => path)).toEqual([addressOf(kemang)]);
  // It stands in the history of the outlet that the first try was for.
  expect(screen.getByRole("link", { name: "Lihat riwayat" })).toHaveAttribute(
    "href",
    `/stock/history?outletId=${kemang.id}`,
  );
});

test("1.5 is refused with a hint and never becomes 15", async () => {
  const { user, asked } = openStock(url);
  await findSave();
  await fillLine(user, 1, milk, "1.5", "27000");
  await user.click(save());

  expect(quantityField(1)).toHaveFocus();
  expect(quantityField(1)).toHaveValue("1.5");
  expect(quantityField(1)).toHaveAccessibleDescription(
    /Pakai koma untuk desimal, misalnya 1,5\./,
  );
  expect(asked).not.toContain(addressOf(kemang));

  await user.clear(quantityField(1));
  await user.type(quantityField(1), "1,5");
  expect(quantityField(1)).not.toHaveAccessibleDescription(/Pakai koma/);
  expect(textOf(rows()[0])).toContain("Rp 18.000 / ml");
});

test("says at the line what it lacks, and nothing about an empty one", async () => {
  const { user, asked } = openStock(url);
  await user.click(await findSave());
  expect(itemField(1)).toHaveFocus();
  expect(itemField(1)).toHaveAccessibleDescription("Isi minimal satu barang.");

  await user.click(addLine());
  await user.type(quantityField(2), "0");
  await user.click(save());

  expect(itemField(1)).not.toHaveAccessibleDescription();
  expect(itemField(2)).toHaveFocus();
  expect(itemField(2)).toHaveAccessibleDescription("Pilih item.");
  expect(quantityField(2)).toHaveAccessibleDescription(
    "Jumlah harus lebih dari 0.",
  );
  expect(totalField(2)).toHaveAccessibleDescription(
    "Isi total harga. Tulis 0 kalau gratis.",
  );
  expect(asked).not.toContain(addressOf(kemang));
});

test("a line with a name that nobody chose is not dropped", async () => {
  const { user, asked, written } = await openFilled();
  await user.click(addLine());
  expect(screen.getByText("1 item")).toBeInTheDocument();
  await user.type(itemField(2), "sir");
  expect(
    screen.getByText("1 item · 1 baris belum lengkap"),
  ).toBeInTheDocument();
  await user.tab();
  await user.click(save());

  await waitFor(() => expect(itemField(2)).toHaveFocus());
  expect(itemField(2)).toHaveValue("sir");
  expect(itemField(2)).toHaveAccessibleDescription("Pilih item.");
  expect(asked).not.toContain(addressOf(kemang));

  // Without the name the line is empty again, and nothing asks for it.
  await user.clear(itemField(2));
  await user.tab();
  expect(screen.getByText("1 item")).toBeInTheDocument();
  await user.click(save());
  await screen.findByText("Barang masuk tercatat");
  expect(written).toMatchObject([{ body: { lines: [{ itemId: milk.id }] } }]);
});

test("a name that nobody chose is asked about before it is lost, and goes with its line", async () => {
  const { user } = openStock(url);
  await findSave();
  await user.type(itemField(1), "sir");
  await user.tab();
  await user.click(screen.getByRole("link", { name: "Batal" }));
  await user.click(
    await screen.findByRole("button", { name: "Lanjut mengisi" }),
  );
  expect(itemField(1)).toHaveValue("sir");

  await user.click(screen.getByRole("button", { name: "Hapus baris 1" }));
  expect(itemField(1)).toHaveValue("");
  expect(screen.getByText("0 item")).toBeInTheDocument();
});

test.each([
  {
    code: "E-220002",
    field: "itemId",
    find: itemField,
    message:
      "Item ini tidak dilacak stoknya. Nyalakan Lacak stok di halaman Produk.",
  },
  {
    code: "E-220006",
    field: "itemId",
    find: itemField,
    message: "Item ini sudah ada di baris lain.",
  },
  {
    code: "E-220003",
    field: "quantity",
    find: quantityField,
    message: /Jumlah ini tidak bisa dicatat\. Periksa lagi angkanya\./,
  },
  {
    code: "E-220004",
    field: "unitCostAmount",
    find: totalField,
    message: "Harga ini tidak bisa dicatat. Periksa lagi.",
  },
] as const)(
  "$code on $field lands on its line, also with an empty line before it",
  async ({ code, field, find, message }) => {
    const { user } = await openFilled();
    await user.click(addLine());
    await user.click(addLine());
    await fillLine(user, 3, cup, "500", "425000");
    apiServer.use(
      http.post(addressOf(kemang), () =>
        fail(409, code, { field: `lines.1.${field}` }),
      ),
    );
    await user.click(save());

    await waitFor(() => expect(find(3)).toHaveFocus());
    expect(find(3)).toHaveAccessibleDescription(message);
    expect(find(1)).not.toBeInvalid();
    expect(find(2)).not.toBeInvalid();
  },
);

test("the search also takes a whole barcode, and leaves out what cannot be chosen", async () => {
  const untracked = { ...palmSugar, isStocked: false };
  const { user } = openStock(url, {
    items: [...items.filter(({ id }) => id !== palmSugar.id), untracked],
  });
  await findSave();
  await user.click(itemField(1));
  await user.paste(`${bottledTea.barcode}`);
  // A scanner ends with it, before there is an answer.
  await user.keyboard("{Enter}");
  await waitFor(() => expect(itemField(1)).toHaveValue(bottledTea.name));

  await user.click(addLine());
  await user.click(itemField(2));
  await user.paste("teh");
  expect(
    await screen.findByText("Item ini sudah ada di baris lain.", {
      ignore: "[role=status]",
    }),
  ).toBeInTheDocument();
  await user.clear(itemField(2));
  await user.paste("gula aren");
  expect(
    await screen.findByText("Item tidak ditemukan.", {
      ignore: "[role=status]",
    }),
  ).toBeInTheDocument();
});

test("who may not see the catalogue chooses from the stock of the outlet", async () => {
  const { user, asked, written } = openStock(url, {
    user: { permissions: without("catalogue.view") },
  });
  await findSave();
  await fillLine(user, 1, milk, "12000", "216000");
  await user.click(save());

  await screen.findByText("Barang masuk tercatat");
  expect(written).toHaveLength(1);
  expect(asked.filter((address) => address.startsWith("/api/items"))).toEqual(
    [],
  );
});

test("a line goes away with what is typed in it, and the last one gets empty", async () => {
  const { user } = await openFilled();
  await user.click(addLine());
  await fillLine(user, 2, beans, "2000", "520000");
  await user.click(addLine());
  await fillLine(user, 3, cup, "500", "425000");

  await user.click(screen.getByRole("button", { name: `Hapus ${beans.name}` }));

  expect(itemField(2)).toHaveValue(cup.name);
  expect(quantityField(2)).toHaveValue("500");
  expect(totalField(2)).toHaveValue("Rp\u00a0425.000");
  expect(rows()).toHaveLength(2);
  const removeCup = screen.getByRole("button", { name: `Hapus ${cup.name}` });
  expect(removeCup).toHaveFocus();

  await user.keyboard("{Enter}");
  expect(
    screen.getByRole("button", { name: `Hapus ${milk.name}` }),
  ).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(screen.getByRole("button", { name: "Hapus baris 1" })).toHaveFocus();
  expect(itemField(1)).toHaveValue("");
  expect(totalField(1)).toHaveValue("");
  expect(screen.getByText("0 item")).toBeInTheDocument();
});

test("the goods go to the outlet that the form shows", async () => {
  const { user, router, written } = await openFilled();
  await user.click(screen.getByRole("button", { name: /Outlet$/ }));
  await user.click(await screen.findByRole("option", { name: sudirman.name }));
  // The lines stay: every outlet knows the items.
  expect(itemField(1)).toHaveValue(milk.name);
  await user.click(save());

  await screen.findByText("Barang masuk tercatat");
  expect(written.map(({ path }) => path)).toEqual([addressOf(sudirman)]);
  expect(router.state.location.href).toBe(`/stock?outletId=${sudirman.id}`);
});

test("another outlet that comes first later does not get the goods", async () => {
  const { user, comeBackAt, written } = await openFilled("/stock/goods-in");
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

  await user.click(save());
  await screen.findByText("Barang masuk tercatat");
  expect(written.map(({ path }) => path)).toEqual([addressOf(bintaro)]);
});

test("with a single outlet its name stands there without a choice", async () => {
  const { written, user } = await openFilled("/stock/goods-in", {
    outlets: [kemang],
  });
  expect(screen.getByText(kemang.name)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Outlet$/ })).toBeNull();

  await user.click(save());
  await screen.findByText("Barang masuk tercatat");
  expect(written.map(({ path }) => path)).toEqual([addressOf(kemang)]);
});

test("asks before typed input is lost, and only then", async () => {
  const { user, router } = openStock(url);
  await findSave();
  await user.click(addLine());
  await user.click(screen.getByRole("link", { name: "Batal" }));
  await waitFor(() =>
    expect(router.state.location.href).toBe(`/stock?outletId=${kemang.id}`),
  );

  act(() => router.history.back());
  await findSave();
  await user.type(quantityField(1), "12000");
  await user.click(screen.getByRole("link", { name: "Batal" }));
  const question = await screen.findByRole("alertdialog", {
    name: "Buang perubahan?",
  });
  await user.click(
    within(question).getByRole("button", { name: "Lanjut mengisi" }),
  );
  expect(quantityField(1)).toHaveValue("12.000");
});

test("nothing leaves while the goods are being saved", async () => {
  const { user, router, written } = await openFilled();
  const { released, release } = hold();
  apiServer.use(
    http.post(addressOf(kemang), async () => {
      await released;
    }),
  );
  await user.click(save());
  await waitFor(() => expect(quantityField(1)).toHaveAttribute("readonly"));
  await user.click(screen.getByRole("link", { name: "Batal" }));
  await user.click(addLine());
  expect(router.state.location.href).toBe(url);
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(rows()).toHaveLength(1);

  release();
  await screen.findByText("Barang masuk tercatat");
  expect(written).toHaveLength(1);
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

test("the same account finds its delivery again after the session ended", async () => {
  const page = await openFilled();
  const { user, written, loseNextAnswer } = page;
  loseNextAnswer();
  await user.click(save());
  await screen.findByRole("alert");
  await endSession();
  expect(await signIn(page, siti)).toBe(url);

  await findSave();
  expect(itemField(1)).toHaveValue(milk.name);
  expect(quantityField(1)).toHaveValue("12.000");
  expect(totalField(1)).toHaveValue("Rp\u00a0216.000");
  // It is still the same delivery, so the lost answer does no harm either.
  await user.click(save());
  await screen.findByText("Barang masuk tercatat");
  expect(written).toHaveLength(1);
});

test("a new sign-in still knows for which outlet the first try can be stored", async () => {
  const page = await openFilled();
  const { user, asked, loseNextAnswer } = page;
  loseNextAnswer();
  await user.click(save());
  await screen.findByRole("alert");
  await user.click(screen.getByRole("button", { name: /Outlet$/ }));
  await user.click(await screen.findByRole("option", { name: bintaro.name }));
  // This one never arrives.
  apiServer.use(
    http.post(addressOf(bintaro), () => HttpResponse.error(), { once: true }),
  );
  await user.click(save());
  await waitFor(() => expect(asked).toContain(addressOf(bintaro)));
  await screen.findByRole("alert");
  await endSession();
  await signIn(page, siti);

  await findSave();
  await user.click(save());
  expect(
    await screen.findByRole("link", { name: "Lihat riwayat" }),
  ).toHaveAttribute("href", `/stock/history?outletId=${kemang.id}`);
});

test("a delivery for an outlet that the account has lost does not go to another", async () => {
  const page = await openFilled();
  const { user } = page;
  await user.click(screen.getByRole("button", { name: /Outlet$/ }));
  await user.click(await screen.findByRole("option", { name: sudirman.name }));
  await endSession();
  apiServer.use(http.get("/api/outlets", () => ok([kemang], { total: 1 })));
  await signIn(page, { ...siti, outletIds: [kemang.id] });

  await findSave();
  expect(screen.getByText(kemang.name)).toBeInTheDocument();
  expect(itemField(1)).toHaveValue("");
});

test("another account finds an empty form", async () => {
  const page = await openFilled();
  await endSession();
  await signIn(page, budi);
  await act(() => page.router.navigate({ href: url }));

  await findSave();
  expect(itemField(1)).toHaveValue("");
  expect(quantityField(1)).toHaveValue("");
});

test("the outlets are read again after one turned out to be archived", async () => {
  const { user, asked } = await openFilled();
  const countReads = () =>
    asked.filter((address) => address.startsWith("/api/outlets?")).length;
  const before = countReads();
  apiServer.use(http.post(addressOf(kemang), () => fail(409, "E-180004")));
  await user.click(save());

  await screen.findByText(
    "Outlet ini sudah diarsipkan, jadi stoknya tidak bisa diubah.",
  );
  await waitFor(() => expect(countReads()).toBeGreaterThan(before));
});

test("a role that lost the right keeps its input", async () => {
  const { user } = await openFilled();
  apiServer.use(
    http.post(addressOf(kemang), () => fail(403, "E-110011")),
    http.get("/api/auth/get-session", () =>
      ok({ ...siti, permissions: without("stock.manage") }),
    ),
  );
  await user.click(save());

  expect(
    await screen.findByText(
      "Peranmu tidak lagi bisa mencatat stok. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu.",
    ),
  ).toBeInTheDocument();
  expect(quantityField(1)).toHaveValue("12.000");
});

test("a role without the right gets no form, and nothing is asked", async () => {
  const { asked } = openStock(url, {
    user: { permissions: without("stock.manage") },
  });
  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Barang masuk",
    }),
  ).toBeInTheDocument();
  expect(asked.filter((address) => /items|outlets/.test(address))).toEqual([]);
});

test("a business that has not paid sees the form and why it cannot save", async () => {
  openStock(url, { isReadOnly: true });
  expect(await findSave()).toHaveAccessibleDescription(
    /Bayar tagihan untuk mengubah data/,
  );
  expect(addLine()).toHaveAttribute("aria-disabled", "true");
  expect(quantityField(1)).toHaveAttribute("readonly");
  expect(itemField(1)).toHaveAttribute("readonly");
});

test("an outlet of others gets no form", async () => {
  const { asked } = openStock(url, { outlets: [bintaro] });
  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke outlet ini",
    }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Simpan/ })).toBeNull();
  expect(asked.filter((address) => address.includes(kemang.id))).toEqual([]);
});

test("a business without an outlet is told what comes first", async () => {
  openStock("/stock/goods-in", { outlets: [] });
  expect(
    await screen.findByRole("heading", { name: "Belum ada outlet" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Simpan/ })).toBeNull();
});

test("the outlets that did not come can be asked for again", async () => {
  const { user } = openStock(url);
  apiServer.use(
    http.get("/api/outlets", () => fail(403, "E-110011"), { once: true }),
  );
  expect(
    await screen.findByRole("heading", {
      name: "Barang masuk belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));
  expect(await findSave()).toBeInTheDocument();
});
