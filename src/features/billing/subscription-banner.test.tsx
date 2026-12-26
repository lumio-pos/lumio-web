import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import type {
  Subscription,
  SubscriptionStatus,
} from "../../lib/api/generated/model/index.valibot.ts";
import type { StatusWithSuspension } from "../../lib/suspension.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import {
  invoice,
  openInvoice,
  subscription,
  subscriptions,
} from "../../testing/billing.ts";
import { hold } from "../../testing/hold.ts";
import { answerInvoices, openBilling } from "../../testing/open-billing.ts";
import { allPermissions, without } from "../../testing/permissions.ts";
import { session } from "../../testing/session.ts";

const { trial, active, grace, readOnly, suspended } = subscriptions;
const paid = invoice();
const withoutBilling = { permissions: without("billing.view") };
// The first invoice of the trial comes at 16.00 in Jakarta on 5 January.
const afterFirstInvoice = "2027-01-05T09:00:00.000Z";

/** The answers from the moment on that Lumio has marked the invoice paid. */
function answerPaid(state: Subscription) {
  apiServer.use(
    http.get("/api/subscription", () => ok(state)),
    http.get("/api/auth/get-session", () =>
      ok(
        session({
          permissions: allPermissions,
          subscriptionStatus: state.status,
        }),
      ),
    ),
    http.get("/api/invoices", ({ request }) => answerInvoices(request, [paid])),
  );
}

/** A page that asks for nothing, so all that is asked belongs to the shell. */
const openElsewhere = (changes: Parameters<typeof openBilling>[0]) =>
  openBilling({ url: "/nowhere", ...changes });

const findPage = () =>
  screen.findByRole("heading", { name: "Halaman tidak ditemukan" });

const findBanner = () =>
  screen.findByRole("region", { name: "Status langganan" });

const queryBanner = () =>
  screen.queryByRole("region", { name: "Status langganan" });

test.each([
  {
    state: "a trial with its first invoice",
    subscription: trial,
    time: afterFirstInvoice,
    text: "Masa coba selesai 19 Jan 2027. Bayar tagihan pertama supaya kasir tetap bisa jualan.",
    button: "Lihat tagihan",
  },
  {
    state: "the days of grace",
    subscription: grace,
    time: "2027-01-03T02:00:00.000Z",
    text: "Masa tenggang sampai 7 Jan 2027. Bayar tagihan supaya kasir tetap bisa jualan setelah tanggal itu.",
    button: "Bayar tagihan",
  },
  {
    state: "blocked sales",
    subscription: readOnly,
    time: "2027-01-10T02:00:00.000Z",
    text: "Jualan diblokir sejak 8 Jan 2027. Laporan tetap bisa dibuka; perubahan data ditutup.",
    button: "Bayar tagihan",
  },
])(
  "says on every page what to do in $state",
  async ({ subscription, time, text, button }) => {
    const { user, router } = openElsewhere({
      subscription,
      time,
      invoices: [openInvoice],
    });
    await findPage();

    const banner = await findBanner();
    expect(banner).toHaveTextContent(text);
    // It has been there for days, so it does not interrupt.
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await user.click(within(banner).getByRole("link", { name: button }));

    await screen.findByRole("heading", { level: 1, name: "Langganan" });
    expect(router.state.location.href).toBe("/billing");
    expect(queryBanner()).not.toBeInTheDocument();
  },
);

test.each([
  {
    state: "the days of grace",
    subscription: grace,
    text: "Masa tenggang sampai 7 Jan 2027. Minta pemilik usaha membayar langganan.",
  },
  {
    state: "blocked sales",
    subscription: readOnly,
    text: "Jualan diblokir sejak 8 Jan 2027. Minta pemilik usaha membayar langganan.",
  },
])(
  "tells a role that may not see bills whom to ask in $state",
  async ({ subscription, text }) => {
    const { asked, untilIdle } = openElsewhere({
      subscription,
      user: withoutBilling,
    });

    const banner = await findBanner();
    expect(banner).toHaveTextContent(text);
    expect(within(banner).queryByRole("link")).not.toBeInTheDocument();
    expect(within(banner).queryByRole("button")).not.toBeInTheDocument();
    await untilIdle();
    expect(asked.join()).not.toMatch(/invoices|subscription|billing/);
  },
);

test("tells a role that may not see bills whom to ask on the page of the bills too", async () => {
  openBilling({ subscription: readOnly, user: withoutBilling });

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Langganan",
    }),
  ).toBeInTheDocument();
  expect(await findBanner()).toHaveTextContent("Minta pemilik usaha");
});

type Silence = {
  name: string;
  status: SubscriptionStatus;
  time?: string;
  user?: typeof withoutBilling;
};
test.each<Silence>([
  { name: "a running period", status: active.status },
  {
    name: "a trial just before its first invoice",
    status: trial.status,
    time: "2027-01-05T08:59:59.999Z",
  },
  {
    // It cannot be told whether somebody has paid.
    name: "a trial for a role that may not see bills",
    status: trial.status,
    time: afterFirstInvoice,
    user: withoutBilling,
  },
])("says and asks nothing in $name", async ({ status, time, user }) => {
  const { asked, untilIdle } = openElsewhere({
    subscription: subscription({ status }),
    invoices: [openInvoice],
    time,
    user,
  });
  await findPage();
  await untilIdle();

  expect(queryBanner()).not.toBeInTheDocument();
  expect(asked.join()).not.toMatch(/invoices|subscription|billing/);
});

test("asks a trial to pay only once an invoice is known to be open", async () => {
  const { released, release } = hold();
  const { untilIdle } = openElsewhere({
    subscription: trial,
    time: afterFirstInvoice,
  });
  apiServer.use(
    http.get("/api/invoices", async ({ request }) => {
      await released;
      return answerInvoices(request, [openInvoice]);
    }),
  );
  await findPage();
  expect(queryBanner()).not.toBeInTheDocument();

  release();
  await untilIdle();

  expect(await findBanner()).toBeInTheDocument();
});

test("asks a trial for nothing when the invoices cannot be read", async () => {
  const { untilIdle } = openElsewhere({
    subscription: trial,
    time: afterFirstInvoice,
  });
  apiServer.use(http.get("/api/invoices", () => fail(400, "E-100008")));
  await findPage();
  await untilIdle();

  expect(queryBanner()).not.toBeInTheDocument();
});

test.each([
  {
    state: "a trial with its first invoice",
    subscription: trial,
    invoices: [openInvoice],
    time: afterFirstInvoice,
    link: "Lihat tagihan",
    text: "Bayar tagihan pertama supaya kasir tetap bisa jualan.",
  },
  {
    state: "the days of grace without an open invoice",
    subscription: grace,
    invoices: [paid],
    time: "2027-01-03T02:00:00.000Z",
    link: "Lihat tagihan",
    text: "Kasir masih bisa jualan sampai tanggal itu.",
  },
])(
  "keeps what it knows of the invoices when they cannot be read again in $state",
  async ({ subscription, invoices, time, link, text }) => {
    const { comeBackAt } = openElsewhere({ subscription, invoices, time });
    await screen.findByRole("link", { name: link });

    apiServer.use(http.get("/api/invoices", () => fail(400, "E-100008")));
    await comeBackAt("2027-01-06T02:00:00.000Z");

    const banner = await findBanner();
    expect(banner).toHaveTextContent(text);
    expect(within(banner).getByRole("link")).toHaveTextContent(link);
  },
);

test("the banner of a trial goes when its first invoice is paid", async () => {
  const { comeBackAt } = openElsewhere({
    subscription: trial,
    invoices: [openInvoice],
    time: afterFirstInvoice,
  });
  expect(await findBanner()).toHaveTextContent("Bayar tagihan pertama");

  // The state of the business stays a trial until its end.
  answerPaid(trial);
  await comeBackAt("2027-01-06T02:00:00.000Z");

  expect(queryBanner()).not.toBeInTheDocument();
});

test("the banner of a trial does not come back from a page that shows the payment", async () => {
  const { user, router, untilIdle } = openElsewhere({
    subscription: trial,
    invoices: [openInvoice],
    time: afterFirstInvoice,
  });
  const banner = await findBanner();
  answerPaid(trial);
  await user.click(within(banner).getByRole("link", { name: "Lihat tagihan" }));
  await screen.findByRole("rowheader", { name: /LUM-2026-00118/ });

  const { released, release } = hold();
  apiServer.use(
    http.get("/api/invoices", async ({ request }) => {
      await released;
      return answerInvoices(request, [paid]);
    }),
  );
  router.history.push("/nowhere");
  await findPage();
  expect(queryBanner()).not.toBeInTheDocument();

  release();
  await untilIdle();
  expect(queryBanner()).not.toBeInTheDocument();
});

test("no banner is left once the page of the bills knows of the payment", async () => {
  const { user, router } = openElsewhere({
    subscription: grace,
    invoices: [openInvoice],
  });
  const banner = await findBanner();
  answerPaid(active);

  await user.click(within(banner).getByRole("link", { name: "Bayar tagihan" }));
  await screen.findByText("Aktif");
  router.history.push("/nowhere");
  await findPage();

  await waitFor(() => expect(queryBanner()).not.toBeInTheDocument());
});

test.each([
  {
    state: "the days of grace",
    subscription: grace,
    text: "Masa tenggang sampai 7 Jan 2027. Kasir masih bisa jualan sampai tanggal itu.",
  },
  {
    state: "blocked sales",
    subscription: readOnly,
    text: "Jualan diblokir sejak 8 Jan 2027. Laporan tetap bisa dibuka; perubahan data ditutup.",
  },
])(
  "asks for no payment in $state when no invoice is open",
  async ({ subscription, text }) => {
    openElsewhere({ subscription, invoices: [paid] });

    // Until the list has answered, the link asks to pay.
    const banner = await findBanner();
    expect(
      await within(banner).findByRole("link", { name: "Lihat tagihan" }),
    ).toBeInTheDocument();
    expect(banner).toHaveTextContent(text);
    expect(banner).not.toHaveTextContent("Bayar");
  },
);

test.each([
  { name: "an open invoice", invoices: [openInvoice] },
  { name: "no open invoice", invoices: [paid] },
])(
  "sends the owner of a suspended business with $name to Lumio",
  async ({ invoices }) => {
    const { asked, untilIdle } = openElsewhere({
      subscription: suspended,
      invoices,
    });

    const banner = await findBanner();
    await untilIdle();
    expect(banner).toHaveTextContent(
      "Jualan dihentikan oleh Lumio sejak 18 Des 2026. Hubungi Lumio untuk membukanya lagi. Laporan tetap bisa dibuka.",
    );
    expect(within(banner).getByRole("link")).toHaveTextContent("Lihat tagihan");
    expect(asked.join()).not.toMatch(/invoices/);
  },
);

test("sends a role that may not see bills to the owner of a suspended business", async () => {
  openElsewhere({ subscription: suspended, user: withoutBilling });

  const banner = await findBanner();
  expect(banner).toHaveTextContent(
    /^Jualan dihentikan oleh Lumio sejak 18 Des 2026\. Minta pemilik usaha menghubungi Lumio\.$/,
  );
  expect(within(banner).queryByRole("link")).not.toBeInTheDocument();
});

test("dates a suspension by its own start when the grace ended before it", async () => {
  const status: StatusWithSuspension = {
    ...readOnly.status,
    suspendedAt: "2027-01-12T06:00:00.000Z",
  };
  openElsewhere({
    subscription: subscription({ status }),
    time: "2027-01-12T07:32:00.000Z",
  });

  expect(await findBanner()).toHaveTextContent(
    "Jualan dihentikan oleh Lumio sejak hari ini pukul 13.00.",
  );
});

test("asks to pay as before when the answer says that nobody suspended the business", async () => {
  const status: StatusWithSuspension = {
    ...readOnly.status,
    suspendedAt: null,
  };
  openElsewhere({
    subscription: subscription({ status }),
    invoices: [openInvoice],
  });

  const banner = await findBanner();
  expect(banner).toHaveTextContent(
    "Jualan diblokir sejak 8 Jan 2027. Laporan tetap bisa dibuka; perubahan data ditutup.",
  );
  expect(within(banner).getByRole("link")).toHaveTextContent("Bayar tagihan");
});

// Blocked at 13.00 in Jakarta on 8 January.
test.each([
  {
    now: "2027-01-08T07:32:00.000Z",
    timeZone: "Asia/Jakarta",
    since: "hari ini pukul 13.00",
  },
  {
    now: "2027-01-08T07:32:00.000Z",
    timeZone: "Asia/Makassar",
    since: "hari ini pukul 13.00 WIB",
  },
  {
    // The next day in Jakarta, the same one still in London.
    now: "2027-01-08T17:00:00.000Z",
    timeZone: "Europe/London",
    since: "8 Jan 2027",
  },
  {
    // The next day in Jayapura, the same one still in Jakarta.
    now: "2027-01-08T15:00:00.000Z",
    timeZone: "Asia/Jayapura",
    since: "8 Jan 2027",
  },
])(
  "says since when sales are blocked at $now in $timeZone",
  async ({ now, timeZone, since }) => {
    openElsewhere({
      subscription: subscription({
        status: { ...readOnly.status, changedAt: "2027-01-08T06:00:00.000Z" },
      }),
      time: now,
      timeZone,
    });

    expect(await findBanner()).toHaveTextContent(
      `Jualan diblokir sejak ${since}. Laporan tetap bisa dibuka;`,
    );
  },
);
