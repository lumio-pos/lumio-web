import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type { RoleCreate } from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { answerRoles, asOwner } from "../../testing/open-roles.ts";
import { openPage } from "../../testing/open-page.tsx";
import {
  cashierRole,
  managerRole,
  ownerRole,
  role,
  roles,
} from "../../testing/roles.ts";

/** What each try to create a role has sent. */
function acceptRoles(sent: RoleCreate[] = []) {
  apiServer.use(
    http.post("/api/roles", async ({ request }) => {
      const { id, name, sourceRoleId } = (await request.json()) as RoleCreate;
      sent.push({ id, name, sourceRoleId });
      const source = roles.find((each) => each.id === sourceRoleId);
      const created = role({ id, name, permissions: source?.permissions });
      answerRoles([...roles, created]);
      return ok(created);
    }),
  );
  return sent;
}

/** Opens the dialog from the button of the list. */
async function openDialog() {
  answerRoles();
  const app = openPage("/roles", asOwner);
  await screen.findByText("Kasir senior");
  await app.user.click(screen.getByRole("button", { name: "Buat peran" }));
  const dialog = await screen.findByRole("dialog", { name: "Buat peran" });
  return { ...app, dialog, within: within(dialog) };
}

const nameField = () => screen.getByLabelText("Nama peran");
const source = () => screen.getByRole("button", { name: /Salin izin dari/ });
const confirm = () => screen.getByRole("button", { name: "Buat peran" });

async function pick(user: ReturnType<typeof openPage>["user"], name: string) {
  await user.click(source());
  await user.click(await screen.findByRole("option", { name }));
}

test("a new role is a copy, and its form opens", async () => {
  const sent = acceptRoles();
  const { user, router } = await openDialog();
  expect(nameField()).toHaveFocus();
  // Nobody hands out all of a manager by accident.
  expect(source()).toHaveTextContent("Pilih peran");

  await user.type(nameField(), " Kepala toko ");
  await pick(user, "Pemilik");
  expect(source()).toHaveAccessibleDescription(
    "34 izin ikut tersalin. Stafnya tidak ikut.",
  );
  await pick(user, "Manajer");
  expect(source()).toHaveAccessibleDescription(
    "31 izin ikut tersalin. Stafnya tidak ikut.",
  );
  await user.click(confirm());

  const title = await screen.findByRole("heading", {
    level: 1,
    name: "Kepala toko",
  });
  const [{ id, ...copied }] = sent;
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
  expect(copied).toEqual({
    name: "Kepala toko",
    sourceRoleId: managerRole.id,
  });
  expect(router.state.location.pathname).toBe(`/roles/${id}`);
  await waitFor(() => expect(title).toHaveFocus());
  expect(nameField()).toHaveValue("Kepala toko");
  expect(screen.getByText("31 dari 34")).toBeInTheDocument();
});

test("the menu of a row has already chosen what is copied", async () => {
  answerRoles();
  const { user } = openPage("/roles", asOwner);
  await user.click(
    await screen.findByRole("button", { name: "Aksi untuk Kasir" }),
  );
  await user.click(screen.getByRole("menuitem", { name: "Salin peran" }));

  await screen.findByRole("dialog", { name: "Buat peran" });
  expect(source()).toHaveTextContent("Kasir");
  expect(source()).toHaveAccessibleDescription(
    "4 izin ikut tersalin. Stafnya tidak ikut.",
  );
});

test("the page of the owner copies that role, also without the list", async () => {
  const sent = acceptRoles();
  answerRoles();
  apiServer.use(http.get("/api/roles", () => fail(400, "E-100008")));
  const { user } = openPage(`/roles/${ownerRole.id}`, asOwner);
  await user.click(await screen.findByRole("button", { name: "Salin peran" }));
  await screen.findByRole("dialog", { name: "Buat peran" });
  expect(source()).toHaveTextContent("Pemilik");
  await user.type(nameField(), "Wakil{Enter}{Enter}");

  expect(
    await screen.findByRole("heading", { level: 1, name: "Wakil" }),
  ).toBeInTheDocument();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ sourceRoleId: ownerRole.id });
});

test("asks for a name and a role to copy", async () => {
  const sent = acceptRoles();
  const { user } = await openDialog();

  await user.click(confirm());
  await waitFor(() =>
    expect(nameField()).toHaveAccessibleDescription("Tulis nama peran."),
  );
  expect(nameField()).toHaveFocus();
  expect(source()).toHaveAccessibleDescription("Pilih peran yang mau disalin.");

  await user.type(nameField(), "Kepala toko");
  await user.click(confirm());
  await waitFor(() => expect(source()).toHaveFocus());
  expect(sent).toEqual([]);
});

test("says which role has the name, and keeps what was typed", async () => {
  const { user } = await openDialog();
  apiServer.use(
    http.post("/api/roles", () => fail(409, "E-130002", { field: "name" })),
  );
  await user.type(nameField(), "KASIR senior");
  await pick(user, "Manajer");
  await user.click(confirm());

  await waitFor(() =>
    expect(nameField()).toHaveAccessibleDescription(
      "Nama ini sudah dipakai peran Kasir senior. Coba nama lain.",
    ),
  );
  expect(nameField()).toHaveFocus();
  expect(nameField()).toHaveValue("KASIR senior");
  expect(source()).toHaveTextContent("Manajer");
});

test("a role to copy that is gone has to be picked again", async () => {
  const { user } = await openDialog();
  await user.type(nameField(), "Kepala toko");
  await pick(user, "Kasir");
  answerRoles(roles.filter((each) => each !== cashierRole));
  apiServer.use(http.post("/api/roles", () => fail(404, "E-130003")));
  await user.click(confirm());

  await waitFor(() =>
    expect(source()).toHaveAccessibleDescription(
      "Peran ini sudah dihapus. Pilih peran lain.",
    ),
  );
  await waitFor(() => expect(source()).toHaveTextContent("Pilih peran"));
  await user.click(source());
  expect(screen.queryByRole("option", { name: "Kasir" })).toBeNull();
});

test("a role whose permissions the person lacks cannot be copied", async () => {
  const { user, within } = await openDialog();
  apiServer.use(http.post("/api/roles", () => fail(403, "E-130005")));
  await user.type(nameField(), "Kepala toko");
  await pick(user, "Manajer");
  await user.click(confirm());

  expect(await within.findByRole("alert")).toHaveTextContent(
    /^Peran belum tersimpanPeran yang disalin punya izin yang tidak kamu punya\./,
  );
});

test("the second try after a lost answer is the same role", async () => {
  const sent = acceptRoles();
  const { user, within } = await openDialog();
  apiServer.use(
    http.post(
      "/api/roles",
      async ({ request }) => {
        sent.push((await request.json()) as RoleCreate);
        return HttpResponse.error();
      },
      { once: true },
    ),
  );
  await user.type(nameField(), "Kepala toko");
  await pick(user, "Manajer");
  await user.click(confirm());

  expect(await within.findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio.",
  );
  await user.click(confirm());
  await screen.findByRole("heading", { level: 1, name: "Kepala toko" });
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
});

test("a late answer does not move a person who has left", async () => {
  answerRoles();
  const answer = hold();
  apiServer.use(
    http.post("/api/roles", async ({ request }) => {
      const { id, name } = (await request.json()) as RoleCreate;
      await answer.released;
      return ok(role({ id, name }));
    }),
  );
  const { user, router, asked, untilIdle } = openPage(
    `/roles/${cashierRole.id}`,
    asOwner,
  );
  await screen.findByRole("heading", { level: 1, name: "Kasir" });
  await user.click(
    within(screen.getByRole("main")).getByRole("link", { name: "Peran" }),
  );
  await user.click(await screen.findByRole("button", { name: "Buat peran" }));
  await screen.findByRole("dialog", { name: "Buat peran" });
  await user.type(nameField(), "Kepala toko");
  await pick(user, "Manajer");
  await user.click(confirm());

  act(() => router.history.back());
  await screen.findByRole("heading", { level: 1, name: "Kasir" });
  await user.type(nameField(), " pagi");
  await untilIdle();
  asked.length = 0;
  answer.release();

  // The page reads again what the answer has changed.
  await waitFor(() => expect(asked).toContain(`/api/roles/${cashierRole.id}`));
  await untilIdle();
  expect(router.state.location.pathname).toBe(`/roles/${cashierRole.id}`);
  expect(nameField()).toHaveValue("Kasir pagi");
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("closing it asks nothing, and the next one starts empty", async () => {
  const { user, dialog } = await openDialog();
  await user.type(nameField(), "Kepala toko");
  await user.keyboard("{Escape}");
  await waitFor(() => expect(dialog).not.toBeInTheDocument());

  const opener = confirm();
  await waitFor(() => expect(opener).toHaveFocus());
  await user.click(opener);
  await screen.findByRole("dialog", { name: "Buat peran" });
  expect(nameField()).toHaveValue("");
});
