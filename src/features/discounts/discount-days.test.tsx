import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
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

const daysField = () => screen.getByRole("button", { name: /Masa berlaku$/ });
const panel = () => screen.getByRole("dialog", { name: "Masa berlaku" });
const parts = (name: string) =>
  within(within(panel()).getByRole("group", { name })).getAllByRole(
    "spinbutton",
  );
const button = (name: string) => screen.getByRole("button", { name });
const checkbox = (name: string) => screen.getByRole("checkbox", { name });
/**
 * A day in the calendar, such as "20 Desember 2026". The names of the chosen
 * ends start with the whole range.
 */
const dayOf = (date: string) =>
  within(panel()).getByLabelText(new RegExp(` ${date}(, terpilih)?$`));

async function openDays(user: User) {
  await user.click(daysField());
  await waitFor(() =>
    expect(panel()).toContainElement(document.activeElement as HTMLElement),
  );
}

async function typeDay(user: User, name: string, digits: string) {
  await user.click(parts(name)[0]);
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

test.each([
  [null, null, /^Selalu berlaku Masa berlaku$/],
  ["2027-01-01", null, /^Mulai 1 Jan 2027 Masa berlaku$/],
  [null, "2027-01-07", /^Sampai 7 Jan 2027 Masa berlaku$/],
  ["2027-01-01", "2027-01-07", /^1–7 Jan 2027 Masa berlaku$/],
  ["2027-01-01", "2027-01-01", /^1 Jan 2027 Masa berlaku$/],
])("from %s until %s the field says it", async (startsOn, endsOn, name) => {
  await openDiscountForm({ ...yearEnd, startsOn, endsOn });

  expect(daysField()).toHaveAccessibleName(name);
  expect(daysField()).toHaveAccessibleDescription(
    "Hari berganti mengikuti jam pergantian hari tiap outlet.",
  );
});

test("a new discount gets the days that two presses in the calendar pick", async () => {
  vi.setSystemTime("2026-12-10T05:00:00Z");
  onTestFinished(() => void vi.useRealTimers());
  const { user, sent } = await openCreate();
  await openDays(user);
  expect(checkbox("Langsung berlaku")).toBeChecked();
  expect(checkbox("Tanpa batas")).toBeChecked();
  expect(
    within(panel())
      .getAllByRole("columnheader", { hidden: true })
      .map((header) => header.textContent),
  ).toEqual(["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]);

  await user.click(dayOf("20 Desember 2026"));
  await user.click(dayOf("24 Desember 2026"));

  expect(parts("Dari").map((part) => part.textContent)).toEqual([
    "20",
    "12",
    "2026",
  ]);
  expect(parts("Sampai")[0]).toHaveTextContent("24");
  expect(checkbox("Langsung berlaku")).not.toBeChecked();
  expect(checkbox("Tanpa batas")).not.toBeChecked();
  await user.click(button("Terapkan"));
  expect(daysField()).toHaveTextContent("20–24 Des 2026");
  await waitFor(() => expect(daysField()).toHaveFocus());
  expect(sent).toEqual([]);
  await user.click(button("Buat diskon"));

  await waitFor(() =>
    expect(sent).toMatchObject([
      { startsOn: "2026-12-20", endsOn: "2026-12-24" },
    ]),
  );
});

test("a typed day shows in the calendar and leaves the other end open", async () => {
  const { user, sent } = await openCreate();
  await openDays(user);

  await typeDay(user, "Sampai", "31122027");
  expect(dayOf("31 Desember 2027")).toHaveAccessibleName(/terpilih$/);
  expect(checkbox("Tanpa batas")).not.toBeChecked();
  expect(checkbox("Langsung berlaku")).toBeChecked();
  // With one end open, one press picks the other.
  await user.click(dayOf("30 Desember 2027"));
  await user.click(button("Terapkan"));
  expect(daysField()).toHaveTextContent("Sampai 30 Des 2027");
  await user.click(button("Buat diskon"));

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0].endsOn).toBe("2027-12-30");
  expect(sent[0]).not.toHaveProperty("startsOn");
});

test("one press picks no last day, wherever the mouse goes next", async () => {
  const { user } = await openDiscountForm({
    ...yearEnd,
    startsOn: null,
    endsOn: null,
  });
  await openDays(user);
  const [day, other] = within(panel()).getAllByLabelText(/, 1[23] \w+ \d{4}/);
  await user.click(day);
  await user.hover(other);
  await user.click(button("Terapkan"));
  expect(within(panel()).getByText("Lengkapi tanggalnya.")).toBeVisible();

  await user.click(checkbox("Tanpa batas"));
  await user.click(button("Terapkan"));
  expect(daysField()).toHaveTextContent(/^Mulai 12 /);
});

test.each([
  ["24", "22–24 Des 2026"],
  ["18", "18–22 Des 2026"],
])("after a break a second press on %s ends the range", async (date, text) => {
  const { user } = await openDiscountForm(yearEnd);
  await openDays(user);
  await user.click(dayOf("22 Desember 2026"));
  await user.click(within(panel()).getByText("Sen"));

  await user.click(dayOf(`${date} Desember 2026`));
  await waitFor(() => expect(dayOf(`${date} Desember 2026`)).toHaveFocus());
  await user.click(button("Terapkan"));
  expect(daysField()).toHaveTextContent(text);
});

test.each([
  ["out of the calendar", () => checkbox("Tanpa batas")],
  ["to the arrow of a month", () => button("Bulan sebelumnya")],
])("an end that is dragged %s stays as it was", async (_, findTarget) => {
  const { user } = await openDiscountForm(yearEnd);
  await openDays(user);
  await user.pointer([
    { keys: "[MouseLeft>]", target: dayOf("20 Desember 2026") },
    { target: findTarget() },
    { keys: "[/MouseLeft]" },
  ]);
  await user.click(button("Terapkan"));

  expect(daysField()).toHaveTextContent("20–31 Des 2026");
});

test("the calendar keeps the focus when the window loses it between two presses", async () => {
  const { user } = await openDiscountForm(yearEnd);
  await openDays(user);
  await user.keyboard("{Enter}");
  // The browser tells the element too, and it stays the active one.
  vi.spyOn(document, "hasFocus").mockReturnValue(false);
  onTestFinished(() => void vi.restoreAllMocks());
  fireEvent.focusOut(document.activeElement as HTMLElement);

  await waitFor(() => expect(dayOf("21 Desember 2026")).toHaveFocus());
  await user.keyboard("{ArrowRight}{Enter}");
  await user.click(button("Terapkan"));
  expect(daysField()).toHaveTextContent("20–22 Des 2026");
});

test("an error on the field that has the focus is read out", async () => {
  const { user } = await openDiscountForm(yearEnd);
  await openDays(user);
  await user.click(parts("Sampai")[0]);
  await user.keyboard("{Backspace}{Backspace}{Enter}");

  expect(
    await screen.findByRole("img", { name: "Lengkapi tanggalnya." }),
  ).toBeInTheDocument();
});

// React Aria starts a drag 200 ms after the touch, and only the click stops
// that. On a slow phone the click comes later than the finger leaves.
test("a day is picked when the drag starts between the tap and its click", async () => {
  const { user } = await openDiscountForm(yearEnd);
  await openDays(user);
  const day = dayOf("22 Desember 2026");
  const touch = { pointerType: "touch", pointerId: 1, width: 20, height: 20 };
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  onTestFinished(() => void vi.useRealTimers());
  fireEvent.pointerDown(day, touch);
  act(() => void vi.advanceTimersByTime(150));
  fireEvent.pointerUp(day, touch);
  act(() => void vi.advanceTimersByTime(60));
  fireEvent.click(day, { detail: 1 });
  // One that is left behind would disturb the next test.
  act(() => void vi.runAllTimers());
  vi.useRealTimers();
  expect(day).toHaveAttribute("data-selection-start");
  // The drag is over, so a swipe scrolls the panel again.
  expect(fireEvent.touchMove(day)).toBe(true);

  expect(parts("Dari")[0]).toHaveTextContent("22");
  await user.click(button("Terapkan"));
  expect(within(panel()).getByText("Lengkapi tanggalnya.")).toBeVisible();
});

test("a day is picked when the browser takes over the touch that holds it", async () => {
  const { user } = await openDiscountForm(yearEnd);
  await openDays(user);
  const day = dayOf("22 Desember 2026");
  const touch = { pointerType: "touch", pointerId: 1, width: 20, height: 20 };
  fireEvent.pointerDown(day, touch);
  await waitFor(() => expect(day).toHaveAttribute("data-selection-start"));
  fireEvent.pointerCancel(day, touch);

  await waitFor(() => expect(parts("Dari")[0]).toHaveTextContent("22"));
  expect(fireEvent.touchMove(day)).toBe(true);
});

test("a pen picks both days", async () => {
  const { user } = await openDiscountForm(yearEnd);
  await openDays(user);
  const pen = { pointerType: "pen", pointerId: 1, width: 1, height: 1 };
  for (const date of ["22", "24"]) {
    const day = dayOf(`${date} Desember 2026`);
    fireEvent.pointerDown(day, { ...pen, pressure: 0.5 });
    fireEvent.pointerUp(day, pen);
    fireEvent.click(day, { detail: 1 });
    await waitFor(() => expect(day).toHaveFocus());
  }
  await user.click(button("Terapkan"));

  expect(daysField()).toHaveTextContent("22–24 Des 2026");
});

test("the only day of a discount starts a new range when it is pressed", async () => {
  const { user } = await openDiscountForm({ ...yearEnd, endsOn: "2026-12-20" });
  await openDays(user);
  await user.click(dayOf("20 Desember 2026"));
  await user.click(dayOf("23 Desember 2026"));
  await user.click(button("Terapkan"));

  expect(daysField()).toHaveTextContent("20–23 Des 2026");
});

test.each([
  ["out of the calendar", () => checkbox("Tanpa batas")],
  ["to the arrow of a month", () => button("Bulan sebelumnya")],
])(
  "the only day of a discount that is dragged %s stays as it was",
  async (_, findTarget) => {
    const { user } = await openDiscountForm({
      ...yearEnd,
      endsOn: "2026-12-20",
    });
    await openDays(user);
    await user.pointer([
      { keys: "[MouseLeft>]", target: dayOf("20 Desember 2026") },
      { target: findTarget() },
      { keys: "[/MouseLeft]" },
    ]);
    await user.click(button("Terapkan"));

    expect(daysField()).toHaveTextContent("20 Des 2026");
  },
);

test("nor does a drag over the whole range to the arrow change it", async () => {
  const { user } = await openDiscountForm(yearEnd);
  await openDays(user);
  await user.pointer([
    { keys: "[MouseLeft>]", target: dayOf("31 Desember 2026") },
    { target: dayOf("20 Desember 2026") },
    { target: button("Bulan sebelumnya") },
    { keys: "[/MouseLeft]" },
  ]);
  await user.click(button("Terapkan"));

  expect(daysField()).toHaveTextContent("20–31 Des 2026");
});

test("a press on an end of the range starts a new one there", async () => {
  const { user } = await openDiscountForm(yearEnd);
  await openDays(user);
  await user.click(dayOf("20 Desember 2026"));
  expect(parts("Dari")[0]).toHaveTextContent("20");
  await user.click(dayOf("22 Desember 2026"));
  await user.click(button("Terapkan"));

  expect(daysField()).toHaveTextContent("20–22 Des 2026");
});

test("the hidden button for the next month does not apply the days", async () => {
  const { user } = await openDiscountForm(yearEnd);
  await openDays(user);
  const [, hidden] = within(panel()).getAllByRole("button", {
    name: "Bulan berikutnya",
  });
  await user.click(hidden);

  expect(within(panel()).getByText("Januari 2027")).toBeVisible();
});

test("after the first press the keyboard goes on in the typed fields", async () => {
  const { user } = await openDiscountForm(yearEnd);
  await openDays(user);
  await user.keyboard("{Enter}");
  await user.click(parts("Sampai")[0]);
  await user.keyboard("23122026{Enter}");

  expect(daysField()).toHaveTextContent("20–23 Des 2026");
});

test("a last day is added to a first one in the calendar", async () => {
  const { user, sent } = await openDiscountForm({ ...yearEnd, endsOn: null });
  await openDays(user);
  await user.click(checkbox("Tanpa batas"));
  await user.click(dayOf("24 Desember 2026"));
  await user.click(button("Terapkan"));
  expect(daysField()).toHaveTextContent("20–24 Des 2026");
  await user.click(button("Simpan"));

  await waitFor(() => expect(sent).toEqual([{ endsOn: "2026-12-24" }]));
});

test("a last day before the first one is not applied", async () => {
  const { user } = await openDiscountForm(yearEnd);
  await openDays(user);
  await typeDay(user, "Sampai", "19122026{Enter}");

  expect(
    within(panel()).getByRole("group", { name: "Sampai" }),
  ).toHaveAccessibleDescription(
    /Hari terakhir tidak boleh sebelum hari pertama\.$/,
  );
  expect(parts("Sampai")[0]).toHaveFocus();
});

test("a day that is not finished is no open end", async () => {
  const { user } = await openDiscountForm({ ...yearEnd, endsOn: null });
  await openDays(user);
  await typeDay(user, "Sampai", "31");
  await user.click(button("Terapkan"));

  expect(within(panel()).getByText("Lengkapi tanggalnya.")).toBeVisible();
  await waitFor(() => expect(parts("Sampai")[0]).toHaveFocus());

  await user.click(button("Kosongkan Sampai"));
  expect(checkbox("Tanpa batas")).toBeChecked();
  await user.click(button("Terapkan"));
  expect(daysField()).toHaveTextContent("Mulai 20 Des 2026");
});

test("without its tick an open end asks for a day", async () => {
  const { user } = await openDiscountForm({ ...yearEnd, startsOn: null });
  await openDays(user);
  await user.click(checkbox("Langsung berlaku"));
  await user.click(button("Terapkan"));

  expect(within(panel()).getByText("Lengkapi tanggalnya.")).toBeVisible();
  await waitFor(() => expect(parts("Dari")[0]).toHaveFocus());
});

test.each([
  ["Tanpa batas", "Mulai 20 Des 2026", { endsOn: null }],
  ["Langsung berlaku", "Sampai 31 Des 2026", { startsOn: null }],
])("%s removes a day and is sent as null", async (name, text, changes) => {
  const { user, sent } = await openDiscountForm(yearEnd);
  await openDays(user);

  await user.click(checkbox(name));
  expect(checkbox(name)).toHaveFocus();
  await user.click(button("Terapkan"));
  expect(daysField()).toHaveTextContent(text);
  await user.click(button("Simpan"));

  await waitFor(() => expect(sent).toEqual([changes]));
});

test("a save sends only the day that changed", async () => {
  const { user, sent } = await openDiscountForm(yearEnd);
  await openDays(user);
  await typeDay(user, "Sampai", "03012027{Enter}");
  await user.click(button("Simpan"));

  await waitFor(() => expect(sent).toEqual([{ endsOn: "2027-01-03" }]));
  expect(
    await screen.findByText(/^20 Des 2026\s–\s3 Jan 2027$/),
  ).toBeInTheDocument();
});

test("Batal and Escape change nothing and leave the drawer open", async () => {
  const { user, sent } = await openDiscountForm(yearEnd);
  await openDays(user);
  await user.click(checkbox("Tanpa batas"));
  await user.click(within(panel()).getByRole("button", { name: "Batal" }));
  await waitFor(() => expect(daysField()).toHaveFocus());

  await user.keyboard("{Enter}");
  await waitFor(() => expect(dayOf("20 Desember 2026")).toHaveFocus());
  expect(checkbox("Tanpa batas")).not.toBeChecked();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(daysField()).toHaveFocus());

  await user.keyboard("{Enter}");
  await typeDay(user, "Dari", "01");
  await user.keyboard("{Escape}");
  await waitFor(() => expect(daysField()).toHaveFocus());

  expect(daysField()).toHaveTextContent("20–31 Des 2026");
  // Nothing has changed, so the drawer closes without a question.
  await user.click(button("Simpan"));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(sent).toEqual([]);
});

test("an open end that was only looked at is no change", async () => {
  const { user, sent } = await openDiscountForm({ ...yearEnd, endsOn: null });
  await openDays(user);
  await user.click(button("Terapkan"));
  await user.click(button("Simpan"));

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(sent).toEqual([]);
});

test.each([
  ["startsOn", "Hari pertama ini tidak bisa dipakai. Pilih hari lain."],
  ["endsOn", "Hari terakhir tidak boleh sebelum hari pertama."],
])("a refused %s is said on the field", async (field, message) => {
  const { user } = await openDiscountForm(yearEnd);
  apiServer.use(
    http.patch("/api/discounts/:discountId", () =>
      fail(400, "E-100005", { field }),
    ),
  );
  await openDays(user);
  await typeDay(user, "Dari", "21122026{Enter}");
  await user.click(button("Simpan"));

  await waitFor(() => expect(daysField()).toHaveAccessibleDescription(message));
  await waitFor(() => expect(daysField()).toHaveFocus());
});

test("while the discount is saved the days stay closed", async () => {
  const { user } = await openDiscountForm(yearEnd);
  apiServer.use(
    http.patch("/api/discounts/:discountId", () => new Promise(() => {})),
  );
  await openDays(user);
  await typeDay(user, "Dari", "21122026{Enter}");
  await user.click(button("Simpan"));

  await waitFor(() =>
    expect(daysField()).toHaveAttribute("aria-disabled", "true"),
  );
  await user.click(daysField());
  expect(
    screen.queryByRole("dialog", { name: "Masa berlaku" }),
  ).not.toBeInTheDocument();
});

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
