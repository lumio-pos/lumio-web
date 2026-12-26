import { screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test, vi } from "vitest";
import type {
  Outlet,
  OutletCreate,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { now } from "../../testing/now.ts";
import { openOutlets } from "../../testing/open-outlets.ts";
import { kemang, outlet } from "../../testing/outlets.ts";
import { allPermissions, without } from "../../testing/permissions.ts";
import { session } from "../../testing/session.ts";
import { staff } from "../../testing/staff.ts";
import { findShell } from "../../testing/signed-in.ts";

const OUTLETS = "/api/outlets";
const SESSION = "/api/auth/get-session";
const firstName = "Kopi Senja · Sudirman";

const button = (name: string) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByRole("textbox", { name });
const select = (label: string) =>
  screen.getByRole("button", { name: new RegExp(` ${label}$`) });
const title = () => screen.getByRole("heading", { level: 1 });
const sidebar = () => screen.queryByRole("navigation", { name: "Menu utama" });

/** Opens the app as a person without an outlet. */
async function openFirstOutlet({
  url = "/",
  user = {},
}: { url?: string; user?: Partial<Session> } = {}) {
  const outlets: Outlet[] = [];
  const page = openOutlets({ url, outlets, user });
  apiServer.use(
    http.get(SESSION, () =>
      ok(
        session({
          permissions: allPermissions,
          outletIds: outlets.map(({ id }) => id),
          ...user,
        }),
      ),
    ),
  );
  await screen.findByRole("heading", { name: "Buat outlet pertamamu" });
  return { ...page, outlets };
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

/** Beranda, with the outlet that the test has made. */
async function findHome() {
  await findShell();
  expect(title()).toHaveTextContent(/^Selamat /);
  expect(
    screen.queryByRole("heading", { name: "Belum ada outlet" }),
  ).not.toBeInTheDocument();
}

test("a new owner makes the first outlet and then sees Beranda", async () => {
  const { user, router, asked, outlets, untilIdle } = await openFirstOutlet();
  const sent = storeIn(outlets);
  expect(router.state.location.pathname).toBe("/first-outlet");
  expect(document.title).toBe("Buat outlet pertamamu · Lumio");
  expect(sidebar()).not.toBeInTheDocument();
  expect(screen.getByRole("complementary")).toHaveTextContent(
    "Satu akun untuk semua outlet",
  );
  expect(field("Nama outlet")).toHaveFocus();
  expect(field("Nama outlet")).toHaveAccessibleDescription(
    "Satu langkah lagi sebelum mulai jualan. Outlet lain bisa ditambah nanti.",
  );
  expect(select("Pergantian hari bisnis")).toHaveAccessibleDescription(
    "Penjualan sebelum jam ini masuk ke hari sebelumnya. Pilih 02.00 kalau outlet buka lewat tengah malam.",
  );
  await untilIdle();
  // Nothing on the page needs them.
  expect(asked.filter((path) => /legal|billing|invoice/.test(path))).toEqual(
    [],
  );

  await user.keyboard(` ${firstName} `);
  await user.type(field("Alamat"), "Jl. Jend. Sudirman No. 12");
  await user.click(select("Zona waktu"));
  await user.click(screen.getByRole("option", { name: /^WITA/ }));
  await user.click(select("Pergantian hari bisnis"));
  await user.click(screen.getByRole("option", { name: "02.00" }));
  asked.length = 0;
  await user.click(button("Buat outlet"));

  await findHome();
  expect(sent).toEqual([
    {
      id: sent[0].id,
      name: firstName,
      address: "Jl. Jend. Sudirman No. 12",
      phone: null,
      timeZone: "Asia/Makassar",
      businessDayCutoff: "02:00",
      legalEntityId: null,
    },
  ]);
  await waitFor(() => expect(title()).toHaveFocus());
  expect(router.state.location.pathname).toBe("/");
  // Back leads out of the app and not to a form that is done.
  expect(router.history.length).toBe(1);
  await untilIdle();
  expect(asked).toContain(SESSION);
});

test("the first outlet brings Beranda also when the session cannot be read again", async () => {
  const { user, outlets } = await openFirstOutlet();
  storeIn(outlets);
  apiServer.use(http.get(SESSION, () => fail(503, "E-100003")));

  await user.keyboard(`${firstName}{Enter}`);

  await findHome();
});

test("after a lost answer the session brings Beranda, and nothing is sent twice", async () => {
  const { user, outlets, untilIdle } = await openFirstOutlet();
  const sent = storeIn(outlets, { lostAnswers: 1 });

  await user.keyboard(`${firstName}{Enter}`);

  await findHome();
  await untilIdle();
  expect(sent).toHaveLength(1);
});

test("without a connection the form stays, and the next try repeats the first", async () => {
  const { user, outlets } = await openFirstOutlet();
  const sent = storeIn(outlets, { lostAnswers: 1 });
  apiServer.use(http.get(SESSION, () => HttpResponse.error()));
  await user.keyboard(`${firstName}{Enter}`);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );
  expect(field("Nama outlet")).toHaveValue(firstName);

  await user.click(button("Buat outlet"));

  await findHome();
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
  expect(outlets).toHaveLength(1);
});

test("a correction after a lost answer makes no second outlet, and the page shows where to make it", async () => {
  const { user, router, outlets } = await openFirstOutlet();
  const sent = storeIn(outlets, { lostAnswers: 1 });
  // Only the refusal tells that the outlet is there.
  apiServer.use(http.get(SESSION, () => HttpResponse.error()));
  await user.keyboard(`${firstName}{Enter}`);
  await screen.findByRole("alert");

  await user.type(field("Nama outlet"), " 2{Enter}");

  const wayOn = await screen.findByRole("link", { name: "Buka Outlet" });
  expect(screen.getByRole("alert")).toHaveTextContent(
    /^Outlet ini sudah tersimpan dengan isian sebelumnya\. Ubah dari halaman Outlet\.Buka Outlet$/,
  );
  expect(field("Nama outlet")).toHaveValue(`${firstName} 2`);
  await user.click(wayOn);
  await user.click(await screen.findByRole("button", { name: "Buang" }));
  expect(
    await screen.findByRole("rowheader", { name: new RegExp(firstName) }),
  ).toBeInTheDocument();
  expect(new Set(sent.map(({ id }) => id)).size).toBe(1);

  await user.click(screen.getByRole("link", { name: "Beranda" }));
  await waitFor(() => expect(title()).toHaveTextContent(/^Selamat /));
  expect(router.state.location.pathname).toBe("/");
});

test("a correction stays until the API has answered it, although the session has the outlet", async () => {
  const { user, comeBackAt, untilIdle, outlets } = await openFirstOutlet();
  storeIn(outlets, { lostAnswers: 1 });
  apiServer.use(http.get(SESSION, () => HttpResponse.error(), { once: true }));
  await user.keyboard(`${firstName}{Enter}`);
  await screen.findByRole("alert");

  await user.type(field("Nama outlet"), " 2");
  await comeBackAt(now.toISOString());
  expect(field("Nama outlet")).toHaveValue(`${firstName} 2`);

  apiServer.use(http.post(OUTLETS, () => HttpResponse.error(), { once: true }));
  await user.keyboard("{Enter}");
  await screen.findByRole("alert");
  await untilIdle();
  expect(field("Nama outlet")).toHaveValue(`${firstName} 2`);

  await user.keyboard("{Enter}");
  await screen.findByRole("link", { name: "Buka Outlet" });
  await untilIdle();
  expect(field("Nama outlet")).toHaveValue(`${firstName} 2`);
});

test("a correction is saved when the first try never arrived", async () => {
  const { user, outlets } = await openFirstOutlet();
  storeIn(outlets);
  apiServer.use(http.post(OUTLETS, () => HttpResponse.error(), { once: true }));
  await user.keyboard(`${firstName}{Enter}`);
  await screen.findByRole("alert");

  await user.type(field("Nama outlet"), " 2{Enter}");

  await findHome();
  expect(outlets.map(({ name }) => name)).toEqual([`${firstName} 2`]);
});

test("an outlet that somebody has changed since then is not passed over either", async () => {
  const { user, untilIdle, outlets } = await openFirstOutlet();
  apiServer.use(
    http.post(OUTLETS, () => {
      outlets.push(kemang);
      return fail(409, "E-100009");
    }),
  );

  await user.keyboard(`${firstName}{Enter}`);

  await screen.findByRole("link", { name: "Buka Outlet" });
  await untilIdle();
  expect(field("Nama outlet")).toHaveValue(firstName);
});

test("while it is sent a second press sends nothing, and nothing leads away", async () => {
  const answer = hold();
  const { user, router, outlets } = await openFirstOutlet();
  const send = vi.fn(async () => {
    await answer.released;
    outlets.push(kemang);
    return ok(kemang);
  });
  apiServer.use(http.post(OUTLETS, send));

  await user.keyboard(`${firstName}{Enter}{Enter}`);

  expect(field("Nama outlet")).toHaveAttribute("readonly");
  await user.keyboard("{Enter}");
  void router.navigate({ to: "/outlets" });
  await expect(
    screen.findByRole("alertdialog", {}, { timeout: 100 }),
  ).rejects.toThrow();
  const unlock = vi.fn();
  const observer = new MutationObserver(unlock);
  observer.observe(field("Nama outlet"), { attributeFilter: ["readonly"] });
  answer.release();
  await findHome();
  observer.disconnect();
  expect(unlock).not.toHaveBeenCalled();
  expect(send).toHaveBeenCalledOnce();
});

test("without a name nothing is sent, and the field says so", async () => {
  const { user, outlets } = await openFirstOutlet();
  const sent = storeIn(outlets);

  await user.click(button("Buat outlet"));

  expect(field("Nama outlet")).toHaveAccessibleDescription(
    /Tulis nama outlet\./,
  );
  await waitFor(() => expect(field("Nama outlet")).toHaveFocus());
  expect(sent).toEqual([]);
});

test.each([
  { name: "name", label: "Nama outlet" },
  { name: "address", label: "Alamat" },
])("a refused $name is said on its field", async ({ name, label }) => {
  const { user } = await openFirstOutlet();
  apiServer.use(
    http.post(OUTLETS, () => fail(400, "E-100005", { field: name })),
  );

  await user.keyboard(firstName);
  await user.click(button("Buat outlet"));

  await waitFor(() => expect(field(label)).toHaveFocus());
  expect(field(label)).toHaveAccessibleDescription(
    /Tulisan ini tidak bisa dipakai\. Tulis ulang\./,
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("a role that has lost the right keeps the input and is told", async () => {
  const { user, untilIdle } = await openFirstOutlet();
  apiServer.use(
    http.post(OUTLETS, () => fail(403, "E-110011")),
    http.get(SESSION, () =>
      ok(session({ permissions: without("outlets.manage"), outletIds: [] })),
    ),
  );

  await user.keyboard(`${firstName}{Enter}`);

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Outlet belum tersimpanPeranmu tidak lagi bisa menambah outlet. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Buat outlet lagi.",
  );
  await untilIdle();
  expect(field("Nama outlet")).toHaveValue(firstName);
});

test("a person who works in some outlets only since then is told why it is refused", async () => {
  const { user, untilIdle } = await openFirstOutlet();
  await untilIdle();
  apiServer.use(
    http.post(OUTLETS, () => fail(403, "E-180002")),
    http.get(SESSION, () =>
      ok(
        session({
          permissions: allPermissions,
          outletIds: [],
          hasAllOutlets: false,
        }),
      ),
    ),
  );

  await user.keyboard(`${firstName}{Enter}`);

  await screen.findByRole("alert");
  // The session is read again after this refusal.
  await untilIdle();
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Outlet belum tersimpanKamu hanya bekerja di beberapa outlet, jadi tidak bisa menambah outlet. Minta pemilik usaha menambahkannya.",
  );
});

test("a person of some outlets keeps the input at the next press too, and is told again", async () => {
  const { user, untilIdle } = await openFirstOutlet();
  await untilIdle();
  const send = vi.fn(() => fail(403, "E-180002"));
  apiServer.use(
    http.post(OUTLETS, send),
    http.get(SESSION, () =>
      ok(
        session({
          permissions: allPermissions,
          outletIds: [],
          hasAllOutlets: false,
        }),
      ),
    ),
  );
  await user.keyboard(`${firstName}{Enter}`);
  await screen.findByRole("alert");
  await untilIdle();

  await user.type(field("Alamat"), "Jl. Jend. Sudirman No. 12");
  await user.clear(field("Nama outlet"));
  await user.click(button("Buat outlet"));
  expect(field("Nama outlet")).toHaveAccessibleDescription(
    /Tulis nama outlet\./,
  );
  await user.type(field("Nama outlet"), `${firstName}{Enter}`);

  expect(await screen.findByRole("alert")).toHaveTextContent(
    /^Outlet belum tersimpanKamu hanya bekerja di beberapa outlet/,
  );
  expect(field("Alamat")).toHaveValue("Jl. Jend. Sudirman No. 12");
  expect(send).toHaveBeenCalledTimes(2);
});

test("a role that may not see staff makes the first outlet too", async () => {
  const { router } = await openFirstOutlet({
    user: { permissions: without("staff.view") },
  });

  expect(router.state.location.pathname).toBe("/first-outlet");
});

test("a person of some outlets without one gets Beranda, now and later", async () => {
  const { user, router } = openOutlets({
    url: "/",
    outlets: [],
    hasAllOutlets: false,
  });

  await findShell();
  expect(
    await screen.findByRole("heading", { name: "Belum ada outlet" }),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("link", { name: "Outlet" }));
  await screen.findByText("Minta pemilik usaha menambahkanmu ke outlet.");
  await user.click(screen.getByRole("link", { name: "Beranda" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(
    screen.queryByRole("heading", { name: "Buat outlet pertamamu" }),
  ).not.toBeInTheDocument();
});

const readOnly = {
  ...session().subscriptionStatus,
  state: "read_only",
  sellingAllowed: false,
} as const;

test.each([
  { who: "with an outlet", user: { outletIds: [kemang.id] }, url: "/" },
  {
    who: "with an outlet",
    user: { outletIds: [kemang.id] },
    url: "/first-outlet",
  },
  {
    who: "whose role may not add one",
    user: { permissions: without("outlets.manage") },
    url: "/",
  },
  {
    who: "whose role may not add one",
    user: { permissions: without("outlets.manage") },
    url: "/first-outlet",
  },
  {
    who: "of a read-only business",
    user: { subscriptionStatus: readOnly },
    url: "/",
  },
  {
    who: "of a read-only business",
    user: { subscriptionStatus: readOnly },
    url: "/first-outlet",
  },
])("a person $who gets Beranda at $url", async ({ user, url }) => {
  const { router } = openOutlets({ url, outlets: [], user });

  await findShell();
  expect(router.state.location.pathname).toBe("/");
  expect(document.title).toBe("Beranda · Lumio");
});

test("when the subscription ends, the shell takes over with its way to the invoices", async () => {
  const { user } = await openFirstOutlet();
  apiServer.use(
    http.post(OUTLETS, () => fail(403, "E-100010")),
    http.get(SESSION, () =>
      ok(
        session({
          permissions: allPermissions,
          outletIds: [],
          subscriptionStatus: readOnly,
        }),
      ),
    ),
  );

  await user.keyboard(`${firstName}{Enter}`);

  await findShell();
  expect(title()).toHaveTextContent(/^Selamat /);
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

test("a role without Beranda gets its first page after the first outlet", async () => {
  const { user, router, outlets } = await openFirstOutlet({
    user: { permissions: ["staff.view", "outlets.view", "outlets.manage"] },
  });
  storeIn(outlets);
  apiServer.use(http.get("/api/staff", () => ok([staff()], { total: 1 })));

  await user.keyboard(`${firstName}{Enter}`);

  await findShell();
  expect(title()).toHaveTextContent("Staf");
  expect(router.state.location.pathname).toBe("/staff");
});

test.each([
  { state: "trial", count: 1 },
  { state: "active", count: 0 },
] as const)(
  "in the state $state the sentence about the trial shows $count times",
  async ({ state, count }) => {
    await openFirstOutlet({
      user: {
        subscriptionStatus: { ...session().subscriptionStatus, state },
      },
    });

    expect(
      screen.queryAllByText("Masa coba 30 hari sudah termasuk outlet ini."),
    ).toHaveLength(count);
  },
);

test("typed input is not lost without a question", async () => {
  const { user, router } = await openFirstOutlet();
  await user.keyboard(firstName);

  void router.navigate({ to: "/outlets" });
  await user.click(
    await screen.findByRole("button", { name: "Lanjut mengisi" }),
  );
  expect(field("Nama outlet")).toHaveValue(firstName);

  void router.navigate({ to: "/outlets" });
  await user.click(await screen.findByRole("button", { name: "Buang" }));
  await findShell();
  expect(title()).toHaveTextContent("Outlet");
});

test("an outlet that was made elsewhere opens Beranda without a question", async () => {
  const { user, outlets } = await openFirstOutlet();
  await user.keyboard(firstName);
  outlets.push(kemang);

  window.dispatchEvent(new Event("visibilitychange"));

  await findHome();
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

test("an outlet that was made elsewhere opens Beranda also after a refused try", async () => {
  const { user, comeBackAt, outlets } = await openFirstOutlet();
  apiServer.use(http.post(OUTLETS, () => fail(403, "E-110007")));
  await user.keyboard(`${firstName}{Enter}`);
  await screen.findByRole("alert");
  await user.type(field("Nama outlet"), " 2");
  outlets.push(kemang);

  await comeBackAt(now.toISOString());

  await findHome();
});

test("a sign-out leaves the page, and one that failed says so", async () => {
  const { user } = await openFirstOutlet();
  apiServer.use(
    http.post("/api/auth/sign-out", () => fail(503, "E-100003"), {
      once: true,
    }),
  );
  await user.keyboard(firstName);
  await user.click(button("Keluar"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Lumio sedang ada gangguan. Coba lagi beberapa menit lagi.",
  );
  expect(field("Nama outlet")).toHaveValue(firstName);

  apiServer.use(
    http.post("/api/auth/sign-out", () => ok(null)),
    http.get(SESSION, () => fail(401, "E-110006")),
  );
  await user.click(button("Keluar"));

  expect(
    await screen.findByRole("heading", { name: "Masuk ke Lumio" }),
  ).toBeInTheDocument();
});

test("another account starts with an empty form", async () => {
  const { user, router } = await openFirstOutlet();
  await user.keyboard(firstName);
  apiServer.use(
    http.get(SESSION, () =>
      ok(
        session({
          accountId: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c00",
          permissions: allPermissions,
          outletIds: [],
        }),
      ),
    ),
  );

  window.dispatchEvent(new Event("visibilitychange"));

  await waitFor(() => expect(field("Nama outlet")).toHaveValue(""));
  expect(router.state.location.pathname).toBe("/first-outlet");
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});
