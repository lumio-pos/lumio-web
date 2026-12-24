import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type {
  Invitation,
  InvitationCreate,
} from "../../lib/api/generated/model/index.valibot.ts";
import type { ErrorCode } from "../../lib/api/request.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { openStaff, readOnly } from "../../testing/open-staff.tsx";
import { andi, budisInvitation } from "../../testing/people.ts";

const INVITATIONS = "/api/invitations";
const email = "andi.pratama@gmail.com";

const emailField = () => screen.getByRole("textbox", { name: "Email" });
const send = () => screen.getByRole("button", { name: "Kirim undangan" });
const findDetails = async () =>
  within(await screen.findByRole("dialog", { name: "Andi Pratama" }));

/** Opens the details of Andi and from there the dialog that invites him. */
async function openInvite() {
  const invitations: Invitation[] = [];
  const page = openStaff({ url: `/staff?staffId=${andi.id}`, invitations });
  const details = await findDetails();
  await page.user.click(details.getByRole("button", { name: "Undang" }));

  const sent: InvitationCreate[] = [];
  /** Stores each invitation like the API, or refuses it. */
  const answerSend = (...refusals: (() => Response)[]) => {
    apiServer.use(
      http.post<never, InvitationCreate>(INVITATIONS, async ({ request }) => {
        const body = await request.json();
        sent.push(body);
        const refuse = refusals.shift();
        if (refuse) return refuse();
        invitations.push({ ...budisInvitation, ...body });
        return ok(invitations[0]);
      }),
    );
  };
  answerSend();
  return { ...page, invitations, sent, answerSend };
}

test("invites a person by email and shows it at once", async () => {
  const { user, sent, invitations } = await openInvite();
  expect(
    screen.getByRole("dialog", { name: "Undang Andi ke back office" }),
  ).toHaveAccessibleDescription(
    "Andi akan menerima link untuk membuat kata sandi. Link berlaku 7 hari.",
  );
  expect(emailField()).toHaveFocus();
  expect(emailField()).toHaveAccessibleDescription(
    "Andi masuk dengan peran Kasir. Ubah perannya dulu kalau perlu akses lain.",
  );
  const list = hold();
  apiServer.use(
    http.get(INVITATIONS, async () => {
      await list.released;
      return ok(invitations, { total: 1 });
    }),
  );

  await user.type(emailField(), email);
  await user.dblClick(send());

  const details = await findDetails();
  expect(
    details.getByText(
      `Undangan dikirim ke ${email}, berlaku sampai 27 Desember 2026.`,
    ),
  ).toBeVisible();
  expect(screen.getByText("Undangan untuk Andi Pratama dikirim")).toBeVisible();
  await waitFor(() =>
    expect(
      details.getByRole("heading", { name: "Akses back office" }),
    ).toHaveFocus(),
  );
  const [{ id, ...rest }, ...more] = sent;
  expect(id).toMatch(/^[\da-f-]{36}$/);
  expect(rest).toEqual({ staffId: andi.id, email });
  expect(more).toEqual([]);
  list.release();
  await screen.findByRole("row", {
    name: /^Andi Pratama .* Diundang/,
    hidden: true,
  });
});

test("asks for a whole email", async () => {
  const { user, sent } = await openInvite();

  await user.click(send());
  await waitFor(() =>
    expect(emailField()).toHaveAccessibleDescription(/^Tulis email Andi\. /),
  );
  expect(emailField()).toHaveFocus();

  await user.type(emailField(), "andi");
  expect(emailField()).toHaveAccessibleDescription(
    /^Tulis email lengkap, misalnya nama@gmail\.com\. /,
  );
  expect(sent).toEqual([]);
});

test.each<[ErrorCode, string]>([
  ["E-110001", "email"],
  ["E-100005", "email"],
])("an email that the API refuses is marked (%s)", async (code, field) => {
  const { user, answerSend } = await openInvite();
  answerSend(() => fail(400, code, { field }));

  await user.type(emailField(), `${email}{Enter}`);

  await waitFor(() =>
    expect(emailField()).toHaveAccessibleDescription(
      /^Tulis email lengkap, misalnya nama@gmail\.com\. /,
    ),
  );
  expect(emailField()).toHaveValue(email);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("a lost answer keeps the email, and the next try sends no second one", async () => {
  const { user, sent, answerSend } = await openInvite();
  answerSend(() => HttpResponse.error());
  await user.type(emailField(), `${email}{Enter}`);

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );
  expect(emailField()).toHaveValue(email);
  await user.click(send());

  await findDetails();
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
});

test.each<[number, ErrorCode, string]>([
  [
    409,
    "E-110016",
    "Undangan belum terkirimAndi sudah diundang, sudah punya akses, atau nonaktif.",
  ],
  [
    409,
    "E-100009",
    "Undangan sudah dikirim ke email sebelumnya. Tutup, lalu batalkan undangan itu kalau emailnya salah.",
  ],
  [
    403,
    "E-130005",
    "Undangan belum terkirimPeran ini punya izin yang tidak kamu punya. Minta pemilik usaha melakukannya.",
  ],
  [
    403,
    "E-100010",
    "Undangan belum terkirimLangganan berhenti. Bayar tagihan untuk mengubah data.",
  ],
  [429, "E-100007", "Terlalu sering. Coba lagi dalam 30 menit."],
])("a refusal keeps the dialog (%i %s)", async (status, code, text) => {
  const { user, answerSend } = await openInvite();
  answerSend(() => fail(status, code, { retryAfterSeconds: 1800 }));

  await user.type(emailField(), `${email}{Enter}`);

  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(text));
  expect(emailField()).toHaveValue(email);
});

test("neither Escape nor Back hides what became of it", async () => {
  const { user, router, answerSend } = await openInvite();
  const answer = hold();
  apiServer.use(
    http.post(INVITATIONS, async () => {
      await answer.released;
      return fail(429, "E-100007", { retryAfterSeconds: 1800 });
    }),
  );
  await user.type(emailField(), `${email}{Enter}`);
  await waitFor(() => expect(emailField()).toHaveAttribute("readonly"));

  await user.keyboard("{Escape}");
  act(() => router.history.back());
  answer.release();

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Terlalu sering. Coba lagi dalam 30 menit.",
  );
  expect(emailField()).toHaveValue(email);
  answerSend();
  await user.click(send());
  await findDetails();
});

test("whom somebody else has invited shows as invited after the refusal", async () => {
  const { user, invitations, answerSend } = await openInvite();
  answerSend(() => {
    invitations.push({ ...budisInvitation, staffId: andi.id, email });
    return fail(409, "E-110016");
  });
  await user.type(emailField(), `lama@gmail.com{Enter}`);
  await screen.findByRole("alert");

  await user.click(screen.getByRole("button", { name: "Batal" }));

  const details = await findDetails();
  await details.findByText(new RegExp(`Undangan dikirim ke ${email},`));
  expect(details.getByText("Diundang")).toBeVisible();
});

test("nobody is invited while the business may only read", async () => {
  const { user } = openStaff({
    url: `/staff?staffId=${andi.id}`,
    user: readOnly,
  });
  const details = await findDetails();
  const button = details.getByRole("button", { name: "Undang" });
  expect(button).toHaveAccessibleDescription(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );

  await user.click(button);

  expect(
    screen.queryByRole("textbox", { name: "Email" }),
  ).not.toBeInTheDocument();
});
