import { screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect } from "vitest";
import type {
  Discount,
  DiscountUpdate,
  Session,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "./api-server.ts";
import { discounts as designDiscounts } from "./discounts.ts";
import { openPage } from "./open-page.tsx";

type Discounts = {
  url?: string;
  /** A test that adds one to this array also adds it to the answers. */
  discounts?: Discount[];
  user?: Partial<Session>;
  /** Whether the person works in every outlet. */
  hasAllOutlets?: boolean;
};

/** Opens the page Diskon as the design draws it, with the changes of the test. */
export function openDiscounts({
  url = "/discounts",
  discounts = designDiscounts,
  user,
  hasAllOutlets = true,
}: Discounts = {}) {
  apiServer.use(
    http.get("/api/discounts", () =>
      ok(discounts, { total: discounts.length }),
    ),
  );
  return openPage(url, { hasAllOutlets, ...user });
}

/**
 * Opens the form of a discount, and stores a change the way the API does. The
 * first answers can get lost.
 */
export async function openDiscountForm(
  first: Discount,
  {
    lostAnswers = 0,
    ...options
  }: Omit<Discounts, "discounts"> & { lostAnswers?: number } = {},
) {
  const discounts = [first];
  const page = openDiscounts({ discounts, ...options });
  const sent: DiscountUpdate[] = [];
  apiServer.use(
    http.patch<never, DiscountUpdate>(
      `/api/discounts/${first.id}`,
      async ({ request }) => {
        const changes = await request.json();
        sent.push(changes);
        discounts[0] = { ...discounts[0], ...changes } as Discount;
        return sent.length <= lostAnswers
          ? HttpResponse.error()
          : ok(discounts[0]);
      },
    ),
  );
  await openFromRow(page.user, first.name);
  return { ...page, sent };
}

export async function openFromRow(
  user: ReturnType<typeof openDiscounts>["user"],
  name: string,
) {
  await user.click(
    await screen.findByRole("button", { name: `Aksi untuk ${name}` }),
  );
  await user.click(screen.getByRole("menuitem", { name: "Ubah diskon" }));
  await waitFor(() =>
    expect(screen.getByRole("textbox", { name: "Nama diskon" })).toHaveFocus(),
  );
}
