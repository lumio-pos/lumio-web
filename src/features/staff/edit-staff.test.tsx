import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type {
  Invitation,
  Outlet,
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import type { ErrorCode } from "../../lib/api/request.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { openStaff, readOnly } from "../../testing/open-staff.tsx";
import { bintaro, kemang, outlet, sudirman } from "../../testing/outlets.ts";
import {
  andi,
  budi,
  budisInvitation,
  everybody,
  maya,
  rina,
  sari,
} from "../../testing/people.ts";
import { without } from "../../testing/permissions.ts";
import {
  cashierRole,
  managerRole,
  ownerRole,
  seniorCashierRole,
} from "../../testing/roles.ts";
import { session } from "../../testing/session.ts";

const PROFILE = "/api/staff/:staffId";
const ALL_OUTLETS = "Semua outlet, termasuk yang dibuka nanti";

const manager: Partial<Session> = {
  staffId: budi.id,
  role: managerRole,
  permissions: managerRole.permissions,
  hasAllOutlets: false,
};

const nameField = () => screen.getByRole("textbox", { name: "Nama" });
const roleField = () => screen.getByRole("button", { name: /Peran$/ });
const box = (name: string) => screen.getByRole("checkbox", { name });
const save = () => screen.getByRole("button", { name: "Simpan" });

type EditPage = {
  people?: Staff[];
  outlets?: Outlet[];
  invitations?: Invitation[];
  user?: Partial<Session>;
};

/** Opens the form of a person from the details. */
async function openEdit(person: Staff, page: EditPage = {}) {
  const people = page.people ?? [
    person,
    ...everybody.filter(({ id }) => id !== person.id),
  ];
  const opened = openStaff({
    ...page,
    url: `/staff?staffId=${person.id}`,
    people,
  });
  const { user } = opened;
  await user.click(await screen.findByRole("button", { name: "Ubah profil" }));
  await screen.findByRole("dialog", { name: "Ubah profil" });

  const sent: unknown[] = [];
  /** Answers each save like the API, or refuses it. */
  const answerSave = (...refusals: (() => Response)[]) => {
    apiServer.use(
      http.patch(PROFILE, async ({ request }) => {
        const changes = (await request.json()) as Partial<Staff>;
        sent.push(changes);
        const refuse = refusals.shift();
        if (refuse) return refuse();
        const index = people.findIndex(({ id }) => id === person.id);
        people[index] = { ...people[index], ...changes };
        return ok(people[index]);
      }),
    );
  };
  answerSave();
  return { ...opened, people, sent, answerSave };
}

test("sends only what is new and shows it at once", async () => {
  const { user, sent } = await openEdit(andi);
  const form = within(screen.getByRole("dialog"));
  expect(form.getByText("Andi Pratama")).toBeVisible();
  expect(nameField()).toHaveValue("Andi Pratama");
  expect(nameField()).toHaveFocus();
  expect(roleField()).toHaveTextContent("Kasir");
  expect(box(ALL_OUTLETS)).not.toBeChecked();
  expect(box(kemang.name)).toBeChecked();
  expect(box(sudirman.name)).toBeChecked();
  expect(
    form.getByText("Perubahan muncul di kasir setelah sinkron berikutnya."),
  ).toBeVisible();

  await user.clear(nameField());
  await user.type(nameField(), "  Andi Putra ");
  await user.click(save());

  const details = await screen.findByRole("dialog", { name: "Andi Putra" });
  expect(sent).toEqual([{ name: "Andi Putra" }]);
  expect(screen.getByText("Perubahan disimpan")).toBeVisible();
  await waitFor(() =>
    expect(details).toContainElement(document.activeElement as HTMLElement),
  );
  await screen.findByRole("link", { name: "Andi Putra", hidden: true });
});

test("two presses at once save once", async () => {
  const { user, sent } = await openEdit(sari);
  await user.type(nameField(), " S.");

  act(() => {
    save().click();
    save().click();
  });

  await screen.findByText("Perubahan disimpan");
  expect(sent).toEqual([{ name: "Sari Dewi S." }]);
});

test("closes without a request when nothing is new", async () => {
  const { user, sent } = await openEdit(andi);

  // Taken off and put back, the boxes are what they were.
  await user.click(box(kemang.name));
  await user.click(box(kemang.name));
  await user.click(save());

  await screen.findByRole("dialog", { name: "Andi Pratama" });
  expect(sent).toEqual([]);
  expect(screen.queryByText("Perubahan disimpan")).not.toBeInTheDocument();
});

test("gives somebody another role", async () => {
  const { user, sent } = await openEdit(sari);

  await user.click(roleField());
  expect(
    screen.getAllByRole("option").map(({ textContent }) => textContent),
  ).toEqual(["Pemilik", "Manajer", "Kasir", "Kasir senior"]);
  await user.click(screen.getByRole("option", { name: "Kasir senior" }));
  await user.click(save());

  await screen.findByText("Perubahan disimpan");
  expect(sent).toEqual([{ roleId: seniorCashierRole.id }]);
});

test("gives somebody all outlets, and single ones again", async () => {
  const { user, sent } = await openEdit(sari);
  expect(box(kemang.name)).not.toBeChecked();

  await user.click(box(ALL_OUTLETS));

  for (const { name } of [kemang, sudirman]) {
    expect(box(name)).toBeChecked();
    expect(box(name)).toHaveAttribute("aria-readonly", "true");
  }
  await user.click(save());
  await screen.findByText("Perubahan disimpan");
  expect(sent).toEqual([{ hasAllOutlets: true, outletIds: [] }]);

  await user.click(await screen.findByRole("button", { name: "Ubah profil" }));
  await user.click(await screen.findByRole("checkbox", { name: ALL_OUTLETS }));
  expect(box(sudirman.name)).toBeChecked();
  await user.click(box(sudirman.name));
  await user.click(save());

  await waitFor(() => expect(sent).toHaveLength(2));
  expect(sent[1]).toEqual({ hasAllOutlets: false, outletIds: [kemang.id] });
});

test("keeps an archived outlet that somebody holds, without a box", async () => {
  const closed = { ...bintaro, isActive: false };
  const { user, sent } = await openEdit(
    { ...sari, outletIds: [sudirman.id, closed.id] },
    { outlets: [closed, kemang, sudirman] },
  );
  expect(
    screen.queryByRole("checkbox", { name: /Bintaro/ }),
  ).not.toBeInTheDocument();

  await user.click(box(kemang.name));
  await user.click(box(sudirman.name));
  await user.click(save());

  await screen.findByText("Perubahan disimpan");
  expect(sent).toEqual([
    { hasAllOutlets: false, outletIds: [closed.id, kemang.id] },
  ]);
});

test("takes at most 50 single outlets", async () => {
  const outlets = Array.from({ length: 51 }, (_, index) =>
    outlet(`${index + 1}`),
  );
  const { user, sent } = await openEdit(
    { ...sari, outletIds: outlets.slice(1).map(({ id }) => id) },
    { outlets },
  );

  await user.click(box("Kopi Senja · 1"));
  await user.click(save());

  expect(
    screen.getByRole("group", { name: "Outlet" }),
  ).toHaveAccessibleDescription("Pilih maksimal 50 outlet, atau semua outlet.");
  expect(sent).toEqual([]);

  await user.click(box(ALL_OUTLETS));
  await user.click(save());
  await screen.findByText("Perubahan disimpan");
  expect(sent).toEqual([{ hasAllOutlets: true, outletIds: [] }]);
});

test("warns that a new role ends the invitation", async () => {
  const { user } = await openEdit(budi, { invitations: [budisInvitation] });
  const form = within(screen.getByRole("dialog"));
  const choose = async (role: string) => {
    await user.click(roleField());
    await user.click(screen.getByRole("option", { name: role }));
  };
  expect(form.queryByRole("alert")).not.toBeInTheDocument();

  await choose("Kasir");
  expect(form.getByRole("alert").textContent).toBe(
    "Undangan Budi akan dibatalkanBegitu peran baru disimpan, undangan ke budi.santoso@gmail.com berhenti berlaku. Kirim undangan baru kalau Budi tetap perlu back office.",
  );
  await choose("Manajer");
  expect(form.queryByRole("alert")).not.toBeInTheDocument();

  await choose("Kasir");
  apiServer.use(http.get("/api/invitations", () => fail(503, "E-110009")));
  await user.click(save());
  const details = within(
    await screen.findByRole("dialog", { name: "Budi Santoso" }),
  );
  await details.findByRole("button", { name: "Undang" });
});

test("a new role of somebody without an invitation needs no warning", async () => {
  const { user } = await openEdit(sari);

  await user.click(roleField());
  await user.click(screen.getByRole("option", { name: "Manajer" }));

  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("asks for a name and at least one outlet", async () => {
  const { user, sent } = await openEdit(sari);

  await user.click(box(sudirman.name));
  await user.click(save());

  const outlets = screen.getByRole("group", { name: "Outlet" });
  expect(outlets).toHaveAccessibleDescription("Pilih minimal satu outlet.");
  await waitFor(() => expect(box(ALL_OUTLETS)).toHaveFocus());

  await user.clear(nameField());
  await user.click(save());

  expect(nameField()).toHaveAccessibleDescription("Tulis nama staf.");
  await waitFor(() => expect(nameField()).toHaveFocus());

  await user.click(nameField());
  await user.paste("a".repeat(101));
  expect(nameField()).toHaveAccessibleDescription(
    "Nama terlalu panjang. Pakai maksimal 100 karakter.",
  );
  await user.click(box(kemang.name));
  expect(outlets).not.toHaveAccessibleDescription();
  expect(sent).toEqual([]);
});

test("says that somebody has the same name, and saves it all the same", async () => {
  const { user, sent } = await openEdit(andi);
  expect(nameField()).not.toHaveAccessibleDescription();

  await user.clear(nameField());
  await user.type(nameField(), "sari dewi ");

  await waitFor(() =>
    expect(nameField()).toHaveAccessibleDescription(
      "Sudah ada staf bernama Sari Dewi. Nama yang sama tetap boleh dipakai.",
    ),
  );
  await user.click(save());
  await screen.findByText("Perubahan disimpan");
  expect(sent).toEqual([{ name: "sari dewi" }]);
});

/** Beside rina. */
const secondOwner: Staff = {
  ...maya,
  roleId: ownerRole.id,
  isActive: true,
  hasAllOutlets: true,
  outletIds: [],
};

test("the last owner keeps the role and the outlets, and can change the name", async () => {
  const { user, asked, sent } = await openEdit(rina);
  const form = within(screen.getByRole("dialog"));

  expect(
    await form.findByText("Peran dan outletmu belum bisa diganti"),
  ).toBeVisible();
  expect(
    form.getByText(
      "Kamu satu-satunya Pemilik yang bekerja di semua outlet. Perlu ada Pemilik lain yang bisa masuk ke back office dan bekerja di semua outlet.",
    ),
  ).toBeVisible();
  expect(roleField()).toHaveAttribute("aria-disabled", "true");
  await user.click(roleField());
  expect(screen.queryByRole("option")).not.toBeInTheDocument();
  for (const name of [ALL_OUTLETS, kemang.name, sudirman.name]) {
    expect(box(name)).toBeChecked();
    await user.click(box(name));
    expect(box(name)).toBeChecked();
  }

  apiServer.use(
    http.get("/api/auth/get-session", () =>
      ok(session({ permissions: ownerRole.permissions, staffName: "Rina W." })),
    ),
  );
  asked.length = 0;
  await user.clear(nameField());
  await user.type(nameField(), "Rina W.");
  await user.click(save());

  await screen.findByText("Perubahan disimpan");
  expect(sent).toEqual([{ name: "Rina W." }]);
  // The session holds the name that the side menu shows.
  await waitFor(() => expect(asked).toContain("/api/auth/get-session"));
  expect(
    await within(screen.getByRole("banner", { hidden: true })).findByText(
      "Rina W.",
    ),
  ).toBeInTheDocument();
});

test("the own name is read again when the answer to its change got lost", async () => {
  const { user, asked, answerSave } = await openEdit(rina);
  answerSave(() => HttpResponse.error());
  asked.length = 0;

  await user.type(nameField(), " W.");
  await user.click(save());

  await screen.findByRole("alert");
  await waitFor(() => expect(asked).toContain("/api/auth/get-session"));
});

test("an owner of one outlet more is not enough to take an outlet away", async () => {
  await openEdit(rina, {
    people: [
      rina,
      { ...secondOwner, hasAllOutlets: false, outletIds: [kemang.id] },
    ],
  });

  await screen.findByText("Peran dan outletmu belum bisa diganti");
  expect(roleField()).toHaveAttribute("aria-disabled", "true");
});

test("somebody else reads who the last owner is", async () => {
  await openEdit(rina, {
    people: [rina, { ...budi, hasAllOutlets: true, outletIds: [] }],
    user: {
      staffId: budi.id,
      role: { id: managerRole.id, name: "Wakil pemilik" },
      permissions: ownerRole.permissions,
    },
  });

  expect(
    await screen.findByText("Peran dan outletnya belum bisa diganti"),
  ).toBeVisible();
  expect(
    screen.getByText(
      "Rina satu-satunya Pemilik yang bekerja di semua outlet. Perlu ada Pemilik lain yang bisa masuk ke back office dan bekerja di semua outlet.",
    ),
  ).toBeVisible();
});

test("the outlets go back when the other owner has lost some in the meantime", async () => {
  const { user, people, answerSave } = await openEdit(rina, {
    people: [rina, secondOwner],
  });
  answerSave(() => {
    people[1] = {
      ...secondOwner,
      hasAllOutlets: false,
      outletIds: [kemang.id],
    };
    return fail(409, "E-130007");
  });
  await waitFor(() => expect(roleField()).not.toHaveAttribute("aria-disabled"));

  await user.click(box(ALL_OUTLETS));
  await user.click(box(kemang.name));
  await user.click(save());

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Profil belum tersimpanPerlu ada Pemilik lain yang bisa masuk ke back office dan bekerja di semua outlet.",
  );
  await screen.findByText("Peran dan outletmu belum bisa diganti");
  for (const name of [ALL_OUTLETS, kemang.name]) {
    expect(box(name)).toBeChecked();
    await user.click(box(name));
    expect(box(name)).toBeChecked();
  }
});

test("the role of an owner waits until it is known who else is one", async () => {
  const answer = hold();
  const people = [rina, secondOwner];
  const page = openStaff({ url: `/staff?staffId=${rina.id}`, people });
  apiServer.use(
    http.get("/api/staff", async ({ request }) => {
      if (new URL(request.url).searchParams.has("isActive")) {
        return ok(people, { total: 2 });
      }
      await answer.released;
      return ok(people, { total: 2 });
    }),
  );
  await page.user.click(
    await screen.findByRole("button", { name: "Ubah profil" }),
  );
  await screen.findByRole("dialog", { name: "Ubah profil" });
  expect(roleField()).toHaveAttribute("aria-disabled", "true");

  answer.release();

  await waitFor(() => expect(roleField()).not.toHaveAttribute("aria-disabled"));
  expect(
    screen.queryByText("Peran dan outletmu belum bisa diganti"),
  ).not.toBeInTheDocument();
});

test("the role goes back when the other owner has left in the meantime", async () => {
  const { user, people, answerSave } = await openEdit(rina, {
    people: [rina, secondOwner],
  });
  answerSave(() => {
    people[1] = { ...secondOwner, isActive: false };
    return fail(409, "E-130007");
  });
  await waitFor(() => expect(roleField()).not.toHaveAttribute("aria-disabled"));

  await user.click(roleField());
  await user.click(screen.getByRole("option", { name: "Kasir" }));
  await user.click(save());

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Profil belum tersimpanPerlu ada Pemilik lain yang bisa masuk ke back office dan bekerja di semua outlet.",
  );
  expect(roleField()).toHaveTextContent("Pemilik");
  await screen.findByText("Peran dan outletmu belum bisa diganti");
  expect(roleField()).toHaveAttribute("aria-disabled", "true");
});

test.each<[string, number, ErrorCode, string | undefined, string]>([
  [
    "Nama",
    400,
    "E-100005",
    "name",
    "Tulisan ini tidak bisa dipakai. Tulis ulang.",
  ],
  [
    "Peran",
    404,
    "E-130003",
    undefined,
    "Peran ini sudah dihapus. Pilih peran lain.",
  ],
  [
    "Peran",
    400,
    "E-100005",
    "roleId",
    "Peran ini sudah dihapus. Pilih peran lain.",
  ],
  [
    "Outlet",
    403,
    "E-180002",
    "outletIds",
    "Kamu tidak mengelola salah satu outlet ini. Pilih lagi.",
  ],
  [
    "Outlet",
    400,
    "E-100005",
    "outletIds.0",
    "Kamu tidak mengelola salah satu outlet ini. Pilih lagi.",
  ],
  [
    "Outlet",
    409,
    "E-180004",
    undefined,
    "Salah satu outlet sudah diarsipkan. Pilih lagi.",
  ],
])(
  "a refusal shows on %s (%i %s %s)",
  async (label, status, code, field, text) => {
    const { user, answerSave } = await openEdit(sari);
    answerSave(() => fail(status, code, { field }));
    await user.type(nameField(), " S.");
    await user.click(box(kemang.name));
    await user.click(save());

    const target = {
      Nama: nameField,
      Peran: roleField,
      Outlet: () => screen.getByRole("group", { name: "Outlet" }),
    }[label]!;
    await waitFor(() => expect(target()).toHaveAccessibleDescription(text));
    expect(nameField()).toHaveValue("Sari Dewi S.");
    expect(box(kemang.name)).toBeChecked();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  },
);

test.each<[number, ErrorCode, string]>([
  [
    403,
    "E-130005",
    "Profil belum tersimpanPeran ini punya izin yang tidak kamu punya. Minta pemilik usaha melakukannya.",
  ],
  [
    403,
    "E-110011",
    "Profil belum tersimpanPeranmu tidak lagi bisa mengubah staf. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Simpan lagi.",
  ],
  [404, "E-160001", "Profil belum tersimpanData ini tidak ditemukan lagi."],
])("a refusal shows above the form (%i %s)", async (status, code, text) => {
  const { user, sent, answerSave } = await openEdit(sari);
  answerSave(() => fail(status, code));
  await user.type(nameField(), " S.");
  await user.click(save());

  expect(await screen.findByRole("alert")).toHaveTextContent(text);
  expect(nameField()).toHaveValue("Sari Dewi S.");

  await user.click(save());
  await screen.findByText("Perubahan disimpan");
  expect(sent).toEqual([{ name: "Sari Dewi S." }, { name: "Sari Dewi S." }]);
});

test("a lost answer keeps the form, and the next try ends it", async () => {
  const { user, sent, answerSave } = await openEdit(sari);
  answerSave(() => HttpResponse.error());
  await user.type(nameField(), " S.");
  await user.click(save());

  await screen.findByText(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );
  await user.click(save());

  await screen.findByRole("dialog", { name: "Sari Dewi S." });
  expect(sent).toHaveLength(2);
});

test("a change that was stored without an answer can be taken back", async () => {
  const { user, people, sent, answerSave } = await openEdit(sari);
  answerSave(() => {
    people[0] = {
      ...sari,
      roleId: managerRole.id,
      outletIds: [kemang.id, sudirman.id],
    };
    return HttpResponse.error();
  });
  await user.click(roleField());
  await user.click(screen.getByRole("option", { name: "Manajer" }));
  await user.click(box(kemang.name));
  await user.click(save());
  await screen.findByRole("alert");

  await user.click(roleField());
  await user.click(screen.getByRole("option", { name: "Kasir" }));
  await user.click(box(kemang.name));
  await user.click(save());

  await screen.findByText("Perubahan disimpan");
  expect(sent[1]).toEqual({
    roleId: cashierRole.id,
    hasAllOutlets: false,
    outletIds: [sudirman.id],
  });
  await screen.findByText("Kasir · Kopi Senja · Sudirman");
});

test("a manager of some outlets gives no more than they have", async () => {
  const { user, sent } = await openEdit(sari, {
    people: [
      { ...budi, outletIds: [kemang.id, sudirman.id] },
      { ...sari, outletIds: [sudirman.id] },
    ],
    user: manager,
  });
  await waitFor(() =>
    expect(
      screen.queryByRole("checkbox", { name: ALL_OUTLETS }),
    ).not.toBeInTheDocument(),
  );

  await user.click(roleField());
  expect(
    screen.getAllByRole("option").map(({ textContent }) => textContent),
  ).toEqual(["Manajer", "Kasir", "Kasir senior"]);
  await user.click(screen.getByRole("option", { name: "Kasir" }));
  await user.click(box(kemang.name));
  await user.click(save());

  await screen.findByText("Perubahan disimpan");
  // The API keeps the outlets of the profile that the manager does not see.
  expect(sent).toEqual([
    { hasAllOutlets: false, outletIds: [kemang.id, sudirman.id] },
  ]);
});

/** The manager works in Kemang no longer, and the save is refused for it. */
function loseKemang() {
  apiServer.use(
    http.get("/api/auth/get-session", () =>
      ok(session({ ...manager, outletIds: [sudirman.id] })),
    ),
    http.get("/api/outlets", () => ok([sudirman], { total: 1 })),
  );
  return fail(403, "E-180002");
}

test("an outlet that the manager lost goes, and the rest can be saved", async () => {
  const { user, sent, answerSave } = await openEdit(sari, {
    people: [
      { ...budi, outletIds: [kemang.id, sudirman.id] },
      { ...sari, outletIds: [sudirman.id] },
    ],
    user: manager,
  });
  await user.click(box(kemang.name));
  answerSave(loseKemang);
  await user.type(nameField(), " S.");
  await user.click(save());

  await waitFor(() =>
    expect(
      screen.getByRole("group", { name: "Outlet" }),
    ).toHaveAccessibleDescription(
      "Kamu tidak mengelola salah satu outlet ini. Pilih lagi.",
    ),
  );
  await waitFor(() =>
    expect(
      screen.queryByRole("checkbox", { name: kemang.name }),
    ).not.toBeInTheDocument(),
  );
  await user.click(save());

  await screen.findByText("Perubahan disimpan");
  expect(sent[1]).toEqual({
    name: "Sari Dewi S.",
    hasAllOutlets: false,
    outletIds: [sudirman.id],
  });
});

test("an outlet that the manager lost goes although the person holds it", async () => {
  const { user, sent, answerSave } = await openEdit(sari, {
    people: [
      { ...budi, outletIds: [kemang.id, sudirman.id] },
      { ...sari, outletIds: [kemang.id] },
    ],
    user: manager,
  });
  answerSave(loseKemang);
  await user.click(box(sudirman.name));
  await user.click(save());
  await waitFor(() =>
    expect(
      screen.queryByRole("checkbox", { name: kemang.name }),
    ).not.toBeInTheDocument(),
  );
  await user.click(save());

  await screen.findByText("Perubahan disimpan");
  expect(sent).toEqual([
    { hasAllOutlets: false, outletIds: [kemang.id, sudirman.id] },
    { hasAllOutlets: false, outletIds: [sudirman.id] },
  ]);
});

test.each<[string, Partial<Staff>, string[]]>([
  ["with the same outlets", {}, []],
  [
    "of somebody who works in all outlets",
    { hasAllOutlets: true, outletIds: [] },
    [sudirman.name],
  ],
])(
  "a manager of some outlets reads why a new role %s is refused",
  async (_, changes, boxes) => {
    const { user, sent, answerSave } = await openEdit(sari, {
      people: [budi, { ...sari, ...changes }],
      user: manager,
    });
    answerSave(() => fail(403, "E-180002"));
    await waitFor(() =>
      expect(
        screen.queryByRole("checkbox", { name: ALL_OUTLETS }),
      ).not.toBeInTheDocument(),
    );
    for (const name of boxes) await user.click(box(name));
    await user.click(roleField());
    await user.click(screen.getByRole("option", { name: "Kasir senior" }));
    await user.click(save());

    await waitFor(() =>
      expect(roleField()).toHaveAccessibleDescription(
        "Hanya orang yang mengelola semua outlet Sari yang bisa mengganti perannya.",
      ),
    );
    expect(
      screen.getByRole("group", { name: "Outlet" }),
    ).not.toHaveAccessibleDescription();

    await user.click(roleField());
    await user.click(screen.getByRole("option", { name: "Kasir" }));
    await user.click(save());

    await screen.findByText("Perubahan disimpan");
    expect(sent[1]).toMatchObject({ roleId: cashierRole.id });
  },
);

test("a role that lost the right to a list asks for it no more", async () => {
  const { user, asked, untilIdle, answerSave } = await openEdit(sari);
  const refuse = () => {
    const permissions = without("roles.view", "outlets.view");
    apiServer.use(
      http.get("/api/auth/get-session", () =>
        ok(session({ role: ownerRole, permissions })),
      ),
    );
    return fail(403, "E-130005");
  };
  answerSave(refuse, refuse);
  await user.type(nameField(), " S.");
  await user.click(save());
  await screen.findByRole("alert");
  await untilIdle();

  asked.length = 0;
  await user.click(save());
  await waitFor(() => expect(asked).toContain("/api/auth/get-session"));
  await untilIdle();
  expect(asked.filter((address) => /roles|outlets/.test(address))).toEqual([]);
  expect(nameField()).toHaveValue("Sari Dewi S.");
});

test("nobody changes a profile while the business may only read", async () => {
  openStaff({ url: `/staff?staffId=${sari.id}`, user: readOnly });

  expect(
    await screen.findByRole("button", { name: "Ubah profil" }),
  ).toHaveAccessibleDescription(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );
});

test("without the names of the roles there is no form to fill", async () => {
  openStaff({
    url: `/staff?staffId=${rina.id}`,
    user: { permissions: ["staff.view", "staff.manage", "outlets.view"] },
  });

  const details = within(
    await screen.findByRole("dialog", { name: "Rina Wijaya" }),
  );
  // The own profile can get a PIN all the same.
  expect(
    await details.findByRole("button", { name: "Atur ulang PIN" }),
  ).toBeVisible();
  expect(
    details.queryByRole("button", { name: "Ubah profil" }),
  ).not.toBeInTheDocument();
});

test("a deleted role leaves the field empty", async () => {
  const { user, answerSave } = await openEdit(sari);
  answerSave(() => {
    apiServer.use(
      http.get("/api/roles", () =>
        ok([ownerRole, managerRole, cashierRole], { total: 3 }),
      ),
    );
    return fail(404, "E-130003");
  });
  await user.click(roleField());
  await user.click(screen.getByRole("option", { name: "Kasir senior" }));
  await user.click(save());

  await waitFor(() => expect(roleField()).toHaveTextContent("Pilih peran"));
  await waitFor(() => expect(roleField()).toHaveFocus());
});
