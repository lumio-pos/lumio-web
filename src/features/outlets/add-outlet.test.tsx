import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, expect, test, vi } from "vitest";
import type {
  Outlet,
  OutletCreate,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { openOutlets } from "../../testing/open-outlets.ts";
import {
  bintaro,
  kemang,
  nusantara,
  outlet,
  senjaBali,
} from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import { session } from "../../testing/session.ts";

const OUTLETS = "/api/outlets";
const SESSION = "/api/auth/get-session";
const makassar = "Kopi Senja · Makassar";

afterEach(() => {
  vi.unstubAllEnvs();
});

const button = (name: string) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByRole("textbox", { name });
const select = (label: string) =>
  screen.getByRole("button", { name: new RegExp(`${label}$`) });
const form = () => screen.queryByRole("dialog", { name: "Tambah outlet" });
const title = () => screen.getByRole("heading", { level: 1 });

async function openForm(options: Parameters<typeof openOutlets>[0] = {}) {
  const page = openOutlets({ outlets: [kemang], ...options });
  await page.user.click(
    await screen.findByRole("button", { name: "Tambah outlet" }),
  );
  return page;
}

async function choose(user: UserEvent, label: string, option: string) {
  await user.click(select(label));
  await user.click(screen.getByRole("option", { name: option }));
}

/** The names in the list, once it has so many. */
async function findNames(count: number) {
  const table = await screen.findByRole("table", { name: "Outlet" });
  await waitFor(() =>
    expect(within(table).getAllByRole("rowheader")).toHaveLength(count),
  );
  return within(table)
    .getAllByRole("rowheader")
    .map((header) => header.querySelector("[title]")?.textContent);
}

/**
 * Stores what it is sent, as the API does: a repeat changes nothing, and the
 * same id with other values is refused. The first answers can get lost.
 */
function storeIn(outlets: Outlet[], { lostAnswers = 0 } = {}) {
  const sent: OutletCreate[] = [];
  apiServer.use(
    http.post<never, OutletCreate>(OUTLETS, async ({ request }) => {
      const body = await request.json();
      sent.push(body);
      const first = sent.find(({ id }) => id === body.id);
      if (JSON.stringify(first) !== JSON.stringify(body)) {
        return fail(409, "E-100009");
      }
      const businessDayCutoff = body.businessDayCutoff ?? "00:00";
      const made = outlet(body.id, { ...body, businessDayCutoff });
      if (first === body) outlets.push(made);
      return sent.length <= lostAnswers ? HttpResponse.error() : ok(made);
    }),
  );
  return sent;
}

test("adds an outlet, and all that lists the outlets is read again", async () => {
  const outlets = [kemang];
  const { user, asked, untilIdle } = await openForm({ outlets });
  const sent = storeIn(outlets);
  expect(field("Nama outlet")).toHaveFocus();

  await user.keyboard(` ${makassar} `);
  await user.type(field("Alamat"), "Jl. Somba Opu No. 20, Makassar");
  await choose(
    user,
    "Zona waktu",
    "WITA · Bali, Nusa Tenggara, Sulawesi, Kalimantan lainnya",
  );
  expect(select("Zona waktu")).toHaveTextContent(
    "WITA · Waktu Indonesia Tengah",
  );
  await choose(user, "Pergantian hari bisnis", "02.00");
  await choose(user, "Badan usaha", senjaBali.name);
  await untilIdle();
  asked.length = 0;
  await user.click(button("Tambah outlet"));

  expect(await screen.findByText("Outlet ditambahkan")).toBeInTheDocument();
  expect(sent).toEqual([
    {
      id: sent[0].id,
      name: makassar,
      address: "Jl. Somba Opu No. 20, Makassar",
      phone: null,
      timeZone: "Asia/Makassar",
      businessDayCutoff: "02:00",
      legalEntityId: senjaBali.id,
    },
  ]);
  expect(form()).not.toBeInTheDocument();
  expect(await findNames(2)).toEqual([kemang.name, makassar]);
  await waitFor(() => expect(title()).toHaveFocus());
  await untilIdle();
  // Beranda and every select of outlets know the outlets of the person from it.
  expect(asked).toContain(SESSION);
});

test.each([
  { timeZone: "Asia/Makassar", zone: "WITA" },
  { timeZone: "Asia/Singapore", zone: "WITA" },
  { timeZone: "Asia/Jayapura", zone: "WIT" },
  { timeZone: "Asia/Pontianak", zone: "WIB" },
  { timeZone: "America/New_York", zone: "WIB" },
])("in $timeZone the zone starts with $zone", async ({ timeZone, zone }) => {
  vi.stubEnv("TZ", timeZone);
  await openForm();

  expect(select("Zona waktu")).toHaveTextContent(new RegExp(`^${zone} ·`));
  expect(select("Pergantian hari bisnis")).toHaveTextContent("00.00");
  expect(select("Badan usaha")).toHaveTextContent("Tidak ada (opsional)");
});

test("offers the whole hours of the night for the change of day", async () => {
  const { user } = await openForm();

  await user.click(select("Pergantian hari bisnis"));

  expect(
    screen.getAllByRole("option").map((option) => option.textContent),
  ).toEqual(["00.00", "01.00", "02.00", "03.00", "04.00", "05.00", "06.00"]);
});

test("without a name nothing is sent, and the field says so", async () => {
  const { user } = await openForm();
  const sent = storeIn([]);

  await user.click(button("Tambah outlet"));

  expect(field("Nama outlet")).toHaveAccessibleDescription(
    "Tulis nama outlet.",
  );
  await waitFor(() => expect(field("Nama outlet")).toHaveFocus());
  await user.keyboard("   ");
  expect(field("Nama outlet")).toBeInvalid();
  await user.keyboard("K");
  expect(field("Nama outlet")).toBeValid();
  expect(sent).toEqual([]);
});

test.each([
  {
    name: "Nama outlet",
    longest: 100,
    error: "Nama outlet terlalu panjang. Pakai maksimal 100 karakter.",
  },
  {
    name: "Alamat",
    longest: 300,
    error: "Alamat terlalu panjang. Pakai maksimal 300 karakter.",
  },
  {
    name: "Nomor telepon",
    longest: 32,
    error: "Nomor telepon terlalu panjang. Pakai maksimal 32 karakter.",
  },
])("$name takes $longest characters", async ({ name, longest, error }) => {
  const { user } = await openForm();
  const sent = storeIn([]);
  await user.click(field("Nama outlet"));
  await user.paste("Kemang");
  await user.clear(field(name));
  // The API counts an emoji as one, and JavaScript as two.
  await user.paste("🍜".repeat(longest + 1));

  await user.click(button("Tambah outlet"));
  expect(field(name)).toHaveAccessibleDescription(error);
  await waitFor(() => expect(field(name)).toHaveFocus());

  await user.clear(field(name));
  await user.paste("🍜".repeat(longest));
  await user.click(button("Tambah outlet"));
  await waitFor(() => expect(sent).toHaveLength(1));
});

test("after a lost answer the next try repeats the first", async () => {
  const outlets = [kemang];
  const { user } = await openForm({ outlets });
  const sent = storeIn(outlets, { lostAnswers: 1 });
  await user.keyboard(`${makassar}{Enter}`);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );
  expect(field("Nama outlet")).toHaveValue(makassar);

  await user.click(button("Tambah outlet"));

  expect(await screen.findByText("Outlet ditambahkan")).toBeInTheDocument();
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
  expect(await findNames(2)).toEqual([kemang.name, makassar]);
});

test("a correction after a lost answer makes no second outlet", async () => {
  const outlets = [kemang];
  const { user } = await openForm({ outlets });
  const sent = storeIn(outlets, { lostAnswers: 1 });
  await user.keyboard(`${makassar}{Enter}`);
  await screen.findByRole("alert");
  await user.type(field("Nama outlet"), " 2{Enter}");

  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      /^Outlet ini sudah tersimpan dengan isian sebelumnya\. Tutup, lalu ubah dari daftar\.$/,
    ),
  );
  // Pressed once more, it is refused once more.
  await user.click(button("Tambah outlet"));
  await waitFor(() => expect(sent).toHaveLength(3));
  expect(new Set(sent.map(({ id }) => id)).size).toBe(1);

  await user.click(button("Batal"));
  await user.click(button("Buang"));
  expect(await findNames(2)).toEqual([kemang.name, makassar]);
});

test("who gives up after a lost answer finds the outlet in the list", async () => {
  const outlets = [kemang];
  const { user } = await openForm({ outlets });
  storeIn(outlets, { lostAnswers: 1 });
  await user.keyboard(`${makassar}{Enter}`);
  await screen.findByRole("alert");

  await user.keyboard("{Escape}");
  await user.click(button("Buang"));

  expect(await findNames(2)).toEqual([kemang.name, makassar]);
});

test("who leaves the page after a lost answer finds the outlet there later", async () => {
  const outlets = [kemang];
  const { user, router } = await openForm({ outlets });
  storeIn(outlets, { lostAnswers: 1 });
  await user.keyboard(`${makassar}{Enter}`);
  await screen.findByRole("alert");

  router.history.push("/nowhere");
  await user.click(await screen.findByRole("button", { name: "Buang" }));
  await waitFor(() => expect(form()).not.toBeInTheDocument());
  router.history.back();

  expect(await findNames(2)).toEqual([kemang.name, makassar]);
});

test("a second press while it is sent sends nothing", async () => {
  const answer = hold();
  const { user } = await openForm();
  const send = vi.fn(async () => {
    await answer.released;
    return ok(kemang);
  });
  apiServer.use(http.post(OUTLETS, send));

  await user.keyboard(`${makassar}{Enter}{Enter}`);

  expect(field("Nama outlet")).toHaveAttribute("readonly");
  await user.keyboard("{Enter}{Escape}");
  expect(form()).toBeInTheDocument();
  answer.release();
  await waitFor(() => expect(form()).not.toBeInTheDocument());
  expect(send).toHaveBeenCalledOnce();
});

test.each([
  {
    code: "E-110011",
    text: "Peranmu tidak lagi bisa menambah outlet. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Tambah outlet lagi.",
  },
  {
    code: "E-180002",
    text: "Kamu hanya bekerja di beberapa outlet, jadi tidak bisa menambah outlet. Minta pemilik usaha menambahkannya.",
  },
  {
    code: "E-100010",
    text: "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  },
  { code: "E-110007", text: "Coba sekali lagi." },
] as const)("says why it was refused with $code", async ({ code, text }) => {
  const { user } = await openForm();
  apiServer.use(http.post(OUTLETS, () => fail(403, code)));

  await user.keyboard(`${makassar}{Enter}`);

  expect(await screen.findByRole("alert")).toHaveTextContent(
    `Outlet belum tersimpan${text}`,
  );
  expect(field("Nama outlet")).toHaveValue(makassar);
  expect(button("Tambah outlet")).toBeEnabled();
});

test("the form stays open when the role has lost the right", async () => {
  const { user } = await openForm();
  apiServer.use(
    http.post(OUTLETS, () => fail(403, "E-110011")),
    http.get(SESSION, () =>
      ok(session({ permissions: without("outlets.manage") })),
    ),
  );
  await user.keyboard(`${makassar}{Enter}`);
  await screen.findByRole("alert");
  // The page below has read the session by now.
  expect(
    await screen.findByText("Outlet tempat kamu bekerja."),
  ).toBeInTheDocument();
  expect(field("Nama outlet")).toHaveValue(makassar);

  await user.click(button("Batal"));
  await user.click(button("Buang"));

  // The button that opened the form is gone.
  await waitFor(() => expect(title()).toHaveFocus());
  expect(
    screen.queryByRole("button", { name: "Tambah outlet" }),
  ).not.toBeInTheDocument();
});

test.each([
  { name: "name", label: "Nama outlet" },
  { name: "address", label: "Alamat" },
  { name: "phone", label: "Nomor telepon" },
])("a refused $name is said on its field", async ({ name, label }) => {
  const { user } = await openForm();
  apiServer.use(
    http.post(OUTLETS, () => fail(400, "E-100005", { field: name })),
  );

  await user.keyboard(makassar);
  await user.click(button("Tambah outlet"));

  await waitFor(() => expect(field(label)).toHaveFocus());
  expect(field(label)).toHaveAccessibleDescription(
    "Tulisan ini tidak bisa dipakai. Tulis ulang.",
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("a new outlet takes off the filters that could hide it", async () => {
  const outlets = [{ ...bintaro, isActive: false }];
  const { user, router } = await openForm({
    url: `/outlets?status=archived&legalEntityId=${nusantara.id}`,
    outlets,
  });
  storeIn(outlets);

  await user.keyboard(`${makassar}{Enter}`);

  expect(await findNames(2)).toEqual([bintaro.name, makassar]);
  expect(router.state.location.search).toEqual({});
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

test("the first outlet of a business comes in place of the empty list", async () => {
  const outlets: Outlet[] = [];
  const { user } = openOutlets({ outlets });
  expect(
    await screen.findByText(
      "Tambah outlet pertamamu supaya kasir bisa mulai jualan.",
    ),
  ).toBeInTheDocument();
  storeIn(outlets);

  const [, inTheList] = screen.getAllByRole("button", {
    name: "Tambah outlet",
  });
  await user.click(inTheList);
  await user.keyboard(`${makassar}{Enter}`);

  expect(await findNames(1)).toEqual([makassar]);
  await waitFor(() => expect(title()).toHaveFocus());
});

test("a person of some outlets reads why nothing can be added", async () => {
  const { user, untilIdle } = openOutlets({
    outlets: [kemang],
    hasAllOutlets: false,
  });
  await findNames(1);
  await untilIdle();

  await user.click(button("Tambah outlet"));

  expect(form()).not.toBeInTheDocument();
  expect(button("Tambah outlet")).toHaveAccessibleDescription(
    "Kamu hanya bekerja di beberapa outlet, jadi tidak bisa menambah outlet. Minta pemilik usaha menambahkannya.",
  );
});

test("a person of some outlets without one is sent to the owner", async () => {
  const { untilIdle } = openOutlets({ outlets: [], hasAllOutlets: false });
  await screen.findByText("Belum ada outlet");
  await untilIdle();

  expect(
    screen.getByText("Minta pemilik usaha menambahkanmu ke outlet."),
  ).toBeInTheDocument();
  // The one in the header, which says why.
  expect(screen.getAllByRole("button", { name: "Tambah outlet" })).toHaveLength(
    1,
  );
});
