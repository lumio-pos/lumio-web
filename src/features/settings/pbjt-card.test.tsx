import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import type { ErrorCode } from "../../lib/api/request.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { billSettings } from "../../testing/bill-settings.ts";
import { hold } from "../../testing/hold.ts";
import { now } from "../../testing/now.ts";
import { allPermissions, without } from "../../testing/permissions.ts";
import { session } from "../../testing/session.ts";
import { openTax } from "../../testing/settings.ts";

const card = () => within(screen.getByRole("region", { name: "PBJT" }));
const rate = () => card().getByRole("textbox", { name: "Tarif PBJT (%)" });
const added = () => card().getByRole("radio", { name: "Ditambahkan di struk" });
const included = () => card().getByRole("radio", { name: "Termasuk di harga" });
const save = () => card().getByRole("button", { name: "Simpan" });
const question = () => within(screen.getByRole("alertdialog"));
/** With the blank of an amount, which does not break. */
const rp = (text: string) => text.replaceAll("Rp ", "Rp\u00a0");

/** Opens the page and waits for the form. */
async function openForm(options: Parameters<typeof openTax>[0] = {}) {
  const page = openTax(options);
  await screen.findByRole("textbox", { name: "Tarif PBJT (%)" });
  return page;
}

function refuse(status: number, code: ErrorCode, field?: string) {
  apiServer.use(
    http.patch("/api/bill-settings", () => fail(status, code, { field })),
  );
}

test("shows the saved rate and the saved way, with a price as an example", async () => {
  await openForm();

  expect(rate()).toHaveValue("10");
  expect(rate()).toHaveAccessibleDescription(
    "Isi 0 kalau usahamu tidak memungut PBJT.",
  );
  expect(added()).toBeChecked();
  expect(added()).toHaveAccessibleDescription(
    rp("Rp 20.000 + Rp 2.000 Harga di menu belum termasuk pajak"),
  );
  expect(included()).toHaveAccessibleDescription(
    rp("Rp 22.000 Pajak Rp 2.000 sudah ada di harga"),
  );
  expect(
    screen.getByText(
      "Pajak daerah untuk makanan dan minuman. Cek tarif di daerahmu, paling tinggi 10%.",
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Berlaku untuk semua outlet dan hanya untuk produk yang kena pajak. Penjualan lama tidak berubah.",
    ),
  ).toBeInTheDocument();
});

test.each(["8,5", "8.5"])("%s saves 8.5 percent", async (typed) => {
  const { user, sent } = await openForm();

  await user.clear(rate());
  await user.type(rate(), `${typed}{Enter}`);

  expect(await screen.findByText("PBJT tersimpan")).toBeInTheDocument();
  expect(sent).toEqual([{ pbjtRate: "8.5" }]);
  expect(rate()).toHaveValue("8,5");
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

test("no tax is a rate too", async () => {
  const { user, sent } = await openForm();

  await user.clear(rate());
  await user.type(rate(), "0");
  await user.click(save());

  await waitFor(() => expect(sent).toEqual([{ pbjtRate: "0" }]));
});

test.each([
  ["10,5", "Tarif paling tinggi 10%."],
  ["", "Tulis tarif, misalnya 10 atau 8,5."],
])("refuses %j and sends nothing", async (typed, message) => {
  const { user, sent } = await openForm();

  await user.clear(rate());
  if (typed) await user.type(rate(), typed);
  await user.click(save());

  expect(rate()).toHaveAccessibleDescription(message);
  expect(rate()).toHaveFocus();
  expect(sent).toEqual([]);
});

test("the example follows the typed rate, and stays at 10 percent without one", async () => {
  const { user } = await openForm();

  const drawn = rp("Rp 22.000 Pajak Rp 2.000 sudah ada di harga");

  await user.clear(rate());
  expect(included()).toHaveAccessibleDescription(drawn);
  await user.type(rate(), "0");
  expect(included()).toHaveAccessibleDescription(drawn);
  await user.clear(rate());
  await user.type(rate(), "7,25");
  expect(added()).toHaveAccessibleDescription(
    rp("Rp 20.000 + Rp 1.450 Harga di menu belum termasuk pajak"),
  );
  expect(included()).toHaveAccessibleDescription(
    rp("Rp 21.450 Pajak Rp 1.450 sudah ada di harga"),
  );
  await user.type(rate(), "5");
  expect(included()).toHaveAccessibleDescription(drawn);
});

test("asks before the tax moves into the prices, which do not change", async () => {
  const { user, sent } = await openForm();
  await user.clear(rate());
  await user.type(rate(), "5");

  await user.click(included());
  await user.click(save());

  expect(
    screen.getByRole("alertdialog", {
      name: "Ubah jadi pajak sudah termasuk di harga?",
    }),
  ).toHaveAccessibleDescription(
    "Harga produk tidak ikut berubah. Kalau harga sekarang belum termasuk pajak, naikkan dulu di Produk supaya pendapatanmu tidak berkurang.",
  );
  await user.click(question().getByRole("button", { name: "Batal" }));
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(sent).toEqual([]);
  expect(rate()).toHaveValue("5");
  expect(included()).toBeChecked();
  await waitFor(() => expect(save()).toHaveFocus());

  await user.click(save());
  await user.click(
    question().getByRole("button", { name: "Ubah cara hitung" }),
  );
  expect(await screen.findByText("PBJT tersimpan")).toBeInTheDocument();
  expect(sent).toEqual([{ pbjtRate: "5", isTaxInclusive: true }]);
  expect(included()).toBeChecked();
});

test("asks the other way round as well", async () => {
  const { user, sent } = await openForm({ business: { isTaxInclusive: true } });
  expect(included()).toBeChecked();

  await user.click(added());
  await user.click(save());

  expect(
    screen.getByRole("alertdialog", {
      name: "Ubah jadi pajak ditambahkan di struk?",
    }),
  ).toHaveAccessibleDescription(
    "Harga produk tidak ikut berubah. Kalau harga sekarang sudah termasuk pajak, turunkan dulu di Produk supaya pelanggan tidak membayar lebih.",
  );
  await user.click(
    question().getByRole("button", { name: "Ubah cara hitung" }),
  );
  await waitFor(() => expect(sent).toEqual([{ isTaxInclusive: false }]));
});

test("a save without a change shows what is stored now", async () => {
  const { user, sent, meanwhile } = await openForm();
  meanwhile({ pbjtRate: "7" });

  await user.click(save());

  expect(await screen.findByText("PBJT tersimpan")).toBeInTheDocument();
  expect(sent).toEqual([{}]);
  expect(rate()).toHaveValue("7");
});

test("does not send back what somebody else changed meanwhile", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now });
  onTestFinished(() => void vi.useRealTimers());
  const { user, sent, asked, meanwhile, comeBackAt } = await openForm();
  await user.clear(rate());
  await user.type(rate(), "7");
  meanwhile({ isTaxInclusive: true });
  await comeBackAt("2026-12-20T07:33:00.000Z");
  expect(asked).toContain("/api/bill-settings");

  await user.click(save());

  expect(await screen.findByText("PBJT tersimpan")).toBeInTheDocument();
  expect(sent).toEqual([{ pbjtRate: "7" }]);
  expect(included()).toBeChecked();
});

test("the most the law allows is named at the field when the API refuses it", async () => {
  const { user } = await openForm();
  refuse(400, "E-140006", "pbjtRate");

  await user.clear(rate());
  await user.type(rate(), "9{Enter}");

  await waitFor(() =>
    expect(rate()).toHaveAccessibleDescription("Tarif paling tinggi 10%."),
  );
  expect(rate()).toHaveFocus();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("keeps the input after a lost answer, and the button sends it again", async () => {
  const { user, sent } = await openForm();
  apiServer.use(
    http.patch("/api/bill-settings", () => Response.error(), { once: true }),
  );
  await user.clear(rate());
  await user.type(rate(), "5");
  await user.click(included());
  const confirm = async () => {
    await user.click(save());
    await user.click(
      question().getByRole("button", { name: "Ubah cara hitung" }),
    );
  };

  await confirm();
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(rate()).toHaveValue("5");
  expect(included()).toBeChecked();
  await confirm();

  expect(await screen.findByText("PBJT tersimpan")).toBeInTheDocument();
  expect(sent).toEqual([{ pbjtRate: "5", isTaxInclusive: true }]);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("the old rate goes out again after a lost answer, also when no read follows", async () => {
  const { user, sent } = await openForm();
  apiServer.use(
    http.get("/api/bill-settings", () => fail(400, "E-100008")),
    http.patch("/api/bill-settings", () => Response.error(), { once: true }),
  );
  await user.clear(rate());
  await user.type(rate(), "5{Enter}");
  await screen.findByRole("alert");

  await user.clear(rate());
  await user.type(rate(), "10");
  await user.click(save());

  expect(await screen.findByText("PBJT tersimpan")).toBeInTheDocument();
  expect(sent).toEqual([{ pbjtRate: "10" }]);
});

test("nothing leads away while it is sent", async () => {
  const { user, router } = await openForm();
  const { released, release } = hold();
  apiServer.use(
    http.patch("/api/bill-settings", async () => void (await released), {
      once: true,
    }),
  );
  await user.clear(rate());
  await user.type(rate(), "5{Enter}");

  await user.click(screen.getByRole("link", { name: "Usaha" }));

  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/settings/tax");
  release();
  expect(await screen.findByText("PBJT tersimpan")).toBeInTheDocument();
  expect(rate()).toHaveValue("5");
});

test("a person of some outlets only reads it, and learns why", async () => {
  await openForm({ hasAllOutlets: false });

  expect(
    await screen.findByText(
      "Berlaku untuk semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
    ),
  ).toBeInTheDocument();
  expect(rate()).toHaveValue("10");
  expect(rate()).toHaveAttribute("readonly");
  expect(card().queryByRole("button")).not.toBeInTheDocument();
});

test("says so when the person has just lost some of the outlets", async () => {
  const { user, asked, untilIdle } = await openForm();
  await untilIdle();
  refuse(403, "E-180002");
  apiServer.use(
    http.get("/api/auth/get-session", () =>
      ok(session({ permissions: allPermissions, hasAllOutlets: false })),
    ),
  );
  asked.length = 0;

  await user.clear(rate());
  await user.type(rate(), "5{Enter}");

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("PBJT belum tersimpan");
  expect(alert).toHaveTextContent(
    "Berlaku untuk semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
  );
  await waitFor(() => expect(asked).toContain("/api/auth/get-session"));
  await untilIdle();
  expect(rate()).toHaveValue("5");
  expect(rate()).not.toHaveAttribute("readonly");
  expect(save()).toBeInTheDocument();
});

test("a role without the right reads the tax and cannot change it", async () => {
  await openForm({ permissions: without("bill-settings.manage") });

  expect(rate()).toHaveAttribute("readonly");
  expect(added()).toBeChecked();
  expect(card().queryByRole("button")).not.toBeInTheDocument();
  expect(
    screen.getByText(/^Pajak daerah untuk makanan dan minuman\./),
  ).toBeInTheDocument();
});

test("in a business that no longer pays the button says why", async () => {
  await openForm({
    subscriptionStatus: {
      state: "read_only",
      sellingAllowed: false,
      stateEndsAt: null,
      changedAt: "2026-12-19T09:00:00.000Z",
      suspendedAt: null,
    },
  });

  expect(rate()).toHaveAttribute("readonly");
  expect(save()).toHaveAccessibleDescription(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );
});

test("shows no rate before the saved one is there", async () => {
  const { released, release } = hold();
  openTax();
  apiServer.use(
    http.get("/api/bill-settings", async () => {
      await released;
      return ok(billSettings({ pbjtRate: "8.5" }));
    }),
  );
  await screen.findByRole("region", { name: "PBJT" });
  expect(card().queryByRole("textbox")).not.toBeInTheDocument();
  expect(card().queryByRole("button")).not.toBeInTheDocument();

  release();
  expect(
    await screen.findByRole("textbox", { name: "Tarif PBJT (%)" }),
  ).toHaveValue("8,5");
});

test("a rate that could not be read gives no form, and Coba lagi asks again", async () => {
  const { user } = openTax({ business: { pbjtRate: "8.5" } });
  apiServer.use(
    http.get("/api/bill-settings", () => fail(400, "E-100005"), { once: true }),
  );

  expect(
    await screen.findByText("Tarif pajak belum bisa dibuka"),
  ).toBeInTheDocument();
  expect(card().queryByRole("textbox")).not.toBeInTheDocument();
  expect(card().queryByRole("radio")).not.toBeInTheDocument();
  expect(
    card().queryByRole("button", { name: "Simpan" }),
  ).not.toBeInTheDocument();

  await user.click(card().getByRole("button", { name: "Coba lagi" }));
  expect(
    await screen.findByRole("textbox", { name: "Tarif PBJT (%)" }),
  ).toHaveValue("8,5");
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "PBJT" })).toHaveFocus(),
  );
});

test("asks before typed input is lost, and Buang brings the saved one back", async () => {
  const { user } = await openForm();
  await user.clear(rate());
  await user.type(rate(), "5");
  await user.click(included());

  await user.click(screen.getByRole("link", { name: "Usaha" }));
  await user.click(question().getByRole("button", { name: "Lanjut mengisi" }));
  expect(rate()).toHaveValue("5");

  await user.click(screen.getByRole("link", { name: "Usaha" }));
  await user.click(question().getByRole("button", { name: "Buang" }));
  expect(
    await screen.findByRole("textbox", { name: "Nama usaha" }),
  ).toBeInTheDocument();
});

test("a role that has just lost the right keeps the input and the button", async () => {
  const { user, untilIdle } = await openForm();
  refuse(403, "E-110011");
  apiServer.use(
    http.get("/api/auth/get-session", () =>
      ok(session({ permissions: without("bill-settings.manage") })),
    ),
  );
  await user.clear(rate());
  await user.type(rate(), "5{Enter}");

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Isianmu tetap ada di sini.",
  );
  await untilIdle();
  expect(rate()).toHaveValue("5");
  expect(save()).toBeInTheDocument();
});
