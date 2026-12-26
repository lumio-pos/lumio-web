import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, test, vi } from "vitest";
import type {
  DevicePrinter,
  DevicePrinterCreate,
  DevicePrinterUpdate,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { frontTill, revokedTill } from "../../testing/devices.ts";
import { hold } from "../../testing/hold.ts";
import { openDevices, readOnly } from "../../testing/open-devices.ts";
import { without } from "../../testing/permissions.ts";
import {
  fivePrinters,
  mainPrinter,
  printer,
  receiptSettings,
  sparePrinter,
} from "../../testing/printers.ts";

const PRINTERS = "/api/devices/:id/printers";
const PRINTER = `${PRINTERS}/:printerId`;
const RECEIPTS = "/api/outlets/:id/receipt-settings";

const button = (name: string) => screen.getByRole("button", { name });
const findButton = (name: string) => screen.findByRole("button", { name });
const field = (name: string) => screen.getByRole("textbox", { name });
const choice = (label: string) =>
  screen.getByRole("button", { name: new RegExp(`${label}$`) });
const sectionTitle = () => screen.getByRole("heading", { name: "Printer" });
const rows = () =>
  screen.getAllByRole("listitem").map((row) => row.textContent);

/** Opens the details of a till, with an API that keeps what it is sent. */
function openPrinters({
  printers = [mainPrinter, sparePrinter],
  device = frontTill,
  user,
}: Parameters<typeof openDevices>[0] & { device?: typeof frontTill } = {}) {
  let stored = printers;
  const sent: unknown[] = [];
  const page = openDevices({ url: `/devices?deviceId=${device.id}`, user });
  /** One that becomes the main one takes the place of the other. */
  const store = (changed: DevicePrinter) => {
    const others = stored
      .filter(({ id }) => id !== changed.id)
      .map((each) =>
        changed.isDefault ? { ...each, isDefault: false } : each,
      );
    stored = [...others, changed].sort((one, other) =>
      one.createdAt.localeCompare(other.createdAt),
    );
    return ok(changed);
  };
  apiServer.use(
    http.get(PRINTERS, () => ok(stored, { total: stored.length })),
    http.post<never, DevicePrinterCreate>(PRINTERS, async ({ request }) => {
      const body = await request.json();
      sent.push(body);
      const known = stored.find(({ id }) => id === body.id);
      if (known) return ok(known);
      return store(
        printer("", {
          ...body,
          paperWidth: body.paperWidth ?? null,
          isDefault: stored.length === 0 || body.isDefault === true,
          createdAt: "2026-12-20T07:32:00.000Z",
        }),
      );
    }),
    http.patch<{ printerId: string }, DevicePrinterUpdate>(
      PRINTER,
      async ({ params: { printerId }, request }) => {
        const changes = await request.json();
        sent.push(changes);
        const known = stored.find(({ id }) => id === printerId);
        return known ? store({ ...known, ...changes }) : fail(404, "E-140011");
      },
    ),
    http.delete<{ printerId: string }>(PRINTER, ({ params: { printerId } }) => {
      sent.push({ deleted: printerId });
      const known = stored.find(({ id }) => id === printerId);
      if (!known) return fail(404, "E-140011");
      stored = stored.filter(({ id }) => id !== printerId);
      if (known.isDefault && stored.length > 0) {
        store({ ...stored[0], isDefault: true });
      }
      return ok(null);
    }),
  );
  return { ...page, sent };
}

async function choose(user: UserEvent, label: string, option: string) {
  await user.click(choice(label));
  await user.click(await screen.findByRole("option", { name: option }));
}

async function openAdding(options?: Parameters<typeof openPrinters>[0]) {
  const page = openPrinters(options);
  await page.user.click(await findButton("Tambah printer"));
  await screen.findByRole("dialog", { name: "Tambah printer" });
  return page;
}

async function openChanging(
  options?: Parameters<typeof openPrinters>[0],
  index = 0,
) {
  const page = openPrinters(options);
  await findButton("Tambah printer");
  await page.user.click(screen.getAllByRole("button", { name: "Ubah" })[index]);
  await screen.findByRole("dialog", { name: "Ubah printer" });
  return page;
}

/** The details are back, and the focus is where the person left them. */
async function expectDetails() {
  await screen.findByRole("dialog", { name: "Kasir depan" });
  await waitFor(() => expect(sectionTitle()).toHaveFocus());
}

test("shows the printers of a device as the design draws them", async () => {
  const { asked } = openPrinters();
  await screen.findByText("Bluetooth · 58 mm (ikut outlet)");
  expect(asked).toContain(
    `/api/outlets/${frontTill.outletId}/receipt-settings`,
  );

  expect(rows()).toEqual([
    "Printer kasirUtamaBluetooth · 58 mm (ikut outlet)DC:0D:30:7A:41:9EUbah",
    "Printer cadanganJaringan · 80 mm192.168.1.50:9100Ubah",
  ]);
  expect(screen.getByText("2 dari 5")).toBeVisible();
  expect(
    screen.getByText(
      "Printer utama mencetak struk dan tiket pesanan. Perubahan dari sini sampai ke tablet saat sinkron berikutnya.",
    ),
  ).toBeVisible();
  const [first, second] = screen.getAllByRole("button", { name: "Ubah" });
  expect(first).toHaveAccessibleDescription("Printer kasir");
  expect(second).toHaveAccessibleDescription("Printer cadangan");
});

test("does not guess how wide the paper of the outlet is", async () => {
  const answer = hold();
  openPrinters();
  apiServer.use(
    http.get(RECEIPTS, async () => {
      await answer.released;
      return ok({ ...receiptSettings, paperWidth: "mm80" });
    }),
  );

  expect(await screen.findByText("Bluetooth · Ikut outlet")).toBeVisible();
  answer.release();
  await screen.findByText("Bluetooth · 80 mm (ikut outlet)");
});

test.each([
  { may: "may add one", user: undefined, hasButton: true },
  {
    may: "may only look",
    user: { permissions: without("printers.manage") },
    hasButton: false,
  },
])("a role that $may sees that there is no printer", async (options) => {
  openPrinters({ printers: [], user: options.user });

  await screen.findByRole("heading", { name: "Belum ada printer" });
  expect(screen.getByText("0 dari 5")).toBeVisible();
  expect(
    screen.getByText(
      "Tablet ini belum bisa mencetak struk. Tambah printer dari aplikasi kasir di tablet, supaya alamatnya terisi sendiri.",
    ),
  ).toBeVisible();
  const count = options.hasButton ? 1 : 0;
  expect(
    screen.queryAllByRole("button", { name: "Tambah printer" }),
  ).toHaveLength(count);
  expect(
    screen.queryAllByText("Dari sini, alamat printer kamu isi sendiri."),
  ).toHaveLength(count);
});

test("a device holds at most five printers", async () => {
  openPrinters({ printers: fivePrinters });

  expect(await findButton("Tambah printer")).toBeDisabled();
  expect(screen.getByText("5 dari 5")).toBeVisible();
  expect(
    screen.getByText(
      "Satu tablet paling banyak 5 printer. Hapus satu printer dulu untuk menambah yang baru.",
    ),
  ).toBeVisible();
  expect(rows()[4]).toBe("Printer USBUSB · 58 mm (ikut outlet)04B8:0202Ubah");
});

test("a business that may only read sees why nothing can change", async () => {
  const { user } = openPrinters({ printers: fivePrinters, user: readOnly });
  const reason = "Langganan berhenti. Bayar tagihan untuk mengubah data.";

  const add = await findButton("Tambah printer");
  expect(add).toHaveAccessibleDescription(reason);
  expect(screen.queryByText(/paling banyak 5 printer/)).not.toBeInTheDocument();
  const [change] = screen.getAllByRole("button", { name: "Ubah" });
  expect(change).toHaveAccessibleDescription(`Printer kasir ${reason}`);

  await user.click(add);
  await user.click(change);
  expect(screen.getByRole("dialog")).toHaveAccessibleName("Kasir depan");
});

test("a role that may only look at the printers cannot change them", async () => {
  openPrinters({ user: { permissions: without("printers.manage") } });

  await screen.findByText("Printer cadangan");
  expect(
    screen.queryByRole("button", { name: "Ubah" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Tambah printer" }),
  ).not.toBeInTheDocument();
});

test.each([
  { why: "the access was revoked", device: revokedTill, user: undefined },
  {
    why: "the role may not see them",
    device: frontTill,
    user: { permissions: without("selling-settings.view") },
  },
])("asks for no printers when $why", async ({ device, user }) => {
  const { asked, untilIdle } = openPrinters({ device, user });

  await screen.findByRole("dialog", { name: device.name });
  await untilIdle();
  expect(
    screen.queryByRole("heading", { name: "Printer" }),
  ).not.toBeInTheDocument();
  expect(asked.join()).not.toMatch(/printers|receipt-settings/);
});

test("the rest of the details works while the printers are read", async () => {
  const answer = hold();
  openPrinters();
  apiServer.use(
    // Without a response the next handler answers.
    http.get(PRINTERS, () => answer.released),
  );

  const drawer = within(await screen.findByRole("dialog"));
  await drawer.findByRole("heading", { name: "Printer" });
  expect(drawer.getByText("Memuat")).toBeInTheDocument();
  expect(button("Cabut akses")).toBeEnabled();
  expect(drawer.queryByText("Belum ada printer")).not.toBeInTheDocument();

  answer.release();
  await drawer.findByText("2 dari 5");
  expect(drawer.queryByText("Memuat")).not.toBeInTheDocument();
});

test("printers that cannot be read can be asked for again", async () => {
  const { user } = openPrinters();
  apiServer.use(
    http.get(PRINTERS, () => fail(400, "E-100008"), { once: true }),
  );

  await screen.findByText("Printer belum bisa dibuka");
  expect(button("Cabut akses")).toBeEnabled();
  await user.click(button("Coba lagi"));

  await screen.findByText("Printer cadangan");
  expect(sectionTitle()).toHaveFocus();
});

test("adds a printer by its Bluetooth address", async () => {
  const { user, sent } = await openAdding();
  expect(screen.getByText("Kasir depan · Kopi Senja · Sudirman")).toBeVisible();
  expect(screen.getByText("Lebih gampang dari tablet")).toBeVisible();
  expect(field("Nama")).toHaveFocus();

  await user.type(field("Nama"), "  Printer genggam ");
  await user.type(field("Alamat Bluetooth"), "66-22-b3-1c-08-5f{Enter}");

  expect(await screen.findByText("Printer ditambahkan")).toBeVisible();
  expect(sent).toMatchObject([
    {
      name: "Printer genggam",
      connection: "bluetooth",
      address: "66:22:B3:1C:08:5F",
      paperWidth: null,
    },
  ]);
  await expectDetails();
  await screen.findByText("3 dari 5");
  expect(rows()[2]).toMatch(/^Printer genggamBluetooth/);
});

test("the first printer is the main one, and nobody is asked", async () => {
  const { user, sent } = await openAdding({ printers: [] });
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();

  await choose(user, "Sambungan", "USB");
  await user.type(field("Nama"), "Printer USB");
  await user.type(field("ID USB"), "04B8:0202{Enter}");

  await expectDetails();
  expect(sent).toHaveLength(1);
  expect(sent[0]).not.toHaveProperty("isDefault");
  await waitFor(() => expect(rows()[0]).toMatch(/^Printer USBUtamaUSB/));
});

test("a new printer can take the place of the main one", async () => {
  const { user, sent } = await openAdding();
  const checkbox = screen.getByRole("checkbox", {
    name: "Jadikan printer utama",
  });
  expect(checkbox).toHaveAccessibleDescription(
    "Menggantikan Printer kasir untuk struk dan tiket pesanan.",
  );

  await user.type(field("Nama"), "Printer dapur");
  await choose(user, "Sambungan", "Jaringan");
  await user.type(field("Alamat IP dan port"), "192.168.1.70:9100");
  await choose(user, "Lebar kertas", "80 mm");
  expect(choice("Lebar kertas")).toHaveAccessibleDescription(
    "Hanya untuk printer ini. Outlet memakai 58 mm.",
  );
  await user.click(checkbox);
  await user.click(button("Tambah printer"));

  await expectDetails();
  expect(sent).toEqual([
    expect.objectContaining({
      connection: "network",
      address: "192.168.1.70:9100",
      paperWidth: "mm80",
      isDefault: true,
    }),
  ]);
  await waitFor(() => expect(rows()[2]).toMatch(/^Printer dapurUtama/));
  expect(screen.getAllByText("Utama")).toHaveLength(1);
});

test("an address without a port is refused at its field", async () => {
  const { user, sent } = await openAdding();
  await user.type(field("Nama"), "Printer dapur");
  await choose(user, "Sambungan", "Jaringan");
  await user.type(field("Alamat IP dan port"), "192.168.1.60{Enter}");

  const address = field("Alamat IP dan port");
  await waitFor(() =>
    expect(address).toHaveAccessibleDescription(
      /Port belum ada\. Tulis IP, titik dua, lalu port\./,
    ),
  );
  expect(address).toHaveFocus();
  // Where to find it stays beside the error.
  expect(address).toHaveAccessibleDescription(
    /Kebanyakan printer struk memakai port 9100\./,
  );
  expect(sent).toEqual([]);

  await user.type(address, ":9100{Enter}");
  await expectDetails();
  expect(sent).toHaveLength(1);
});

test("another connection asks for another address", async () => {
  const { user } = await openAdding();
  await user.type(field("Alamat Bluetooth"), "66:22");
  await user.click(button("Tambah printer"));
  await waitFor(() => expect(field("Alamat Bluetooth")).toBeInvalid());

  // The same one again is no change.
  await choose(user, "Sambungan", "Bluetooth");
  expect(field("Alamat Bluetooth")).toHaveValue("66:22");

  await choose(user, "Sambungan", "Jaringan");
  expect(field("Alamat IP dan port")).toHaveValue("");
  expect(field("Alamat IP dan port")).not.toBeInvalid();
  expect(field("Nama")).toBeInvalid();
  // Only the tablet finds the others, and this one nobody can look for.
  expect(
    screen.queryByText("Lebih gampang dari tablet"),
  ).not.toBeInTheDocument();
});

test("a lost answer adds no second printer", async () => {
  const { user, sent } = await openAdding();
  apiServer.use(
    http.post(PRINTERS, () => HttpResponse.error(), { once: true }),
  );
  let firstBody: unknown;
  apiServer.events.on("request:start", async ({ request }) => {
    if (request.method === "POST") firstBody ??= await request.clone().json();
  });
  await user.type(field("Nama"), "Printer genggam");
  await user.type(field("Alamat Bluetooth"), "66:22:B3:1C:08:5F{Enter}");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio.",
  );
  expect(field("Nama")).toHaveValue("Printer genggam");

  await user.click(button("Tambah printer"));

  await expectDetails();
  expect(sent).toEqual([firstBody]);
});

test.each([
  {
    code: "E-140010" as const,
    title: "Printer belum tersimpan",
    text: "Satu tablet paling banyak 5 printer. Hapus satu printer dulu untuk menambah yang baru.",
  },
  {
    code: "E-100009" as const,
    title: "",
    text: "Printer ini sudah tersimpan dengan isian sebelumnya. Tutup, lalu ubah dari daftar.",
  },
])(
  "says why a printer was not added ($code)",
  async ({ code, title, text }) => {
    const { user } = await openAdding();
    apiServer.use(http.post(PRINTERS, () => fail(409, code)));
    await user.type(field("Nama"), "Printer genggam");
    await user.type(field("Alamat Bluetooth"), "66:22:B3:1C:08:5F{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent(title + text);
    expect(field("Alamat Bluetooth")).toHaveValue("66:22:B3:1C:08:5F");
  },
);

test("changes only what differs", async () => {
  const { user, sent } = await openChanging();
  expect(field("Nama")).toHaveValue("Printer kasir");
  expect(
    screen.queryByText("Lebih gampang dari tablet"),
  ).not.toBeInTheDocument();
  await user.type(field("Nama"), " 1{Enter}");

  expect(await screen.findByText("Perubahan disimpan")).toBeVisible();
  expect(sent).toEqual([{ name: "Printer kasir 1" }]);
  await expectDetails();
  await screen.findByText("Printer kasir 1");
});

test("a double press saves once, and nothing else works meanwhile", async () => {
  const answer = hold();
  const { user, sent } = await openChanging();
  apiServer.use(http.patch(PRINTER, () => answer.released));
  await user.type(field("Nama"), " 1");

  await user.dblClick(button("Simpan"));
  await user.keyboard("{Enter}{Escape}");
  expect(button("Hapus printer")).toBeDisabled();
  expect(field("Nama")).toHaveAttribute("readonly");

  answer.release();
  await expectDetails();
  expect(sent).toEqual([{ name: "Printer kasir 1" }]);
});

test("a printer that stays as it is is not sent", async () => {
  const { user, sent } = await openChanging();
  await user.type(field("Nama"), " {Enter}");

  await expectDetails();
  expect(sent).toEqual([]);
  expect(screen.queryByText("Perubahan disimpan")).not.toBeInTheDocument();
});

test("an address that the tablet wrote in another shape stays", async () => {
  const { user, sent } = await openChanging({
    printers: [{ ...sparePrinter, address: "192.168.1.87", isDefault: true }],
  });
  // It comes back with its connection.
  await choose(user, "Sambungan", "Bluetooth");
  expect(field("Alamat Bluetooth")).toHaveValue("");
  await choose(user, "Sambungan", "Jaringan");
  expect(field("Alamat IP dan port")).toHaveValue("192.168.1.87");

  await choose(user, "Lebar kertas", "Ikut outlet (58 mm)");
  await user.click(button("Simpan"));

  await expectDetails();
  expect(sent).toEqual([{ paperWidth: null }]);
});

test("the main printer stays the main one until another takes over", async () => {
  const { user, sent } = await openChanging();
  const locked = screen.getByRole("checkbox", { name: "Printer utama" });
  expect(locked).toBeChecked();
  expect(locked).toHaveAccessibleDescription(
    "Harus selalu ada satu printer utama. Untuk mengganti, ubah printer lain lalu centang Jadikan printer utama.",
  );
  await user.click(locked);
  expect(locked).toBeChecked();
  await user.click(button("Batal"));
  await expectDetails();

  await user.click(screen.getAllByRole("button", { name: "Ubah" })[1]);
  await user.click(
    await screen.findByRole("checkbox", { name: "Jadikan printer utama" }),
  );
  await user.click(button("Simpan"));

  await expectDetails();
  expect(sent).toEqual([{ isDefault: true }]);
  await waitFor(() => expect(rows()[1]).toMatch(/^Printer cadanganUtama/));
  expect(screen.getAllByText("Utama")).toHaveLength(1);
});

test("a change that was stored without an answer can be taken back", async () => {
  const { user, sent } = await openChanging();
  apiServer.use(
    http.patch(PRINTER, () => HttpResponse.error(), { once: true }),
  );
  await user.type(field("Nama"), " 1{Enter}");
  await screen.findByRole("alert");

  await user.type(field("Nama"), "{Backspace}{Backspace}{Enter}");

  await expectDetails();
  expect(sent).toEqual([{ name: "Printer kasir" }]);
});

test("marks an address that the API refuses", async () => {
  const { user } = await openChanging();
  apiServer.use(
    http.patch(PRINTER, () => fail(400, "E-100005", { field: "address" })),
  );
  await user.clear(field("Alamat Bluetooth"));
  await user.type(field("Alamat Bluetooth"), "6622b31c085f{Enter}");

  await waitFor(() =>
    expect(field("Alamat Bluetooth")).toHaveAccessibleDescription(
      /Alamat ini tidak bisa dipakai\. Cek lagi tulisannya\./,
    ),
  );
  expect(field("Alamat Bluetooth")).toHaveFocus();
});

test("says that somebody else deleted the printer", async () => {
  const { user } = await openChanging();
  apiServer.use(http.patch(PRINTER, () => fail(404, "E-140011")));
  await user.type(field("Nama"), " 1{Enter}");

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Printer belum tersimpanPrinter ini sudah dihapus.",
  );
});

test("a device that is gone takes the form of its printer with it", async () => {
  const { user } = await openChanging();
  apiServer.use(
    http.patch(PRINTER, () => fail(404, "E-170001")),
    http.get("/api/devices/:id", () => fail(404, "E-170001")),
  );
  await user.type(field("Nama"), " 1{Enter}");

  await screen.findByRole("dialog", { name: "Perangkat ini tidak ditemukan" });
  await waitFor(() => expect(button("Lihat semua perangkat")).toHaveFocus());
});

test("asks before typed input is lost", async () => {
  const { user, sent } = await openAdding();
  await user.type(field("Nama"), "Printer genggam");
  await user.click(button("Batal"));

  await screen.findByRole("alertdialog", { name: "Buang perubahan?" });
  await user.click(button("Lanjut mengisi"));
  expect(field("Nama")).toHaveValue("Printer genggam");

  await user.click(button("Batal"));
  await user.click(await findButton("Buang"));
  await expectDetails();
  expect(sent).toEqual([]);
});

test("after the form, closing the details leads back to where they were opened", async () => {
  const { user, comeBackAt } = openPrinters();
  const title = () => screen.getByRole("heading", { name: "Perangkat" });
  const visitForm = async () => {
    await user.click(await findButton("Tambah printer"));
    await screen.findByRole("dialog", { name: "Tambah printer" });
    await user.keyboard("{Escape}");
    await expectDetails();
  };

  // Opened by their address, they have no row to go back to.
  await visitForm();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(title()).toHaveFocus());

  const row = screen.getByRole("link", { name: "Kasir depan" });
  await user.click(row);
  await visitForm();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(row).toHaveFocus());

  await user.click(row);
  await visitForm();
  apiServer.use(http.get("/api/devices", () => ok([], { total: 0 })));
  await comeBackAt("2026-12-20T07:34:00.000Z");
  await waitFor(() => expect(row).not.toBeInTheDocument());
  await user.keyboard("{Escape}");
  await waitFor(() => expect(title()).toHaveFocus());
});

test("deletes the main printer and says which one takes over", async () => {
  const { user, sent } = await openChanging({
    printers: fivePrinters.slice(0, 3),
  });
  await user.click(button("Hapus printer"));

  const question = within(
    await screen.findByRole("alertdialog", { name: "Hapus Printer kasir?" }),
  );
  expect(
    question.getByText(
      "Kasir depan tidak bisa mencetak ke printer ini lagi setelah sinkron berikutnya. Printer cadangan jadi printer utama untuk struk dan tiket pesanan.",
    ),
  ).toBeVisible();
  await user.click(question.getByRole("button", { name: "Hapus printer" }));

  expect(await screen.findByText("Printer dihapus")).toBeVisible();
  expect(sent).toEqual([{ deleted: mainPrinter.id }]);
  await expectDetails();
  await screen.findByText("2 dari 5");
  expect(rows()).toContainEqual(
    expect.stringMatching(/^Printer cadanganUtama/),
  );
});

test.each([
  { which: "another printer", printers: undefined, index: 1 },
  { which: "the only printer", printers: [mainPrinter], index: 0 },
])("no printer takes the place of $which", async ({ printers, index }) => {
  const { user } = await openChanging({ printers }, index);
  await user.click(button("Hapus printer"));

  await screen.findByRole("alertdialog");
  expect(
    screen.getByText(
      "Kasir depan tidak bisa mencetak ke printer ini lagi setelah sinkron berikutnya.",
    ),
  ).toBeVisible();
});

test("a printer is deleted once, and the question waits for the answer", async () => {
  const answer = hold();
  const { user, sent } = await openChanging();
  apiServer.use(http.delete(PRINTER, () => answer.released));
  await user.click(button("Hapus printer"));
  const question = await screen.findByRole("alertdialog");
  await user.dblClick(
    within(question).getByRole("button", { name: "Hapus printer" }),
  );
  await user.keyboard("{Escape}");
  expect(question).toBeVisible();

  answer.release();
  await expectDetails();
  expect(sent).toEqual([{ deleted: mainPrinter.id }]);
});

test("a printer that is gone already counts as deleted", async () => {
  const { user } = await openChanging();
  apiServer.use(http.delete(PRINTER, () => fail(404, "E-140011")));
  await user.click(button("Hapus printer"));
  const question = within(await screen.findByRole("alertdialog"));
  await user.click(question.getByRole("button", { name: "Hapus printer" }));

  expect(await screen.findByText("Printer dihapus")).toBeVisible();
  await expectDetails();
});

test("a printer that could not be deleted can be tried again", async () => {
  const { user, sent } = await openChanging();
  apiServer.use(
    http.delete(PRINTER, () => fail(403, "E-110011"), { once: true }),
  );
  await user.click(button("Hapus printer"));
  const question = within(await screen.findByRole("alertdialog"));
  await user.click(question.getByRole("button", { name: "Hapus printer" }));
  await question.findByText("Printer belum dihapus");

  await user.click(question.getByRole("button", { name: "Hapus printer" }));
  await expectDetails();
  expect(sent).toHaveLength(1);
});

test("the names follow what the tablet changes meanwhile", async () => {
  const { user } = await openAdding();
  apiServer.use(
    http.get(PRINTERS, () =>
      ok([
        { ...mainPrinter, isDefault: false },
        { ...sparePrinter, isDefault: true },
      ]),
    ),
  );
  await user.type(field("Nama"), "Printer genggam");
  vi.setSystemTime("2026-12-20T07:34:00.000Z");
  window.dispatchEvent(new Event("visibilitychange"));

  await screen.findByText(
    "Menggantikan Printer cadangan untuk struk dan tiket pesanan.",
  );
  expect(field("Nama")).toHaveValue("Printer genggam");
});

test("a printer that the tablet makes the main one meanwhile says so", async () => {
  const { comeBackAt } = await openChanging(undefined, 1);
  apiServer.use(
    http.get(PRINTERS, () =>
      ok([
        { ...mainPrinter, isDefault: false },
        { ...sparePrinter, isDefault: true },
      ]),
    ),
  );
  await comeBackAt("2026-12-20T07:34:00.000Z");

  expect(
    await screen.findByRole("checkbox", { name: "Printer utama" }),
  ).toBeChecked();
});
