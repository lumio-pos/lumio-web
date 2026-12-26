import { screen, waitFor } from "@testing-library/react";
import { http } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import type { Outlet } from "../../lib/api/generated/model/index.valibot.ts";
import type { ErrorCode } from "../../lib/api/request.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { now } from "../../testing/now.ts";
import { bintaro, kemang, sudirman } from "../../testing/outlets.ts";
import { allPermissions, without } from "../../testing/permissions.ts";
import { receiptSettings } from "../../testing/receipt-settings.ts";
import { session } from "../../testing/session.ts";
import { openReceipt } from "../../testing/settings.ts";

const path = "/api/outlets/:outletId/receipt-settings";
const header = () => screen.getByRole("textbox", { name: "Teks atas struk" });
const footer = () => screen.getByRole("textbox", { name: "Teks bawah struk" });
const narrow = () => screen.getByRole("radio", { name: "Kertas kecil" });
const wide = () => screen.getByRole("radio", { name: "Kertas lebar" });
const ticket = () =>
  screen.getByRole("checkbox", { name: "Cetak tiket pesanan setelah struk" });
const save = () => screen.getByRole("button", { name: "Simpan" });
const outletField = () => screen.queryByRole("button", { name: /Outlet$/ })!;
const question = () => screen.queryByRole("alertdialog");
const sample = () => screen.getByRole("region", { name: "Contoh struk" });
/** What is printed, line by line. An amount has a blank that does not break. */
const printed = () =>
  [...sample().querySelectorAll("p, dl > div")].map(({ textContent }) =>
    textContent.replaceAll("\u00a0", " "),
  );

/** Opens the page and waits for the form. */
async function openForm(options: Parameters<typeof openReceipt>[0] = {}) {
  const page = openReceipt(options);
  await screen.findByRole("textbox", { name: "Teks atas struk" });
  return page;
}

function openTwo(options: Parameters<typeof openReceipt>[0] = {}) {
  return openForm({
    settings: [
      [kemang, { headerText: "Kemang", footerText: null }],
      [sudirman, {}],
    ],
    ...options,
  });
}

async function choose(
  { user }: Awaited<ReturnType<typeof openForm>>,
  { name }: Outlet,
) {
  await user.click(outletField());
  await user.click(screen.getByRole("option", { name }));
}

function refuse(status: number, code: ErrorCode, field?: string) {
  apiServer.use(http.put(path, () => fail(status, code, { field })));
}

test("shows what the outlet prints, and an example of it", async () => {
  await openForm();

  expect(header()).toHaveValue("Kopi Senja · Jl. Jend. Sudirman No. 12");
  expect(header()).toHaveAccessibleDescription(
    "Boleh beberapa baris, paling banyak 300 karakter.",
  );
  expect(footer()).toHaveValue("Terima kasih! Wi-Fi: kopisenja2026");
  expect(narrow()).toBeChecked();
  expect(narrow()).toHaveAccessibleDescription(
    "58 mm Printer Bluetooth genggam",
  );
  expect(wide()).toHaveAccessibleDescription("80 mm Printer kasir meja");
  expect(ticket()).toBeChecked();
  expect(ticket()).toHaveAccessibleDescription(
    "Slip kedua untuk dapur atau barista. Nomor pesanan tetap ada walau tiket dimatikan.",
  );
  expect(
    screen.getByText(
      "Diatur per outlet. Tablet memakai perubahan setelah sinkron.",
    ),
  ).toBeInTheDocument();
  expect(printed()).toEqual([
    "Kopi Senja · Jl. Jend. Sudirman No. 12",
    "20 Des 2026 · 14.32 · A-0042",
    "2× Es Kopi SusuRp 40.000",
    "1× Croissant CokelatRp 25.000",
    "SubtotalRp 65.000",
    "PBJT 10%Rp 6.500",
    "TotalRp 71.500",
    "TunaiRp 100.000",
    "KembaliRp 28.500",
    "Terima kasih! Wi-Fi: kopisenja2026",
    "Pratinjau perkiraan. Hasil cetak tergantung printer.",
  ]);
  await waitFor(() =>
    expect(document.title).toBe("Struk · Pengaturan · Lumio"),
  );
});

test("the example follows each key, line breaks included", async () => {
  const { user } = await openForm();

  await user.clear(header());
  expect(printed()[0]).toBe("20 Des 2026 · 14.32 · A-0042");
  await user.type(header(), "Kopi Senja{Enter}Jl. Sudirman");
  await user.type(footer(), "!");

  expect(printed()[0]).toBe("Kopi Senja\nJl. Sudirman");
  expect(printed().at(-2)).toBe("Terima kasih! Wi-Fi: kopisenja2026!");
});

test("saves all of it for this outlet", async () => {
  const { user, sent } = await openForm();

  await user.clear(header());
  await user.type(header(), "Kopi Senja{Enter}Jl. Sudirman");
  await user.click(wide());
  await user.click(ticket());
  await user.click(save());

  expect(
    await screen.findByText("Pengaturan struk Kopi Senja · Sudirman tersimpan"),
  ).toBeInTheDocument();
  expect(sent).toEqual([
    [
      sudirman.id,
      {
        headerText: "Kopi Senja\nJl. Sudirman",
        footerText: "Terima kasih! Wi-Fi: kopisenja2026",
        paperWidth: "mm80",
        orderTicketEnabled: false,
      },
    ],
  ]);
  expect(printed()[0]).toBe("Kopi Senja\nJl. Sudirman");

  // Nothing is left to lose.
  await user.click(screen.getByRole("link", { name: "Usaha" }));
  expect(question()).not.toBeInTheDocument();
});

test("a text of blanks prints nothing, and a tab is a blank", async () => {
  const { user, sent } = await openForm();

  await user.clear(header());
  await user.type(header(), "  {Enter} ");
  expect(printed()[0]).toBe("20 Des 2026 · 14.32 · A-0042");
  await user.clear(footer());
  await user.click(footer());
  await user.paste("Buka\t08.00");
  await user.click(save());

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0][1]).toMatchObject({
    headerText: null,
    footerText: "Buka 08.00",
  });
  await waitFor(() => expect(header()).toHaveValue(""));
});

test("counts a character of two units once, as the API does", async () => {
  const { user, sent } = await openForm();
  const cup = "\u{1F9CB}";

  await user.clear(header());
  await user.click(header());
  await user.paste(cup.repeat(301));
  await user.click(save());
  expect(header()).toHaveAccessibleDescription(
    "Teks terlalu panjang. Pakai maksimal 300 karakter.",
  );
  expect(header()).toHaveFocus();
  expect(sent).toEqual([]);

  await user.clear(header());
  await user.paste(cup.repeat(300));
  await user.click(save());
  await waitFor(() =>
    expect(sent).toMatchObject([
      [sudirman.id, { headerText: cup.repeat(300) }],
    ]),
  );
});

test("what somebody else changed meanwhile stays, and shows after the save", async () => {
  const { user, sent, meanwhile } = await openForm();
  await user.type(header(), "!");
  meanwhile(sudirman, { footerText: "Sampai jumpa", paperWidth: "mm80" });

  await user.click(save());

  await waitFor(() => expect(footer()).toHaveValue("Sampai jumpa"));
  expect(sent).toEqual([
    [
      sudirman.id,
      {
        headerText: "Kopi Senja · Jl. Jend. Sudirman No. 12!",
        footerText: "Sampai jumpa",
        paperWidth: "mm80",
        orderTicketEnabled: true,
      },
    ],
  ]);
  expect(wide()).toBeChecked();
});

test("keeps the input after a lost answer, and an old text goes out again", async () => {
  const { user, sent } = await openForm();
  apiServer.use(http.put(path, () => Response.error(), { once: true }));
  await user.type(header(), "!");
  await user.click(save());
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Tidak bisa terhubung ke Lumio.");
  expect(header()).toHaveValue("Kopi Senja · Jl. Jend. Sudirman No. 12!");

  await user.type(header(), "{Backspace}");
  await user.click(save());

  await screen.findByText("Pengaturan struk Kopi Senja · Sudirman tersimpan");
  expect(sent).toMatchObject([
    [sudirman.id, { headerText: "Kopi Senja · Jl. Jend. Sudirman No. 12" }],
  ]);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("sends nothing when what is stored now cannot be read", async () => {
  const { user, sent } = await openForm();
  apiServer.use(http.get(path, () => fail(400, "E-100008"), { once: true }));

  await user.type(header(), "!");
  await user.click(save());

  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(sent).toEqual([]);
  expect(header()).toHaveValue("Kopi Senja · Jl. Jend. Sudirman No. 12!");
});

test("a refused text is named at the field", async () => {
  const { user } = await openForm();
  refuse(400, "E-100005", "footerText");

  await user.type(footer(), "!");
  await user.click(save());

  await waitFor(() =>
    expect(footer()).toHaveAccessibleDescription(
      "Tulisan ini tidak bisa dipakai. Tulis ulang.",
    ),
  );
  expect(footer()).toHaveFocus();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("an outlet that was archived meanwhile stays until its text is dropped", async () => {
  const { user, untilIdle } = await openTwo();
  await user.type(header(), "!");
  refuse(409, "E-180004");
  apiServer.use(
    http.get("/api/outlets", () =>
      ok([{ ...kemang, isActive: false }, sudirman], { total: 2 }),
    ),
  );

  await user.click(save());

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Pengaturan struk belum tersimpan");
  expect(alert).toHaveTextContent(
    "Outlet ini sudah diarsipkan, jadi pengaturannya tidak bisa diubah.",
  );
  await untilIdle();
  expect(outletField()).toHaveTextContent("Kopi Senja · Kemang");
  expect(header()).toHaveValue("Kemang!");

  await user.click(outletField());
  await user.click(
    screen.getByRole("option", { name: "Kopi Senja · Sudirman" }),
  );
  await user.click(screen.getByRole("button", { name: "Buang" }));

  await waitFor(() =>
    expect(header()).toHaveValue("Kopi Senja · Jl. Jend. Sudirman No. 12"),
  );
  // One is no choice.
  expect(outletField()).not.toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("each outlet has its own, and the chosen one stands in the address", async () => {
  const page = await openTwo();
  const { user, router, sent } = page;
  expect(outletField()).toHaveTextContent("Kopi Senja · Kemang");
  expect(header()).toHaveValue("Kemang");
  expect(footer()).toHaveValue("");

  await choose(page, sudirman);

  await waitFor(() =>
    expect(header()).toHaveValue("Kopi Senja · Jl. Jend. Sudirman No. 12"),
  );
  expect(printed()[0]).toBe("Kopi Senja · Jl. Jend. Sudirman No. 12");
  expect(outletField()).toHaveFocus();
  expect(router.state.location.search).toEqual({ outletId: sudirman.id });

  await user.type(header(), "!");
  await user.click(save());
  await waitFor(() => expect(sent.map(([id]) => id)).toEqual([sudirman.id]));
});

test("asks before another outlet takes the place of unsaved input", async () => {
  const page = await openTwo();
  const { user, sent } = page;
  await user.type(header(), "!");

  await choose(page, sudirman);
  await user.click(screen.getByRole("button", { name: "Lanjut mengisi" }));
  expect(header()).toHaveValue("Kemang!");
  expect(printed()[0]).toBe("Kemang!");
  expect(outletField()).toHaveTextContent("Kopi Senja · Kemang");

  await choose(page, sudirman);
  await user.click(screen.getByRole("button", { name: "Buang" }));
  await waitFor(() =>
    expect(header()).toHaveValue("Kopi Senja · Jl. Jend. Sudirman No. 12"),
  );
  await choose(page, kemang);
  await waitFor(() => expect(header()).toHaveValue("Kemang"));
  expect(printed()[0]).toBe("Kemang");
  expect(sent).toEqual([]);
});

test("Buang on the way back to the same page brings the saved texts back", async () => {
  const { user, router } = await openForm({
    url: `/settings/receipt?outletId=${sudirman.id}`,
  });
  await user.type(header(), "!");

  await user.click(screen.getByRole("link", { name: "Struk" }));
  await user.click(screen.getByRole("button", { name: "Buang" }));

  await waitFor(() =>
    expect(header()).toHaveValue("Kopi Senja · Jl. Jend. Sudirman No. 12"),
  );
  expect(printed()[0]).toBe("Kopi Senja · Jl. Jend. Sudirman No. 12");
  expect(router.state.location.href).toBe("/settings/receipt");
});

test("an outlet that comes first later does not take the place of typed text", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now });
  onTestFinished(() => void vi.useRealTimers());
  const { user, comeBackAt } = await openForm();
  await user.type(header(), "!");
  apiServer.use(
    http.get("/api/outlets", () => ok([bintaro, sudirman], { total: 2 })),
  );

  await comeBackAt("2026-12-20T07:40:00.000Z");

  await waitFor(() =>
    expect(outletField()).toHaveTextContent("Kopi Senja · Sudirman"),
  );
  expect(header()).toHaveValue("Kopi Senja · Jl. Jend. Sudirman No. 12!");
});

test("what was typed stays when the person gets one more outlet", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now });
  onTestFinished(() => void vi.useRealTimers());
  const { released, release } = hold();
  const { user, asked, comeBackAt } = await openForm();
  await user.type(header(), "!");
  const outletIds = [bintaro.id, sudirman.id];
  apiServer.use(
    http.get("/api/auth/get-session", () =>
      ok(session({ permissions: allPermissions, outletIds })),
    ),
    http.get("/api/outlets", async () => {
      await released;
      return ok([bintaro, sudirman], { total: 2 });
    }),
  );

  await comeBackAt("2026-12-20T07:33:00.000Z");

  await waitFor(() =>
    expect(asked.some((url) => url.startsWith("/api/outlets?"))).toBe(true),
  );
  expect(header()).toHaveValue("Kopi Senja · Jl. Jend. Sudirman No. 12!");
  release();
  await waitFor(() =>
    expect(outletField()).toHaveTextContent("Kopi Senja · Sudirman"),
  );
  expect(header()).toHaveValue("Kopi Senja · Jl. Jend. Sudirman No. 12!");
});

test("names the outlet that the person has lost meanwhile", async () => {
  const { user } = await openTwo();
  await user.type(header(), "!");
  refuse(403, "E-180002");
  apiServer.use(
    // The read before the save is refused already.
    http.get<{ outletId: string }>(path, ({ params: { outletId } }) =>
      outletId === kemang.id
        ? fail(403, "E-180002")
        : ok(receiptSettings(outletId)),
    ),
    http.get("/api/auth/get-session", () =>
      ok(session({ permissions: allPermissions, outletIds: [sudirman.id] })),
    ),
    http.get("/api/outlets", () => ok([sudirman], { total: 1 })),
  );

  await user.click(save());

  await screen.findByText("Kamu tidak lagi bekerja di Kopi Senja · Kemang.");
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Pengaturan struk belum tersimpan",
  );
  // The one that is left, with nothing of what was typed for the other.
  await waitFor(() =>
    expect(header()).toHaveValue("Kopi Senja · Jl. Jend. Sudirman No. 12"),
  );
  await user.type(header(), "!");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("asks for nothing of an outlet of others", async () => {
  const { asked } = openReceipt({
    url: `/settings/receipt?outletId=${bintaro.id}`,
  });

  expect(
    await screen.findByText("Kamu tidak punya akses ke outlet ini"),
  ).toBeInTheDocument();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  expect(asked.filter((url) => url.includes("receipt-settings"))).toEqual([]);
});

test("nothing can be changed, left or sent twice while it is saved", async () => {
  const { user, router, sent } = await openForm();
  const { released, release } = hold();
  let requests = 0;
  apiServer.use(
    http.put(path, async () => {
      requests += 1;
      await released;
      return undefined;
    }),
  );
  await user.type(header(), "!");
  await user.click(save());
  await waitFor(() => expect(requests).toBe(1));

  await user.click(screen.getByRole("button", { name: /Simpan/ }));
  await user.type(header(), "?");
  await user.click(screen.getByRole("link", { name: "Usaha" }));

  expect(question()).not.toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/settings/receipt");
  release();
  await screen.findByText("Pengaturan struk Kopi Senja · Sudirman tersimpan");
  expect(requests).toBe(1);
  expect(sent).toHaveLength(1);
  expect(header()).toHaveValue("Kopi Senja · Jl. Jend. Sudirman No. 12!");
});

test("a role that may only look sees all of it and no button", async () => {
  await openForm({ permissions: without("receipt-settings.manage") });

  expect(header()).toHaveAttribute("readonly");
  expect(footer()).toHaveAttribute("readonly");
  expect(narrow()).toBeChecked();
  expect(
    screen.queryByRole("button", { name: "Simpan" }),
  ).not.toBeInTheDocument();
  expect(printed()[0]).toBe("Kopi Senja · Jl. Jend. Sudirman No. 12");
});

test("in a business that no longer pays the button says why", async () => {
  await openForm({
    subscriptionStatus: {
      state: "read_only",
      sellingAllowed: false,
      stateEndsAt: null,
      changedAt: "2026-12-19T09:00:00.000Z",
      suspendedAt: null,
    },
  });

  expect(header()).toHaveAttribute("readonly");
  expect(save()).toHaveAccessibleDescription(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );
});

test("a role that does not see outlets has no way in", async () => {
  const { asked } = openReceipt({ permissions: without("outlets.view") });

  expect(
    await screen.findByText("Kamu tidak punya akses ke Struk"),
  ).toBeInTheDocument();
  expect(asked.filter((url) => url.startsWith("/api/outlets"))).toEqual([]);
});

test("shows no field and no example before the saved settings are there", async () => {
  const { released, release } = hold();
  openReceipt();
  apiServer.use(
    http.get(path, async () => {
      await released;
      return ok(receiptSettings(sudirman.id, { headerText: "Baru" }));
    }),
  );

  await screen.findByRole("region", { name: "Struk dan tiket pesanan" });
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Simpan" })).toBeNull();
  expect(printed()).toEqual([]);

  release();
  expect(
    await screen.findByRole("textbox", { name: "Teks atas struk" }),
  ).toHaveValue("Baru");
});

test("settings that could not be read give no form, and Coba lagi asks again", async () => {
  const { user } = openReceipt();
  apiServer.use(http.get(path, () => fail(400, "E-100008"), { once: true }));

  expect(
    await screen.findByText("Pengaturan struk belum bisa dibuka"),
  ).toBeInTheDocument();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Simpan" })).toBeNull();
  expect(screen.queryByRole("region", { name: "Contoh struk" })).toBeNull();

  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(
    await screen.findByRole("textbox", { name: "Teks atas struk" }),
  ).toHaveValue("Kopi Senja · Jl. Jend. Sudirman No. 12");
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Struk dan tiket pesanan" }),
    ).toHaveFocus(),
  );
});

test("the outlets that could not be read can be asked again", async () => {
  const { user } = openReceipt();
  apiServer.use(
    http.get("/api/outlets", () => fail(400, "E-100008"), { once: true }),
  );

  expect(
    await screen.findByText("Daftar outlet belum bisa dibuka"),
  ).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Coba lagi" }));

  expect(
    await screen.findByRole("textbox", { name: "Teks atas struk" }),
  ).toBeInTheDocument();
});

test("says that there is no outlet yet", async () => {
  openReceipt({ settings: [] });

  expect(await screen.findByText("Belum ada outlet")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Simpan" })).toBeNull();
  expect(screen.queryByRole("region", { name: "Contoh struk" })).toBeNull();
});

test("a text that was put back leaves nothing behind", async () => {
  const page = await openTwo();
  const { user, meanwhile } = page;
  await user.type(header(), "!{Backspace}");
  await choose(page, sudirman);
  expect(question()).not.toBeInTheDocument();
  await waitFor(() =>
    expect(header()).toHaveValue("Kopi Senja · Jl. Jend. Sudirman No. 12"),
  );
  meanwhile(kemang, { headerText: "Baru" });

  await choose(page, kemang);

  await waitFor(() => expect(header()).toHaveValue("Baru"));
  expect(printed()[0]).toBe("Baru");
});

test("a role that has just lost the right keeps the text and the button", async () => {
  const { user, untilIdle } = await openForm();
  refuse(403, "E-110011");
  apiServer.use(
    http.get("/api/auth/get-session", () =>
      ok(
        session({
          permissions: without("receipt-settings.manage"),
          outletIds: [sudirman.id],
        }),
      ),
    ),
  );
  await user.type(header(), "!");
  await user.click(save());

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Isianmu tetap ada di sini.",
  );
  await untilIdle();
  expect(header()).toHaveValue("Kopi Senja · Jl. Jend. Sudirman No. 12!");
  expect(save()).toBeInTheDocument();
});
