import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import type {
  BillingInterval,
  Invoice,
  Session,
  Subscription,
  SubscriptionIntervalUpdate,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { invoice, openInvoice, subscriptions } from "../../testing/billing.ts";
import { hold } from "../../testing/hold.ts";
import { answerInvoices, openBilling } from "../../testing/open-billing.ts";
import { textOf } from "../../testing/open-home.tsx";
import { without } from "../../testing/permissions.ts";
import { session } from "../../testing/session.ts";

const SUBSCRIPTION = "/api/subscription";
const INVOICES = "/api/invoices";

const { trial, active, grace, readOnly } = subscriptions;
const paid = invoice();

// An open question hides the page from everybody who cannot see it.
const card = (name: string) =>
  screen.getByRole("radio", { name, hidden: true });
const question = () => screen.queryByRole("alertdialog");
const button = (name: string) => screen.getByRole("button", { name });
/** What the question says, as one text. An amount keeps its currency beside it. */
const expectQuestion = (text: string) =>
  expect(question()).toHaveAccessibleDescription(
    text.replaceAll("Rp ", "Rp\u00a0"),
  );
/** What the card says that is to be paid. */
const amount = () =>
  textOf(
    screen
      .getByRole("region", { name: "Tagihan belum dibayar", hidden: true })
      .querySelector("p")!,
  );

/** Opens the page, and answers a change the way the API does. */
async function openIntervals({
  subscription = active,
  invoices = [openInvoice, paid],
  user,
}: {
  subscription?: Subscription;
  invoices?: Invoice[];
  user?: Partial<Session>;
} = {}) {
  const page = openBilling({ subscription, invoices, user });
  const sent: SubscriptionIntervalUpdate[] = [];
  apiServer.use(
    http.get(SUBSCRIPTION, () => ok(subscription)),
    http.get(INVOICES, ({ request }) => answerInvoices(request, invoices)),
    http.patch<never, SubscriptionIntervalUpdate>(
      SUBSCRIPTION,
      async ({ request }) => {
        const change = await request.json();
        sent.push(change);
        subscription = { ...subscription, ...change };
        invoices = invoices.map((each) =>
          each.status === "open"
            ? { ...each, ...change, total: 8_037_032 }
            : each,
        );
        return ok(subscription);
      },
    ),
  );
  await screen.findByRole("radiogroup", { name: "Cara bayar" });
  return { ...page, sent };
}

test.each<{ way: string; interval: BillingInterval; texts: string[] }>([
  {
    way: "by the year",
    interval: "monthly",
    texts: [
      "Tahunan",
      "Ganti ke bayar tahunan?",
      "Mulai tagihan berikutnya kamu bayar Rp 1.990.000 per outlet per tahun.",
      "Ganti ke tahunan",
      "Cara bayar diganti ke tahunan",
    ],
  },
  {
    way: "by the month",
    interval: "yearly",
    texts: [
      "Bulanan",
      "Ganti ke bayar bulanan?",
      "Mulai tagihan berikutnya kamu bayar Rp 199.000 per outlet per bulan.",
      "Ganti ke bulanan",
      "Cara bayar diganti ke bulanan",
    ],
  },
])(
  "asks before a business pays $way",
  async ({ interval, texts: [name, title, price, confirm, done] }) => {
    const { user, sent } = await openIntervals({
      subscription: { ...active, billingInterval: interval },
    });

    await user.click(card(name));

    expect(question()).toHaveAccessibleName(title);
    expectQuestion(
      `${price} Tagihan LUM-2026-00142 yang belum dibayar ikut dihitung ulang, nomornya tetap. Kalau kamu sudah transfer, tunggu sampai tagihannya lunas dulu.`,
    );
    expect(card(name)).not.toBeChecked();
    expect(sent).toEqual([]);

    await user.click(button(confirm));

    expect(await screen.findByText(done)).toBeVisible();
    await waitFor(() => expect(card(name)).toHaveFocus());
    expect(card(name)).toBeChecked();
    expect(question()).not.toBeInTheDocument();
    expect(sent).toEqual([
      { billingInterval: interval === "monthly" ? "yearly" : "monthly" },
    ]);
  },
);

test("the arrow keys ask too, and the way out changes nothing", async () => {
  const { user, sent } = await openIntervals();
  card("Bulanan").focus();

  await user.keyboard("{ArrowRight}");

  expect(question()).toHaveAccessibleName("Ganti ke bayar tahunan?");
  expect(button("Batal")).toHaveFocus();
  await user.keyboard("{Enter}");

  expect(question()).not.toBeInTheDocument();
  await waitFor(() => expect(card("Tahunan")).toHaveFocus());
  expect(card("Bulanan")).toBeChecked();
  expect(sent).toEqual([]);
});

test("sends the change once, and the new amount is there before the question goes", async () => {
  const change = hold();
  const list = hold();
  const { user, sent } = await openIntervals();
  apiServer.use(
    http.patch(SUBSCRIPTION, () => change.released.then(() => undefined)),
    http.get(INVOICES, () => list.released.then(() => undefined)),
  );
  await user.click(card("Tahunan"));

  await user.dblClick(button("Ganti ke tahunan"));
  await user.keyboard("{Escape}");
  expect(card("Bulanan")).toBeChecked();

  change.release();
  await waitFor(() => expect(card("Tahunan")).toBeChecked());
  expect(amount()).toBe("Rp 873.032");
  expect(question()).toBeInTheDocument();

  const amountsWithoutQuestion: string[] = [];
  const observer = new MutationObserver(() => {
    if (!question()) amountsWithoutQuestion.push(amount());
  });
  observer.observe(document.body, { childList: true, subtree: true });
  list.release();
  await waitFor(() => expect(question()).not.toBeInTheDocument());
  observer.disconnect();

  expect(new Set(amountsWithoutQuestion)).toEqual(new Set(["Rp 8.037.032"]));
  expect(sent).toEqual([{ billingInterval: "yearly" }]);
});

test("changes the interval while the business may only read", async () => {
  const { user, sent } = await openIntervals({ subscription: readOnly });

  await user.click(card("Tahunan"));
  await user.click(button("Ganti ke tahunan"));

  expect(
    await screen.findByText("Cara bayar diganti ke tahunan"),
  ).toBeVisible();
  await waitFor(() => expect(question()).not.toBeInTheDocument());
  expect(card("Tahunan")).toBeChecked();
  expect(amount()).toBe("Rp 8.037.032");
  expect(sent).toEqual([{ billingInterval: "yearly" }]);
});

test("a trial without an invoice reads its next one in the new way", async () => {
  const { user } = await openIntervals({ subscription: trial, invoices: [] });
  await user.click(card("Tahunan"));
  expectQuestion(
    "Mulai tagihan berikutnya kamu bayar Rp 1.990.000 per outlet per tahun.",
  );

  await user.click(button("Ganti ke tahunan"));

  await waitFor(() => expect(question()).not.toBeInTheDocument());
  const estimate = screen.getByRole("region", { name: "Tagihan pertama" });
  expect([...estimate.querySelectorAll("p")].map(textOf).slice(0, 2)).toEqual([
    "Rp 5.970.000",
    "Perkiraan untuk 3 outlet per tahun. Terbit 5 Jan 2027.",
  ]);
});

const first = "Tagihan pertama memakai bulanan kalau kamu belum memilih.";
const next =
  "Ganti cara bayar berlaku untuk tagihan berikutnya, termasuk yang belum dibayar.";
test.each([
  {
    state: "a trial before its first invoice",
    subscription: trial,
    invoices: [],
    text: first,
  },
  {
    state: "a trial with its first invoice",
    subscription: trial,
    invoices: [openInvoice],
    text: next,
  },
  {
    state: "a trial that has paid",
    subscription: {
      ...trial,
      currentPeriodStart: "2027-01-19T09:00:00.000Z",
      currentPeriodEnd: "2027-02-19T09:00:00.000Z",
    },
    invoices: [paid],
    text: next,
  },
  {
    state: "a trial that has chosen",
    subscription: { ...trial, billingInterval: "monthly" as const },
    invoices: [],
    text: next,
  },
  { state: "a running period", subscription: active, text: next },
  { state: "the days of grace", subscription: grace, text: next },
])(
  "says in $state what a change is for",
  async ({ subscription, invoices, text }) => {
    await openIntervals({ subscription, invoices });

    expect(screen.getByRole("radiogroup")).toHaveAccessibleDescription(text);
  },
);

test("a role without the right to change it reads who can", async () => {
  const { user, sent } = await openIntervals({
    user: { permissions: without("billing.manage") },
  });
  const cards = screen.getByRole("radiogroup");
  expect(cards).toHaveAccessibleDescription(
    "Hanya peran yang boleh mengatur langganan yang bisa mengganti cara bayar.",
  );
  expect(cards).toHaveAttribute("aria-disabled", "true");

  await user.click(card("Tahunan"));

  expect(question()).not.toBeInTheDocument();
  expect(sent).toEqual([]);
});

test("a role that has lost the right reads it in the question, and then at the cards", async () => {
  const { user } = await openIntervals();
  apiServer.use(
    http.patch(SUBSCRIPTION, () => fail(403, "E-110011")),
    http.get("/api/auth/get-session", () =>
      ok(session({ permissions: without("billing.manage") })),
    ),
  );
  await user.click(card("Tahunan"));
  await user.click(button("Ganti ke tahunan"));

  expect(await within(question()!).findByRole("alert")).toHaveTextContent(
    "Cara bayar belum digantiPeranmu tidak lagi bisa mengganti cara bayar.",
  );
  await user.click(button("Batal"));
  await waitFor(() =>
    expect(screen.getByRole("radiogroup")).toHaveAccessibleDescription(
      /^Hanya peran/,
    ),
  );
  expect(card("Bulanan")).toBeChecked();
});

test("a change that was refused once can be sent again", async () => {
  const { user, sent } = await openIntervals();
  apiServer.use(
    http.patch(SUBSCRIPTION, () => fail(403, "E-110007"), { once: true }),
  );
  await user.click(card("Tahunan"));
  await user.click(button("Ganti ke tahunan"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Cara bayar belum digantiCoba sekali lagi.",
  );

  await user.click(button("Ganti ke tahunan"));

  await waitFor(() => expect(question()).not.toBeInTheDocument());
  expect(sent).toEqual([{ billingInterval: "yearly" }]);
});

test("reads what is true now when the answer to a change is lost", async () => {
  const { user, untilIdle } = await openIntervals();
  apiServer.use(http.patch(SUBSCRIPTION, () => Response.error()));
  await user.click(card("Tahunan"));
  // The change has arrived all the same.
  apiServer.use(
    http.get(SUBSCRIPTION, () => ok({ ...active, billingInterval: "yearly" })),
    http.get(INVOICES, () =>
      ok([{ ...openInvoice, total: 8_037_032 }], { total: 1 }),
    ),
  );
  await user.click(button("Ganti ke tahunan"));

  expect(await within(question()!).findByRole("alert")).toHaveTextContent(
    "Tidak bisa terhubung ke Lumio.",
  );
  await untilIdle();
  expect(card("Tahunan")).toBeChecked();
  expect(amount()).toBe("Rp 8.037.032");
});

test("the old amount does not stay when the new one cannot be read", async () => {
  const { user } = await openIntervals();
  await user.click(card("Tahunan"));
  apiServer.use(http.get(INVOICES, () => fail(400, "E-100008")));

  await user.click(button("Ganti ke tahunan"));

  await waitFor(() => expect(card("Tahunan")).toHaveFocus());
  expect(card("Tahunan")).toBeChecked();
  expect(screen.queryByText(/873\.032/)).not.toBeInTheDocument();
  expect(
    screen.getByRole("heading", { name: "Tagihan belum bisa dibuka" }),
  ).toBeInTheDocument();

  // Nobody can tell now whether an invoice is open.
  await user.click(card("Bulanan"));
  expectQuestion(
    "Mulai tagihan berikutnya kamu bayar Rp 199.000 per outlet per bulan. Tagihan yang belum dibayar ikut dihitung ulang, nomornya tetap. Kalau kamu sudah transfer, tunggu sampai tagihannya lunas dulu.",
  );
});

test("an older answer does not bring back the interval of before", async () => {
  const { released, release } = hold();
  const { user, untilIdle } = await openIntervals();
  apiServer.use(
    http.get(SUBSCRIPTION, () => released.then(() => ok(active)), {
      once: true,
    }),
  );
  // The person comes back to the tab, and the page asks again.
  window.dispatchEvent(new Event("visibilitychange"));

  await user.click(card("Tahunan"));
  await user.click(button("Ganti ke tahunan"));
  await waitFor(() => expect(question()).not.toBeInTheDocument());
  release();
  await untilIdle();

  expect(card("Tahunan")).toBeChecked();
});

test("the old amount does not stay when the answer and the new amount are lost", async () => {
  const { user } = await openIntervals();
  await user.click(card("Tahunan"));
  apiServer.use(
    http.patch(SUBSCRIPTION, () => Response.error()),
    http.get(SUBSCRIPTION, () => ok({ ...active, billingInterval: "yearly" })),
    http.get(INVOICES, () => fail(400, "E-100008")),
  );

  await user.click(button("Ganti ke tahunan"));

  await waitFor(() => expect(card("Tahunan")).toBeChecked());
  await waitFor(() =>
    expect(screen.queryByText(/873\.032/)).not.toBeInTheDocument(),
  );
  expect(question()).toBeInTheDocument();
});
