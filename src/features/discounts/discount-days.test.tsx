import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import type {
  Discount,
  DiscountCreate,
  Outlet,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { discount, happyHour } from "../../testing/discounts.ts";
import {
  openDiscountForm,
  openDiscounts,
} from "../../testing/open-discounts.ts";
import { outlet } from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import { discountStatus } from "./discount-days.ts";

type User = ReturnType<typeof openDiscounts>["user"];

const button = (name: string) => screen.getByRole("button", { name });
const day = (name: string) => screen.getByRole("group", { name });
const firstPart = (name: string) =>
  within(day(name)).getAllByRole("spinbutton")[0];

async function typeDay(user: User, name: string, digits: string) {
  await user.click(firstPart(name));
  await user.keyboard(digits);
}

async function openCreate() {
  const page = openDiscounts({ discounts: [happyHour] });
  const sent: DiscountCreate[] = [];
  apiServer.use(
    http.post<never, DiscountCreate>("/api/discounts", async ({ request }) => {
      sent.push(await request.json());
      return ok(happyHour);
    }),
  );
  await page.user.click(
    await screen.findByRole("button", { name: "Buat diskon" }),
  );
  await page.user.type(
    screen.getByRole("textbox", { name: "Nama diskon" }),
    "Akhir tahun",
  );
  await page.user.type(
    screen.getByRole("textbox", { name: "Besar diskon (%)" }),
    "15",
  );
  return { ...page, sent };
}

const yearEnd = discount("year-end", {
  name: "Akhir tahun",
  startsOn: "2026-12-20",
  endsOn: "2026-12-31",
});

test("a new discount gets its first and its last day", async () => {
  const { user, sent } = await openCreate();
  expect(day("Hari pertama")).toHaveAccessibleDescription(
    "Kosongkan kalau langsung berlaku.",
  );
  expect(day("Hari terakhir")).toHaveAccessibleDescription(
    "Kosongkan kalau tanpa batas. Mengikuti hari bisnis tiap outlet.",
  );

  await typeDay(user, "Hari pertama", "20122026");
  await typeDay(user, "Hari terakhir", "20122026");
  await user.click(button("Buat diskon"));

  await waitFor(() =>
    expect(sent).toMatchObject([
      { startsOn: "2026-12-20", endsOn: "2026-12-20" },
    ]),
  );
});

test("a new discount can have a last day alone", async () => {
  const { user, sent } = await openCreate();

  await typeDay(user, "Hari terakhir", "31122026");
  await user.click(button("Buat diskon"));

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0].endsOn).toBe("2026-12-31");
  expect(sent[0]).not.toHaveProperty("startsOn");
});

test("a last day before the first one is refused on the last day", async () => {
  const { user, sent } = await openCreate();
  await typeDay(user, "Hari pertama", "20122026");
  await typeDay(user, "Hari terakhir", "19122026");

  await user.click(button("Buat diskon"));

  expect(day("Hari terakhir")).toHaveAccessibleDescription(
    /Hari terakhir tidak boleh sebelum hari pertama\.$/,
  );
  await waitFor(() => expect(firstPart("Hari terakhir")).toHaveFocus());
  expect(sent).toEqual([]);
});

test("a day that is not finished is no empty day", async () => {
  const { user, sent } = await openCreate();
  await typeDay(user, "Hari terakhir", "31");

  await user.click(button("Buat diskon"));

  expect(day("Hari terakhir")).toHaveAccessibleDescription(
    "Lengkapi tanggalnya, atau kosongkan.",
  );
  expect(sent).toEqual([]);

  await user.click(button("Kosongkan Hari terakhir"));
  expect(firstPart("Hari terakhir")).toHaveFocus();
  await user.click(button("Buat diskon"));

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).not.toHaveProperty("endsOn");
});

test("a save sends only the day that changed", async () => {
  const { user, sent } = await openDiscountForm(yearEnd);

  await typeDay(user, "Hari terakhir", "03012027");
  await user.click(button("Simpan"));

  await waitFor(() => expect(sent).toEqual([{ endsOn: "2027-01-03" }]));
  expect(
    await screen.findByText(/^20 Des 2026\s–\s3 Jan 2027$/),
  ).toBeInTheDocument();
});

test("an emptied day is sent as null", async () => {
  const { user, sent } = await openDiscountForm(yearEnd);

  await user.click(button("Kosongkan Hari pertama"));
  expect(
    screen.queryByRole("button", { name: "Kosongkan Hari pertama" }),
  ).not.toBeInTheDocument();
  await user.click(button("Simpan"));

  await waitFor(() => expect(sent).toEqual([{ startsOn: null }]));
});

test("the keyboard empties a day too, and the button sends no form", async () => {
  const { user, sent } = await openDiscountForm(yearEnd);

  button("Kosongkan Hari terakhir").focus();
  await user.keyboard("{Enter}");

  expect(firstPart("Hari terakhir")).toHaveFocus();
  expect(sent).toEqual([]);
  await user.keyboard("{Enter}");
  await waitFor(() => expect(sent).toEqual([{ endsOn: null }]));
});

test("days that were not touched are no change", async () => {
  const { user, sent } = await openDiscountForm(yearEnd);

  await user.click(button("Simpan"));

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(sent).toEqual([]);
});

test.each([
  {
    field: "startsOn",
    name: "Hari pertama",
    message: /Tanggal ini tidak bisa dipakai\. Isi tanggal lain\.$/,
  },
  {
    field: "endsOn",
    name: "Hari terakhir",
    message: /Hari terakhir tidak boleh sebelum hari pertama\.$/,
  },
])(
  "a refused $field is said on its field",
  async ({ field, name, message }) => {
    const { user } = await openDiscountForm(yearEnd);
    apiServer.use(
      http.patch("/api/discounts/:discountId", () =>
        fail(400, "E-100005", { field }),
      ),
    );
    await typeDay(user, "Hari pertama", "21122026");
    await user.click(button("Simpan"));

    await waitFor(() => expect(day(name)).toHaveAccessibleDescription(message));
    await waitFor(() => expect(firstPart(name)).toHaveFocus());
  },
);

const jakarta = outlet("jakarta");
const jayapura = outlet("jayapura", { timeZone: "Asia/Jayapura" });

/** The status and the days of one discount at a moment. */
async function readRow(
  time: string,
  changes: Partial<Discount>,
  outlets: Outlet[] = [jakarta, jayapura],
) {
  vi.setSystemTime(time);
  onTestFinished(() => void vi.useRealTimers());
  apiServer.use(
    http.get("/api/outlets", () => ok(outlets, { total: outlets.length })),
  );
  const { untilIdle } = openDiscounts({
    discounts: [discount("promo", { name: "Promo", ...changes })],
  });
  const name = await screen.findByRole("rowheader");
  await untilIdle();
  const { cells } = name.parentElement as HTMLTableRowElement;
  return [name.textContent, cells[3].textContent];
}

// A day starts at 15.00 UTC in Jayapura and at 17.00 UTC in Jakarta.
test.each([
  ["2026-12-19T14:59:00Z", "Belum mulai"],
  ["2026-12-19T15:00:00Z", "Aktif"],
  ["2026-12-19T17:00:00Z", "Aktif"],
])("at %s a discount from the 20th on is %s", async (time, status) => {
  expect(await readRow(time, { startsOn: "2026-12-20" })).toEqual([
    "PromoMulai 20 Des 2026",
    status,
  ]);
});

test.each([
  ["2026-12-31T14:59:00Z", "Aktif"],
  ["2026-12-31T15:00:00Z", "Aktif"],
  ["2026-12-31T17:00:00Z", "Berakhir"],
])("at %s a discount until the 31st is %s", async (time, status) => {
  expect(await readRow(time, { endsOn: "2026-12-31" })).toEqual([
    "PromoSampai 31 Des 2026",
    status,
  ]);
});

test("a day ends at the cut-off of the outlet, and an archived outlet does not count", async () => {
  const nightOutlet = outlet("night", { businessDayCutoff: "03:00" });
  const archived = outlet("old", {
    timeZone: "Asia/Jayapura",
    isActive: false,
  });

  // The 21st at 02.59 in Jakarta.
  expect(
    await readRow(
      "2026-12-20T19:59:00Z",
      { startsOn: "2026-12-21", endsOn: "2026-12-31" },
      [nightOutlet, archived],
    ),
  ).toEqual(["Promo21–31 Des 2026", "Belum mulai"]);
});

test("a discount that is off stays Nonaktif, whatever its days are", () => {
  const today = { from: "2026-12-20", to: "2026-12-20" };
  const off = { isActive: false, startsOn: null, endsOn: null };

  expect(discountStatus({ ...off, startsOn: "2027-01-01" }, today)).toBe(
    "inactive",
  );
  expect(discountStatus({ ...off, endsOn: "2026-01-01" }, today)).toBe(
    "inactive",
  );
});

test("a role that may not see the outlets still reads the status", async () => {
  const { asked, untilIdle } = openDiscounts({
    discounts: [discount("old", { endsOn: "2020-01-31" })],
    user: { permissions: without("outlets.view") },
  });

  expect(await screen.findByText("Berakhir")).toBeInTheDocument();
  await untilIdle();
  expect(asked.some((url) => url.startsWith("/api/outlets"))).toBe(false);
});

// The 1st at 02.00 in Jakarta, where an outlet can still sell for the 31st.
test("without the outlets a discount is over only when no cut-off can keep it on", async () => {
  vi.setSystemTime("2026-12-31T19:00:00Z");
  onTestFinished(() => void vi.useRealTimers());
  openDiscounts({
    discounts: [
      discount("last-night", { name: "Tahun baru", endsOn: "2026-12-31" }),
      discount("before", { name: "Natal", endsOn: "2026-12-30" }),
    ],
    user: { permissions: without("outlets.view") },
  });

  const row = async (name: string) =>
    (await screen.findByRole("rowheader", { name: new RegExp(`^${name}`) }))
      .parentElement;
  expect(await row("Tahun baru")).toHaveTextContent("Aktif");
  expect(await row("Natal")).toHaveTextContent("Berakhir");
});

test("without a discount that has days nobody asks for the outlets", async () => {
  const { asked, untilIdle } = openDiscounts();
  await screen.findAllByRole("rowheader");
  await untilIdle();

  expect(asked.some((url) => url.startsWith("/api/outlets"))).toBe(false);
});
