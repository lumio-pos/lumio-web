import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test, vi } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { openOutlets } from "../../testing/open-outlets.ts";
import {
  bintaro,
  denpasar,
  kemang,
  nusantara,
  outlet,
  sudirman,
} from "../../testing/outlets.ts";
import { allPermissions, without } from "../../testing/permissions.ts";

const OUTLETS = "/api/outlets";
const LEGAL_ENTITIES = "/api/legal-entities";

const manager = {
  permissions: ["outlets.view" as const],
  outletIds: [kemang.id, sudirman.id],
};

const stopped = {
  state: "read_only" as const,
  sellingAllowed: false,
  stateEndsAt: null,
  changedAt: "2027-01-08T02:00:00.000Z",
  suspendedAt: null,
};

const findTable = () => screen.findByRole("table", { name: "Outlet" });

/** What stands in the rows, once a text is there. */
async function findRows(text: string | RegExp = /^Kopi Senja/) {
  const table = await findTable();
  await within(table).findAllByText(text);
  const [, ...rows] = within(table).getAllByRole<HTMLTableRowElement>("row");
  return rows.map(({ cells }) =>
    [...cells].map(({ textContent }) => textContent),
  );
}

async function findNames(): Promise<string[]> {
  const headers = await within(await findTable()).findAllByRole("rowheader");
  return headers.map((header) => header.querySelector("[title]")!.textContent);
}

const filter = (name: RegExp) => screen.getByRole("button", { name });
// The value comes first, which tells it from the button of the page header.
const LEGAL_ENTITY = / Badan usaha$/;

async function choose(
  { user }: { user: ReturnType<typeof openOutlets>["user"] },
  name: RegExp,
  option: string,
) {
  await user.click(filter(name));
  await user.click(screen.getByRole("option", { name: option }));
}

test("lists every outlet with its zone, its change of day and its legal entity", async () => {
  openOutlets();

  expect(await findRows("PT Kopi Senja Nusantara")).toEqual([
    [
      "Kopi Senja · BintaroJl. Bintaro Utama 3A No. 21, Tangerang Selatan",
      "WIB",
      "00.00",
      "PT Kopi Senja Nusantara",
      "Diarsipkan",
      // Nothing brings it back.
      "",
    ],
    [
      "Kopi Senja · DenpasarJl. Teuku Umar No. 45, Denpasar",
      "WITA",
      "03.00Berlaku mulai 21 Des",
      "—",
      "Aktif",
      "Aksi untuk Kopi Senja · Denpasar",
    ],
    [
      "Kopi Senja · KemangJl. Kemang Raya No. 8, Jakarta Selatan",
      "WIB",
      "02.00",
      "PT Kopi Senja Nusantara",
      "Aktif",
      "Aksi untuk Kopi Senja · Kemang",
    ],
    [
      "Kopi Senja · SudirmanJl. Jend. Sudirman No. 12, Jakarta Pusat",
      "WIB",
      "00.00",
      "PT Kopi Senja Nusantara",
      "Aktif",
      "Aksi untuk Kopi Senja · Sudirman",
    ],
  ]);
  expect(screen.getByText("4 outlet")).toBeInTheDocument();
  expect(document.title).toBe("Outlet · Lumio");
});

test("a change that has started, and an outlet without an address, take one line", async () => {
  openOutlets({
    outlets: [
      outlet("toko", { businessDayEffectiveFrom: "2026-12-20T07:31:00.000Z" }),
    ],
  });

  expect((await findRows())[0].slice(0, 3)).toEqual([
    "Kopi Senja · toko",
    "WIB",
    "00.00",
  ]);
});

test("the date of a change is the one in the zone of the outlet", async () => {
  vi.stubEnv("TZ", "America/New_York");
  openOutlets({
    outlets: [
      outlet("ambon", {
        timeZone: "Asia/Jayapura",
        businessDayEffectiveFrom: "2026-12-20T15:00:00.000Z",
      }),
    ],
  });

  expect((await findRows())[0].slice(1, 3)).toEqual([
    "WIT",
    "00.00Berlaku mulai 21 Des",
  ]);
  vi.unstubAllEnvs();
});

test.each([
  {
    address: "?status=active",
    names: [denpasar.name, kemang.name, sudirman.name],
    count: "3 outlet",
  },
  { address: "?status=archived", names: [bintaro.name], count: "1 outlet" },
  {
    address: `?status=active&legalEntityId=${nusantara.id}`,
    names: [kemang.name, sudirman.name],
    count: "2 outlet",
  },
  {
    // Nobody can choose it, so it is no filter.
    address: `?status=archived&legalEntityId=${kemang.id}`,
    names: [bintaro.name],
    count: "1 outlet",
  },
])(
  "the address $address filters the list",
  async ({ address, names, count }) => {
    openOutlets({ url: `/outlets${address}` });

    await waitFor(async () => expect(await findNames()).toEqual(names));
    expect(screen.getByText(count)).toBeInTheDocument();
  },
);

test("a filter stands in the address and replaces the last one", async () => {
  const app = openOutlets();
  await findRows("PT Kopi Senja Nusantara");
  const entries = app.router.history.length;

  await choose(app, /Status$/, "Aktif");
  await waitFor(() => expect(filter(/Status$/)).toHaveTextContent("Aktif"));
  await choose(app, LEGAL_ENTITY, nusantara.name);

  await waitFor(async () =>
    expect(await findNames()).toEqual([kemang.name, sudirman.name]),
  );
  expect(app.router.state.location.search).toEqual({
    status: "active",
    legalEntityId: nusantara.id,
  });
  expect(app.router.history.length).toBe(entries);

  await choose(app, /Status$/, "Semua status");
  await choose(app, LEGAL_ENTITY, "Semua badan usaha");

  await waitFor(async () => expect(await findNames()).toHaveLength(4));
  expect(app.router.state.location.search).toEqual({});
});

test("filters that leave nothing can be taken off", async () => {
  const { user, router } = openOutlets({
    url: "/outlets?status=archived",
    outlets: [kemang],
  });
  expect(
    await screen.findByRole("heading", { name: "Outlet tidak ditemukan" }),
  ).toBeInTheDocument();
  expect(screen.getByText("0 outlet")).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Hapus filter" }));

  expect(await findNames()).toEqual([kemang.name]);
  expect(router.state.location.search).toEqual({});
  // The button is gone.
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test("without a legal entity there is no filter for it", async () => {
  openOutlets({ outlets: [denpasar], legalEntities: [] });
  await findRows();

  expect(filter(/Status$/)).toBeEnabled();
  expect(
    screen.queryByRole("button", { name: LEGAL_ENTITY }),
  ).not.toBeInTheDocument();
});

test("a person who may not manage outlets sees the own ones and one filter", async () => {
  openOutlets({
    // The filter that this person does not see must not hide an outlet.
    url: `/outlets?legalEntityId=${nusantara.id}`,
    outlets: [kemang, denpasar],
    user: manager,
  });

  expect(await findNames()).toEqual([kemang.name, denpasar.name]);
  expect(screen.getByText("Outlet tempat kamu bekerja.")).toBeInTheDocument();
  expect(screen.getByText("2 outlet")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /Badan usaha$/ }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /Tambah|Aksi/ }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("columnheader", { name: "Aksi" }),
  ).not.toBeInTheDocument();
});

test("outlets that are all archived need no column of actions", async () => {
  openOutlets({ outlets: [{ ...bintaro, isActive: false }] });
  await findRows();

  expect(
    screen.queryByRole("columnheader", { name: "Aksi" }),
  ).not.toBeInTheDocument();
});

test.each([
  {
    who: "who sees the bills",
    permissions: allPermissions,
    reason: "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  },
  {
    who: "who does not see the bills",
    permissions: without("billing.view"),
    reason: "Minta pemilik membayar langganan.",
  },
])(
  "after the subscription ended a person $who reads why nothing can be changed",
  async ({ permissions, reason }) => {
    const { user } = openOutlets({
      outlets: [kemang],
      user: { permissions, subscriptionStatus: stopped },
    });
    await findRows();

    const add = screen.getByRole("button", { name: "Tambah outlet" });
    await user.click(add);
    expect(add).toHaveAccessibleDescription(reason);

    await user.click(
      screen.getByRole("button", { name: `Aksi untuk ${kemang.name}` }),
    );
    for (const name of ["Ubah", "Arsipkan"]) {
      const item = screen.getByRole("menuitem", { name });
      await user.click(item);
      expect(item).toHaveAccessibleDescription(reason);
    }
    // Only the menu is open, and it closes.
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  },
);

test.each([
  // The second stands in place of the list.
  { has: "no outlet", outlets: [], buttons: 2 },
  {
    has: "archived outlets only",
    outlets: [{ ...bintaro, isActive: false }],
    buttons: 1,
  },
])(
  "after the subscription ended a business with $has can add one, to get an invoice",
  async ({ outlets, buttons }) => {
    const { user, untilIdle } = openOutlets({
      outlets,
      user: { subscriptionStatus: stopped },
    });
    await findTable();
    await untilIdle();
    const adds = screen.getAllByRole("button", { name: "Tambah outlet" });
    expect(adds).toHaveLength(buttons);

    for (const add of adds) {
      await user.click(add);
      const form = await screen.findByRole("dialog", { name: "Tambah outlet" });
      await user.keyboard("{Escape}");
      await waitFor(() => expect(form).not.toBeInTheDocument());
    }
  },
);

test("a role without outlets.view sees no page and asks for no outlet", async () => {
  const { asked, queryClient } = openOutlets({
    user: { permissions: ["staff.view"] },
  });

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Outlet",
    }),
  ).toBeInTheDocument();
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  expect(asked.filter((address) => /outlets|legal/.test(address))).toEqual([]);
  expect(
    screen.queryByRole("link", { name: "Outlet" }),
  ).not.toBeInTheDocument();
});

test("while the list loads its head stands there and nothing can be chosen", async () => {
  const { released, release } = hold();
  openOutlets();
  apiServer.use(
    http.get(OUTLETS, async () => {
      await released;
      return ok([kemang], { total: 1 });
    }),
  );

  const table = await findTable();
  expect(table).toHaveAttribute("aria-busy", "true");
  expect(
    within(table)
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent),
  ).toEqual([
    "Nama",
    "Zona waktu",
    "Pergantian hari",
    "Badan usaha",
    "Status",
    "Aksi",
  ]);
  expect(filter(/Status$/)).toBeDisabled();
  expect(screen.queryByText(/\d outlet/)).not.toBeInTheDocument();

  release();

  expect(await findNames()).toEqual([kemang.name]);
  expect(table).toHaveAttribute("aria-busy", "false");
  expect(filter(/Status$/)).toBeEnabled();
});

test("an address with a legal entity shows no other outlet while that one loads", async () => {
  const { released, release } = hold();
  const { queryClient } = openOutlets({
    url: `/outlets?legalEntityId=${nusantara.id}`,
    outlets: [denpasar, kemang],
  });
  apiServer.use(
    http.get(LEGAL_ENTITIES, async () => {
      await released;
      return ok([nusantara], { total: 1 });
    }),
  );
  await findTable();
  // The outlets are there, and the legal entities still to come.
  await waitFor(() => expect(queryClient.isFetching()).toBe(1));
  expect(screen.queryByText(denpasar.name)).not.toBeInTheDocument();

  release();

  expect(await findNames()).toEqual([kemang.name]);
});

test("a list that failed can be asked for again, and its legal entities too", async () => {
  const { user } = openOutlets();
  const answerNothing = () => fail(403, "E-110011");
  apiServer.use(
    http.get(OUTLETS, answerNothing, { once: true }),
    http.get(LEGAL_ENTITIES, answerNothing, { once: true }),
  );
  expect(
    await screen.findByRole("heading", {
      name: "Daftar outlet belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(await findRows("PT Kopi Senja Nusantara")).toHaveLength(4);
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

test("without the legal entities the outlets are there all the same", async () => {
  openOutlets({ outlets: [denpasar, kemang] });
  apiServer.use(http.get(LEGAL_ENTITIES, () => fail(403, "E-110011")));

  const rows = await findRows("Belum termuat");

  // The dash means that there is none.
  expect(rows.map((cells) => cells[3])).toEqual(["—", "Belum termuat"]);
  expect(filter(LEGAL_ENTITY)).toBeDisabled();
  expect(filter(/Status$/)).toBeEnabled();
});

test("a person without an outlet is sent to the owner", async () => {
  openOutlets({ outlets: [], user: { permissions: ["outlets.view"] } });

  expect(
    await screen.findByRole("heading", { name: "Belum ada outlet" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText("Minta pemilik usaha menambahkanmu ke outlet."),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /Status$/ }),
  ).not.toBeInTheDocument();
});
