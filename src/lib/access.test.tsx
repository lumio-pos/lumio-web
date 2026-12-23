import { renderHook, waitFor } from "@testing-library/react";
import { http } from "msw";
import type { ReactNode } from "react";
import { createIntl } from "react-intl";
import { expect, test } from "vitest";
import { Providers } from "../providers.tsx";
import { apiServer, fail, ok } from "../testing/api-server.ts";
import { session } from "../testing/session.ts";
import { staff } from "../testing/tenant.ts";
import { readOnlyReason, useWorksInAllOutlets } from "./access.ts";
import type { Session, Staff } from "./api/generated/model/index.valibot.ts";
import { createQueryClient } from "./query-client.ts";

const intl = createIntl({ locale: "id", defaultLocale: "id" });

function subscription(
  changes: Partial<Session["subscriptionStatus"]>,
): Pick<Session, "subscriptionStatus"> {
  return {
    subscriptionStatus: { ...session().subscriptionStatus, ...changes },
  };
}

test.each<[string, Session["permissions"], string]>([
  [
    "the invoices",
    ["outlets.view", "billing.view"],
    "Langganan berhenti. Bayar tagihan untuk mengubah data.",
  ],
  ["no invoices", ["outlets.view"], "Minta pemilik membayar langganan."],
])(
  "a role that sees %s learns why data cannot be changed",
  (_what, permissions, reason) => {
    const stopped = subscription({ state: "read_only", sellingAllowed: false });

    expect(readOnlyReason(intl, session({ ...stopped, permissions }))).toBe(
      reason,
    );
  },
);

test("goes by what the subscription allows and not by the name of its state", () => {
  const allowed = subscription({ state: "read_only", sellingAllowed: true });
  const refused = subscription({ state: "grace", sellingAllowed: false });

  expect(readOnlyReason(intl, session(allowed))).toBeUndefined();
  expect(readOnlyReason(intl, session(refused))).toBeDefined();
});

/** Answers with the profile and keeps whose was asked for. */
function answerProfile(changes: Partial<Staff>) {
  const asked: unknown[] = [];
  apiServer.use(
    http.get("/api/staff/:staffId", ({ params }) => {
      asked.push(params.staffId);
      return ok(staff(changes));
    }),
  );
  return asked;
}

function renderWorksInAllOutlets(person: Session) {
  const queryClient = createQueryClient();
  const { result, rerender } = renderHook(useWorksInAllOutlets, {
    initialProps: person,
    wrapper: ({ children }: { children: ReactNode }) => (
      <Providers queryClient={queryClient}>{children}</Providers>
    ),
  });
  return { result, rerender, queryClient };
}

test.each([true, false])(
  "the own profile says whether the person works in all outlets: %s",
  async (hasAllOutlets) => {
    const asked = answerProfile({ hasAllOutlets });
    const person = session({ staffId: "rina" });
    const { result } = renderWorksInAllOutlets(person);

    expect(result.current).toBeUndefined();
    await waitFor(() => expect(result.current).toBe(hasAllOutlets));
    expect(asked).toEqual(["rina"]);
  },
);

test("nobody can tell for a role that may not see staff", async () => {
  const asked = answerProfile({ hasAllOutlets: true });
  const { result, rerender } = renderWorksInAllOutlets(session());
  await waitFor(() => expect(result.current).toBe(true));

  // The profile is still in the cache.
  rerender(session({ permissions: ["outlets.view"] }));

  expect(result.current).toBeUndefined();
  expect(asked).toHaveLength(1);
});

test("nobody can tell when the profile cannot be read", async () => {
  apiServer.use(http.get("/api/staff/:staffId", () => fail(403, "E-110011")));
  const { result, queryClient } = renderWorksInAllOutlets(session());

  await waitFor(() => expect(queryClient.isFetching()).toBe(0));

  expect(result.current).toBeUndefined();
});
