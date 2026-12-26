import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, test, vi } from "vitest";
import type {
  Outlet,
  OutletUpdate,
} from "../../lib/api/generated/model/index.valibot.ts";
import type { ErrorCode } from "../../lib/api/request.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { openOutlets } from "../../testing/open-outlets.ts";
import {
  bintaro,
  denpasar,
  kemang,
  nusantara,
  senjaBali,
  sudirman,
  withPrefix,
} from "../../testing/outlets.ts";

const button = (name: string) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByRole("textbox", { name });
const select = (label: string) =>
  screen.getByRole("button", { name: new RegExp(`${label}$`) });
const form = (name: string) => screen.queryByRole("dialog", { name });
const title = () => screen.getByRole("heading", { level: 1 });

async function choose(user: UserEvent, label: string, option: string) {
  await user.click(select(label));
  await user.click(screen.getByRole("option", { name: option }));
}

/**
 * Opens the form of an outlet, and stores a change the way the API does. The
 * first answers can get lost.
 */
async function openForm(
  outlet: Outlet,
  {
    lostAnswers = 0,
    ...options
  }: Parameters<typeof openOutlets>[0] & { lostAnswers?: number } = {},
) {
  const outlets = [outlet];
  const page = openOutlets({ outlets, ...options });
  const sent: OutletUpdate[] = [];
  apiServer.use(
    http.patch<never, OutletUpdate>(
      `/api/outlets/${outlet.id}`,
      async ({ request }) => {
        const changes = await request.json();
        sent.push(changes);
        outlets[0] = { ...outlets[0], ...changes };
        return sent.length <= lostAnswers
          ? HttpResponse.error()
          : ok(outlets[0]);
      },
    ),
  );
  await page.user.click(
    await screen.findByRole("button", { name: `Aksi untuk ${outlet.name}` }),
  );
  await page.user.click(screen.getByRole("menuitem", { name: "Ubah" }));
  await waitFor(() => expect(field("Nama outlet")).toHaveFocus());
  return { ...page, sent };
}

function refuse(status: number, code: ErrorCode, field?: string) {
  apiServer.use(
    http.patch("/api/outlets/:outletId", () => fail(status, code, { field })),
  );
}

test("sends only what differs, and the list shows it", async () => {
  const { user, sent } = await openForm(sudirman);
  expect(form(sudirman.name)).toBeInTheDocument();
  expect(field("Alamat")).toHaveValue(sudirman.address);
  expect(field("Nomor telepon")).toHaveValue(sudirman.phone);
  expect(select("Badan usaha")).toHaveTextContent(nusantara.name);

  await user.clear(field("Nama outlet"));
  await user.keyboard("Kopi Senja · SCBD");
  // Typed and taken back is no change.
  await user.type(field("Alamat"), "1{Backspace}");
  await user.clear(field("Nomor telepon"));
  await user.click(button("Simpan"));

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([{ name: "Kopi Senja · SCBD", phone: null }]);
  expect(
    await screen.findByRole("rowheader", { name: /SCBD/ }),
  ).toBeInTheDocument();
  await waitFor(() => expect(title()).toHaveFocus());
});

test("can take the outlet out of its legal entity or into another", async () => {
  const { user, sent } = await openForm(sudirman);

  await choose(user, "Badan usaha", "Tidak ada (opsional)");
  await user.click(button("Simpan"));
  await waitFor(() => expect(sent).toEqual([{ legalEntityId: null }]));

  await user.click(
    await screen.findByRole("button", { name: `Aksi untuk ${sudirman.name}` }),
  );
  await user.click(screen.getByRole("menuitem", { name: "Ubah" }));
  await choose(user, "Badan usaha", senjaBali.name);
  await user.click(button("Simpan"));
  await waitFor(() => expect(sent).toHaveLength(2));
  expect(sent[1]).toEqual({ legalEntityId: senjaBali.id });
});

test("with nothing changed it sends nothing and closes", async () => {
  const { user, sent } = await openForm(sudirman);

  await user.click(button("Simpan"));

  await waitFor(() => expect(form(sudirman.name)).not.toBeInTheDocument());
  expect(sent).toEqual([]);
  expect(screen.queryByText("Perubahan disimpan")).not.toBeInTheDocument();
});

test("a change that was stored without an answer can be taken back", async () => {
  const { user, sent } = await openForm(sudirman, { lostAnswers: 1 });
  await user.type(field("Nama outlet"), " 2{Enter}");
  await screen.findByRole("alert");

  await user.type(field("Nama outlet"), "{Backspace}{Backspace}{Enter}");

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([
    { name: `${sudirman.name} 2` },
    { name: sudirman.name },
  ]);
  expect(await screen.findByTitle(sudirman.name)).toBeInTheDocument();
});

test("tells from when another cut-off counts, before it is saved", async () => {
  // Sunday the 20th at 14.32 in Jakarta.
  const { user } = await openForm(sudirman);
  const text = () => screen.queryByText(/Berlaku mulai/);
  expect(text()).not.toBeInTheDocument();

  await choose(user, "Pergantian hari bisnis", "03.00");
  expect(text()).toHaveTextContent(
    "Berlaku mulai 21 Des 2026 pukul 03.00. Penjualan sebelumnya tetap di tanggalnya.",
  );
  await choose(user, "Zona waktu", "WIT · Maluku dan Papua");
  // The 21st starts in Jakarta at midnight, which is 02.00 in Jayapura.
  expect(text()).toHaveTextContent("21 Des 2026 pukul 03.00");
  await choose(user, "Pergantian hari bisnis", "00.00");
  // At 02.00 the day of the 21st has started there already.
  expect(text()).toHaveTextContent("22 Des 2026 pukul 00.00");

  await choose(
    user,
    "Zona waktu",
    "WIB · Jakarta, Sumatra, Jawa, Kalimantan Barat dan Tengah",
  );
  expect(text()).not.toBeInTheDocument();
});

test("a form that stays open past a change of day tells the later date", async () => {
  const { user } = await openForm(sudirman);
  await choose(user, "Pergantian hari bisnis", "03.00");
  const { parentElement: banner } = screen.getByText(/21 Des 2026/);
  expect(banner?.closest("[role=status]")).toBeInTheDocument();

  // The 21st at 00.01 in Jakarta: its day has started without the change.
  vi.setSystemTime("2026-12-20T17:01:00.000Z");

  expect(
    await screen.findByText(
      /^Berlaku mulai 22 Des 2026 pukul 03\.00\./,
      undefined,
      { timeout: 3000 },
    ),
  ).toBeInTheDocument();
});

test("a change that waits is told, and another one has no date", async () => {
  const waiting = {
    ...denpasar,
    businessDayCutoff: "03:00",
    businessDayEffectiveFrom: "2026-12-20T19:00:00.000Z",
  };
  const { user } = await openForm(waiting);
  expect(
    screen.getByText(
      "Perubahan terakhir berlaku mulai 21 Des 2026 pukul 03.00. Penjualan sebelumnya tetap di tanggalnya.",
    ),
  ).toBeInTheDocument();

  await choose(user, "Pergantian hari bisnis", "05.00");

  // The API does not say which day is in force until then.
  expect(
    screen.getByText(
      "Berlaku mulai pergantian hari berikutnya. Penjualan sebelumnya tetap di tanggalnya.",
    ),
  ).toBeInTheDocument();
});

test("keeps a cut-off that this form does not offer", async () => {
  const { user, sent } = await openForm({
    ...sudirman,
    businessDayCutoff: "22:30",
  });
  expect(select("Pergantian hari bisnis")).toHaveTextContent("22.30");

  await user.click(select("Pergantian hari bisnis"));
  expect(screen.getAllByRole("option").at(-1)).toHaveTextContent("22.30");
  await user.keyboard("{Escape}");
  await user.type(field("Nama outlet"), " 2");
  await user.click(button("Simpan"));

  await waitFor(() => expect(sent).toEqual([{ name: `${sudirman.name} 2` }]));
});

test.each<{ status: number; code: ErrorCode; text: string }>([
  {
    status: 403,
    code: "E-110011",
    text: "Peranmu tidak lagi bisa mengubah outlet. Isianmu tetap ada di sini. Minta pemilik usaha mengubah peranmu, lalu tekan Simpan lagi.",
  },
  {
    status: 403,
    code: "E-100010",
    text: "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  },
  {
    status: 409,
    code: "E-180004",
    text: "Outlet ini sudah diarsipkan, jadi tidak bisa diubah lagi.",
  },
])(
  "says why it was refused with $code and keeps what was typed",
  async ({ status, code, text }) => {
    const { user } = await openForm(sudirman);
    refuse(status, code);

    await user.type(field("Nama outlet"), " 2{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      `Outlet belum tersimpan${text}`,
    );
    expect(field("Nama outlet")).toHaveValue(`${sudirman.name} 2`);
  },
);

test("an outlet that somebody else has archived shows so in the list", async () => {
  const outlets = [denpasar, kemang];
  const { user } = await openForm(denpasar, { outlets });
  apiServer.use(
    http.patch("/api/outlets/:outletId", () => {
      outlets[0] = { ...denpasar, isActive: false };
      return fail(409, "E-180004");
    }),
  );
  await user.type(field("Nama outlet"), " 2{Enter}");
  await screen.findByRole("alert");

  await user.click(button("Batal"));
  await user.click(button("Buang"));

  const row = await screen.findByRole("row", { name: /Denpasar/ });
  await waitFor(() => expect(row).toHaveTextContent("Diarsipkan"));
});

test("a zone and a cut-off that cannot go together are said on the cut-off", async () => {
  const { user } = await openForm(denpasar);
  refuse(400, "E-100005", "businessDayCutoff");
  await choose(user, "Pergantian hari bisnis", "03.00");
  await user.click(button("Simpan"));

  const cutoff = select("Pergantian hari bisnis");
  await waitFor(() => expect(cutoff).toHaveFocus());
  expect(cutoff).toHaveAccessibleDescription(
    "Zona waktu dan jam ini tidak bisa diubah bersamaan. Simpan zona waktunya dulu, lalu ubah jamnya setelah berlaku.",
  );
});

test("a legal entity that is gone is said on its field", async () => {
  const { user } = await openForm(denpasar);
  refuse(400, "E-100005", "legalEntityId");
  await choose(user, "Badan usaha", senjaBali.name);
  await user.click(button("Simpan"));

  await waitFor(() => expect(select("Badan usaha")).toHaveFocus());
  expect(select("Badan usaha")).toHaveAccessibleDescription(
    "Badan usaha ini tidak ada lagi. Pilih yang lain.",
  );
});

test("without the legal entities the rest can be changed", async () => {
  const page = openOutlets({ outlets: [kemang] });
  apiServer.use(http.get("/api/legal-entities", () => fail(403, "E-110011")));
  await page.user.click(
    await screen.findByRole("button", { name: `Aksi untuk ${kemang.name}` }),
  );
  await page.user.click(screen.getByRole("menuitem", { name: "Ubah" }));

  const legalEntity = select("Badan usaha");
  expect(legalEntity).toHaveTextContent("Belum termuat");
  await waitFor(() =>
    expect(legalEntity).toHaveAccessibleDescription(
      "Badan usaha belum termuat, jadi belum bisa diubah.",
    ),
  );
  expect(legalEntity).toHaveAttribute("aria-disabled", "true");
  expect(field("Nama outlet")).not.toHaveAttribute("readonly");
});

test("a legal entity that is not in the list yet is no empty field", async () => {
  await openForm(sudirman, { legalEntities: [senjaBali] });

  expect(select("Badan usaha")).toHaveTextContent("Belum termuat");
});

test("a change that takes the outlet out of the filtered list leaves the title in focus", async () => {
  const { user } = await openForm(kemang, {
    url: `/outlets?legalEntityId=${nusantara.id}`,
  });

  await choose(user, "Badan usaha", "Tidak ada (opsional)");
  await user.click(button("Simpan"));

  expect(
    await screen.findByRole("heading", { name: "Outlet tidak ditemukan" }),
  ).toBeInTheDocument();
  await waitFor(() => expect(title()).toHaveFocus());
  expect(within(screen.getByRole("table")).queryByText(kemang.name)).toBeNull();
});

const prefixField = () => field("Awalan nomor nota");
const sharedNote = () => screen.queryByText(/juga memakai awalan ini/);

test("sets the front of receipt numbers in capitals, with an example", async () => {
  const { user, sent } = await openForm(withPrefix(sudirman, null));
  expect(prefixField()).toHaveValue("");
  expect(prefixField()).toHaveAccessibleDescription(
    "Contoh: FUTURA-A-000001. Kalau kosong, tablet membuatnya dari nama outlet. Nota lama tidak berubah. Tablet memakai awalan baru setelah tersambung lagi.",
  );

  await user.type(prefixField(), " sdr/01 ");
  expect(prefixField()).toHaveAccessibleDescription(
    /^Contoh: SDR\/01-A-000001\./,
  );
  await user.click(button("Simpan"));

  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
  expect(sent).toEqual([{ receiptPrefix: "SDR/01" }]);
});

test.each(["", "  "])(
  "the front of receipt numbers left as %j is cleared",
  async (blank) => {
    const { user, sent } = await openForm(withPrefix(sudirman, "SDR"));
    expect(prefixField()).toHaveValue("SDR");

    await user.clear(prefixField());
    if (blank) await user.type(prefixField(), blank);
    await user.click(button("Simpan"));

    await waitFor(() => expect(sent).toEqual([{ receiptPrefix: null }]));
  },
);

test.each([null, "SDR"])(
  "a change of the name leaves the front of receipt numbers %j out",
  async (prefix) => {
    const { user, sent } = await openForm(withPrefix(sudirman, prefix));

    await user.type(field("Nama outlet"), " 2{Enter}");

    await waitFor(() => expect(sent).toEqual([{ name: `${sudirman.name} 2` }]));
  },
);

const wrongCharacter =
  "Awalan hanya boleh berisi huruf A sampai Z, angka, dan tanda - / .";
const wrongSign =
  "Tanda - / . hanya boleh satu per satu di antara huruf atau angka.";

test.each([
  {
    typed: "ABCDEFGHIJKLM",
    text: "Awalan terlalu panjang. Pakai maksimal 12 karakter.",
  },
  { typed: "KOPI SDR", text: wrongCharacter },
  { typed: "KOPI_1", text: wrongCharacter },
  { typed: "-SDR", text: wrongSign },
  { typed: "SDR.", text: wrongSign },
  { typed: "SDR-/1", text: wrongSign },
])("refuses the front $typed before it is sent", async ({ typed, text }) => {
  const { user, sent } = await openForm(withPrefix(sudirman, null));

  await user.type(prefixField(), `${typed}{Enter}`);

  await waitFor(() => expect(prefixField()).toHaveAccessibleDescription(text));
  expect(prefixField()).toHaveFocus();
  expect(sent).toEqual([]);
});

test("a front that the API refuses is said on its field", async () => {
  const { user } = await openForm(withPrefix(sudirman, null));
  refuse(400, "E-100005", "receiptPrefix");

  await user.type(prefixField(), "SDR{Enter}");

  await waitFor(() =>
    expect(prefixField()).toHaveAccessibleDescription(
      "Tulisan ini tidak bisa dipakai. Tulis ulang.",
    ),
  );
  expect(prefixField()).toHaveFocus();
});

test("names the outlets with the same front and saves all the same", async () => {
  const own = withPrefix(sudirman, "SDR");
  const { user } = await openForm(own, {
    outlets: [
      own,
      withPrefix(kemang, "KOPI"),
      { ...withPrefix(denpasar, "KOPI"), isActive: false },
      withPrefix(bintaro, null),
    ],
  });
  expect(sharedNote()).not.toBeInTheDocument();

  await user.clear(prefixField());
  expect(sharedNote()).not.toBeInTheDocument();
  await user.type(prefixField(), "kopi");

  expect(sharedNote()).toHaveTextContent(
    "Kopi Senja · Kemang dan Kopi Senja · Denpasar juga memakai awalan ini, jadi dua nota bisa bernomor sama.",
  );
  expect(sharedNote()?.closest("[role=status]")).toBeInTheDocument();
  await user.click(button("Simpan"));
  expect(await screen.findByText("Perubahan disimpan")).toBeInTheDocument();
});

test("an API without the front of receipt numbers gets no field and no value", async () => {
  const { user, sent } = await openForm(sudirman);
  expect(
    screen.queryByRole("textbox", { name: "Awalan nomor nota" }),
  ).not.toBeInTheDocument();

  await user.type(field("Alamat"), " B{Enter}");

  await waitFor(() =>
    expect(sent).toEqual([{ address: `${sudirman.address} B` }]),
  );
});
