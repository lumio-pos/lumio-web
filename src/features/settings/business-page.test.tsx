import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import type { TenantUpdate } from "../../lib/api/generated/model/index.valibot.ts";
import type { ErrorCode } from "../../lib/api/request.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { now } from "../../testing/now.ts";
import { openPage } from "../../testing/open-page.tsx";
import { without } from "../../testing/permissions.ts";
import { session } from "../../testing/session.ts";
import { tenant } from "../../testing/tenant.ts";

const field = () => screen.getByRole("textbox", { name: "Nama usaha" });
const findField = () => screen.findByRole("textbox", { name: "Nama usaha" });
const save = () => screen.getByRole("button", { name: "Simpan" });
const question = () =>
  screen.queryByRole("alertdialog", { name: "Buang perubahan?" });

/** Opens the page, and answers a change the way the API does. */
async function openBusiness(user: Parameters<typeof openPage>[1] = {}) {
  let saved = tenant();
  const sent: TenantUpdate[] = [];
  apiServer.use(
    http.get("/api/tenant", () => ok(saved)),
    http.patch<never, TenantUpdate>("/api/tenant", async ({ request }) => {
      const changes = await request.json();
      sent.push(changes);
      saved = { ...saved, ...changes };
      return ok(saved);
    }),
  );
  const page = openPage("/settings/business", user);
  await findField();
  return { ...page, sent };
}

function refuse(status: number, code: ErrorCode, field?: string) {
  apiServer.use(http.patch("/api/tenant", () => fail(status, code, { field })));
}

test("saves the new name, and the menu shows it", async () => {
  const { user, sent } = await openBusiness();
  expect(field()).toHaveValue("Kopi Senja");
  expect(
    screen.getByText(
      "Muncul di back office, aplikasi pemilik, dan tagihan berikutnya. Tagihan yang sudah terbit tetap memakai nama lama.",
    ),
  ).toBeInTheDocument();

  await user.clear(field());
  await user.keyboard("  Kopi Senja Raya {Enter}");

  expect(await screen.findByText("Nama usaha tersimpan")).toBeInTheDocument();
  expect(sent).toEqual([{ name: "Kopi Senja Raya" }]);
  expect(field()).toHaveValue("Kopi Senja Raya");
  expect(screen.getByTitle("Kopi Senja Raya")).toBeInTheDocument();

  // Nothing is left to lose.
  await user.click(screen.getByRole("link", { name: "Beranda" }));
  expect(question()).not.toBeInTheDocument();
});

test("a name without a change goes out too, so that what the page says is true", async () => {
  const { user, sent } = await openBusiness();

  await user.type(field(), "  ");
  await user.click(save());

  expect(await screen.findByText("Nama usaha tersimpan")).toBeInTheDocument();
  expect(field()).toHaveValue("Kopi Senja");
  expect(sent).toEqual([{ name: "Kopi Senja" }]);
});

test.each([
  ["   ", "Tulis nama usaha kamu."],
  ["a".repeat(101), "Nama usaha terlalu panjang. Pakai maksimal 100 karakter."],
])("refuses %j before it is sent", async (name, message) => {
  const { user, sent } = await openBusiness();

  await user.clear(field());
  await user.paste(name);
  await user.click(save());

  expect(field()).toHaveAccessibleDescription(message);
  expect(field()).toHaveFocus();
  expect(sent).toEqual([]);
});

test("counts a character of two units once, as the API does", async () => {
  const { user, sent } = await openBusiness();
  const name = "\u{1F9CB}".repeat(100);

  await user.clear(field());
  await user.paste(name);
  await user.click(save());

  await waitFor(() => expect(sent).toEqual([{ name }]));
});

test("nothing leads away while the name is sent", async () => {
  const { user, router } = await openBusiness();
  const { released, release } = hold();
  apiServer.use(
    http.patch("/api/tenant", async () => void (await released), {
      once: true,
    }),
  );
  await user.type(field(), " Raya{Enter}");

  await user.click(screen.getByRole("link", { name: "Beranda" }));

  expect(question()).not.toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/settings/business");
  release();
  expect(await screen.findByText("Nama usaha tersimpan")).toBeInTheDocument();
  expect(question()).not.toBeInTheDocument();
  expect(field()).toHaveValue("Kopi Senja Raya");
});

test("a refused text is named at the field", async () => {
  const { user } = await openBusiness();
  refuse(400, "E-100005", "name");

  await user.type(field(), " 2");
  await user.click(save());

  await waitFor(() =>
    expect(field()).toHaveAccessibleDescription(
      "Tulisan ini tidak bisa dipakai. Tulis ulang.",
    ),
  );
  expect(field()).toHaveFocus();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("keeps the text when the role has just lost the right, and can try again", async () => {
  const { user } = await openBusiness();
  refuse(403, "E-110011");
  apiServer.use(
    http.get("/api/auth/get-session", () =>
      ok(session({ permissions: without("outlets.manage") })),
    ),
  );

  await user.type(field(), " Raya");
  await user.click(save());

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Nama usaha belum tersimpan");
  expect(alert).toHaveTextContent(
    "Peranmu tidak lagi bisa mengubah pengaturan ini. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Simpan lagi.",
  );
  expect(field()).toHaveValue("Kopi Senja Raya");
  expect(save()).toBeInTheDocument();
});

test("keeps the text after a lost answer, and the button sends it again", async () => {
  const { user, sent } = await openBusiness();
  apiServer.use(
    http.patch("/api/tenant", () => Response.error(), { once: true }),
  );

  await user.type(field(), " Raya");
  await user.click(save());
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(field()).toHaveValue("Kopi Senja Raya");
  await user.click(save());

  expect(await screen.findByText("Nama usaha tersimpan")).toBeInTheDocument();
  expect(sent).toEqual([{ name: "Kopi Senja Raya" }]);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("a name that was saved without an answer shows once the input is discarded", async () => {
  const { user } = await openBusiness();
  apiServer.use(
    http.patch("/api/tenant", () => {
      apiServer.use(
        http.get("/api/tenant", () => ok(tenant({ name: "Kopi Senja Raya" }))),
      );
      return Response.error();
    }),
  );
  await user.type(field(), " Raya");
  await user.click(save());
  expect(await screen.findByTitle("Kopi Senja Raya")).toBeInTheDocument();

  await user.type(field(), "!");
  await user.click(screen.getByRole("link", { name: "Pengaturan" }));
  await user.click(screen.getByRole("button", { name: "Buang" }));

  await waitFor(() => expect(field()).toHaveValue("Kopi Senja Raya"));
  // Nothing on the page is unsaved any more.
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("the old name goes out again after a lost answer, also when no read follows", async () => {
  const { user, sent } = await openBusiness();
  apiServer.use(
    http.get("/api/tenant", () => fail(400, "E-100008")),
    http.patch("/api/tenant", () => Response.error(), { once: true }),
  );
  await user.type(field(), " Raya");
  await user.click(save());
  await screen.findByRole("alert");

  await user.clear(field());
  await user.type(field(), "Kopi Senja");
  await user.click(save());

  expect(await screen.findByText("Nama usaha tersimpan")).toBeInTheDocument();
  expect(sent).toEqual([{ name: "Kopi Senja" }]);
});

test("a role without the right reads the name and why it cannot change it", async () => {
  await openBusiness({ permissions: without("outlets.manage") });

  expect(field()).toHaveValue("Kopi Senja");
  expect(field()).toHaveAttribute("readonly");
  expect(field()).toHaveAccessibleDescription(
    "Hanya pemilik usaha yang bisa mengubah nama ini.",
  );
  expect(
    screen.queryByRole("button", { name: "Simpan" }),
  ).not.toBeInTheDocument();
});

test("in a business that no longer pays the button says why", async () => {
  await openBusiness({
    subscriptionStatus: {
      state: "read_only",
      sellingAllowed: false,
      stateEndsAt: null,
      changedAt: "2026-12-19T09:00:00.000Z",
      suspendedAt: null,
    },
  });

  expect(field()).toHaveAttribute("readonly");
  expect(save()).toHaveAttribute("aria-disabled", "true");
  expect(save()).toHaveAccessibleDescription(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );
});

test("shows no field before the name is there", async () => {
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/tenant", async () => {
      await released;
      return ok(tenant());
    }),
  );
  openPage("/settings/business");

  const card = await screen.findByRole("region", { name: "Nama usaha" });
  expect(within(card).queryByRole("textbox")).not.toBeInTheDocument();
  expect(within(card).queryByRole("button")).not.toBeInTheDocument();

  release();
  expect(await findField()).toHaveValue("Kopi Senja");
});

test("a name that could not be read gives no form, and Coba lagi asks again", async () => {
  apiServer.use(http.get("/api/tenant", () => fail(400, "E-100005")));
  const { user } = openPage("/settings/business");

  expect(
    await screen.findByText("Nama usaha belum bisa dibuka"),
  ).toBeInTheDocument();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

  apiServer.use(http.get("/api/tenant", () => ok(tenant())));
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(await findField()).toHaveValue("Kopi Senja");
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Nama usaha" })).toHaveFocus(),
  );
});

test("a newer name takes the place of the shown one, but not of a typed one", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now });
  onTestFinished(() => void vi.useRealTimers());
  const { user, comeBackAt } = await openBusiness();
  apiServer.use(
    http.get("/api/tenant", () => ok(tenant({ name: "Kopi Senja 2" }))),
  );
  await comeBackAt("2026-12-20T07:33:00.000Z");
  await waitFor(() => expect(field()).toHaveValue("Kopi Senja 2"));

  await user.type(field(), "1");
  apiServer.use(
    http.get("/api/tenant", () => ok(tenant({ name: "Kopi Senja 3" }))),
  );
  await comeBackAt("2026-12-20T07:34:00.000Z");
  expect(await screen.findByTitle("Kopi Senja 3")).toBeInTheDocument();
  expect(field()).toHaveValue("Kopi Senja 21");
});

test("asks before a typed name is lost, also on the way back to the same page", async () => {
  const { user, router } = await openBusiness();
  await user.type(field(), " Raya");

  await user.click(screen.getByRole("link", { name: "Pengaturan" }));
  await user.click(screen.getByRole("button", { name: "Lanjut mengisi" }));
  expect(field()).toHaveValue("Kopi Senja Raya");

  await user.click(screen.getByRole("link", { name: "Pengaturan" }));
  await user.click(screen.getByRole("button", { name: "Buang" }));
  await waitFor(() => expect(field()).toHaveValue("Kopi Senja"));
  expect(router.state.location.href).toBe("/settings/business");
  expect(question()).not.toBeInTheDocument();
});
