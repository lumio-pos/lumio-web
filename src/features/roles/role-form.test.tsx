import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type {
  Permission,
  Role,
  RoleUpdate,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { answerRoles, asOwner } from "../../testing/open-roles.ts";
import { openPage } from "../../testing/open-page.tsx";
import { without } from "../../testing/permissions.ts";
import {
  cashierRole,
  holders,
  managerRole,
  ownerRole,
  role,
  seniorCashierRole,
} from "../../testing/roles.ts";
import { session } from "../../testing/session.ts";

/** Opens the form of a role. The API keeps what is saved. */
async function openForm(stored: Role, user: Partial<Session> = asOwner) {
  let current = stored;
  const sent: RoleUpdate[] = [];
  answerRoles([ownerRole, managerRole, stored], holders);
  apiServer.use(
    http.get(`/api/roles/${stored.id}`, () => ok(current)),
    http.patch(`/api/roles/${stored.id}`, async ({ request }) => {
      const changes = (await request.json()) as RoleUpdate;
      sent.push(changes);
      current = {
        ...current,
        ...(changes as Partial<Role>),
        version: current.version + 1,
      };
      return ok(current);
    }),
  );
  const app = openPage(`/roles/${stored.id}`, user);
  await screen.findByLabelText("Nama peran");
  await app.untilIdle();
  /** Somebody else saves the role, and this page reads it again. */
  const saveElsewhere = async (changes: Partial<Role>) => {
    current = { ...current, ...changes, version: current.version + 1 };
    await invalidateReads(app.queryClient, "/api/roles");
  };
  return { ...app, sent, saveElsewhere };
}

// Not by role, which takes long among so many fields.
const nameField = () => screen.getByLabelText("Nama peran");
const box = (name: string) => screen.getByLabelText(name);
const save = () => screen.getByRole("button", { name: "Simpan perubahan" });
const card = (name: string) => screen.getByRole("region", { name });
const total = () =>
  within(card("Izin")).getByText(/dari 37$/, { selector: "section *" })
    .textContent;
const ticked = () =>
  screen
    .getAllByRole<HTMLInputElement>("checkbox")
    .filter(({ checked }) => checked)
    .map(({ labels }) => labels?.[0].textContent);

test("starts with what the role may do, who holds it and when it changed", async () => {
  await openForm(seniorCashierRole);

  expect(nameField()).toHaveValue("Kasir senior");
  expect(ticked()).toEqual([
    "Melayani penjualan",
    "Memberi diskon manual",
    "Mengembalikan uang",
    "Membuka shift",
    "Menutup shift",
    "Mencatat uang masuk dan keluar",
    "Melihat transaksi",
    "Melihat shift",
  ]);
  expect(total()).toBe("8 dari 37");
  // Only the owner ever manages roles.
  expect(screen.getAllByRole("checkbox")).toHaveLength(37);
  expect(
    screen.queryByRole("checkbox", { name: "Mengelola peran" }),
  ).toBeNull();
  expect(box("Mengunduh laporan")).toHaveAccessibleDescription(
    "Perlu Melihat laporan penjualan.",
  );
  expect(
    screen.getByText(
      /^Dipakai 1 staf: Yoga Saputra\. Terakhir diubah \d+ Des 2026, \d\d\.\d\d\.$/,
    ),
  ).toBeInTheDocument();
});

test("starts from what is stored now when the list is older", async () => {
  answerRoles([ownerRole, cashierRole]);
  apiServer.use(
    http.get(`/api/roles/${cashierRole.id}`, () =>
      ok({ ...cashierRole, name: "Kasir pagi", version: 2 }),
    ),
  );
  const { user } = openPage("/roles", asOwner);
  await user.click(await screen.findByRole("link", { name: /^Kasir/ }));

  await waitFor(() => expect(nameField()).toHaveValue("Kasir pagi"));
});

test("a tick also ticks what it needs in another card, and the page says so", async () => {
  const { user } = await openForm(cashierRole);

  await user.click(box("Melihat perangkat"));
  await user.click(box("Mengatur printer"));
  expect(box("Melihat pengaturan jualan")).toBeChecked();
  expect(
    await screen.findByText("Melihat pengaturan jualan ikut dicentang"),
  ).toBeInTheDocument();
  expect(total()).toBe("7 dari 37");

  await user.click(box("Melihat pengaturan jualan"));
  expect(box("Mengatur printer")).not.toBeChecked();
  expect(
    await screen.findByText("Mengatur printer ikut dikosongkan"),
  ).toBeInTheDocument();

  await user.click(box("Mengelola staf"));
  expect(box("Melihat staf")).toBeChecked();
  expect(box("Melihat peran")).toBeChecked();
  expect(
    await screen.findByText("2 izin lain ikut dicentang"),
  ).toBeInTheDocument();
});

test("one button ticks a whole card and then clears it", async () => {
  const { user } = await openForm(role());
  const staffCard = within(card("Staf dan perangkat"));
  const button = staffCard.getByRole("button");
  expect(button).toHaveAccessibleName("Pilih semua");
  // Six buttons have the same name.
  expect(button).toHaveAccessibleDescription("Staf dan perangkat");

  await user.click(button);
  expect(staffCard.getAllByRole("checkbox", { checked: true })).toHaveLength(6);
  expect(box("Melihat pengaturan jualan")).toBeChecked();
  expect(
    await screen.findByText("Melihat pengaturan jualan ikut dicentang"),
  ).toBeInTheDocument();
  expect(button).toHaveAccessibleName("Kosongkan");
  expect(button).toHaveFocus();

  await user.click(button);
  expect(ticked()).toEqual(["Melayani penjualan", "Melihat pengaturan jualan"]);
  expect(button).toHaveAccessibleName("Pilih semua");
});

test("a role that refunds on a till only lacks nothing", async () => {
  await openForm(role({ permissions: ["sales.sell", "sales.refund"] }));

  expect(box("Melihat transaksi")).not.toBeChecked();
  expect(screen.queryByText(/Belum dicentang/)).toBeNull();
});

test("a role that lacks what it needs is marked and not repaired", async () => {
  const broken = role({
    permissions: ["catalogue.manage", "recipes.manage"],
  });
  const { user, sent } = await openForm(broken);

  const view = box("Melihat produk");
  expect(view).not.toBeChecked();
  expect(view).toHaveAccessibleDescription(
    /Belum dicentang, padahal diperlukan Mengubah produk dan Mengubah resep\.$/,
  );
  await user.click(save());
  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([]);

  await user.click(view);
  expect(screen.queryByText(/Belum dicentang/)).toBeNull();
});

test("sends only what changed, with the permissions that the app does not know", async () => {
  const unknown = "loyalty.view" as Permission;
  const stored = role({ permissions: ["sales.sell", unknown] });
  const { user, sent } = await openForm(stored);

  await user.click(box("Membuka shift"));
  await user.click(save());
  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([
    { permissions: ["sales.sell", unknown, "shifts.open"] },
  ]);
  expect(save()).toHaveFocus();

  await user.clear(nameField());
  await user.type(nameField(), " Kasir pagi {Enter}");
  expect(
    await screen.findByRole("heading", { level: 1, name: "Kasir pagi" }),
  ).toBeInTheDocument();
  expect(sent.slice(1)).toEqual([{ name: "Kasir pagi" }]);
  expect(nameField()).toHaveValue("Kasir pagi");
});

test("a second press while it saves sends nothing more", async () => {
  const { user, sent } = await openForm(cashierRole);
  const { released, release } = hold();
  apiServer.use(
    http.patch(`/api/roles/${cashierRole.id}`, async ({ request }) => {
      sent.push((await request.json()) as RoleUpdate);
      await released;
      return ok({ ...cashierRole, name: "Kasir pagi", version: 2 });
    }),
  );
  const button = save();
  await user.type(nameField(), " pagi{Enter}{Enter}");

  await waitFor(() => expect(button).toHaveAccessibleName(/^Memuat/));
  expect(nameField()).toHaveAttribute("readonly");
  expect(nameField()).toHaveFocus();
  await user.click(button);
  await user.click(box("Melihat stok"));
  release();

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([{ name: "Kasir pagi" }]);
  expect(box("Melihat stok")).not.toBeChecked();
});

test("nothing leads away while it saves, and nothing is asked", async () => {
  const { user, router } = await openForm(cashierRole);
  const answer = hold();
  apiServer.use(
    http.patch(`/api/roles/${cashierRole.id}`, async () => {
      await answer.released;
      return ok({ ...cashierRole, name: "Kasir pagi", version: 2 });
    }),
  );
  await user.type(nameField(), " pagi{Enter}");
  await user.click(screen.getAllByRole("link", { name: "Peran" })[1]);
  answer.release();

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(router.state.location.pathname).toBe(`/roles/${cashierRole.id}`);
});

test("nobody gives a permission that they lack themselves", async () => {
  const { user, sent } = await openForm(role({ permissions: [] }), {
    ...asOwner,
    permissions: without("billing.view"),
  });

  // The second one would bring the first.
  await user.click(box("Melihat langganan"));
  await user.click(box("Mengganti periode langganan"));
  expect(ticked()).toEqual([]);
  await user.click(within(card("Outlet dan usaha")).getByRole("button"));
  expect(ticked()).toEqual([
    "Melihat outlet",
    "Mengelola outlet",
    "Melihat riwayat aktivitas",
    "Mengizinkan akses tim Lumio",
  ]);

  await user.click(save());
  await waitFor(() =>
    expect(sent).toEqual([
      {
        permissions: [
          "outlets.view",
          "outlets.manage",
          "audit.view",
          "support-access.manage",
        ],
      },
    ]),
  );
});

test("a permission that the person lacks can be taken away and put back", async () => {
  const { user } = await openForm(role({ permissions: ["billing.view"] }), {
    ...asOwner,
    permissions: without("billing.view"),
  });

  await user.click(box("Melihat langganan"));
  expect(ticked()).toEqual([]);
  await user.click(box("Melihat langganan"));
  expect(ticked()).toEqual(["Melihat langganan"]);
});

test.each([
  { pasted: " ", error: "Tulis nama peran." },
  {
    pasted: "a".repeat(61),
    error: "Nama peran terlalu panjang. Pakai maksimal 60 karakter.",
  },
])("a name such as '$pasted' is not sent", async ({ pasted, error }) => {
  const { user, sent } = await openForm(cashierRole);
  await user.clear(nameField());
  await user.paste(pasted);
  await user.click(save());

  await waitFor(() => expect(nameField()).toHaveAccessibleDescription(error));
  expect(nameField()).toHaveFocus();
  expect(sent).toEqual([]);

  await user.clear(nameField());
  await user.type(nameField(), "Kasir pagi");
  expect(screen.queryByText(error)).toBeNull();
});

test.each([
  {
    refusal: "name of another role",
    answer: () => fail(409, "E-130002", { field: "name" }),
    error: "Nama ini sudah dipakai peran Manajer. Coba nama lain.",
  },
  {
    refusal: "name that cannot be stored",
    answer: () => fail(400, "E-100005", { field: "name" }),
    error: "Tulisan ini tidak bisa dipakai. Tulis ulang.",
  },
])("the $refusal is refused on its field", async ({ answer, error }) => {
  answerRoles([ownerRole, managerRole, cashierRole]);
  const { user } = openPage("/roles", asOwner);
  apiServer.use(http.patch(`/api/roles/${cashierRole.id}`, answer));
  await user.click(await screen.findByRole("link", { name: /^Kasir/ }));
  await user.clear(nameField());
  await user.type(nameField(), "MANAJER");
  await user.click(box("Melihat stok"));
  await user.click(save());

  await waitFor(() => expect(nameField()).toHaveAccessibleDescription(error));
  expect(nameField()).toHaveFocus();
  expect(nameField()).toHaveValue("MANAJER");
  expect(box("Melihat stok")).toBeChecked();
});

test("a taken name counts also when the list is not there to name the role", async () => {
  const { user } = await openForm(cashierRole);
  apiServer.use(
    http.patch(`/api/roles/${cashierRole.id}`, () =>
      fail(409, "E-130002", { field: "name" }),
    ),
  );
  await user.type(nameField(), "{Backspace}{Enter}");

  await waitFor(() =>
    expect(nameField()).toHaveAccessibleDescription(
      "Nama ini sudah dipakai peran lain. Coba nama lain.",
    ),
  );
});

test("a save that fails keeps the changes, and the next one sends them", async () => {
  const { user, sent } = await openForm(cashierRole);
  apiServer.use(
    http.patch(`/api/roles/${cashierRole.id}`, () => HttpResponse.error(), {
      once: true,
    }),
  );
  await user.click(box("Melihat stok"));
  await user.click(save());

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio.",
  );
  expect(box("Melihat stok")).toBeChecked();

  await user.click(save());
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0].permissions).toContain("stock.view");
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
});

test("a permission that was stored without an answer can be taken back", async () => {
  const { user, router, sent, saveElsewhere } = await openForm(cashierRole);
  apiServer.use(
    http.patch(`/api/roles/${cashierRole.id}`, () => HttpResponse.error(), {
      once: true,
    }),
  );
  await user.click(box("Melihat stok"));
  await user.click(save());
  await screen.findByRole("alert");
  // The API has it all the same, and the page reads that.
  await saveElsewhere({
    permissions: [...cashierRole.permissions, "stock.view"],
  });

  await user.click(box("Melihat stok"));
  await user.click(save());

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([{ permissions: cashierRole.permissions }]);
  expect(box("Melihat stok")).not.toBeChecked();
  // Nothing is left to lose.
  await user.click(screen.getAllByRole("link", { name: "Peran" })[1]);
  await waitFor(() => expect(router.state.location.pathname).toBe("/roles"));
});

test("the form stays when the person may not change roles any more", async () => {
  const { user } = await openForm(cashierRole);
  apiServer.use(
    http.patch(`/api/roles/${cashierRole.id}`, () => fail(403, "E-110011")),
    http.get("/api/auth/get-session", () =>
      ok(session({ ...asOwner, permissions: without("roles.manage") })),
    ),
  );
  await user.click(box("Melihat stok"));
  await user.click(save());

  expect(await screen.findByRole("alert")).toHaveTextContent(
    /^Peran belum tersimpan.*Peranmu tidak lagi bisa melakukan ini\./,
  );
  expect(box("Melihat stok")).toBeChecked();
});

test("a role that somebody has deleted meanwhile cannot be saved", async () => {
  const { user } = await openForm(cashierRole);
  apiServer.use(
    http.patch(`/api/roles/${cashierRole.id}`, () => fail(404, "E-130003")),
    http.get(`/api/roles/${cashierRole.id}`, () => fail(404, "E-130003")),
  );
  await user.click(box("Melihat stok"));
  await user.click(save());

  expect(
    await screen.findByRole("heading", { name: "Peran tidak ditemukan" }),
  ).toBeInTheDocument();
});

test("shows what somebody else has saved", async () => {
  const { saveElsewhere } = await openForm(cashierRole);

  await saveElsewhere({ name: "Kasir pagi", permissions: ["sales.sell"] });

  await waitFor(() => expect(nameField()).toHaveValue("Kasir pagi"));
  expect(ticked()).toEqual(["Melayani penjualan"]);
});

test("a change stays when somebody else saves, and does not undo theirs", async () => {
  const { user, sent, saveElsewhere } = await openForm(cashierRole);
  await user.click(box("Melihat stok"));

  await saveElsewhere({ name: "Kasir pagi" });
  expect(
    await screen.findByRole("heading", { level: 1, name: "Kasir pagi" }),
  ).toBeInTheDocument();
  expect(box("Melihat stok")).toBeChecked();

  await user.click(save());
  await waitFor(() =>
    expect(sent).toEqual([
      { permissions: [...cashierRole.permissions, "stock.view"] },
    ]),
  );
  expect(nameField()).toHaveValue("Kasir pagi");
});

test("a link asks before a change is lost, and not after it was taken back", async () => {
  const { user, router } = await openForm(cashierRole);
  const back = screen.getAllByRole("link", { name: "Peran" })[1];
  await user.click(box("Melihat stok"));
  await user.click(back);

  const question = await screen.findByRole("alertdialog", {
    name: "Buang perubahan?",
  });
  await user.click(
    within(question).getByRole("button", { name: "Lanjut mengisi" }),
  );
  await waitFor(() => expect(question).not.toBeInTheDocument());
  expect(box("Melihat stok")).toBeChecked();

  await user.click(box("Melihat stok"));
  await user.click(back);
  await waitFor(() => expect(router.state.location.pathname).toBe("/roles"));
});

test("the search also finds what the role does not hold", async () => {
  const { user } = await openForm(cashierRole);
  await user.click(box("Melihat stok"));
  await user.type(
    screen.getByRole("searchbox", { name: "Cari izin" }),
    "printer",
  );

  await waitFor(() => expect(screen.getAllByRole("checkbox")).toHaveLength(1));
  expect(box("Mengatur printer")).not.toBeChecked();
  // It would also tick what the search hides.
  expect(within(card("Staf dan perangkat")).queryByRole("button")).toBeNull();
  expect(total()).toBe("5 dari 37");
});
