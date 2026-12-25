import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import type { Shift } from "../../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import {
  budisShift,
  openShiftReport,
  sarisShift,
} from "../../../testing/day-close.ts";
import { hold } from "../../../testing/hold.ts";
import { openDayClose } from "../../../testing/open-day-close.ts";
import { bintaro } from "../../../testing/outlets.ts";
import { without } from "../../../testing/permissions.ts";
import { session } from "../../../testing/session.ts";

const url = `/reports/shifts/${sarisShift.id}`;
const me = { id: session().staffId, name: "Rina Wijaya" };

/** The shift of Sari as the office closed it, without a count. */
const closedHere: Shift = {
  ...sarisShift,
  status: "closed",
  closedAt: "2026-12-20T07:32:00.000Z",
  closeReceivedAt: "2026-12-20T07:32:00.000Z",
  closedBy: me,
  closeSource: "back_office",
  forceCloseNote: "Tablet rusak",
};
/** What the API says about a shift beside its report. */
const detail = (shift: Shift) => {
  const { cashBreakdown, tenderTotals } = openShiftReport();
  return { shift, cashBreakdown, tenderTotals };
};

/**
 * Opens the shift of Sari. The API closes it at the first request, unless the
 * test answers itself, and says so from then on.
 */
function openShift(
  answers: Parameters<typeof openDayClose>[1] = {},
  closed: Shift = closedHere,
) {
  const opened = openDayClose(url, { shift: openShiftReport(), ...answers });
  const sent: unknown[] = [];
  const state = { isClosed: false };
  apiServer.use(
    http.get("/api/shifts/:shiftId/report", () =>
      state.isClosed ? ok(openShiftReport({ shift: closed })) : undefined,
    ),
    http.get("/api/shifts/:shiftId", () => ok(detail(closed))),
    http.post("/api/shifts/:shiftId/close", async ({ request }) => {
      sent.push(await request.json());
      if (state.isClosed) return fail(409, "E-150003");
      state.isClosed = true;
      return ok(detail(closed));
    }),
  );
  return { ...opened, sent, state };
}

const closeButton = () =>
  screen.findByRole("button", { name: "Tutup shift dari sini" });
const countField = () => screen.getByLabelText("Kas dihitung (opsional)");
const noteField = () => screen.getByLabelText("Alasan");
const submit = () => screen.getByRole("button", { name: "Tutup shift" });

/** It comes back a moment after the dialog is gone. */
const waitForFocusOnTitle = () =>
  waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Shift Sari Lestari" }),
    ).toHaveFocus(),
  );

async function openQuestion(user: ReturnType<typeof openDayClose>["user"]) {
  await user.click(await closeButton());
  return within(await screen.findByRole("dialog"));
}

test("asks before it closes a shift, and shows it closed", async () => {
  const { user, asked, sent } = openShift(
    {},
    { ...closedHere, countedCash: 830_000, cashDifference: -5_000 },
  );

  const dialog = await openQuestion(user);
  expect(
    dialog.getByRole("heading", {
      name: "Tutup shift Sari Lestari dari sini?",
    }),
  ).toBeInTheDocument();
  expect(
    dialog.getByText(
      "Penjualan yang masih di Kasir B tetap diterima kalau tablet itu sinkron nanti, dan shift ini akan ditandai.",
    ),
  ).toBeInTheDocument();
  expect(countField()).toHaveFocus();
  expect(sent).toEqual([]);
  await user.type(countField(), "830000");
  expect(countField()).toHaveValue("Rp\u00a0830.000");
  await user.type(noteField(), " Tablet Kasir B rusak ");
  await user.click(submit());

  expect(await screen.findByText("Shift ditutup")).toBeInTheDocument();
  expect(sent).toEqual([
    { countedCash: 830_000, note: "Tablet Kasir B rusak" },
  ]);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.queryByText("Shift masih buka")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Tutup shift dari sini" }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByText(
      "Kasir B · Kopi Senja · Bintaro · 19 Des 15.05 sampai 20 Des 14.32 · ditutup dari back office",
    ),
  ).toBeInTheDocument();
  expect(screen.getByText("-Rp 5.000")).toBeInTheDocument();
  await waitForFocusOnTitle();
  // The page says at once what the answer says, and reads the shift again.
  await waitFor(() =>
    expect(
      asked.filter((address) => address === `/api${url.slice(8)}/report`),
    ).toHaveLength(2),
  );
});

test("an empty count is no count, and not a count of zero", async () => {
  const { user, sent } = openShift();
  await openQuestion(user);

  await user.type(noteField(), "Tablet hilang{Enter}");

  expect(await screen.findByText("Shift ditutup")).toBeInTheDocument();
  expect(sent).toEqual([{ countedCash: null, note: "Tablet hilang" }]);
  expect(
    screen.getByText("Shift ditutup tanpa hitungan kas."),
  ).toBeInTheDocument();
});

test("a drawer without money is a count", async () => {
  const { user, sent } = openShift();
  await openQuestion(user);

  await user.type(countField(), "0");
  await user.type(noteField(), "Tablet hilang{Enter}");

  await waitFor(() =>
    expect(sent).toEqual([{ countedCash: 0, note: "Tablet hilang" }]),
  );
});

test("sends nothing without a reason, or with values that nobody takes", async () => {
  const { user, sent } = openShift();
  await openQuestion(user);

  await user.type(noteField(), "   ");
  await user.click(submit());
  expect(await screen.findByText("Tulis alasannya.")).toBeInTheDocument();
  expect(noteField()).toHaveFocus();

  await user.clear(noteField());
  await user.click(noteField());
  await user.paste("a".repeat(201));
  expect(await screen.findByText("Maksimal 200 karakter.")).toBeInTheDocument();

  await user.type(countField(), "10000000000001");
  await user.click(submit());
  expect(await screen.findByText("Jumlah terlalu besar.")).toBeInTheDocument();
  expect(countField()).toHaveFocus();
  expect(sent).toEqual([]);
});

test("is sent once, and nothing can be changed meanwhile", async () => {
  const { user, sent } = openShift();
  const { released, release } = hold();
  apiServer.use(
    http.post(
      "/api/shifts/:shiftId/close",
      async ({ request }) => {
        sent.push(await request.json());
        await released;
        return ok(detail(closedHere));
      },
      { once: true },
    ),
  );
  await openQuestion(user);
  await user.type(noteField(), "Tablet hilang");
  // Both before the page can show that the first one counts.
  act(() => {
    submit().click();
    submit().click();
  });
  await waitFor(() => expect(sent).toHaveLength(1));

  await user.type(noteField(), " lagi{Enter}");
  await user.keyboard("{Escape}");

  expect(noteField()).toHaveValue("Tablet hilang");
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  release();
  expect(await screen.findByText("Shift ditutup")).toBeInTheDocument();
  expect(sent).toHaveLength(1);
});

test("can be left without closing anything", async () => {
  const { user, sent } = openShift();
  await openQuestion(user);

  await user.click(screen.getByRole("button", { name: "Batal" }));

  await waitFor(async () => expect(await closeButton()).toHaveFocus());
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(sent).toEqual([]);
});

test("a question does not go along to another shift", async () => {
  const { user, router, asked } = openShift();
  await openQuestion(user);

  // As the Back button of the browser does when it skips the pages between.
  act(() => router.history.push(url.replace(sarisShift.id, budisShift.id)));

  await waitFor(() =>
    expect(asked).toContain(`/api/shifts/${budisShift.id}/report`),
  );
  expect(await closeButton()).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("the day of a shift is read again once the shift is closed", async () => {
  const { user, asked } = openShift();
  const readsOfDay = () =>
    asked.filter(
      (address) =>
        address === `/api/outlets/${bintaro.id}/day-close-reports/2026-12-19`,
    );
  const day = { name: "Sab, 19 Des 2026" };
  await user.click(await screen.findByRole("link", day));
  await user.click(await screen.findByRole("link", { name: "Sari Lestari" }));
  await openQuestion(user);
  expect(readsOfDay()).toHaveLength(1);

  await user.type(noteField(), "Tablet hilang{Enter}");
  await waitForFocusOnTitle();
  await user.click(screen.getByRole("link", day));

  await waitFor(() => expect(readsOfDay()).toHaveLength(2));
});

test.each([
  {
    who: "on its till",
    closed: {
      ...budisShift,
      id: sarisShift.id,
      openedBy: sarisShift.openedBy,
      closedBy: sarisShift.openedBy,
    },
  },
  {
    who: "by a colleague in the office",
    closed: { ...closedHere, closedBy: budisShift.closedBy },
  },
])(
  "a shift that was closed $who meanwhile shows as closed, not as an error",
  async ({ closed }) => {
    const { user, state } = openShift({}, closed);
    await openQuestion(user);
    state.isClosed = true;

    await user.type(noteField(), "Tablet hilang{Enter}");

    expect(
      await screen.findByText("Shift ini sudah ditutup."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText("Shift masih buka")).not.toBeInTheDocument();
    expect(screen.queryByText("Shift belum ditutup")).not.toBeInTheDocument();
    await waitForFocusOnTitle();
  },
);

test.each([
  { next: "the same", keys: "{Enter}", text: "Shift ditutup" },
  {
    // The page shows the count that is kept, and that is none.
    next: "a count",
    keys: "830000{Enter}",
    text: "Shift ini sudah ditutup.",
  },
])(
  "a lost answer is not a failure of the shift that it closed, when the next try has $next",
  async ({ keys, text }) => {
    const { user, sent, state } = openShift();
    apiServer.use(
      http.post(
        "/api/shifts/:shiftId/close",
        () => {
          state.isClosed = true;
          return HttpResponse.error();
        },
        { once: true },
      ),
    );
    await openQuestion(user);

    await user.type(noteField(), "Tablet hilang{Enter}");
    expect(
      await screen.findByText(
        "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
      ),
    ).toBeInTheDocument();
    // The page behind the question has learnt it, and what was typed stays.
    await waitFor(() =>
      expect(screen.queryByText("Shift masih buka")).not.toBeInTheDocument(),
    );
    expect(noteField()).toHaveValue("Tablet hilang");
    await user.type(countField(), keys);

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(sent).toHaveLength(1);
  },
);

test("a reason that the server refuses is said at its field", async () => {
  const { user, sent } = openShift();
  apiServer.use(
    http.post(
      "/api/shifts/:shiftId/close",
      () => fail(400, "E-100005", { field: "note" }),
      { once: true },
    ),
  );
  await openQuestion(user);

  await user.type(noteField(), "Tablet hilang{Enter}");
  expect(
    await screen.findByText("Tulisan ini tidak bisa dipakai. Tulis ulang."),
  ).toBeInTheDocument();
  expect(noteField()).toHaveFocus();
  await user.type(noteField(), " kemarin{Enter}");

  expect(await screen.findByText("Shift ditutup")).toBeInTheDocument();
  expect(sent).toEqual([{ countedCash: null, note: "Tablet hilang kemarin" }]);
});

test("a right that went away keeps the reason and says why", async () => {
  const { user } = openShift();
  apiServer.use(
    http.post("/api/shifts/:shiftId/close", () => fail(403, "E-110011")),
  );
  const dialog = await openQuestion(user);

  await user.type(noteField(), "Tablet hilang{Enter}");

  expect(await dialog.findByText("Shift belum ditutup")).toBeInTheDocument();
  expect(
    dialog.getByText(/^Peranmu tidak lagi bisa melakukan ini/),
  ).toBeInTheDocument();
  expect(noteField()).toHaveValue("Tablet hilang");
});

test("a role without the right is told to use the till", async () => {
  openShift({ user: { permissions: without("shifts.force-close") } });

  expect(
    await screen.findByText("Tutup shift di tablet kalau masih bisa."),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Tutup shift dari sini" }),
  ).not.toBeInTheDocument();
});

test("a business that does not pay learns why the shift cannot be closed here", async () => {
  const { subscriptionStatus } = session();
  const { user } = openShift({
    user: {
      subscriptionStatus: {
        ...subscriptionStatus,
        state: "read_only",
        sellingAllowed: false,
      },
    },
  });

  await user.click(await closeButton());

  expect(await closeButton()).toHaveAccessibleDescription(
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("a shift of nobody is asked about by its till", async () => {
  const nobody = { ...sarisShift.openedBy, name: null };
  const { user } = openShift({
    shift: openShiftReport({ shift: { ...sarisShift, openedBy: nobody } }),
  });

  const dialog = await openQuestion(user);

  expect(
    dialog.getByRole("heading", { name: "Tutup shift di Kasir B dari sini?" }),
  ).toBeInTheDocument();
});
