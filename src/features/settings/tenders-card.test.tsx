import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http } from "msw";
import { expect, test } from "vitest";
import type { ErrorCode } from "../../lib/api/request.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { without } from "../../testing/permissions.ts";
import { openPayments } from "../../testing/settings.ts";
import {
  bcaCard,
  bcaQris,
  bcaTransfer,
  cash,
  tenders,
} from "../../testing/tenders.ts";

const button = (name: string) => screen.getByRole("button", { name });
const dialog = (name: string) => screen.queryByRole("dialog", { name });
const nameField = () => screen.getByRole("textbox", { name: "Nama di kasir" });
const kindField = () => screen.getByRole("button", { name: /Jenis$/ });
const usualDescription =
  "Berlaku untuk semua outlet. Kasir mengonfirmasi pembayaran sendiri, tidak tersambung ke bank.";

const findTable = async () => {
  const table = await screen.findByRole("table", { name: "Metode bayar" });
  await waitFor(() => expect(table).toHaveAttribute("aria-busy", "false"));
  return table;
};

/** The texts of each row, without the menu. */
async function findRows() {
  const [, ...rows] = within(await findTable()).getAllByRole("row");
  return rows.map((row) =>
    [
      within(row).getByRole("rowheader"),
      ...within(row).getAllByRole("cell"),
    ].flatMap(({ textContent }) =>
      textContent && !textContent.startsWith("Aksi untuk") ? [textContent] : [],
    ),
  );
}

async function openMenu(user: UserEvent, name: string) {
  await user.click(
    await screen.findByRole("button", { name: `Aksi untuk ${name}` }),
  );
  return screen.getAllByRole("menuitem").map(({ textContent }) => textContent);
}

async function choose(user: UserEvent, name: string, action: string) {
  await openMenu(user, name);
  await user.click(screen.getByRole("menuitem", { name: action }));
}

const refuse = (status: number, code: ErrorCode, field?: string) => () =>
  fail(status, code, { field });

const off = { ...bcaTransfer, isActive: false };
const withOneOff = [cash, off, bcaCard];

test("shows every method in the order of the business, the ones that are off too", async () => {
  openPayments({ rows: [...tenders.slice(0, 4), off] });

  expect(await findRows()).toEqual([
    ["TunaiTunai", "Aktif"],
    ["BCA EDCKartu di mesin EDC", "Aktif"],
    ["QRIS BCAQRIS di mesin EDC", "Aktif"],
    ["QRIS statis tokoQRIS statis", "Aktif"],
    ["Transfer BCATransfer bank", "Nonaktif"],
  ]);
  expect(screen.getByText(usualDescription)).toBeInTheDocument();
  await waitFor(() =>
    expect(document.title).toBe("Pembayaran · Pengaturan · Lumio"),
  );
});

test("cash can only get another name", async () => {
  const { user } = openPayments({ rows: withOneOff });

  expect(await openMenu(user, "Tunai")).toEqual(["Ubah nama"]);
  await user.keyboard("{Escape}");
  expect(await openMenu(user, "BCA EDC")).toEqual(["Ubah nama", "Nonaktifkan"]);
  await user.keyboard("{Escape}");
  expect(await openMenu(user, "Transfer BCA")).toEqual([
    "Ubah nama",
    "Aktifkan",
  ]);
});

test("adds a method, and says what the cashier does with it", async () => {
  const { user, created } = openPayments();
  await findTable();

  await user.click(button("Tambah metode bayar"));
  expect(dialog("Tambah metode bayar")).toHaveAccessibleDescription(
    "Setelah ditambah, centang di outlet yang menerimanya.",
  );
  expect(kindField()).toHaveTextContent("Pilih jenis");
  await user.click(kindField());
  expect(
    screen.getAllByRole("option").map(({ textContent }) => textContent),
  ).toEqual([
    "Kartu di mesin EDC",
    "QRIS di mesin EDC",
    "QRIS statis",
    "Transfer bank",
  ]);
  await user.click(screen.getByRole("option", { name: "QRIS statis" }));
  expect(
    screen.getByText(
      "Kode QRIS cetak milik tokomu. Kasir memeriksa pembayaran lalu menekan Sudah dibayar.",
    ),
  ).toBeInTheDocument();
  await user.type(nameField(), " QRIS kasir depan {Enter}");

  expect(
    await screen.findByText("QRIS kasir depan ditambahkan"),
  ).toBeInTheDocument();
  expect(created).toEqual([
    {
      id: expect.stringMatching(/^[0-9a-f-]{36}$/) as string,
      kind: "static_qris",
      name: "QRIS kasir depan",
    },
  ]);
  expect(dialog("Tambah metode bayar")).not.toBeInTheDocument();
  expect(
    await screen.findByRole("rowheader", { name: /QRIS kasir depan/ }),
  ).toBeInTheDocument();
});

test("asks for the kind and the name before anything is sent", async () => {
  const { user, created } = openPayments();
  await findTable();
  await user.click(button("Tambah metode bayar"));

  await user.click(button("Tambah"));

  expect(kindField()).toHaveFocus();
  expect(kindField()).toHaveAccessibleDescription("Pilih jenis metode bayar.");
  expect(nameField()).toHaveAccessibleDescription("Tulis nama metode bayar.");
  // One character of two units each, which the API counts once.
  await user.click(nameField());
  await user.paste("\u{1F4B3}".repeat(41));
  expect(nameField()).toHaveAccessibleDescription(
    "Nama terlalu panjang. Pakai maksimal 40 karakter.",
  );
  await user.clear(nameField());
  await user.paste("\u{1F4B3}".repeat(40));
  expect(nameField()).toHaveAccessibleDescription(
    "Contoh: BCA EDC, QRIS Mandiri.",
  );
  expect(created).toEqual([]);
});

test("a second try after a lost answer has the same id", async () => {
  const { user, created } = openPayments();
  await findTable();
  let lostId: unknown;
  apiServer.use(
    http.post<never, { id: string }>(
      "/api/tenders",
      async ({ request }) => {
        lostId = (await request.json()).id;
        return Response.error();
      },
      { once: true },
    ),
  );
  await user.click(button("Tambah metode bayar"));
  await user.click(kindField());
  await user.click(screen.getByRole("option", { name: "Transfer bank" }));
  await user.type(nameField(), "Transfer Mandiri");

  await user.click(button("Tambah"));
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  await user.click(button("Tambah"));

  await waitFor(() => expect(created).toHaveLength(1));
  expect(created[0].id).toBe(lostId);
});

test.each([
  [
    "bca EDC",
    "Nama ini sudah dipakai metode BCA EDC. Huruf besar dan kecil dianggap sama. Pakai nama lain.",
  ],
  [
    "GoPay",
    "Nama ini sudah dipakai metode lain. Huruf besar dan kecil dianggap sama. Pakai nama lain.",
  ],
])("a name that another method has is told: %s", async (name, message) => {
  const { user } = openPayments();
  apiServer.use(
    http.patch("/api/tenders/:tenderId", refuse(409, "E-140001", "name")),
  );
  await choose(user, bcaQris.name, "Ubah nama");
  await user.clear(nameField());

  await user.type(nameField(), `${name}{Enter}`);

  await waitFor(() => expect(nameField()).toHaveAccessibleDescription(message));
  expect(nameField()).toHaveFocus();
  expect(nameField()).toHaveValue(name);
});

test("gives a method another name, but no other kind", async () => {
  const { user, updated } = openPayments();

  await choose(user, bcaCard.name, "Ubah nama");
  expect(dialog("Ubah metode bayar")).toHaveAccessibleDescription(
    "Nama baru muncul di tablet setelah sinkron berikutnya.",
  );
  const kind = screen.getByRole("textbox", { name: "Jenis" });
  expect(kind).toHaveValue("Kartu di mesin EDC");
  expect(kind).toHaveAttribute("readonly");
  expect(nameField()).toHaveValue("BCA EDC");
  await user.type(nameField(), " 2{Enter}");

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(updated).toEqual([{ name: "BCA EDC 2" }]);
  expect(
    await screen.findByRole("rowheader", { name: /BCA EDC 2/ }),
  ).toBeInTheDocument();
});

test("the same name closes the dialog and sends nothing", async () => {
  const { user, updated } = openPayments();
  await choose(user, bcaCard.name, "Ubah nama");

  await user.type(nameField(), " {Enter}");

  await waitFor(() =>
    expect(dialog("Ubah metode bayar")).not.toBeInTheDocument(),
  );
  expect(updated).toEqual([]);
});

test("the old name of a method goes out again after a lost answer", async () => {
  const { user, updated } = openPayments();
  apiServer.use(
    http.patch("/api/tenders/:tenderId", () => Response.error(), {
      once: true,
    }),
  );
  await choose(user, bcaCard.name, "Ubah nama");
  await user.type(nameField(), " 2{Enter}");
  await screen.findByRole("alert");

  await user.clear(nameField());
  await user.type(nameField(), "BCA EDC{Enter}");

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(updated).toEqual([{ name: "BCA EDC" }]);
});

test("asks before a method leaves every outlet", async () => {
  const { user, updated } = openPayments();

  await choose(user, bcaCard.name, "Nonaktifkan");
  expect(
    screen.getByRole("alertdialog", { name: "Nonaktifkan BCA EDC?" }),
  ).toHaveAccessibleDescription(
    "BCA EDC langsung keluar dari daftar semua outlet, dan hilang dari tablet setelah sinkron berikutnya. Kalau nanti diaktifkan lagi, centang lagi di tiap outlet.",
  );
  expect(button("Batal")).toHaveFocus();
  await user.click(button("Nonaktifkan"));

  expect(await screen.findByText("BCA EDC dinonaktifkan")).toBeInTheDocument();
  expect(updated).toEqual([{ isActive: false }]);
  await waitFor(async () =>
    expect(await findRows()).toContainEqual([
      "BCA EDCKartu di mesin EDC",
      "Nonaktif",
    ]),
  );
});

test("a method that is gone is told in the question", async () => {
  const { user } = openPayments();
  apiServer.use(http.patch("/api/tenders/:tenderId", refuse(404, "E-140003")));
  await choose(user, bcaCard.name, "Nonaktifkan");

  await user.click(button("Nonaktifkan"));

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Metode bayar belum dinonaktifkan");
  expect(alert).toHaveTextContent("Data ini tidak ditemukan lagi.");
});

test("turns a method on without a question, and says what is still to do", async () => {
  const { user, updated } = openPayments({ rows: withOneOff });

  await choose(user, off.name, "Aktifkan");

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Transfer BCA aktif lagi, tapi belum dipakai di outlet mana pun. Centang di tiap outlet yang menerimanya.",
  );
  expect(updated).toEqual([{ isActive: true }]);
  await user.click(button("Tutup"));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Metode bayar" })).toHaveFocus();
});

test("that no outlet uses the method goes away with the save of one", async () => {
  const { user } = openPayments({ rows: withOneOff });
  await choose(user, off.name, "Aktifkan");
  await screen.findByText(/belum dipakai di outlet mana pun/);

  await user.click(await screen.findByRole("checkbox", { name: off.name }));
  await user.click(button("Simpan"));

  await screen.findByText("Metode bayar Kopi Senja · Sudirman tersimpan");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("a method that is not on again is told although another one is", async () => {
  const offCard = { ...bcaCard, isActive: false };
  const { user } = openPayments({ rows: [cash, off, offCard] });
  const { released, release } = hold();
  apiServer.use(
    http.patch<{ tenderId: string }>(
      "/api/tenders/:tenderId",
      async ({ params }) => {
        if (params.tenderId !== off.id) return undefined;
        await released;
        return fail(404, "E-140003");
      },
    ),
  );
  await choose(user, off.name, "Aktifkan");
  await choose(user, offCard.name, "Aktifkan");
  await screen.findByText(/^BCA EDC aktif lagi/);

  release();

  expect(
    await screen.findByText("Transfer BCA belum aktif lagi"),
  ).toBeInTheDocument();
});

test("says above the cards why a method is not on again", async () => {
  const { user } = openPayments({ rows: withOneOff });
  apiServer.use(http.patch("/api/tenders/:tenderId", refuse(403, "E-180002")));

  await choose(user, off.name, "Aktifkan");

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Transfer BCA belum aktif lagi");
  expect(alert).toHaveTextContent(
    "Berlaku untuk semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
  );
});

test.each([
  [
    "a person of some outlets",
    { hasAllOutlets: false },
    "Berlaku untuk semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
  ],
  [
    "a role that may only look",
    { permissions: without("tenders.manage") },
    usualDescription,
  ],
])("%s has nothing to change them with", async (_who, options, description) => {
  openPayments(options);

  expect(await screen.findByText(description)).toBeInTheDocument();
  expect(await findRows()).toHaveLength(5);
  expect(
    screen.getAllByRole("columnheader").map(({ textContent }) => textContent),
  ).toEqual(["Nama", "Status"]);
  expect(
    screen.queryByRole("button", { name: /^Aksi untuk/ }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Tambah metode bayar" }),
  ).not.toBeInTheDocument();
});

test("in a business that no longer pays every action says why", async () => {
  const reason = "Langganan berhenti. Bayar tagihan untuk mengubah data.";
  const { user } = openPayments({
    subscriptionStatus: {
      state: "read_only",
      sellingAllowed: false,
      stateEndsAt: null,
      changedAt: "2026-12-19T09:00:00.000Z",
      suspendedAt: null,
    },
  });
  await findTable();

  expect(button("Tambah metode bayar")).toHaveAccessibleDescription(reason);
  await openMenu(user, bcaCard.name);
  for (const item of screen.getAllByRole("menuitem")) {
    expect(item).toHaveAccessibleDescription(reason);
  }
});

test("a list that could not be read can be asked again, for both cards at once", async () => {
  const { user } = openPayments();
  apiServer.use(http.get("/api/tenders", refuse(400, "E-100008")));

  expect(
    await screen.findByText("Metode bayar belum bisa dibuka"),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Tambah metode bayar" }),
  ).not.toBeInTheDocument();

  apiServer.use(
    http.get("/api/tenders", () => ok(tenders, { total: tenders.length })),
  );
  const card = screen.getByRole("region", { name: "Metode bayar" });
  await user.click(within(card).getByRole("button", { name: "Coba lagi" }));
  expect(await findRows()).toHaveLength(5);
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Metode bayar" })).toHaveFocus(),
  );
  expect(
    screen.queryByRole("button", { name: "Coba lagi" }),
  ).not.toBeInTheDocument();
});

test("a role that may not see how outlets sell has no way in", async () => {
  const { asked } = openPayments({
    permissions: without("selling-settings.view"),
  });

  expect(
    await screen.findByText("Kamu tidak punya akses ke Pembayaran"),
  ).toBeInTheDocument();
  expect(asked.filter((url) => url.startsWith("/api/tenders"))).toEqual([]);
});
