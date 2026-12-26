import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type {
  Role,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { answerRoles, asOwner } from "../../testing/open-roles.ts";
import { openPage } from "../../testing/open-page.tsx";
import { kemang, sudirman } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import {
  andi,
  cashierRole,
  dewi,
  holders,
  managerRole,
  rina,
  roles,
  sari,
  seniorCashierRole,
  yoga,
} from "../../testing/roles.ts";

const unused = [rina];

/** Answers the delete of a role, and what it leaves. */
function acceptDelete({ id }: Role) {
  const deleted: string[] = [];
  apiServer.use(
    http.delete("/api/roles/:roleId", ({ params }) => {
      deleted.push(String(params.roleId));
      answerRoles(
        roles.filter((each) => each.id !== id),
        unused,
      );
      return ok(null);
    }),
  );
  return deleted;
}

type App = ReturnType<typeof openPage>;

/** Opens the question from the menu of the row. */
async function ask({ user, untilIdle }: App, { name }: Role) {
  await user.click(screen.getByRole("button", { name: `Aksi untuk ${name}` }));
  await user.click(screen.getByRole("menuitem", { name: "Hapus peran" }));
  await untilIdle();
}

async function askInList(role: Role, user: Partial<Session> = asOwner) {
  const app = openPage("/roles", user);
  await screen.findByText("Kasir senior");
  await app.untilIdle();
  await ask(app, role);
  return app;
}

const confirm = () => screen.getByRole("button", { name: "Hapus peran" });

test("a role that nobody holds goes after the question", async () => {
  answerRoles(roles, unused);
  const deleted = acceptDelete(seniorCashierRole);
  const { user } = await askInList(seniorCashierRole);

  const question = await screen.findByRole("alertdialog", {
    name: "Hapus Kasir senior?",
  });
  expect(question).toHaveAccessibleDescription(
    "Belum ada staf dengan peran ini. Peran yang dihapus tidak bisa dikembalikan.",
  );
  expect(within(question).getByRole("button", { name: "Batal" })).toHaveFocus();
  await user.click(confirm());

  expect(await screen.findByText("Peran dihapus")).toBeInTheDocument();
  await waitFor(() => expect(question).not.toBeInTheDocument());
  await waitFor(() =>
    expect(screen.queryByText("Kasir senior")).not.toBeInTheDocument(),
  );
  expect(deleted).toEqual([seniorCashierRole.id]);
  expect(screen.getByRole("heading", { name: "Peran" })).toHaveFocus();
});

test("a role that somebody holds stays, and the page names them", async () => {
  const deactivated = {
    ...yoga,
    roleId: cashierRole.id,
    isActive: false,
    hasAllOutlets: true,
  };
  answerRoles(roles, [
    ...holders.filter((each) => each.id !== yoga.id),
    deactivated,
  ]);
  const deleted = acceptDelete(cashierRole);
  apiServer.use(
    http.get("/api/outlets", () => ok([kemang, sudirman], { total: 2 })),
  );
  const { user } = await askInList(cashierRole);

  const dialog = await screen.findByRole("dialog", {
    name: "Kasir masih dipakai 4 staf",
  });
  expect(dialog).toHaveAccessibleDescription(
    "Ganti dulu peran staf di bawah ini lewat profilnya. Setelah itu peran ini bisa dihapus.",
  );
  await within(dialog).findAllByText(kemang.name);
  expect(
    within(dialog)
      .getAllByRole("listitem")
      .map((item) =>
        [...item.querySelectorAll("p")].map(({ textContent }) => textContent),
      ),
  ).toEqual([
    ["Andi Pratama", kemang.name],
    ["Dewi Lestari", sudirman.name],
    ["Sari Dewi", kemang.name],
    ["Yoga Saputra", "Semua outlet · Nonaktif"],
  ]);
  const profiles = within(dialog).getAllByRole("link", { name: "Buka profil" });
  expect(profiles.map((link) => link.getAttribute("href"))).toEqual(
    [andi, dewi, sari, yoga].map(({ id }) => `/staff?staffId=${id}`),
  );
  expect(profiles[0]).toHaveAccessibleDescription("Andi Pratama");
  expect(screen.queryByRole("button", { name: "Hapus peran" })).toBeNull();

  await user.click(within(dialog).getByRole("button", { name: "Tutup" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(deleted).toEqual([]);
});

test("asks for the staff again each time, because roles change hands", async () => {
  answerRoles();
  const app = await askInList(seniorCashierRole);
  const refusal = await screen.findByRole("dialog", {
    name: "Kasir senior masih dipakai 1 staf",
  });
  answerRoles(roles, unused);
  await app.user.click(within(refusal).getByRole("button", { name: "Tutup" }));
  await waitFor(() => expect(refusal).not.toBeInTheDocument());

  await ask(app, seniorCashierRole);
  expect(
    await screen.findByRole("alertdialog", { name: "Hapus Kasir senior?" }),
  ).toBeInTheDocument();
});

test("names those who got the role a moment ago", async () => {
  answerRoles(roles, unused);
  const { user } = await askInList(seniorCashierRole);
  answerRoles();
  apiServer.use(
    http.delete("/api/roles/:roleId", () => fail(409, "E-130004")),
    http.get("/api/outlets", () => ok([kemang, sudirman], { total: 2 })),
  );
  await user.click(confirm());

  const dialog = await screen.findByRole("dialog", {
    name: "Kasir senior masih dipakai 1 staf",
  });
  expect(within(dialog).getByText("Yoga Saputra")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("without the right to see staff the API decides", async () => {
  answerRoles();
  apiServer.use(http.delete("/api/roles/:roleId", () => fail(409, "E-130004")));
  const { user } = await askInList(seniorCashierRole, {
    ...asOwner,
    permissions: without("staff.view"),
  });

  // Whether somebody holds it, nobody can tell.
  expect(await screen.findByRole("alertdialog")).toHaveAccessibleDescription(
    "Peran yang dihapus tidak bisa dikembalikan.",
  );
  await user.click(confirm());

  expect(
    await screen.findByRole("dialog", { name: "Peran ini masih dipakai" }),
  ).toHaveAccessibleDescription(
    "Ada staf dengan peran ini yang tidak bisa kamu lihat. Ganti dulu peran mereka.",
  );
});

test("a person of some outlets cannot tell that nobody holds a role", async () => {
  answerRoles(roles, [{ ...rina, hasAllOutlets: false }, yoga]);
  const app = await askInList(cashierRole, {
    ...asOwner,
    hasAllOutlets: false,
  });

  expect(await screen.findByRole("alertdialog")).toHaveAccessibleDescription(
    "Peran yang dihapus tidak bisa dikembalikan.",
  );
  await app.user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());

  await ask(app, seniorCashierRole);
  expect(
    await screen.findByRole("dialog", {
      name: "Kasir senior masih dipakai 1 staf di outletmu",
    }),
  ).toBeInTheDocument();
});

test("a delete that fails says so and can be tried again", async () => {
  answerRoles(roles, unused);
  const deleted = acceptDelete(seniorCashierRole);
  apiServer.use(
    http.delete("/api/roles/:roleId", () => HttpResponse.error(), {
      once: true,
    }),
  );
  const { user } = await askInList(seniorCashierRole);
  await user.click(confirm());
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio.",
  );
  await user.click(confirm());

  expect(await screen.findByText("Peran dihapus")).toBeInTheDocument();
  expect(deleted).toHaveLength(1);
});

test("the page of a deleted role gives way to the list, whatever was changed there", async () => {
  answerRoles(roles, unused);
  acceptDelete(seniorCashierRole);
  const { user, router, asked, untilIdle } = openPage(
    `/roles/${seniorCashierRole.id}`,
    asOwner,
  );
  await user.type(await screen.findByLabelText("Nama peran"), " pagi");
  await user.click(confirm());
  const question = await screen.findByRole("alertdialog", {
    name: "Hapus Kasir senior?",
  });
  await user.click(
    within(question).getByRole("button", { name: "Hapus peran" }),
  );

  expect(await screen.findByText("Peran dihapus")).toBeInTheDocument();
  await waitFor(() => expect(router.state.location.pathname).toBe("/roles"));
  // Back must not lead to a role that is gone.
  expect(router.history.length).toBe(1);
  // Read once and deleted once. Another read would say that there is no such
  // role while its page is still open.
  await untilIdle();
  expect(
    asked.filter((url) => url === `/api/roles/${seniorCashierRole.id}`),
  ).toHaveLength(2);
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("a late answer does not move a person who has left", async () => {
  answerRoles(roles, unused);
  const answer = hold();
  apiServer.use(
    http.delete("/api/roles/:roleId", async () => {
      await answer.released;
      return ok(null);
    }),
  );
  const { user, router, asked, untilIdle } = openPage("/roles", asOwner);
  await user.click(await screen.findByRole("link", { name: /^Kasir senior/ }));
  await user.click(await screen.findByRole("button", { name: "Hapus peran" }));
  const question = await screen.findByRole("alertdialog", {
    name: "Hapus Kasir senior?",
  });
  await user.click(
    within(question).getByRole("button", { name: "Hapus peran" }),
  );

  act(() => router.history.back());
  await user.click(await screen.findByRole("link", { name: /^Manajer/ }));
  await user.type(await screen.findByLabelText("Nama peran"), " toko");
  await untilIdle();
  asked.length = 0;
  answer.release();

  expect(await screen.findByText("Peran dihapus")).toBeInTheDocument();
  // The page reads again what the answer has changed.
  await waitFor(() => expect(asked).toContain(`/api/roles/${managerRole.id}`));
  await untilIdle();
  expect(router.state.location.pathname).toBe(`/roles/${managerRole.id}`);
  expect(screen.getByLabelText("Nama peran")).toHaveValue("Manajer toko");
});

test("a role that somebody else has deleted meanwhile is gone all the same", async () => {
  answerRoles(roles, unused);
  const { user } = await askInList(seniorCashierRole);
  answerRoles(
    roles.filter((each) => each !== seniorCashierRole),
    unused,
  );
  apiServer.use(http.delete("/api/roles/:roleId", () => fail(404, "E-130003")));
  await user.click(confirm());

  expect(await screen.findByText("Peran dihapus")).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByText("Kasir senior")).toBeNull());
});
