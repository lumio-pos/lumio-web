import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type {
  Outlet,
  Session,
  Staff,
  StaffCreate,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { openStaff, readOnly } from "../../testing/open-staff.tsx";
import { kemang, sudirman } from "../../testing/outlets.ts";
import { budi, everybody, maya, rina, sari } from "../../testing/people.ts";
import { without } from "../../testing/permissions.ts";
import {
  cashierRole,
  managerRole,
  seniorCashierRole,
} from "../../testing/roles.ts";
import { staff } from "../../testing/staff.ts";

const ALL_OUTLETS = "Semua outlet, termasuk yang dibuka nanti";

const nameField = () => screen.getByRole("textbox", { name: "Nama" });
const roleField = () => screen.getByRole("button", { name: /Peran$/ });
const box = (name: string) => screen.getByRole("checkbox", { name });
const save = () => screen.getByRole("button", { name: "Simpan" });
const title = () => screen.getByRole("heading", { level: 1, name: "Staf" });

type AddPage = {
  url?: string;
  people?: Staff[];
  outlets?: Outlet[];
  user?: Partial<Session>;
};

/** Opens the form for a new person, with an API that keeps whom it gets. */
async function openAdd({ people = everybody, ...page }: AddPage = {}) {
  const saved = [...people];
  const sent: StaffCreate[] = [];
  const opened = openStaff({ ...page, people: saved });
  /** Answers each save like the API. The first answers can get lost. */
  const answerAdd = (...answers: (() => Response)[]) => {
    apiServer.use(
      http.post("/api/staff", async ({ request }) => {
        const values = (await request.json()) as StaffCreate;
        sent.push(values);
        const known = saved.find(({ id }) => id === values.id);
        const profile =
          known ??
          staff({ ...values, hasBackOfficeAccess: false, isPinSet: false });
        if (!known) saved.unshift(profile);
        return answers.shift()?.() ?? ok(profile);
      }),
    );
  };
  answerAdd();
  const [button] = await screen.findAllByRole("button", {
    name: "Tambah staf",
  });
  await waitFor(() => expect(button).toBeEnabled());
  await opened.user.click(button);
  await screen.findByRole("dialog", { name: "Tambah staf" });
  return { ...opened, sent, answerAdd };
}

test("adds a person who sells, and offers a PIN at once", async () => {
  const { user, router, sent } = await openAdd({
    url: "/staff?status=inactive&page=2",
  });
  expect(nameField()).toHaveFocus();
  expect(nameField()).toHaveValue("");
  expect(roleField()).toHaveTextContent("Kasir");
  for (const name of [ALL_OUTLETS, kemang.name, sudirman.name]) {
    expect(box(name)).not.toBeChecked();
  }
  expect(
    screen.getByText(
      "Staf baru belum punya PIN. Kamu bisa mengaturnya setelah menyimpan.",
    ),
  ).toBeVisible();

  await user.type(nameField(), "Bayu Aji");
  await user.click(box(sudirman.name));
  await user.click(save());

  await screen.findByRole("dialog", { name: "PIN untuk Bayu Aji" });
  expect(screen.getByText("Staf ditambahkan")).toBeVisible();
  expect(sent).toEqual([
    {
      id: expect.any(String) as string,
      name: "Bayu Aji",
      roleId: cashierRole.id,
      hasAllOutlets: false,
      outletIds: [sudirman.id],
    },
  ]);
  // The filters could hide the new person.
  expect(router.state.location.searchStr).toBe("");

  await user.click(screen.getByRole("button", { name: "Nanti saja" }));

  await screen.findByRole("row", {
    name: /^Bayu Aji Kasir .* Belum diatur —/,
  });
  await waitFor(() => expect(title()).toHaveFocus());
});

test("starts with the outlet that the list shows", async () => {
  await openAdd({ url: `/staff?outletId=${kemang.id}` });

  expect(box(kemang.name)).toBeChecked();
  expect(box(sudirman.name)).not.toBeChecked();
});

test("starts with the only outlet of the business", async () => {
  await openAdd({ outlets: [sudirman] });

  expect(box(sudirman.name)).toBeChecked();
});

test("a lost answer never makes a second person", async () => {
  const { user, sent, answerAdd } = await openAdd();
  answerAdd(() => HttpResponse.error());
  await user.type(nameField(), "Bayu Aji");
  await user.click(box(sudirman.name));
  await user.click(save());

  await screen.findByText(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );
  expect(nameField()).toHaveValue("Bayu Aji");
  await user.click(save());

  await screen.findByRole("dialog", { name: "PIN untuk Bayu Aji" });
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
  expect(
    await screen.findAllByRole("row", { name: /^Bayu Aji/, hidden: true }),
  ).toHaveLength(1);
});

test("says that somebody is saved already after a lost answer", async () => {
  const { user, sent, answerAdd } = await openAdd();
  answerAdd(
    () => HttpResponse.error(),
    () => fail(409, "E-100009"),
  );
  await user.type(nameField(), "Bayu Aji");
  await user.click(box(sudirman.name));
  await user.click(save());
  await screen.findByRole("alert");
  await user.type(nameField(), " Putra");
  await user.click(save());

  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      /^Staf ini sudah tersimpan dengan isian sebelumnya\. Tutup, lalu ubah dari daftar\.$/,
    ),
  );
  expect(sent[1].id).toBe(sent[0].id);
  expect(
    await screen.findByRole("row", { name: /^Bayu Aji Kasir/, hidden: true }),
  ).toBeInTheDocument();
});

test("a role that can no longer add people keeps what is typed", async () => {
  const { user, answerAdd } = await openAdd();
  answerAdd(() => fail(403, "E-110011"));
  await user.type(nameField(), "Bayu Aji");
  await user.click(box(sudirman.name));
  await user.click(save());

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Staf belum tersimpanPeranmu tidak lagi bisa menambah staf. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Simpan lagi.",
  );
  expect(nameField()).toHaveValue("Bayu Aji");
});

test("asks before it throws away what is typed", async () => {
  const { user, sent } = await openAdd();
  await user.type(nameField(), "Bayu");

  const cancel = screen.getByRole("button", { name: "Batal" });
  await user.click(cancel);
  await user.click(
    await screen.findByRole("button", { name: "Lanjut mengisi" }),
  );
  await waitFor(() => expect(cancel).toHaveFocus());
  expect(nameField()).toHaveValue("Bayu");

  await user.keyboard("{Escape}");
  await user.click(await screen.findByRole("button", { name: "Buang" }));

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Tambah staf" })).toHaveFocus(),
  );
  expect(sent).toEqual([]);
});

test("a manager adds people to their own outlets, with a role below", async () => {
  const { user, sent } = await openAdd({
    people: [{ ...budi, outletIds: [kemang.id, sudirman.id] }, sari],
    user: {
      staffId: budi.id,
      role: managerRole,
      permissions: managerRole.permissions,
      hasAllOutlets: false,
    },
  });
  expect(
    screen.queryByRole("checkbox", { name: ALL_OUTLETS }),
  ).not.toBeInTheDocument();

  await user.click(roleField());
  expect(
    screen.getAllByRole("option").map(({ textContent }) => textContent),
  ).toEqual(["Manajer", "Kasir", "Kasir senior"]);
  await user.click(screen.getByRole("option", { name: "Kasir senior" }));
  await user.type(nameField(), "Bayu Aji");
  await user.click(box(kemang.name));
  await user.click(save());

  await screen.findByRole("dialog", { name: "PIN untuk Bayu Aji" });
  expect(sent).toMatchObject([
    {
      roleId: seniorCashierRole.id,
      hasAllOutlets: false,
      outletIds: [kemang.id],
    },
  ]);
});

test("an owner who is alone finds out how the others come in", async () => {
  const { user } = await openAdd({ people: [rina] });
  await user.keyboard("{Escape}");

  const table = within(screen.getByRole("table", { name: "Staf" }));
  expect(table.getByRole("row", { name: /^Rina Wijaya Kamu/ })).toBeVisible();
  expect(
    table.getByRole("heading", { level: 2, name: "Tambahkan staf pertamamu" }),
  ).toBeVisible();
  expect(
    table.getByText(
      "Staf masuk ke kasir dengan nama dan PIN. Email hanya perlu kalau mereka juga membuka back office.",
    ),
  ).toBeVisible();
  await user.click(table.getByRole("button", { name: "Tambah staf" }));
  await user.type(nameField(), "Bayu Aji");
  await user.click(box(ALL_OUTLETS));
  await user.click(save());
  await user.click(await screen.findByRole("button", { name: "Nanti saja" }));

  await screen.findByRole("row", { name: /^Bayu Aji Kasir Semua outlet/ });
  expect(
    screen.queryByText("Tambahkan staf pertamamu"),
  ).not.toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: "Tambah staf" })).toHaveLength(
    1,
  );
  // The button that opened it is gone.
  await waitFor(() => expect(title()).toHaveFocus());
});

test.each([
  ["with others in the list", { people: [rina, sari] }],
  ["with a filter", { people: [rina], url: `/staff?outletId=${kemang.id}` }],
  [
    "for a role that adds nobody",
    { people: [rina], user: { permissions: without("staff.manage") } },
  ],
])("the first run does not show %s", async (_, page) => {
  openStaff(page);

  await screen.findByRole("row", { name: /^Rina/ });
  expect(
    screen.queryByText("Tambahkan staf pertamamu"),
  ).not.toBeInTheDocument();
});

test.each(["staff.manage", "roles.view", "outlets.view"] as const)(
  "a role without %s adds nobody",
  async (permission) => {
    openStaff({ user: { permissions: without(permission) } });

    await screen.findByRole("row", { name: /^Rina/ });
    expect(
      screen.queryByRole("button", { name: "Tambah staf" }),
    ).not.toBeInTheDocument();
  },
);

test("nobody is added while the business may only read", async () => {
  openStaff({ people: [rina], user: readOnly });

  await screen.findByRole("heading", { name: "Tambahkan staf pertamamu" });
  const buttons = screen.getAllByRole("button", { name: "Tambah staf" });
  expect(buttons).toHaveLength(2);
  for (const button of buttons) {
    expect(button).toHaveAccessibleDescription(
      "Langganan berhenti. Bayar tagihan untuk mengubah data.",
    );
  }
});

test("the button waits for what the form offers", async () => {
  const answer = hold();
  openStaff({ people: [rina, maya] });
  apiServer.use(
    http.get("/api/roles", async () => {
      await answer.released;
      return ok([cashierRole], { total: 1 });
    }),
  );

  const button = await screen.findByRole("button", { name: "Tambah staf" });
  expect(button).toBeDisabled();
  answer.release();
  await waitFor(() => expect(button).toBeEnabled());
});
