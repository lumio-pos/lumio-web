import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type {
  Expense,
  ExpenseCreate,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import {
  expense,
  expensesFor,
  weekExpenses,
} from "../../../testing/expenses.ts";
import { textOf } from "../../../testing/open-home.tsx";
import { openReport } from "../../../testing/open-report.ts";
import { bintaro, kemang } from "../../../testing/outlets.ts";
import { allPermissions, without } from "../../../testing/permissions.ts";
import { session } from "../../../testing/session.ts";

type Changes = Parameters<typeof openReport>[1] & { expenses?: Expense[] };

/** An API that keeps what it is sent, as the real one does. */
function openExpenses(
  search = "",
  { expenses = weekExpenses, ...answers }: Changes = {},
) {
  const page = openReport(`/reports/expenses${search}`, answers);
  const stored = [...expenses];
  const sent: ExpenseCreate[] = [];
  apiServer.use(
    http.get("/api/expenses", ({ request }) => {
      const { rows, total } = expensesFor(new URL(request.url), stored);
      return ok(rows, { total });
    }),
    http.post("/api/expenses", async ({ request }) => {
      const body = (await request.json()) as ExpenseCreate;
      sent.push(body);
      const before = stored.find(({ id }) => id === body.id);
      if (before && before.amount !== body.amount) return fail(409, "E-100009");
      const created = before ?? {
        ...expense("00"),
        ...body,
        note: body.note ?? null,
      };
      if (!before) stored.push(created);
      return ok(created);
    }),
    http.delete("/api/expenses/:id", ({ params }) => {
      const place = stored.findIndex(({ id }) => id === params.id);
      if (place < 0) return fail(404, "E-600005");
      stored.splice(place, 1);
      return ok(null);
    }),
  );
  return { ...page, stored, sent };
}

const atBintaro = `?outletId=${bintaro.id}`;

type User = ReturnType<typeof openExpenses>["user"];

const findRow = (name: RegExp) => screen.findByRole("row", { name });
const rowTexts = () =>
  screen
    .queryAllByRole("rowheader")
    .map((name) => [...(name.parentElement?.children ?? [])].map(textOf));
const addButton = () =>
  screen.findAllByRole("button", { name: "Catat biaya" }).then(([it]) => it);
const drawer = () => screen.findByRole("dialog", { name: "Catat biaya" });
const saveButton = () => screen.getByRole("button", { name: "Simpan biaya" });

async function choose(user: User, field: RegExp, option: string) {
  await user.click(screen.getByRole("button", { name: field }));
  await user.click(await screen.findByRole("option", { name: option }));
}

async function openForm(user: User) {
  await user.click(await addButton());
  return within(await drawer());
}

/** All that a rent takes when the page is about one outlet. */
async function fillIn(user: User) {
  const form = await openForm(user);
  await choose(user, /Jenis$/, "Sewa");
  await user.click(form.getByRole("textbox", { name: "Jumlah" }));
  await user.paste("4500000");
  return form;
}

test("lists the costs of every outlet and of the whole business", async () => {
  const { asked } = openExpenses();
  await findRow(/Servis mesin kopi/);

  expect(rowTexts().map((row) => row.slice(0, 5))).toEqual([
    [
      "20 Des 2026",
      "Lainnya",
      "Servis mesin kopi",
      "Kopi Senja · Kemang",
      "Rp 350.000",
    ],
    [
      "19 Des 2026",
      "Listrik, air, internet",
      "Listrik Desember",
      "Kopi Senja · Bintaro",
      "Rp 725.000",
    ],
    ["18 Des 2026", "Sewa", "–", "Seluruh usaha", "Rp 4.500.000"],
  ]);
  expect(screen.getByText("3 biaya")).toBeInTheDocument();
  expect(asked).toContain(
    "/api/expenses?businessDateFrom=2026-12-14&businessDateTo=2026-12-20&page=1&pageSize=50",
  );
});

test("a double click stores the cost once, with an id of the page", async () => {
  const { user, sent, stored } = openExpenses(atBintaro, { expenses: [] });
  await fillIn(user);

  await user.dblClick(saveButton());

  expect(await screen.findByText("Biaya dicatat")).toBeInTheDocument();
  await waitFor(() => expect(rowTexts()).toHaveLength(1));
  expect(stored).toHaveLength(1);
  expect(sent).toEqual([
    {
      id: expect.stringMatching(/^[\da-f-]{36}$/) as string,
      outletId: bintaro.id,
      businessDate: "2026-12-20",
      kind: "rent",
      amount: 4_500_000,
      note: null,
    },
  ]);
});

test("a try after an answer that got lost has the same id", async () => {
  const { user, sent, stored } = openExpenses(atBintaro, { expenses: [] });
  const form = await fillIn(user);
  apiServer.use(
    http.post(
      "/api/expenses",
      async ({ request }) => {
        const body = (await request.clone().json()) as ExpenseCreate;
        sent.push(body);
        stored.push({ ...expense("00"), ...body, note: null });
        return HttpResponse.error();
      },
      { once: true },
    ),
  );

  await user.click(saveButton());
  expect(await form.findByRole("alert")).toHaveTextContent(
    /Tidak bisa terhubung/,
  );
  await user.click(saveButton());

  expect(await screen.findByText("Biaya dicatat")).toBeInTheDocument();
  expect(stored).toHaveLength(1);
  expect(sent[1]).toEqual(sent[0]);
});

test("other values after a lost answer are refused with the way out", async () => {
  const { user, sent, stored } = openExpenses(atBintaro, { expenses: [] });
  const form = await fillIn(user);
  apiServer.use(
    http.post(
      "/api/expenses",
      async ({ request }) => {
        const body = (await request.clone().json()) as ExpenseCreate;
        sent.push(body);
        stored.push({ ...expense("00"), ...body, note: null });
        return HttpResponse.error();
      },
      { once: true },
    ),
  );
  await user.click(saveButton());
  await form.findByRole("alert");

  await user.type(form.getByRole("textbox", { name: "Jumlah" }), "0");
  await user.click(saveButton());

  expect(
    await form.findByText(/sudah tersimpan dengan isian sebelumnya/),
  ).toBeInTheDocument();
  expect(stored).toHaveLength(1);
});

test("an empty form names what is missing and starts at the first field", async () => {
  const { user, sent } = openExpenses();
  const form = await openForm(user);

  await user.click(saveButton());

  expect(form.getByText("Pilih untuk siapa biaya ini.")).toBeInTheDocument();
  expect(form.getByText("Pilih jenis biaya.")).toBeInTheDocument();
  expect(form.getByText("Isi jumlahnya.")).toBeInTheDocument();
  expect(form.getByRole("button", { name: /Untuk$/ })).toHaveFocus();
  expect(sent).toEqual([]);
});

test("the kind Lainnya needs a note, and no other kind does", async () => {
  const { user, sent } = openExpenses(`?outletId=${kemang.id}`);
  const form = await openForm(user);
  expect(
    form.getByRole("textbox", { name: "Catatan (opsional)" }),
  ).toBeInTheDocument();
  await choose(user, /Jenis$/, "Lainnya");
  await user.type(form.getByRole("textbox", { name: "Jumlah" }), "50000");

  await user.click(saveButton());
  expect(
    form.getByText("Tulis catatan untuk jenis Lainnya."),
  ).toBeInTheDocument();
  const note = form.getByRole("textbox", { name: "Catatan" });
  expect(note).toHaveFocus();
  await user.type(note, "  Parkir  {Enter}");

  await waitFor(() =>
    expect(sent).toMatchObject([
      { outletId: kemang.id, kind: "other", note: "Parkir" },
    ]),
  );
});

/** Types over the date, from its day on. */
async function typeDate(user: User, digits: string) {
  const date = screen.getByRole("group", { name: "Tanggal" });
  await user.click(within(date).getAllByRole("spinbutton")[0]);
  await user.keyboard(digits);
}

test.each([
  ["21122026", "Pilih tanggal sampai hari ini."],
  ["{Backspace}{Backspace}", "Isi tanggalnya."],
])("the date %s is refused and keeps the focus", async (digits, message) => {
  const { user, sent } = openExpenses(atBintaro);
  const form = await fillIn(user);
  await typeDate(user, digits);

  await user.click(saveButton());

  expect(form.getByText(message)).toBeInTheDocument();
  expect(
    within(form.getByRole("group", { name: "Tanggal" })).getAllByRole(
      "spinbutton",
    )[0],
  ).toHaveFocus();
  expect(sent).toEqual([]);
});

test("the form stays when the outlets of the person change", async () => {
  const { user, queryClient, asked } = openExpenses(atBintaro);
  const form = await openForm(user);
  await user.click(form.getByRole("textbox", { name: "Jumlah" }));
  await user.paste("4500000");

  const askedBefore = asked.length;
  apiServer.use(
    http.get("/api/auth/get-session", () =>
      ok(session({ permissions: allPermissions, outletIds: [bintaro.id] })),
    ),
  );

  await act(() => queryClient.invalidateQueries());

  // The outlets are asked for again under the key of the new session.
  await waitFor(() =>
    expect(
      asked.slice(askedBefore).filter((url) => url.includes("/api/outlets"))
        .length,
    ).toBeGreaterThan(1),
  );

  expect(form.getByRole("textbox", { name: "Jumlah" })).toHaveValue(
    "Rp 4.500.000",
  );
});

test("a person of some outlets enters costs of those only", async () => {
  const { user } = openExpenses("", {
    outlets: [bintaro, { ...kemang, isActive: false }],
    user: { hasAllOutlets: false },
    expenses: [weekExpenses[0]],
  });
  await openForm(user);

  await user.click(screen.getByRole("button", { name: /Untuk$/ }));

  const options = await screen.findAllByRole("option");
  expect(options.map(({ textContent }) => textContent)).toEqual([
    "Kopi Senja · Bintaro",
    "Kopi Senja · Kemang (diarsipkan)",
  ]);
});

async function askToDelete(user: User) {
  await user.click(
    await screen.findByRole("button", { name: "Aksi untuk Sewa, 18 Des 2026" }),
  );
  await user.click(
    await screen.findByRole("menuitem", { name: "Hapus biaya" }),
  );
  return within(await screen.findByRole("alertdialog"));
}

test("a cost is deleted after a question", async () => {
  const { user, stored } = openExpenses();
  const question = await askToDelete(user);
  expect(question.getByText(/Sewa Rp\s4\.500\.000 pada 18 Des 2026/));

  await user.click(question.getByRole("button", { name: "Hapus" }));

  expect(await screen.findByText("Biaya dihapus")).toBeInTheDocument();
  await waitFor(() => expect(rowTexts()).toHaveLength(2));
  expect(stored).toHaveLength(2);
});

test("a cost that is gone already leaves the list, and nothing says deleted", async () => {
  const { user, stored } = openExpenses();
  const question = await askToDelete(user);
  stored.pop();

  await user.click(question.getByRole("button", { name: "Hapus" }));

  expect(
    await screen.findByText("Biaya ini tidak ditemukan lagi"),
  ).toBeInTheDocument();
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  await waitFor(() => expect(rowTexts()).toHaveLength(2));
});

test("a cost that is not deleted says why and can be tried again", async () => {
  const { user } = openExpenses();
  const question = await askToDelete(user);
  apiServer.use(
    http.delete("/api/expenses/:id", () => fail(403, "E-110011"), {
      once: true,
    }),
  );

  await user.click(question.getByRole("button", { name: "Hapus" }));
  expect(await question.findByText("Biaya belum dihapus")).toBeInTheDocument();
  await user.click(question.getByRole("button", { name: "Hapus" }));

  expect(await screen.findByText("Biaya dihapus")).toBeInTheDocument();
});

test("without a cost the page leads to the form", async () => {
  const { user } = openExpenses("", { expenses: [] });
  await screen.findByRole("heading", {
    name: "Belum ada biaya di rentang ini",
  });

  await user.click(
    (await screen.findAllByRole("button", { name: "Catat biaya" }))[1],
  );

  expect(await drawer()).toBeInTheDocument();
});

test("a stopped subscription still shows the costs and takes no new one", async () => {
  const { user } = openExpenses("", {
    user: {
      subscriptionStatus: {
        state: "read_only",
        sellingAllowed: false,
        stateEndsAt: null,
        changedAt: "2026-12-19T09:00:00.000Z",
        suspendedAt: null,
      },
    },
  });
  await findRow(/Servis mesin kopi/);

  await user.click(await addButton());

  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("the second page is asked for by its number", async () => {
  const many = Array.from({ length: 51 }, (_, index) =>
    expense(String(10 + index), { amount: 1000 + index }),
  );
  const { user, router } = openExpenses("", { expenses: many });
  await screen.findByText(/dari 51 biaya/);

  await user.click(screen.getByRole("button", { name: "Halaman berikutnya" }));

  await waitFor(() => expect(rowTexts()).toHaveLength(1));
  expect(router.state.location.search).toEqual({ page: 2 });
});

test("a role without expenses.manage sees neither the tab nor the page", async () => {
  const { asked, untilIdle } = openExpenses("", {
    user: { permissions: without("expenses.manage") },
  });

  expect(
    await screen.findByRole("heading", { name: /tidak punya akses/ }),
  ).toBeInTheDocument();
  await untilIdle();
  expect(asked.join()).not.toContain("/api/expenses");
});

test("a role with nothing but the costs gets this tab from the sidebar", async () => {
  const { router } = openReport("/reports", {
    user: { permissions: ["outlets.view", "expenses.manage"] },
  });
  apiServer.use(http.get("/api/expenses", () => ok([], { total: 0 })));

  await waitFor(() =>
    expect(router.state.location.pathname).toBe("/reports/expenses"),
  );
  const tabs = await screen.findByRole("navigation", {
    name: "Bagian laporan",
  });
  expect(within(tabs).getAllByRole("link").map(textOf)).toEqual(["Biaya toko"]);
});
