import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type { Device } from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { barTill, frontTill, tills } from "../../testing/devices.ts";
import { hold } from "../../testing/hold.ts";
import { now } from "../../testing/now.ts";
import { openDevices, readOnly } from "../../testing/open-devices.ts";

const DEVICE = "/api/devices/:id";
const REVOKE = `${DEVICE}/revoke`;

const button = (name: string) => screen.getByRole("button", { name });
const findButton = (name: string) => screen.findByRole("button", { name });
const findDialog = (name: string) => screen.findByRole("dialog", { name });
const nameField = () => screen.getByRole("textbox", { name: "Nama perangkat" });
const title = () => screen.getByRole("heading", { level: 1 });
const revokeQuestion = "Cabut akses Kasir bar?";

/** Chooses an action in the menu of a row. */
async function choose(user: UserEvent, row: string, action: string) {
  await user.click(await findButton(`Aksi untuk ${row}`));
  await user.click(await screen.findByRole("menuitem", { name: action }));
}

/** Opens the page with an API that keeps what is changed, and what was asked. */
function openChangeable(options: Parameters<typeof openDevices>[0] = {}) {
  const devices = [...(options.devices ?? tills)];
  const sent: unknown[] = [];
  const page = openDevices({ ...options, devices });
  const change = (id: unknown, changes: Partial<Device>) => {
    const index = devices.findIndex((device) => device.id === id);
    const changed = { ...devices[index], ...changes };
    devices[index] = changed;
    return ok(changed);
  };
  apiServer.use(
    http.patch(DEVICE, async ({ params: { id }, request }) => {
      const changes = (await request.json()) as Partial<Device>;
      sent.push({ id, ...changes });
      return change(id, changes);
    }),
    http.post(REVOKE, ({ params: { id } }) => {
      sent.push({ id, isRevoked: true });
      return change(id, { state: "revoked", revokedAt: now.toISOString() });
    }),
  );
  return { ...page, sent };
}

test("gives a device another name from its row", async () => {
  const { user, sent } = openChangeable();
  await choose(user, "Kasir bar", "Ubah nama");

  await findDialog("Ubah nama perangkat");
  expect(nameField()).toHaveValue("Kasir bar");
  await user.clear(nameField());
  await user.type(nameField(), "  Kasir teras {Enter}");

  expect(await screen.findByText("Nama perangkat disimpan")).toBeVisible();
  expect(sent).toEqual([{ id: barTill.id, name: "Kasir teras" }]);
  await screen.findByRole("link", { name: "Kasir teras" });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await waitFor(() => expect(title()).toHaveFocus());
});

test("gives a device another name above its details", async () => {
  const { user } = openChangeable({ url: `/devices?deviceId=${barTill.id}` });
  await user.click(await findButton("Ubah nama"));
  await findDialog("Ubah nama perangkat");
  await user.clear(nameField());
  await user.type(nameField(), "Kasir teras{Enter}");

  const drawer = within(await findDialog("Kasir teras"));
  await waitFor(() =>
    expect(drawer.getByRole("heading", { name: "Perangkat" })).toHaveFocus(),
  );
  expect(drawer.getAllByText("Kasir teras")).toHaveLength(2);
});

test("a name that stays the same is not sent", async () => {
  const { user, sent } = openChangeable();
  await choose(user, "Kasir bar", "Ubah nama");
  await user.type(nameField(), " {Enter}");

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(sent).toEqual([]);
  expect(screen.queryByText("Nama perangkat disimpan")).not.toBeInTheDocument();
});

test("a name needs 1 to 100 characters", async () => {
  const { user, sent } = openChangeable();
  await choose(user, "Kasir bar", "Ubah nama");
  await user.clear(nameField());
  await user.click(button("Simpan nama"));

  await waitFor(() =>
    expect(nameField()).toHaveAccessibleDescription("Tulis nama perangkat."),
  );
  expect(nameField()).toHaveFocus();

  // An emoji counts as one.
  await user.click(nameField());
  await user.paste("☕🏪".repeat(50) + "A");
  expect(nameField()).toHaveAccessibleDescription(
    "Nama perangkat terlalu panjang. Pakai maksimal 100 karakter.",
  );
  await user.keyboard("{Backspace}{Enter}");
  await screen.findByText("Nama perangkat disimpan");
  expect(sent).toHaveLength(1);
});

test("a name that the API refuses is marked, and a lost answer keeps it", async () => {
  const { user } = openChangeable();
  apiServer.use(
    http.patch(DEVICE, () => HttpResponse.error(), { once: true }),
    http.patch(DEVICE, () => fail(400, "E-100005", { field: "name" }), {
      once: true,
    }),
  );
  await choose(user, "Kasir bar", "Ubah nama");
  await user.type(nameField(), " 2{Enter}");

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio.",
  );
  expect(nameField()).toHaveValue("Kasir bar 2");

  await user.click(button("Simpan nama"));
  await waitFor(() =>
    expect(nameField()).toHaveAccessibleDescription(
      "Tulisan ini tidak bisa dipakai. Tulis ulang.",
    ),
  );
  expect(nameField()).toHaveValue("Kasir bar 2");

  await user.click(button("Simpan nama"));
  await screen.findByText("Nama perangkat disimpan");
});

test("a name that was stored without an answer can be taken back", async () => {
  const { user, sent } = openChangeable();
  apiServer.use(http.patch(DEVICE, () => HttpResponse.error(), { once: true }));
  await choose(user, "Kasir bar", "Ubah nama");
  await user.type(nameField(), " 2{Enter}");
  await screen.findByRole("alert");

  await user.clear(nameField());
  await user.type(nameField(), "Kasir bar{Enter}");

  await screen.findByText("Nama perangkat disimpan");
  expect(sent).toEqual([{ id: barTill.id, name: "Kasir bar" }]);
});

test("a name is saved once, and its dialog waits for the answer", async () => {
  const { user, sent } = openChangeable();
  const answer = hold();
  // Without a response the next handler answers.
  apiServer.use(http.patch(DEVICE, () => answer.released));
  await choose(user, "Kasir bar", "Ubah nama");
  await user.type(nameField(), " 2{Enter}{Enter}");
  await waitFor(() => expect(nameField()).toHaveAttribute("readonly"));
  await user.keyboard("{Escape}");
  expect(nameField()).toHaveValue("Kasir bar 2");

  answer.release();
  await screen.findByText("Nama perangkat disimpan");
  expect(sent).toHaveLength(1);
});

test("asks before it revokes, and then the row says so", async () => {
  const { user, sent } = openChangeable();
  await choose(user, "Kasir bar", "Cabut akses");

  const question = await screen.findByRole("alertdialog", {
    name: revokeQuestion,
  });
  expect(question).toHaveAccessibleDescription(
    "Kopi Senja · Sudirman · Huruf nota B Perangkat ini langsung tidak bisa dipakai jualan. Penjualan yang belum terkirim tetap masuk dulu, paling lama 7 hari, lalu data di perangkat dihapus.",
  );
  await waitFor(() => expect(button("Batal")).toHaveFocus());
  await user.click(button("Batal"));
  await waitFor(() => expect(button("Aksi untuk Kasir bar")).toHaveFocus());
  expect(sent).toEqual([]);

  await choose(user, "Kasir bar", "Cabut akses");
  await user.click(await findButton("Cabut akses"));

  expect(await screen.findByText("Akses Kasir bar dicabut")).toBeVisible();
  expect(sent).toEqual([{ id: barTill.id, isRevoked: true }]);
  await waitFor(() => expect(title()).toHaveFocus());
  await screen.findByRole("row", { name: /^Kasir bar .* Dicabut/ });
  await user.click(button("Aksi untuk Kasir bar"));
  expect(
    (await screen.findAllByRole("menuitem")).map((item) => item.textContent),
  ).toEqual(["Lihat detail"]);
});

test("a device is revoked once, and the question waits for the answer", async () => {
  const { user, sent } = openChangeable();
  const answer = hold();
  apiServer.use(http.post(REVOKE, () => answer.released));
  await choose(user, "Kasir bar", "Cabut akses");
  await user.dblClick(await findButton("Cabut akses"));
  await user.keyboard("{Escape}");
  expect(screen.getByRole("alertdialog")).toBeVisible();

  answer.release();
  await screen.findByText("Akses Kasir bar dicabut");
  expect(sent).toHaveLength(1);
});

test("the details say what a revoked device can still do", async () => {
  const { user } = openChangeable({
    url: `/devices?deviceId=${frontTill.id}`,
  });
  await user.click(await findButton("Cabut akses"));
  const question = within(await screen.findByRole("alertdialog"));
  await user.click(question.getByRole("button", { name: "Cabut akses" }));

  const drawer = within(await findDialog("Kasir depan"));
  await drawer.findByRole("heading", { name: "Akses dicabut" });
  expect(
    drawer.getByText(
      "Penjualan yang belum terkirim masih bisa masuk sampai 27 Des.",
    ),
  ).toBeVisible();
  for (const name of [
    "Ubah nama",
    "Buat kode hubungkan ulang",
    "Cabut akses",
  ]) {
    expect(drawer.queryByRole("button", { name })).not.toBeInTheDocument();
  }
  await waitFor(() =>
    expect(drawer.getByRole("heading", { name: "Perangkat" })).toHaveFocus(),
  );
});

test("a device that could not be revoked goes on selling, and the question says so", async () => {
  const { user } = openChangeable();
  apiServer.use(http.post(REVOKE, () => fail(403, "E-110011"), { once: true }));
  await choose(user, "Kasir bar", "Cabut akses");
  await user.click(await findButton("Cabut akses"));

  const banner = await screen.findByRole("alert");
  expect(banner).toHaveTextContent("Akses belum dicabut");
  expect(banner).toHaveTextContent(
    /^.*Peranmu tidak lagi bisa melakukan ini\./,
  );

  await user.click(button("Cabut akses"));
  await screen.findByText("Akses Kasir bar dicabut");
});

test("says that a device has gone in the meantime", async () => {
  const { user } = openChangeable();
  apiServer.use(http.patch(DEVICE, () => fail(404, "E-170001")));
  await choose(user, "Kasir bar", "Ubah nama");
  await user.type(nameField(), " 2{Enter}");

  const banner = await screen.findByRole("alert");
  expect(banner).toHaveTextContent("Nama belum tersimpan");
  expect(banner).toHaveTextContent("Data ini tidak ditemukan lagi.");
});

test("a device that is gone leaves the focus in its drawer", async () => {
  const { user } = openChangeable({ url: `/devices?deviceId=${barTill.id}` });
  await user.click(await findButton("Ubah nama"));
  await findDialog("Ubah nama perangkat");
  apiServer.use(http.all(DEVICE, () => fail(404, "E-170001")));
  await user.type(nameField(), " 2{Enter}");

  await findDialog("Perangkat ini tidak ditemukan");
  await waitFor(() => expect(button("Lihat semua perangkat")).toHaveFocus());
});

test("a business that may only read can cut off a till, but not rename it", async () => {
  const { user, sent } = openChangeable({ user: readOnly });
  await user.click(await findButton("Aksi untuk Kasir bar"));
  const rename = await screen.findByRole("menuitem", { name: "Ubah nama" });
  expect(rename).toHaveAccessibleDescription(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );
  await user.click(rename);
  // The menu is still open.
  expect(rename).toBeVisible();

  await user.click(screen.getByRole("menuitem", { name: "Cabut akses" }));
  await user.click(await findButton("Cabut akses"));
  await screen.findByText("Akses Kasir bar dicabut");
  expect(sent).toHaveLength(1);
});
