import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type {
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { openStaff, readOnly } from "../../testing/open-staff.tsx";
import { andi, budi, maya, rina, sari } from "../../testing/people.ts";
import { cashierRole, managerRole } from "../../testing/roles.ts";

const DEACTIVATE = "/api/staff/:staffId/deactivate";
const REACTIVATE = "/api/staff/:staffId/reactivate";

const findDetails = ({ name }: Staff) => screen.findByRole("dialog", { name });

async function openDetails(person: Staff, user?: Partial<Session>) {
  const people = [person, sari];
  const page = openStaff({ url: `/staff?staffId=${person.id}`, people, user });
  const details = within(await findDetails(person));
  await details.findByRole("heading", { name: "PIN kasir" });
  /** What the API does with the write. */
  const change = (changes: Partial<Staff>) => {
    const changed = { ...person, ...changes };
    people[0] = changed;
    return ok(changed);
  };
  return { ...page, details, change };
}

test("asks before it shuts a person out", async () => {
  const { user, details, change } = await openDetails(andi);
  const button = details.getByRole("button", { name: "Nonaktifkan staf" });
  let count = 0;
  apiServer.use(
    http.post(DEACTIVATE, ({ params }) => {
      expect(params.staffId).toBe(andi.id);
      count += 1;
      return change({ isActive: false });
    }),
  );

  await user.click(button);

  const question = await screen.findByRole("alertdialog", {
    name: "Nonaktifkan Andi Pratama?",
  });
  expect(question).toHaveAccessibleDescription(
    "Andi langsung keluar dari back office dan hilang dari kasir setelah sinkron berikutnya. Riwayat penjualannya tetap ada.",
  );
  const cancel = within(question).getByRole("button", { name: "Batal" });
  await waitFor(() => expect(cancel).toHaveFocus());
  await user.click(cancel);
  await waitFor(() => expect(button).toHaveFocus());
  expect(count).toBe(0);

  await user.click(button);
  await user.click(await screen.findByRole("button", { name: "Nonaktifkan" }));

  await screen.findByText("Andi Pratama dinonaktifkan");
  expect(count).toBe(1);
  const left = within(await findDetails(andi));
  expect(left.getByText("Staf nonaktif")).toBeVisible();
  expect(left.getByRole("button", { name: "Aktifkan lagi" })).toBeVisible();
  await waitFor(() =>
    expect(left.getByRole("heading", { name: "Status" })).toHaveFocus(),
  );
  // The list behind the details holds the active people only.
  await waitFor(() =>
    expect(
      screen.queryByRole("link", { name: "Andi Pratama", hidden: true }),
    ).not.toBeInTheDocument(),
  );
});

test("brings a person back", async () => {
  const { user, details, change } = await openDetails(maya);
  apiServer.use(http.post(REACTIVATE, () => change({ isActive: true })));
  expect(
    details.getByText(
      "Maya bisa bekerja lagi dengan peran, outlet, dan PIN yang sama.",
    ),
  ).toBeVisible();

  await user.click(details.getByRole("button", { name: "Aktifkan lagi" }));
  await user.click(await screen.findByRole("button", { name: "Aktifkan" }));

  await screen.findByText("Maya Anggraini aktif lagi");
  const back = within(await findDetails(maya));
  expect(back.getByText("Punya akses")).toBeVisible();
  expect(back.getByRole("button", { name: "Nonaktifkan staf" })).toBeVisible();
});

test.each<[string, Partial<Staff>, string]>([
  [
    "with an account",
    {},
    "Maya muncul lagi di kasir Kopi Senja · Kemang setelah sinkron berikutnya, dengan PIN lama. Maya juga bisa masuk lagi ke back office dengan akunnya.",
  ],
  [
    "of all outlets without an account",
    { hasBackOfficeAccess: false, hasAllOutlets: true, outletIds: [] },
    "Maya muncul lagi di kasir semua outlet setelah sinkron berikutnya, dengan PIN lama.",
  ],
  [
    "without a PIN",
    { hasBackOfficeAccess: false, isPinSet: false },
    "Maya muncul lagi di kasir Kopi Senja · Kemang setelah sinkron berikutnya. Atur PIN supaya Maya bisa masuk.",
  ],
  [
    "with a locked PIN",
    { hasBackOfficeAccess: false, lockState: "hard" },
    "Maya muncul lagi di kasir Kopi Senja · Kemang setelah sinkron berikutnya. PIN-nya masih terkunci, jadi atur PIN baru.",
  ],
])("says what a person %s comes back to", async (_, changes, text) => {
  const { user, details } = await openDetails({ ...maya, ...changes });

  await user.click(details.getByRole("button", { name: "Aktifkan lagi" }));

  expect(await screen.findByRole("alertdialog")).toHaveAccessibleDescription(
    text,
  );
});

test("one owner with access always stays", async () => {
  const { user, details } = await openDetails({ ...budi, roleId: rina.roleId });
  apiServer.use(http.post(DEACTIVATE, () => fail(409, "E-130007")));

  await user.click(details.getByRole("button", { name: "Nonaktifkan staf" }));
  await user.click(await screen.findByRole("button", { name: "Nonaktifkan" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Perubahan belum tersimpanPerlu ada Pemilik lain yang bisa masuk ke back office dan bekerja di semua outlet.",
  );
});

test("a role that gained a right in the meantime is out of reach", async () => {
  const { user, details } = await openDetails(andi, {
    role: managerRole,
    permissions: managerRole.permissions,
  });
  apiServer.use(
    http.post(DEACTIVATE, () => fail(403, "E-130005")),
    http.get("/api/roles", () =>
      ok([{ ...cashierRole, permissions: ["billing.view"] }], { total: 1 }),
    ),
  );

  await user.click(details.getByRole("button", { name: "Nonaktifkan staf" }));
  await user.click(await screen.findByRole("button", { name: "Nonaktifkan" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Peran ini punya izin yang tidak kamu punya. Minta pemilik usaha melakukannya.",
  );
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Nonaktifkan staf", hidden: true }),
    ).not.toBeInTheDocument(),
  );
});

test("a lost answer leaves the same question, and a repeat ends it", async () => {
  const { user, details, change } = await openDetails(andi);
  let count = 0;
  apiServer.use(
    http.post(DEACTIVATE, () => {
      count += 1;
      const answer = change({ isActive: false });
      return count === 1 ? HttpResponse.error() : answer;
    }),
  );
  await user.click(details.getByRole("button", { name: "Nonaktifkan staf" }));
  await user.click(await screen.findByRole("button", { name: "Nonaktifkan" }));

  await screen.findByText(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );
  // Below the question the details know by now that it did work.
  await screen.findByText("Staf nonaktif");
  await user.click(screen.getByRole("button", { name: "Nonaktifkan" }));

  await screen.findByText("Andi Pratama dinonaktifkan");
  expect(count).toBe(2);
});

const reason = "Langganan berhenti. Bayar tagihan untuk mengubah data.";

test("only Nonaktifkan works while the business may only read", async () => {
  const { user, details, change } = await openDetails(andi, readOnly);
  apiServer.use(http.post(DEACTIVATE, () => change({ isActive: false })));

  expect(
    details.getByRole("button", { name: "Atur PIN baru" }),
  ).toHaveAccessibleDescription(reason);
  await user.click(details.getByRole("button", { name: "Atur PIN baru" }));
  expect(screen.getAllByRole("dialog")).toHaveLength(1);

  await user.click(details.getByRole("button", { name: "Nonaktifkan staf" }));
  await user.click(await screen.findByRole("button", { name: "Nonaktifkan" }));

  await screen.findByText("Andi Pratama dinonaktifkan");
  const left = within(await findDetails(andi));
  expect(
    left.getByRole("button", { name: "Aktifkan lagi" }),
  ).toHaveAccessibleDescription(reason);
});

test("nobody shuts themselves out", async () => {
  const { details } = await openDetails(rina);

  expect(
    details.getByText(
      "Kamu tidak bisa menonaktifkan profilmu sendiri. Minta pemilik lain kalau perlu.",
    ),
  ).toBeVisible();
  expect(
    details.getAllByRole("button").map(({ textContent }) => textContent),
  ).toEqual(["Tutup", "Ubah profil", "Atur ulang PIN"]);
});
