import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import type { Staff } from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "../../testing/api-server.ts";
import { openStaff, readOnly } from "../../testing/open-staff.tsx";
import { rina, sari } from "../../testing/people.ts";
import { without } from "../../testing/permissions.ts";

const BANNER = "Lengkapi profil kasirmu";
/** As sign-up leaves the profile: with the name of the business. */
const fresh = { ...rina, name: "Kopi Senja", isPinSet: false };

const nameField = () => screen.findByRole("textbox", { name: "Nama" });
const expectTitleFocus = () =>
  waitFor(() =>
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus(),
  );

function openWithOwn(profile: Staff) {
  const people = [profile];
  const opened = openStaff({ people });
  apiServer.use(
    http.patch("/api/staff/:staffId", async ({ request }) => {
      people[0] = {
        ...people[0],
        ...((await request.json()) as Partial<Staff>),
      };
      return ok(people[0]);
    }),
  );
  return opened;
}

test("a new owner gives the profile a name and a PIN", async () => {
  const { user } = openWithOwn(fresh);
  await screen.findByText(BANNER);
  expect(
    screen.getByText(
      "Ganti nama profilmu, lalu atur PIN untuk masuk di tablet.",
    ),
  ).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Lengkapi" }));
  await user.clear(await nameField());
  await user.type(await nameField(), "Rina Wijaya");
  await user.click(screen.getByRole("button", { name: "Simpan" }));

  await screen.findByRole("dialog", { name: "PIN untuk Rina Wijaya" });
  await user.click(screen.getByRole("button", { name: "Nanti saja" }));
  await expectTitleFocus();
  expect(screen.queryByText(BANNER)).not.toBeInTheDocument();
  // The sidebar greets the person by the new name.
  expect(
    within(screen.getByRole("banner")).getByText("Rina Wijaya"),
  ).toBeVisible();
});

test("a profile with a PIN only gets its name", async () => {
  const { user } = openWithOwn({ ...fresh, isPinSet: true });

  await user.click(await screen.findByRole("button", { name: "Lengkapi" }));
  await user.type(await nameField(), " Rina");
  await user.click(screen.getByRole("button", { name: "Simpan" }));

  await screen.findByText("Perubahan disimpan");
  await expectTitleFocus();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("who changes their mind finds the banner again", async () => {
  const { user } = openWithOwn(fresh);
  const complete = await screen.findByRole("button", { name: "Lengkapi" });
  await user.click(complete);
  await waitFor(async () => expect(await nameField()).toHaveFocus());

  await user.keyboard("{Escape}");

  await waitFor(() => expect(complete).toHaveFocus());
});

test.each([
  ["whose name is that of a person", { people: [rina] }],
  ["while the business may only read", { people: [fresh], user: readOnly }],
  [
    "whose role changes nobody",
    { people: [fresh], user: { permissions: without("staff.manage") } },
  ],
])("nothing asks an owner %s", async (_, page) => {
  openStaff({ ...page, people: [...page.people, sari] });

  await screen.findByRole("row", { name: /Kamu Pemilik/ });
  expect(screen.queryByText(BANNER)).not.toBeInTheDocument();
});
