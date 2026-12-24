import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type { Staff } from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { openStaff, readOnly } from "../../testing/open-staff.tsx";
import {
  budi,
  dewi,
  everybody,
  fajar,
  maya,
  rina,
  sari,
} from "../../testing/people.ts";

const PROFILE = "/api/staff/:staffId";

const findDetails = async ({ name }: Staff) =>
  within(await screen.findByRole("dialog", { name }));
const question = (name: string) => screen.findByRole("alertdialog", { name });
const press = (name: string) => screen.getByRole("button", { name });

/** Opens the question about a person from the details. */
async function openQuestion(person: Staff) {
  const people = [person, ...everybody.filter(({ id }) => id !== person.id)];
  // The list starts with those who are active.
  const url = person.isActive ? "/staff" : `/staff?staffId=${person.id}`;
  const page = openStaff({ url, people });
  if (person.isActive) {
    await page.user.click(
      await screen.findByRole("link", { name: person.name }),
    );
  }
  const details = await findDetails(person);
  await page.user.click(details.getByRole("button", { name: "Hapus staf" }));

  const sent: unknown[] = [];
  /** Answers each delete like the API, or refuses it. */
  const answerDelete = (
    ...refusals: (() => Response | Promise<Response>)[]
  ) => {
    apiServer.use(
      http.delete(PROFILE, ({ params }) => {
        sent.push(params.staffId);
        const refuse = refusals.shift();
        if (refuse) return refuse();
        people.splice(people.indexOf(person), 1);
        return ok(null);
      }),
    );
  };
  answerDelete();
  return { ...page, details, people, sent, answerDelete };
}

test("asks before it deletes a profile that nobody has used", async () => {
  const { user, router, details, sent } = await openQuestion(dewi);
  expect(
    details.getByText(
      "Dewi belum punya PIN atau akun, jadi profilnya bisa dihapus. Nonaktifkan saja kalau profilnya masih mau disimpan.",
    ),
  ).toBeVisible();
  expect(await question("Hapus Dewi Lestari?")).toHaveAccessibleDescription(
    "Profil Dewi hilang dari daftar staf dan kasir. Profil yang sudah dihapus tidak bisa dikembalikan.",
  );
  await waitFor(() => expect(press("Batal")).toHaveFocus());
  await user.keyboard("{Enter}");
  await waitFor(() => expect(press("Hapus staf")).toHaveFocus());
  expect(sent).toEqual([]);

  await user.click(press("Hapus staf"));
  await question("Hapus Dewi Lestari?");
  act(() => {
    press("Hapus").click();
    press("Hapus").click();
  });

  await screen.findByText("Dewi Lestari dihapus");
  expect(sent).toEqual([dewi.id]);
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(router.state.location.href).toBe("/staff");
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Staf" })).toHaveFocus(),
  );
  await waitFor(() =>
    expect(
      screen.queryByRole("link", { name: "Dewi Lestari" }),
    ).not.toBeInTheDocument(),
  );
});

test("somebody who left without a trace can be deleted too", async () => {
  const person = { ...fajar, isPinSet: false };
  const { router, user, details, sent } = await openQuestion(person);
  expect(details.getByText("Aktifkan lagi")).toBeVisible();

  await user.click(press("Hapus"));

  await screen.findByText("Fajar Nugroho dihapus");
  expect(sent).toEqual([fajar.id]);
  await waitFor(() => expect(router.state.location.href).toBe("/staff"));
});

test.each<[string, Staff]>([
  ["somebody with a PIN", sari],
  ["somebody with an account", { ...maya, isActive: true, isPinSet: false }],
  ["the own profile", { ...rina, isPinSet: false, hasBackOfficeAccess: false }],
])("nobody can delete %s", async (_, person) => {
  openStaff({ url: `/staff?staffId=${person.id}`, people: [person, budi] });
  const details = await findDetails(person);

  expect(details.getByRole("heading", { name: "Status" })).toBeVisible();
  expect(
    details.queryByRole("button", { name: "Hapus staf" }),
  ).not.toBeInTheDocument();
});

test("a profile with a history stays, and the question offers to deactivate", async () => {
  const { user, people, answerDelete } = await openQuestion(dewi);
  answerDelete(() => fail(409, "E-160004"));
  let count = 0;
  apiServer.use(
    http.post(`${PROFILE}/deactivate`, () => {
      count += 1;
      if (count === 1) return HttpResponse.error();
      people[0] = { ...dewi, isActive: false };
      return ok(people[0]);
    }),
  );

  await user.click(press("Hapus"));

  const other = await question("Dewi Lestari tidak bisa dihapus");
  expect(other).toHaveAccessibleDescription(
    "Dewi sudah punya PIN, akun, atau riwayat, jadi profilnya harus tetap tersimpan. Nonaktifkan supaya Dewi tidak bisa masuk ke kasir atau back office.",
  );
  await waitFor(() => expect(press("Batal")).toHaveFocus());
  await user.click(press("Nonaktifkan"));
  expect(await within(other).findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );
  await user.click(press("Nonaktifkan"));

  await screen.findByText("Dewi Lestari dinonaktifkan");
  expect(count).toBe(2);
  const details = await findDetails(dewi);
  expect(details.getByText("Staf nonaktif")).toBeVisible();
  await waitFor(() =>
    expect(details.getByRole("heading", { name: "Status" })).toHaveFocus(),
  );
});

test("the refusal for somebody who is inactive already only says why", async () => {
  const person = { ...fajar, isPinSet: false };
  const { user, answerDelete } = await openQuestion(person);
  answerDelete(() => fail(409, "E-160004"));

  await user.click(press("Hapus"));

  const refusal = await screen.findByRole("dialog", {
    name: "Fajar Nugroho tidak bisa dihapus",
  });
  expect(refusal).toHaveAccessibleDescription(
    "Fajar sudah punya PIN, akun, atau riwayat, jadi profilnya harus tetap tersimpan.",
  );
  await user.click(within(refusal).getByRole("button", { name: "Tutup" }));
  await waitFor(() => expect(press("Hapus staf")).toHaveFocus());
});

test.each<[string, () => Response, string]>([
  [
    "a lost answer",
    () => HttpResponse.error(),
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  ],
  [
    "a refusal",
    () => fail(403, "E-130005"),
    "Profil belum dihapusPeran ini punya izin yang tidak kamu punya. Minta pemilik usaha melakukannya.",
  ],
])("%s keeps the question for another try", async (_, refuse, text) => {
  const { user, sent, answerDelete } = await openQuestion(dewi);
  answerDelete(refuse);

  await user.click(press("Hapus"));

  expect((await screen.findByRole("alert")).textContent).toBe(text);
  await user.click(press("Hapus"));
  await screen.findByText("Dewi Lestari dihapus");
  expect(sent).toEqual([dewi.id, dewi.id]);
});

test("who was deleted although the answer got lost is not found any more", async () => {
  const { user, people, answerDelete } = await openQuestion(dewi);
  answerDelete(() => {
    people.shift();
    return HttpResponse.error();
  });

  await user.click(press("Hapus"));

  const gone = await screen.findByRole("dialog", {
    name: "Profil staf ini tidak ditemukan",
  });
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  await waitFor(() => expect(gone).toHaveFocus());
});

test("an answer that comes late moves nobody", async () => {
  const answer = hold();
  const { user, router, answerDelete } = await openQuestion(dewi);
  answerDelete(async () => {
    await answer.released;
    return ok(null);
  });
  await user.click(press("Hapus"));

  act(() => router.history.back());
  await user.click(await screen.findByRole("link", { name: sari.name }));
  await user.click(await screen.findByRole("button", { name: "Ubah profil" }));
  const field = await screen.findByRole("textbox", { name: "Nama" });
  await user.type(field, " S.");
  answer.release();

  await screen.findByText("Dewi Lestari dihapus");
  expect(router.state.location.search).toEqual({ staffId: sari.id });
  expect(field).toHaveValue("Sari Dewi S.");
});

test("nobody is deleted while the business may only read", async () => {
  const { user } = openStaff({
    url: `/staff?staffId=${dewi.id}`,
    user: readOnly,
  });
  const details = await findDetails(dewi);
  const button = details.getByRole("button", { name: "Hapus staf" });
  expect(button).toHaveAccessibleDescription(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );

  await user.click(button);

  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});
