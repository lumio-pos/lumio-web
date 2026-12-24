import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import type { Staff } from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { openStaff } from "../../testing/open-staff.tsx";
import { andi, budi, dewi, fajar, rina, sari } from "../../testing/people.ts";
import { without } from "../../testing/permissions.ts";
import { managerRole, ownerRole } from "../../testing/roles.ts";
import { session } from "../../testing/session.ts";

const PIN = "/api/staff/:staffId/pin";

const field = () =>
  screen.getByRole<HTMLInputElement>("textbox", { name: "PIN" });
const press = (name: string) => screen.getByRole("button", { name });
const findDetails = ({ name }: Staff) => screen.findByRole("dialog", { name });

/** Opens the details of a person and from there the PIN. */
async function openPin(person: Staff, button: string) {
  const people = [person, rina];
  const page = openStaff({ url: `/staff?staffId=${person.id}`, people });
  const drawer = within(await findDetails(person));
  await page.user.click(await drawer.findByRole("button", { name: button }));
  await screen.findByRole("dialog", { name: `PIN untuk ${person.name}` });
  return { ...page, people };
}

/** Takes each PIN that is sent. The answers come one after the other. */
function answerPin(...answers: (() => Response)[]) {
  const sent: unknown[] = [];
  apiServer.use(
    http.put(PIN, async ({ params, request }) => {
      sent.push({
        staffId: params.staffId,
        ...((await request.json()) as object),
      });
      const answer = answers.length > 1 ? answers.shift() : answers[0];
      return answer?.();
    }),
  );
  return sent;
}

test("shows a random PIN once, and nowhere afterwards", async () => {
  const log = (["log", "info", "warn", "error"] as const).map((level) =>
    vi.spyOn(console, level),
  );
  onTestFinished(() => void vi.restoreAllMocks());
  const { user, router, queryClient, people, untilIdle } = await openPin(
    andi,
    "Atur PIN baru",
  );
  const sent = answerPin(() => {
    people[0] = { ...andi, lockState: "none" };
    return ok(null);
  });
  const dialog = within(screen.getByRole("dialog"));
  expect(
    dialog.getByText(
      "Sampaikan PIN ini langsung ke Andi. Setelah dialog ditutup, PIN tidak bisa dilihat lagi.",
    ),
  ).toBeVisible();
  const pin = field().value;
  expect(pin).toMatch(/^\d{6}$/);
  expect(field()).toHaveAttribute("readonly");
  expect(field()).toHaveAttribute("autocomplete", "off");

  await user.click(press("Simpan PIN"));

  expect(
    await screen.findByText("PIN untuk Andi Pratama disimpan"),
  ).toBeVisible();
  expect(sent).toEqual([{ staffId: andi.id, pin }]);
  const details = within(await findDetails(andi));
  await details.findByText("Sudah diatur");
  expect(details.queryByText("PIN terkunci")).not.toBeInTheDocument();
  await waitFor(() =>
    expect(details.getByRole("heading", { name: "PIN kasir" })).toHaveFocus(),
  );

  await untilIdle();
  await waitFor(() =>
    expect(queryClient.getMutationCache().getAll()).toEqual([]),
  );
  const places = {
    page: document.documentElement.outerHTML,
    fields: [...document.querySelectorAll("input")].map(({ value }) => value),
    address: router.history.location,
    answers: queryClient
      .getQueryCache()
      .getAll()
      .map(({ state }) => state),
    storage: [{ ...localStorage }, { ...sessionStorage }, document.cookie],
    log: log.flatMap(({ mock }) => mock.calls),
  };
  for (const [place, content] of Object.entries(places)) {
    const text = JSON.stringify(content);
    expect(text, place).not.toContain(pin);
    expect(text, place).not.toContain(pin.split("").join(" "));
  }
});

test("two presses at once send the PIN once", async () => {
  await openPin(dewi, "Atur PIN");
  const sent = answerPin(() => ok(null));

  act(() => {
    press("Simpan PIN").click();
    press("Simpan PIN").click();
  });

  await screen.findByText("PIN untuk Dewi Lestari disimpan");
  expect(sent).toHaveLength(1);
});

test("offers another PIN and reads it out", async () => {
  const { user } = await openPin(sari, "Atur ulang PIN");
  const first = field().value;

  await user.click(press("Buat PIN lain"));

  expect(field().value).toMatch(/^\d{6}$/);
  expect(field().value).not.toBe(first);
  expect(press("Buat PIN lain")).toHaveFocus();
  expect(
    screen
      .getByText(field().value.split("").join(" "))
      .closest("[role=status]"),
  ).toBeInTheDocument();
});

test("takes a typed PIN of six digits", async () => {
  const { user } = await openPin(dewi, "Atur PIN");
  const sent = answerPin(() => ok(null));

  await user.click(press("Ketik sendiri"));
  expect(field()).toHaveFocus();
  expect(field()).toHaveValue("");
  await user.keyboard("0482{Enter}");

  expect(screen.getByRole("alert")).toHaveTextContent("PIN harus 6 angka.");
  expect(field()).toBeInvalid();
  expect(field()).toHaveAccessibleDescription("PIN harus 6 angka.");
  expect(sent).toEqual([]);

  // A refused code is marked as a whole, so the next digit starts anew.
  await user.keyboard("048291");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await user.keyboard("{Enter}");

  await screen.findByText("PIN untuk Dewi Lestari disimpan");
  expect(sent).toEqual([{ staffId: dewi.id, pin: "048291" }]);
});

test("says that a PIN is too easy and lets the person choose again", async () => {
  const { user } = await openPin(sari, "Atur ulang PIN");
  const sent = answerPin(() => fail(422, "E-160003", { field: "pin" }));

  await user.click(press("Ketik sendiri"));
  await user.keyboard("123456");
  await user.click(press("Simpan PIN"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "PIN terlalu mudah ditebak. Pilih angka lain.",
  );
  expect(field()).toBeInvalid();
  expect(field()).toHaveFocus();
  expect(sent).toHaveLength(1);

  await user.click(press("Pakai PIN acak"));

  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(field()).toBeValid();
  expect(field().value).toMatch(/^\d{6}$/);
  expect(field()).toHaveAttribute("readonly");
  expect(press("Buat PIN lain")).toHaveFocus();
});

test("keeps the PIN after a lost answer and sends the same one again", async () => {
  const { user } = await openPin(sari, "Atur ulang PIN");
  const sent = answerPin(
    () => HttpResponse.error(),
    () => ok(null),
  );
  const pin = field().value;

  await user.click(press("Simpan PIN"));

  await screen.findByText(
    "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  );
  expect(field()).toHaveValue(pin);
  await user.click(press("Simpan PIN"));

  await screen.findByText("PIN untuk Sari Dewi disimpan");
  expect(sent).toEqual([
    { staffId: sari.id, pin },
    { staffId: sari.id, pin },
  ]);
});

test("stays open while it saves, and saves once", async () => {
  const { user } = await openPin(sari, "Atur ulang PIN");
  const answer = hold();
  let count = 0;
  apiServer.use(
    http.put(PIN, async () => {
      count += 1;
      await answer.released;
      return ok(null);
    }),
  );
  await user.click(press("Ketik sendiri"));
  await user.keyboard("482916{Enter}{Enter}");
  await user.keyboard("{Escape}");

  expect(press("Nanti saja")).toBeDisabled();
  expect(press("Pakai PIN acak")).toBeDisabled();
  expect(field()).toHaveValue("482916");

  answer.release();
  await screen.findByText("PIN untuk Sari Dewi disimpan");
  expect(count).toBe(1);
});

test("Nanti saja leaves everything as it was", async () => {
  const { user } = await openPin(dewi, "Atur PIN");
  const sent = answerPin(() => ok(null));

  await user.click(press("Nanti saja"));

  const details = within(await findDetails(dewi));
  await waitFor(() =>
    expect(details.getByRole("button", { name: "Atur PIN" })).toHaveFocus(),
  );
  expect(details.getByText("Belum diatur")).toBeVisible();
  expect(sent).toEqual([]);
});

test("says what a new PIN does for a person who left", async () => {
  await openPin(fajar, "Atur ulang PIN");

  expect(
    screen.getByText(
      "PIN lama berlaku lagi setelah Fajar aktif. Kamu juga bisa menggantinya sekarang.",
    ),
  ).toBeInTheDocument();
});

test("nobody gets a button for a person with more rights", async () => {
  openStaff({
    url: `/staff?staffId=${rina.id}`,
    people: [budi, { ...rina, lockState: "hard" }],
    user: {
      staffId: budi.id,
      role: managerRole,
      permissions: managerRole.permissions,
    },
  });

  const details = within(await findDetails(rina));
  expect(await details.findByText("Terkunci")).toBeVisible();
  expect(details.getByText("Salah 10 kali.")).toBeVisible();
  expect(
    details.getAllByRole("button").map(({ textContent }) => textContent),
  ).toEqual(["Tutup"]);
});

test("somebody who lost the right reads why and keeps their place", async () => {
  const { user } = await openPin(sari, "Atur ulang PIN");
  answerPin(() => fail(403, "E-110011"));
  apiServer.use(
    http.get("/api/auth/get-session", () =>
      ok(session({ role: ownerRole, permissions: without("staff.manage") })),
    ),
  );

  await user.click(press("Simpan PIN"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    /^PIN belum tersimpanPeranmu tidak lagi bisa melakukan ini\./,
  );
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Atur ulang PIN", hidden: true }),
    ).not.toBeInTheDocument(),
  );
  await user.click(press("Nanti saja"));

  const details = within(await findDetails(sari));
  await waitFor(() =>
    expect(details.getByRole("heading", { name: "PIN kasir" })).toHaveFocus(),
  );
});

test("a person who is gone by now leaves the details with that message", async () => {
  const { user, people } = await openPin(sari, "Atur ulang PIN");
  answerPin(() => {
    people.shift();
    return fail(404, "E-160001");
  });

  await user.click(press("Simpan PIN"));

  const details = await screen.findByRole("dialog", {
    name: "Profil staf ini tidak ditemukan",
  });
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  await waitFor(() =>
    expect(details).toContainElement(document.activeElement as HTMLElement),
  );
});
