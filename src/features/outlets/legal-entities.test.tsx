import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test, vi } from "vitest";
import type {
  LegalEntity,
  LegalEntityCreate,
  LegalEntityUpdate,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { openOutlets } from "../../testing/open-outlets.ts";
import {
  legalEntity,
  nusantara,
  senjaBali,
  sudirman,
} from "../../testing/outlets.ts";
import { session } from "../../testing/session.ts";

const LEGAL_ENTITIES = "/api/legal-entities";
const lestari = "PT Lestari Senja";

const button = (name: string) => screen.getByRole("button", { name });
const drawer = () => screen.queryByRole("dialog", { name: "Badan usaha" });
const newName = () =>
  screen.getByRole("textbox", { name: "Tambah badan usaha" });
const rename = () =>
  screen.queryByRole("dialog", { name: "Ubah nama badan usaha" });
const name = () => screen.getByRole("textbox", { name: "Nama badan usaha" });
const menuOf = ({ name }: LegalEntity) => button(`Aksi untuk ${name}`);

async function openDrawer(options: Parameters<typeof openOutlets>[0] = {}) {
  const page = openOutlets(options);
  await screen.findByRole("table", { name: "Outlet" });
  await page.untilIdle();
  await page.user.click(button("Badan usaha"));
  return page;
}

async function openRename(
  { user }: Awaited<ReturnType<typeof openDrawer>>,
  entity: LegalEntity,
) {
  await user.click(menuOf(entity));
  await user.click(screen.getByRole("menuitem", { name: "Ubah nama" }));
  await waitFor(() => expect(name()).toHaveFocus());
}

/** What stands in the rows, once there are so many. */
async function findRows(count: number) {
  const list = await screen.findByRole("table", { name: "Daftar badan usaha" });
  await waitFor(() =>
    expect(within(list).getAllByRole("rowheader")).toHaveLength(count),
  );
  return within(list)
    .getAllByRole("rowheader")
    .map((header) =>
      [...header.querySelectorAll("[title]")].map((line) => line.textContent),
    );
}

/**
 * Stores what it is sent, as the API does: a repeat changes nothing, and the
 * same id with another name is refused. The first answers can get lost.
 */
function storeIn(legalEntities: LegalEntity[], { lostAnswers = 0 } = {}) {
  const sent: LegalEntityCreate[] = [];
  apiServer.use(
    http.post<never, LegalEntityCreate>(LEGAL_ENTITIES, async ({ request }) => {
      const body = await request.json();
      sent.push(body);
      const first = sent.find(({ id }) => id === body.id);
      if (first?.name !== body.name) return fail(409, "E-100009");
      const made = legalEntity(body.id, body.name);
      if (first === body) legalEntities.push(made);
      return sent.length <= lostAnswers ? HttpResponse.error() : ok(made);
    }),
  );
  return sent;
}

/**
 * Changes a name the way the API does, and tells what it was sent. The first
 * answers can get lost.
 */
function renameIn(legalEntities: LegalEntity[], { lostAnswers = 0 } = {}) {
  const sent: LegalEntityUpdate[] = [];
  apiServer.use(
    http.patch<{ id: string }, LegalEntityUpdate>(
      `${LEGAL_ENTITIES}/:id`,
      async ({ params, request }) => {
        const changes = await request.json();
        sent.push(changes);
        const at = legalEntities.findIndex(({ id }) => id === params.id);
        legalEntities[at] = { ...legalEntities[at], ...changes };
        return sent.length <= lostAnswers
          ? HttpResponse.error()
          : ok(legalEntities[at]);
      },
    ),
  );
  return sent;
}

test("lists them with the number of their outlets, the archived ones included", async () => {
  await openDrawer();

  expect(await findRows(2)).toEqual([
    [senjaBali.name, "Belum dipakai outlet mana pun"],
    [nusantara.name, "3 outlet"],
  ]);
});

test("a person of some outlets reads no number, because others can use it too", async () => {
  const page = await openDrawer({ outlets: [sudirman], hasAllOutlets: false });

  expect(await findRows(2)).toEqual([[senjaBali.name], [nusantara.name]]);

  await openRename(page, senjaBali);
  expect(name()).toHaveAccessibleDescription("Sesuai akta.");
});

test("adds one with Enter, and the field is ready for the next", async () => {
  const legalEntities = [nusantara];
  const { user } = await openDrawer({ legalEntities });
  const sent = storeIn(legalEntities);

  await user.type(newName(), ` ${lestari} {Enter}`);

  expect(
    await screen.findByText("Badan usaha ditambahkan"),
  ).toBeInTheDocument();
  expect(await findRows(2)).toEqual([
    [nusantara.name, "3 outlet"],
    [lestari, "Belum dipakai outlet mana pun"],
  ]);
  expect(newName()).toHaveFocus();
  expect(newName()).toHaveValue("");

  // A new field, so nothing is wrong before the next press.
  await user.keyboard("C{Backspace}");
  expect(newName()).toBeValid();
  await user.keyboard("CV Senja Lombok{Enter}");
  await findRows(3);
  expect(sent).toEqual([
    { id: sent[0].id, name: lestari },
    { id: sent[1].id, name: "CV Senja Lombok" },
  ]);
  expect(sent[1].id).not.toBe(sent[0].id);
});

test("the first one comes with a list and a filter, and an outlet can take it", async () => {
  const legalEntities: LegalEntity[] = [];
  const { user } = await openDrawer({ outlets: [sudirman], legalEntities });
  storeIn(legalEntities);
  expect(drawer()).toBeInTheDocument();
  expect(
    screen.queryByRole("table", { name: "Daftar badan usaha" }),
  ).toBeNull();

  await user.type(newName(), lestari);
  await user.click(button("Tambah"));

  await findRows(1);
  expect(newName()).toHaveFocus();
  await user.click(button("Selesai"));
  await waitFor(() => expect(drawer()).not.toBeInTheDocument());
  await waitFor(() => expect(button("Badan usaha")).toHaveFocus());
  expect(button("Semua badan usaha Badan usaha")).toBeInTheDocument();
  await user.click(button("Tambah outlet"));
  await user.click(button("Tidak ada (opsional) Badan usaha"));
  expect(screen.getByRole("option", { name: lestari })).toBeInTheDocument();
});

test("after a lost answer the next try makes no second one", async () => {
  const legalEntities = [nusantara];
  const { user } = await openDrawer({ legalEntities });
  const sent = storeIn(legalEntities, { lostAnswers: 1 });
  await user.type(newName(), `${lestari}{Enter}`);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );
  // Read again, because it can exist all the same.
  await findRows(2);
  expect(newName()).toHaveValue(lestari);
  apiServer.use(http.get(LEGAL_ENTITIES, () => fail(503, "E-100003")));

  await user.click(button("Tambah"));

  expect(
    await screen.findByText("Badan usaha ditambahkan"),
  ).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
  await findRows(2);
});

test("a new one stands in the list also when it cannot be read again", async () => {
  const { user } = await openDrawer({ legalEntities: [nusantara] });
  storeIn([]);
  apiServer.use(http.get(LEGAL_ENTITIES, () => fail(503, "E-100003")));

  await user.type(newName(), `${lestari}{Enter}`);

  expect(
    await screen.findByText("Badan usaha ditambahkan"),
  ).toBeInTheDocument();
  expect(await findRows(2)).toEqual([
    [nusantara.name, "3 outlet"],
    [lestari, "Belum dipakai outlet mana pun"],
  ]);
});

test("a second press while it is sent sends nothing, and the drawer stays", async () => {
  const answer = hold();
  const { user } = await openDrawer();
  const send = vi.fn(async () => {
    await answer.released;
    return ok(nusantara);
  });
  apiServer.use(http.post(LEGAL_ENTITIES, send));

  await user.type(newName(), `${lestari}{Enter}{Enter}`);

  expect(newName()).toHaveAttribute("readonly");
  expect(button("Selesai")).toBeDisabled();
  await user.keyboard("{Enter}{Escape}");
  expect(drawer()).toBeInTheDocument();
  answer.release();
  await waitFor(() => expect(newName()).toHaveValue(""));
  expect(send).toHaveBeenCalledOnce();
});

test("takes a name of 200 characters and says what is wrong with others", async () => {
  const { user } = await openDrawer();
  const sent = storeIn([]);

  await user.click(button("Tambah"));
  expect(newName()).toHaveAccessibleDescription("Tulis nama badan usaha.");
  await waitFor(() => expect(newName()).toHaveFocus());

  await user.paste("🍜".repeat(201));
  expect(newName()).toHaveAccessibleDescription(
    "Nama terlalu panjang. Pakai maksimal 200 karakter.",
  );
  await user.keyboard("{Enter}");
  expect(sent).toEqual([]);
  await user.clear(newName());
  await user.paste("🍜".repeat(200));
  await user.keyboard("{Enter}");
  await waitFor(() => expect(sent).toHaveLength(1));
});

test("a refused name is said on its field, any other refusal above it", async () => {
  const { user } = await openDrawer();
  apiServer.use(
    http.post(LEGAL_ENTITIES, () => fail(400, "E-100005", { field: "name" })),
  );
  await user.type(newName(), `${lestari}{Enter}`);
  await waitFor(() =>
    expect(newName()).toHaveAccessibleDescription(
      "Tulisan ini tidak bisa dipakai. Tulis ulang.",
    ),
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();

  apiServer.use(http.post(LEGAL_ENTITIES, () => fail(403, "E-110011")));
  await user.keyboard("{Enter}");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Badan usaha belum tersimpanPeranmu tidak lagi bisa melakukan ini. Minta pemilik usaha mengubah peranmu, lalu coba lagi.",
  );
  expect(newName()).toHaveValue(lestari);
});

test("a name that was not added is not lost without a question", async () => {
  const { user } = await openDrawer();
  await user.type(newName(), lestari);

  await user.click(button("Selesai"));
  await user.click(button("Lanjut mengisi"));
  expect(newName()).toHaveValue(lestari);

  await user.click(button("Selesai"));
  await user.click(button("Buang"));
  await waitFor(() => expect(drawer()).not.toBeInTheDocument());
});

test("in a read-only business each control says why it does nothing", async () => {
  const reason = "Langganan berhenti. Bayar tagihan untuk mengubah data.";
  const { subscriptionStatus } = session();
  const { user } = await openDrawer({
    user: {
      subscriptionStatus: {
        ...subscriptionStatus,
        state: "read_only",
        sellingAllowed: false,
      },
    },
  });
  await findRows(2);

  expect(newName()).toHaveAttribute("readonly");
  expect(button("Tambah")).toHaveAccessibleDescription(reason);
  await user.click(menuOf(nusantara));
  const item = screen.getByRole("menuitem", { name: "Ubah nama" });
  expect(item).toHaveAccessibleDescription(reason);
  await user.click(item);
  expect(rename()).not.toBeInTheDocument();
});

test("a list that failed can be asked for again, and one can be added meanwhile", async () => {
  const legalEntities = [nusantara];
  const page = openOutlets({ legalEntities });
  apiServer.use(http.get(LEGAL_ENTITIES, () => fail(403, "E-110011")));
  await screen.findByRole("table", { name: "Outlet" });
  await page.user.click(button("Badan usaha"));
  expect(
    await screen.findByRole("heading", {
      name: "Badan usaha belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  expect(newName()).not.toHaveAttribute("readonly");
  apiServer.use(
    http.get(LEGAL_ENTITIES, () => ok(legalEntities, { total: 1 })),
  );

  await page.user.click(button("Coba lagi"));

  await findRows(1);
  // The pressed button is gone.
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Daftar badan usaha" }),
    ).toHaveFocus(),
  );
});

test("while they load the list keeps its place", async () => {
  const { released, release } = hold();
  const { user } = openOutlets();
  apiServer.use(
    http.get(LEGAL_ENTITIES, async () => {
      await released;
      return ok([nusantara], { total: 1 });
    }),
  );
  await screen.findByRole("table", { name: "Outlet" });
  await user.click(button("Badan usaha"));

  const list = screen.getByRole("table", { name: "Daftar badan usaha" });
  expect(list).toHaveAttribute("aria-busy", "true");
  release();
  await findRows(1);
  expect(list).toHaveAttribute("aria-busy", "false");
});

test("a new name stands in the list of outlets at once", async () => {
  const { released, release } = hold();
  const legalEntities = [senjaBali, nusantara];
  const page = await openDrawer({ legalEntities });
  const { user } = page;
  const sent = renameIn(legalEntities);
  apiServer.use(
    http.get(LEGAL_ENTITIES, async () => {
      await released;
      return ok(legalEntities, { total: legalEntities.length });
    }),
  );
  const outlets = screen.getByRole("table", { name: "Outlet", hidden: true });
  expect(within(outlets).getAllByText(nusantara.name)).toHaveLength(3);

  await openRename(page, nusantara);
  expect(name()).toHaveValue(nusantara.name);
  expect(name()).toHaveAccessibleDescription(
    "Sesuai akta. Dipakai di 3 outlet.",
  );
  await user.clear(name());
  await user.keyboard(` ${lestari} {Enter}`);

  expect(
    await screen.findByText("Nama badan usaha disimpan"),
  ).toBeInTheDocument();
  expect(sent).toEqual([{ name: lestari }]);
  expect(within(outlets).getAllByText(lestari)).toHaveLength(3);
  expect(await findRows(2)).toEqual([
    [senjaBali.name, "Belum dipakai outlet mana pun"],
    [lestari, "3 outlet"],
  ]);
  expect(rename()).not.toBeInTheDocument();

  // Somebody else has added one meanwhile.
  legalEntities.push(legalEntity(crypto.randomUUID(), "CV Senja Lombok"));
  release();
  await findRows(3);
});

test("the same name again sends nothing and closes", async () => {
  const page = await openDrawer();
  const sent = renameIn([senjaBali]);
  await openRename(page, senjaBali);
  expect(name()).toHaveAccessibleDescription(
    "Sesuai akta. Belum dipakai outlet mana pun.",
  );

  await page.user.keyboard(" {Enter}");

  await waitFor(() => expect(rename()).not.toBeInTheDocument());
  expect(sent).toEqual([]);
  expect(screen.queryByText("Nama badan usaha disimpan")).toBeNull();
});

test("a second press while a new name is sent sends nothing, and the dialog stays", async () => {
  const answer = hold();
  const page = await openDrawer();
  const send = vi.fn(async () => {
    await answer.released;
    return ok(nusantara);
  });
  const path = `${LEGAL_ENTITIES}/:id`;
  apiServer.use(
    http.patch(path, () => fail(503, "E-100003"), { once: true }),
    http.patch(path, send),
  );
  await openRename(page, nusantara);
  await page.user.keyboard(" 2{Enter}");
  await screen.findByRole("alert");

  await page.user.keyboard("{Enter}{Enter}{Escape}");

  expect(rename()).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  answer.release();
  await waitFor(() => expect(rename()).not.toBeInTheDocument());
  expect(send).toHaveBeenCalledOnce();
});

test("a name that was stored without an answer can be taken back", async () => {
  const legalEntities = [senjaBali, nusantara];
  const page = await openDrawer({ legalEntities });
  const sent = renameIn(legalEntities, { lostAnswers: 1 });
  await openRename(page, senjaBali);
  await page.user.type(name(), " 2{Enter}");
  await screen.findByRole("alert");

  await page.user.type(name(), "{Backspace}{Backspace}{Enter}");

  expect(
    await screen.findByText("Nama badan usaha disimpan"),
  ).toBeInTheDocument();
  expect(sent).toEqual([
    { name: `${senjaBali.name} 2` },
    { name: senjaBali.name },
  ]);
});

test("a rename that fails keeps what was typed and the drawer below", async () => {
  const page = await openDrawer();
  const { user } = page;
  await user.type(newName(), "CV Baru");
  await openRename(page, nusantara);

  await user.clear(name());
  await user.keyboard("{Enter}");
  expect(name()).toHaveAccessibleDescription("Tulis nama badan usaha.");

  apiServer.use(
    http.patch(`${LEGAL_ENTITIES}/:id`, () => fail(404, "E-180005")),
  );
  await user.keyboard(`${lestari}{Enter}`);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Nama badan usaha belum tersimpanData ini tidak ditemukan lagi.",
  );
  expect(name()).toHaveValue(lestari);

  await user.click(button("Batal"));
  expect(rename()).not.toBeInTheDocument();
  expect(newName()).toHaveValue("CV Baru");
});
