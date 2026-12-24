import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { barTill, frontTill } from "../../testing/devices.ts";
import { minutesAgo } from "../../testing/now.ts";
import { openDevices, readOnly } from "../../testing/open-devices.ts";
import { kemang, sudirman } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";

const DEVICES = "/api/devices";
const CODES = "/api/outlets/:outletId/enrolment-codes";

const button = (name: string) => screen.getByRole("button", { name });
const findButton = (name: string) => screen.findByRole("button", { name });
const findDialog = (name: string) => screen.findByRole("dialog", { name });
const outletField = () =>
  screen.getByRole("button", { name: /Outlet$/, expanded: false });
const title = () => screen.getByRole("heading", { level: 1 });
const listRequests = (asked: string[]) =>
  asked.filter((address) => address.startsWith(`${DEVICES}?`));

/** Answers with one code after the other, and keeps what was asked for. */
function answerCodes(...texts: string[]) {
  const sent: { outletId: unknown; body: unknown }[] = [];
  apiServer.use(
    http.post(CODES, async ({ params: { outletId }, request }) => {
      const code = texts[sent.length] ?? "0000000000";
      sent.push({ outletId, body: await request.json() });
      return ok({
        id: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8f01",
        code,
        outletId: String(outletId),
        deviceId: null,
        // By a clock that is far from the one here.
        expiresAt: minutesAgo(-190),
      });
    }),
  );
  return sent;
}

async function chooseOutlet(user: UserEvent, name: string) {
  await user.click(outletField());
  await user.click(await screen.findByRole("option", { name }));
}

/** Chooses an action in the menu of a row. */
async function choose(user: UserEvent, row: string, action: string) {
  await user.click(await findButton(`Aksi untuk ${row}`));
  await user.click(await screen.findByRole("menuitem", { name: action }));
}

test("makes a code for an outlet, and it is nowhere afterwards", async () => {
  const log = (["log", "info", "warn", "error"] as const).map((level) =>
    vi.spyOn(console, level),
  );
  onTestFinished(() => void vi.restoreAllMocks());
  const { user, router, queryClient, asked, untilIdle } = openDevices();
  const sent = answerCodes("7KQ4M2XHPD");

  await user.click(await findButton("Hubungkan perangkat"));
  await findDialog("Hubungkan perangkat");
  expect(outletField()).toHaveFocus();
  expect(outletField()).toHaveAccessibleName("Pilih outlet Outlet");
  await chooseOutlet(user, sudirman.name);
  await user.click(button("Buat kode"));

  const dialog = within(await findDialog("Kode untuk Kopi Senja · Sudirman"));
  expect(sent).toEqual([{ outletId: sudirman.id, body: {} }]);
  expect(dialog.getByText("7KQ4-M2XHPD")).toBeVisible();
  // Read out letter by letter.
  expect(
    dialog.getByRole("group", { name: "7 K Q 4 M 2 X H P D" }),
  ).toHaveFocus();
  const listsBefore = listRequests(asked).length;

  await user.click(button("Selesai"));

  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await waitFor(() => expect(title()).toHaveFocus());
  await waitFor(() =>
    expect(listRequests(asked)).toHaveLength(listsBefore + 1),
  );
  await untilIdle();
  await waitFor(() =>
    expect(queryClient.getMutationCache().getAll()).toEqual([]),
  );
  const places = {
    page: document.documentElement.outerHTML,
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
    for (const code of ["7KQ4M2XHPD", "M2XHPD", "7 K Q 4"]) {
      expect(text, place).not.toContain(code);
    }
  }
});

test("one press makes one code, and a double click no second one", async () => {
  const { user } = openDevices();
  const sent = answerCodes("7KQ4M2XHPD", "B8TN3WZ5JC");
  await user.click(await findButton("Hubungkan perangkat"));
  await findDialog("Hubungkan perangkat");
  await chooseOutlet(user, sudirman.name);

  await user.dblClick(button("Buat kode"));
  // Nor does the keyboard, and the dialog stays until the answer is there.
  await user.keyboard("{Enter}{Escape}");
  await screen.findByText("7KQ4-M2XHPD");
  expect(sent).toHaveLength(1);

  await user.dblClick(button("Buat kode lain"));
  await user.keyboard("{Escape}");
  await screen.findByText("B8TN-3WZ5JC");
  expect(screen.queryByText("7KQ4-M2XHPD")).not.toBeInTheDocument();
  expect(sent).toHaveLength(2);
});

test("with one outlet the press makes the code at once", async () => {
  const { user } = openDevices({ outlets: [sudirman], devices: [barTill] });
  const sent = answerCodes("7KQ4M2XHPD");

  await user.dblClick(await findButton("Hubungkan perangkat"));

  await screen.findByText("7KQ4-M2XHPD");
  expect(sent).toEqual([{ outletId: sudirman.id, body: {} }]);
});

test("counts down by the time that has passed here, whatever the clock says", async () => {
  const { user } = openDevices({ outlets: [sudirman], devices: [barTill] });
  answerCodes("7KQ4M2XHPD", "B8TN3WZ5JC");
  // Hours away from the one of the API.
  vi.setSystemTime("2026-12-20T04:00:00.000Z");
  await user.click(await findButton("Hubungkan perangkat"));

  await screen.findByText("Berlaku 10.00 lagi · hanya untuk satu perangkat");
  vi.setSystemTime("2026-12-20T04:09:01.000Z");
  await screen.findByText("Berlaku 0.59 lagi · hanya untuk satu perangkat");
  await user.tab();
  expect(button("Buat kode lain")).toHaveFocus();

  // The laptop slept.
  vi.setSystemTime("2026-12-20T07:00:00.000Z");
  await screen.findByText("Tidak berlaku lagi");
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Kode sudah lewat 10 menit. Buat kode baru.",
  );
  const expired = screen.getByRole("group", { name: /^7 K/ });
  expect(expired).toHaveFocus();
  expect(expired).toHaveAttribute("aria-disabled", "true");
  expect(button("Tutup")).toBeEnabled();

  await user.click(button("Buat kode baru"));
  await screen.findByText("B8TN-3WZ5JC");
  expect(screen.getByText(/^Berlaku 10\.00 lagi/)).toBeVisible();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("the ten minutes run from the press on, however slow the answer is", async () => {
  const { user } = openDevices({ outlets: [sudirman], devices: [barTill] });
  answerCodes("7KQ4M2XHPD");

  await user.click(await findButton("Hubungkan perangkat"));
  vi.setSystemTime("2026-12-20T07:33:00.000Z");

  await screen.findByText("Berlaku 9.00 lagi · hanya untuk satu perangkat");
});

test("connects a device again at its outlet", async () => {
  const { user } = openDevices();
  const sent = answerCodes("7KQ4M2XHPD");
  await choose(user, "Kasir bar", "Buat kode hubungkan ulang");

  await findDialog("Hubungkan ulang Kasir bar");
  expect(outletField()).toHaveTextContent(sudirman.name);
  await user.click(button("Buat kode"));

  await findDialog("Kode hubungkan ulang Kasir bar");
  expect(
    screen.getByText("Berlaku 10.00 lagi · hanya untuk Kasir bar"),
  ).toBeVisible();
  expect(sent).toEqual([
    { outletId: sudirman.id, body: { deviceId: barTill.id } },
  ]);

  await user.keyboard("{Escape}");
  await waitFor(() => expect(button("Aksi untuk Kasir bar")).toHaveFocus());
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("moves a device to another outlet, above its details", async () => {
  const { user, router } = openDevices({
    url: `/devices?deviceId=${frontTill.id}`,
  });
  const sent = answerCodes("7KQ4M2XHPD");
  await findDialog("Kasir depan");
  await user.click(await findButton("Buat kode hubungkan ulang"));
  await findDialog("Hubungkan ulang Kasir depan");
  await chooseOutlet(user, kemang.name);
  await user.click(button("Buat kode"));

  await screen.findByText("7KQ4-M2XHPD");
  expect(sent).toEqual([
    { outletId: kemang.id, body: { deviceId: frontTill.id } },
  ]);
  await user.click(button("Selesai"));

  const drawer = within(await findDialog("Kasir depan"));
  await waitFor(() =>
    expect(drawer.getByRole("heading", { name: "Perangkat" })).toHaveFocus(),
  );
  expect(router.state.location.search).toEqual({ deviceId: frontTill.id });
});

test("the way back takes the code away with the details", async () => {
  const { user, router, asked } = openDevices();
  answerCodes("7KQ4M2XHPD");
  await user.click(await screen.findByRole("link", { name: "Kasir bar" }));
  await user.click(await findButton("Buat kode hubungkan ulang"));
  await user.click(await findButton("Buat kode"));
  await screen.findByText("7KQ4-M2XHPD");
  const listsBefore = listRequests(asked).length;

  router.history.back();

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(document.body).not.toHaveTextContent("7KQ4");
  await waitFor(() =>
    expect(listRequests(asked)).toHaveLength(listsBefore + 1),
  );
});

test("a code needs an outlet", async () => {
  const { user } = openDevices();
  const sent = answerCodes();
  await user.click(await findButton("Hubungkan perangkat"));
  await user.click(await findButton("Buat kode"));

  await screen.findByText("Pilih outlet dulu.");
  await waitFor(() => expect(outletField()).toHaveFocus());
  await chooseOutlet(user, kemang.name);
  expect(screen.queryByText("Pilih outlet dulu.")).not.toBeInTheDocument();
  expect(sent).toEqual([]);
});

test("starts with the outlet of the filter", async () => {
  const { user } = openDevices({ url: `/devices?outletId=${kemang.id}` });
  await user.click(await findButton("Hubungkan perangkat"));

  await findDialog("Hubungkan perangkat");
  expect(outletField()).toHaveTextContent(kemang.name);
});

test("an outlet with a till for every letter takes no other", async () => {
  const { user } = openDevices({ url: `/devices?outletId=${kemang.id}` });
  const sent: unknown[] = [];
  apiServer.use(
    http.post(CODES, ({ params }) => {
      sent.push(params.outletId);
      return fail(409, "E-170006");
    }),
  );
  await user.click(await findButton("Hubungkan perangkat"));
  await user.click(await findButton("Buat kode"));

  const banner = await screen.findByRole("alert");
  expect(banner).toHaveTextContent("Outlet ini sudah punya 26 perangkat");
  expect(banner).toHaveTextContent(
    "Cabut akses perangkat yang tidak dipakai lagi dulu.",
  );
  await waitFor(() =>
    expect(button("Buat kode")).not.toHaveAttribute("aria-busy"),
  );
  expect(button("Buat kode")).toHaveAttribute("aria-disabled", "true");
  await user.click(button("Buat kode"));
  expect(sent).toEqual([kemang.id]);

  answerCodes("7KQ4M2XHPD");
  await chooseOutlet(user, sudirman.name);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await user.click(button("Buat kode"));
  await screen.findByText("7KQ4-M2XHPD");
});

test.each([
  { status: 409, code: "E-180004" },
  { status: 403, code: "E-180002" },
  { status: 404, code: "E-180001" },
] as const)(
  "says at the field that an outlet has gone: $code",
  async ({ status, code }) => {
    const { user, asked } = openDevices({
      url: `/devices?outletId=${kemang.id}`,
    });
    apiServer.use(http.post(CODES, () => fail(status, code)));
    await user.click(await findButton("Hubungkan perangkat"));
    const outletsBefore = asked.filter((path) => path.includes("/outlets?"));
    await user.click(await findButton("Buat kode"));

    await screen.findByText(
      "Outlet ini tidak bisa dipakai lagi. Pilih outlet lain.",
    );
    await waitFor(() => expect(outletField()).toHaveFocus());
    await waitFor(() =>
      expect(
        asked.filter((path) => path.includes("/outlets?")).length,
      ).toBeGreaterThan(outletsBefore.length),
    );
  },
);

test("an answer that got lost leaves the choice, and one more press sends again", async () => {
  const { user } = openDevices({ url: `/devices?outletId=${kemang.id}` });
  const sent = answerCodes("7KQ4M2XHPD");
  apiServer.use(http.post(CODES, () => HttpResponse.error(), { once: true }));
  await user.click(await findButton("Hubungkan perangkat"));
  await user.click(await findButton("Buat kode"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio.",
  );
  expect(outletField()).toHaveTextContent(kemang.name);
  await user.click(button("Buat kode"));
  await screen.findByText("7KQ4-M2XHPD");
  expect(sent).toHaveLength(1);
});

test("a code that cannot be replaced goes, because it may have ended", async () => {
  const { user } = openDevices();
  answerCodes("7KQ4M2XHPD");
  await choose(user, "Kasir bar", "Buat kode hubungkan ulang");
  await user.click(await findButton("Buat kode"));
  await screen.findByText("7KQ4-M2XHPD");
  apiServer.use(http.post(CODES, () => fail(500, "E-100001")));

  await user.click(button("Buat kode lain"));

  await screen.findByRole("alert");
  await findDialog("Hubungkan ulang Kasir bar");
  expect(document.body).not.toHaveTextContent("7KQ4");
  expect(outletField()).toHaveTextContent(sudirman.name);
});

test("closes when somebody else has revoked the device", async () => {
  const devices = [barTill];
  const { user } = openDevices({
    url: `/devices?deviceId=${barTill.id}`,
    devices,
  });
  apiServer.use(
    http.post(CODES, () => {
      devices[0] = {
        ...barTill,
        state: "revoked",
        revokedAt: minutesAgo(1),
      };
      return fail(403, "E-170005");
    }),
  );
  await findDialog("Kasir bar");
  await user.click(await findButton("Buat kode hubungkan ulang"));
  await user.click(await findButton("Buat kode"));

  expect(await screen.findByText("Akses Kasir bar dicabut")).toBeVisible();
  const drawer = within(await findDialog("Kasir bar"));
  await drawer.findByRole("heading", { name: "Akses dicabut" });
  expect(
    drawer.queryByRole("button", { name: "Buat kode hubungkan ulang" }),
  ).not.toBeInTheDocument();
});

test("a business that may only read connects its own devices again, and no new one", async () => {
  const { user } = openDevices({
    user: readOnly,
  });
  const sent = answerCodes("7KQ4M2XHPD");
  const connect = await findButton("Hubungkan perangkat");
  await screen.findByRole("link", { name: "Kasir bar" });
  expect(connect).toHaveAccessibleDescription(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );
  await user.click(connect);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  await choose(user, "Kasir bar", "Buat kode hubungkan ulang");
  await user.click(await findButton("Buat kode"));
  await screen.findByText("7KQ4-M2XHPD");
  expect(sent).toHaveLength(1);
});

test("a new device waits when the subscription has just ended", async () => {
  const { user } = openDevices({ outlets: [sudirman], devices: [barTill] });
  apiServer.use(http.post(CODES, () => fail(403, "E-100010")));
  await user.click(await findButton("Hubungkan perangkat"));

  const banner = await screen.findByRole("alert");
  expect(banner).toHaveTextContent("Kode belum dibuat");
  expect(banner).toHaveTextContent(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );
});

test("a role that cannot connect devices sees no way to it", async () => {
  const { user } = openDevices({
    user: { permissions: without("devices.manage") },
  });
  await user.click(await findButton("Aksi untuk Kasir bar"));

  expect(
    (await screen.findAllByRole("menuitem")).map((item) => item.textContent),
  ).toEqual(["Lihat detail"]);
  await user.click(screen.getByRole("menuitem"));
  await findDialog("Kasir bar");
  expect(
    screen.queryByRole("button", { name: /^(Hubungkan|Buat kode)/ }),
  ).not.toBeInTheDocument();
});

test("the first device is connected from the empty list", async () => {
  const { user } = openDevices({ devices: [] });
  const sent = answerCodes("7KQ4M2XHPD");
  await screen.findByRole("heading", {
    name: "Hubungkan perangkat kasir pertamamu",
  });
  const [header, first] = screen.getAllByRole("button", {
    name: "Hubungkan perangkat",
  });
  expect(header).toBeEnabled();

  await user.click(first);
  await findDialog("Hubungkan perangkat");
  await chooseOutlet(user, kemang.name);
  await user.click(button("Buat kode"));
  await screen.findByText("7KQ4-M2XHPD");
  expect(sent).toHaveLength(1);
});
