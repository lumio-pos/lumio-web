import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type {
  InvitationCreate,
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { openStaff, readOnly } from "../../testing/open-staff.tsx";
import { budi, budisInvitation, sari } from "../../testing/people.ts";
import { managerRole, ownerRole } from "../../testing/roles.ts";

type Answer = Response | Promise<Response>;

const findDetails = async () =>
  within(await screen.findByRole("dialog", { name: "Budi Santoso" }));
const findInvite = () =>
  screen.findByRole("dialog", { name: "Undang Budi ke back office" });
const accessTitle = () =>
  screen.getByRole("heading", { name: "Akses back office" });

/** Opens the details of Budi, who is invited, from the list. */
async function openInvited(user?: Partial<Session>, person: Staff = budi) {
  const people = [person, sari];
  const invitations = [budisInvitation];
  const page = openStaff({ people, invitations, user });
  await page.user.click(
    await screen.findByRole("link", { name: "Budi Santoso" }),
  );
  const details = await findDetails();

  const writes: string[] = [];
  const sent: InvitationCreate[] = [];
  /** What the API does with a write. A test can put something else here. */
  const api = {
    /** Because of a right or an outlet, before the API looks at the person. */
    refuse: (): Answer | undefined => undefined,
    cancel: (): Answer => {
      invitations.length = 0;
      return ok({ ...budisInvitation, status: "cancelled" });
    },
    create: (body: InvitationCreate): Answer => {
      const expiresAt = "2026-12-31T09:00:00.000Z";
      invitations.push({ ...budisInvitation, ...body, expiresAt });
      return ok(invitations[0]);
    },
  };
  apiServer.use(
    http.post("/api/invitations/:invitationId/cancel", ({ params }) => {
      expect(params.invitationId).toBe(budisInvitation.id);
      writes.push("cancel");
      return api.cancel();
    }),
    http.post<never, InvitationCreate>(
      "/api/invitations",
      async ({ request }) => {
        const body = await request.json();
        writes.push("create");
        sent.push(body);
        const [{ isActive, hasBackOfficeAccess }] = people;
        const isPossible =
          isActive && !hasBackOfficeAccess && invitations.length === 0;
        const known = invitations.find(({ id }) => id === body.id);
        return (
          api.refuse() ??
          (known && ok(known)) ??
          (isPossible ? api.create(body) : fail(409, "E-110016"))
        );
      },
    ),
  );
  return { ...page, details, people, invitations, writes, sent, api };
}

test("sends an invitation again as a new one", async () => {
  const { details, writes, sent } = await openInvited();
  const button = details.getByRole("button", { name: "Kirim ulang" });

  act(() => {
    button.focus();
    button.click();
    button.click();
  });

  await screen.findByText("Undangan untuk Budi Santoso dikirim");
  expect(writes).toEqual(["create", "cancel", "create"]);
  const [{ id, ...rest }] = sent;
  expect(sent[1]).toEqual(sent[0]);
  expect(id).not.toBe(budisInvitation.id);
  expect(rest).toEqual({ staffId: budi.id, email: budisInvitation.email });
  expect(
    details.getByText(
      "Undangan dikirim ke budi.santoso@gmail.com, berlaku sampai 31 Desember 2026.",
    ),
  ).toBeVisible();
  expect(button).toHaveFocus();
});

test("one that ended while the page was open needs no cancel", async () => {
  const { user, details, invitations, writes } = await openInvited();
  invitations.length = 0;

  await user.click(details.getByRole("button", { name: "Kirim ulang" }));

  await screen.findByText("Undangan untuk Budi Santoso dikirim");
  expect(writes).toEqual(["create"]);
});

test("a lost answer to that one sends no second email at the next try", async () => {
  const { user, details, invitations, sent, api } = await openInvited();
  invitations.length = 0;
  const { create } = api;
  api.create = async (body) => {
    await create(body);
    return HttpResponse.error();
  };
  const button = details.getByRole("button", { name: "Kirim ulang" });

  await user.click(button);
  await details.findByRole("alert");
  expect(invitations).toHaveLength(1);
  await user.click(button);

  await screen.findByText("Undangan untuk Budi Santoso dikirim");
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
});

test("nothing else starts and nothing closes until the answer is there", async () => {
  const { user, router, untilIdle, details, api, writes } = await openInvited();
  const answer = hold();
  const { create } = api;
  api.create = async (body) => {
    await answer.released;
    return create(body);
  };

  await user.click(details.getByRole("button", { name: "Kirim ulang" }));
  await waitFor(() => expect(writes).toEqual(["create", "cancel", "create"]));
  // A list read now would show the person without any invitation.
  await untilIdle();

  for (const name of [
    "Tutup",
    "Ubah profil",
    "Atur ulang PIN",
    "Batalkan undangan",
    "Nonaktifkan staf",
  ]) {
    expect(details.getByRole("button", { name })).toBeDisabled();
  }
  await user.keyboard("{Escape}");
  // Nothing tells that it was refused.
  act(() => void router.navigate({ to: "/staff" }));

  answer.release();
  await screen.findByText("Undangan untuk Budi Santoso dikirim");
  expect(router.state.location.search).toEqual({ staffId: budi.id });
  expect(screen.getByRole("dialog", { name: "Budi Santoso" })).toBeVisible();
  await user.keyboard("{Escape}");
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
});

test("a new one that fails goes on in the dialog", async () => {
  const { user, details, api, sent } = await openInvited();
  const { create } = api;
  api.create = () => HttpResponse.error();

  await user.click(details.getByRole("button", { name: "Kirim ulang" }));

  const dialog = await findInvite();
  expect(dialog).toHaveAccessibleDescription(
    "Undangan lama sudah dibatalkan. Kirim undangan baru supaya Budi bisa membuat kata sandi.",
  );
  expect(within(dialog).getByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );
  const field = within(dialog).getByRole("textbox", { name: "Email" });
  expect(field).toHaveValue(budisInvitation.email);
  await waitFor(() => expect(field).toHaveFocus());

  api.create = create;
  await user.keyboard("{Enter}");

  await screen.findByText("Undangan untuk Budi Santoso dikirim");
  expect(sent).toHaveLength(3);
  expect(sent[2]).toEqual(sent[0]);
  expect((await findDetails()).getByText("Diundang")).toBeVisible();
  await waitFor(() => expect(accessTitle()).toHaveFocus());
});

test("a lost answer to the cancel does not stop the new one", async () => {
  const { user, details, api, writes } = await openInvited();
  const { cancel } = api;
  api.cancel = () => {
    api.cancel = cancel;
    void cancel();
    return HttpResponse.error();
  };

  await user.click(details.getByRole("button", { name: "Kirim ulang" }));

  await screen.findByText(
    "Undangan untuk Budi Santoso dikirim",
    {},
    { timeout: 3000 },
  );
  expect(writes).toEqual(["create", "cancel", "cancel", "create"]);
});

test("who leaves that dialog finds the person without an invitation", async () => {
  const { user, details, api, writes } = await openInvited();
  api.create = () => fail(429, "E-100007", { retryAfterSeconds: 1800 });
  apiServer.use(http.get("/api/invitations", () => fail(503, "E-110009")));
  await user.click(details.getByRole("button", { name: "Kirim ulang" }));
  const dialog = within(await findInvite());
  expect(dialog.getByRole("alert")).toHaveTextContent(
    "Terlalu sering. Coba lagi dalam 30 menit.",
  );

  await user.click(dialog.getByRole("button", { name: "Batal" }));

  const invite = (await findDetails()).getByRole("button", { name: "Undang" });
  await waitFor(() => expect(invite).toHaveFocus());
  expect(writes).toEqual(["create", "cancel", "create"]);
});

test("cancels an invitation without a question", async () => {
  const { user, details, writes } = await openInvited();

  await user.dblClick(
    details.getByRole("button", { name: "Batalkan undangan" }),
  );

  await screen.findByText("Undangan untuk Budi Santoso dibatalkan");
  expect(writes).toEqual(["cancel"]);
  expect(
    details.getByText(
      "Belum punya akses. Undang lewat email kalau Budi perlu membuka back office.",
    ),
  ).toBeVisible();
  await waitFor(() => expect(accessTitle()).toHaveFocus());
  await waitFor(() =>
    expect(
      screen.queryByRole("row", { name: /Diundang/, hidden: true }),
    ).not.toBeInTheDocument(),
  );
});

test.each<{
  name: string;
  step: "refuse" | "cancel";
  answer: () => Response;
  text: string;
}>([
  {
    name: "Kirim ulang",
    step: "refuse",
    answer: () => HttpResponse.error(),
    text: "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  },
  {
    name: "Kirim ulang",
    step: "refuse",
    answer: () => fail(403, "E-130005"),
    text: "Undangan belum terkirimPeran ini punya izin yang tidak kamu punya. Minta pemilik usaha melakukannya.",
  },
  {
    // Of somebody who works in some of the outlets of the person. They may
    // cancel, and only that.
    name: "Kirim ulang",
    step: "refuse",
    answer: () => fail(403, "E-180002"),
    text: "Undangan belum terkirimBudi juga bekerja di outlet yang tidak kamu kelola. Minta orang yang mengelola semua outlet Budi untuk mengirim ulang. Undangan lama tidak dibatalkan.",
  },
  {
    name: "Kirim ulang",
    step: "cancel",
    answer: () => HttpResponse.error(),
    text: "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  },
  {
    name: "Batalkan undangan",
    step: "cancel",
    answer: () => fail(403, "E-130005"),
    text: "Undangan belum dibatalkanPeran ini punya izin yang tidak kamu punya. Minta pemilik usaha melakukannya.",
  },
])("$name leaves the invitation when it fails: $text", async (failure) => {
  const { name, step, answer, text } = failure;
  const { user, details, api, invitations } = await openInvited();
  const { [step]: works } = api;
  Object.assign(api, { [step]: answer });
  await user.click(details.getByRole("button", { name }));

  const alert = await details.findByRole("alert", {}, { timeout: 3000 });
  expect(alert.textContent).toBe(text);
  expect(details.getByText("Diundang")).toBeVisible();
  expect(invitations).toEqual([budisInvitation]);

  Object.assign(api, { [step]: works });
  await user.click(details.getByRole("button", { name }));
  await screen.findByText(/^Undangan untuk Budi Santoso (dikirim|dibatalkan)$/);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("the failure goes when something else starts", async () => {
  const { user, details, api } = await openInvited();
  api.cancel = () => fail(500, "E-100002");
  await user.click(details.getByRole("button", { name: "Batalkan undangan" }));
  await details.findByRole("alert");

  await user.click(details.getByRole("button", { name: "Atur ulang PIN" }));
  await user.click(await screen.findByRole("button", { name: "Nanti saja" }));

  await findDetails();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test.each(["Kirim ulang", "Batalkan undangan"])(
  "says so when the person has accepted in the meantime (%s)",
  async (name) => {
    const { user, details, people, invitations, api, writes } =
      await openInvited();
    api.cancel = () => {
      people[0] = { ...budi, hasBackOfficeAccess: true };
      invitations.length = 0;
      return ok({ ...budisInvitation, status: "accepted" });
    };

    await user.click(details.getByRole("button", { name }));

    await screen.findByText("Budi Santoso sudah menerima undangannya");
    await details.findByText("Punya akses");
    expect(writes.at(-1)).toBe("cancel");
    await waitFor(() => expect(accessTitle()).toHaveFocus());
  },
);

test("says so when the person was deactivated in the meantime", async () => {
  const { user, details, people, invitations } = await openInvited();
  people[0] = { ...budi, isActive: false };
  invitations.length = 0;

  await user.click(details.getByRole("button", { name: "Kirim ulang" }));

  const alert = await details.findByRole("alert");
  expect(alert.textContent).toBe(
    "Undangan belum terkirimBudi sudah diundang, sudah punya akses, atau nonaktif.",
  );
  await details.findByText("Staf nonaktif");
  expect(screen.getByRole("dialog")).toHaveAccessibleName("Budi Santoso");
});

test("a business that may only read can still take an invitation back", async () => {
  const { user, details, writes } = await openInvited(readOnly);
  const button = details.getByRole("button", { name: "Kirim ulang" });
  expect(button).toHaveAccessibleDescription(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );
  await user.click(button);
  expect(writes).toEqual([]);

  await user.click(details.getByRole("button", { name: "Batalkan undangan" }));

  await screen.findByText("Undangan untuk Budi Santoso dibatalkan");
});

test("the invitation of somebody with more rights is only shown", async () => {
  const { details } = await openInvited(
    { role: managerRole, permissions: managerRole.permissions },
    { ...budi, roleId: ownerRole.id },
  );

  expect(details.getByText(/^Undangan dikirim ke budi\.santoso/)).toBeVisible();
  expect(
    details.queryByRole("button", { name: /Kirim ulang|Batalkan undangan/ }),
  ).not.toBeInTheDocument();
});
