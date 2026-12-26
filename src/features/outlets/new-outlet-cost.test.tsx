import { screen, waitFor } from "@testing-library/react";
import { http } from "msw";
import { expect, test, vi } from "vitest";
import type {
  Subscription,
  SubscriptionStatus,
} from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { planPrice, subscription } from "../../testing/billing.ts";
import { renderPart } from "../../testing/render-part.tsx";
import { session } from "../../testing/session.ts";
import { NewOutletCost } from "./new-outlet-cost.tsx";

const owner = session({ permissions: ["billing.view"] });
const inState = (state: SubscriptionStatus["state"]) => ({
  status: { ...subscription().status, state },
});

function answerBilling(changes: Partial<Subscription> = {}) {
  const answerPlan = vi.fn(() => ok(planPrice));
  const answerSubscription = vi.fn(() => ok(subscription(changes)));
  apiServer.use(
    http.get("/api/billing/plan", answerPlan),
    http.get("/api/subscription", answerSubscription),
  );
  return { answerPlan, answerSubscription };
}

test.each<{ name: string; changes: Partial<Subscription>; says: string[] }>([
  {
    name: "a business that pays by the month",
    changes: { billingInterval: "monthly" },
    says: [
      "Menambah tagihan bulanan",
      "Rp 199.000 per bulan, dihitung per hari di tagihan berikutnya.",
    ],
  },
  {
    name: "a business that has not chosen an interval",
    changes: { billingInterval: null },
    says: [
      "Menambah tagihan bulanan",
      "Rp 199.000 per bulan, dihitung per hari di tagihan berikutnya.",
    ],
  },
  {
    name: "a business that pays by the year",
    changes: { billingInterval: "yearly" },
    says: [
      "Menambah tagihan tahunan",
      "Rp 1.990.000 per tahun, dihitung per hari di tagihan berikutnya.",
    ],
  },
  {
    name: "a business whose bill is overdue",
    changes: inState("grace"),
    says: [
      "Menambah tagihan bulanan",
      "Rp 199.000 per bulan, ikut di tagihan berikutnya.",
    ],
  },
  {
    name: "a business that has stopped",
    changes: inState("read_only"),
    says: [
      "Menambah tagihan bulanan",
      "Rp 199.000 per bulan, ikut di tagihan berikutnya.",
    ],
  },
  {
    // It ends at 00.30 of the 19th in Jakarta.
    name: "a business that still tries Lumio",
    changes: { ...inState("trial"), trialEndsAt: "2027-01-18T17:30:00.000Z" },
    says: [
      "Gratis selama masa coba",
      "Mulai 19 Jan 2027, outlet ini Rp 199.000 per bulan.",
    ],
  },
])("tells $name what one more outlet costs", async ({ changes, says }) => {
  answerBilling(changes);
  renderPart(<NewOutletCost session={owner} />);

  const [title, text] = says;
  expect(await screen.findByText(title)).toBeInTheDocument();
  expect(screen.getByText(text)).toBeInTheDocument();
});

test.each(["/api/billing/plan", "/api/subscription"])(
  "without an answer from %s the text goes without a price",
  async (address) => {
    answerBilling();
    apiServer.use(http.get(address, () => fail(403, "E-110011")));
    const { queryClient } = renderPart(<NewOutletCost session={owner} />);

    await waitFor(() => expect(queryClient.isFetching()).toBe(0));

    expect(screen.getByText("Menambah tagihan")).toBeInTheDocument();
    expect(
      screen.getByText("Outlet ini ikut dihitung di tagihan berikutnya."),
    ).toBeInTheDocument();
  },
);

test("a role that may not see the bill asks for nothing and reads no price", async () => {
  const { answerPlan, answerSubscription } = answerBilling();
  const { queryClient } = renderPart(<NewOutletCost session={session()} />);

  await waitFor(() => expect(queryClient.isFetching()).toBe(0));

  expect(screen.getByText("Menambah tagihan")).toBeInTheDocument();
  expect(answerPlan).not.toHaveBeenCalled();
  expect(answerSubscription).not.toHaveBeenCalled();
});
