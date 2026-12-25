import { queryOptions } from "@tanstack/react-query";
import { readAllPages } from "../../lib/api/all-pages.ts";
import {
  getListSalesQueryKey,
  listDevices,
  listItems,
  listOutletTenders,
  listOutlets,
  listSales,
  listStaff,
  listTenders,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Permission,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";

const neededPermissions: Permission[] = [
  "sales.view",
  "outlets.view",
  "outlets.manage",
  "catalogue.view",
  "catalogue.manage",
  "staff.view",
  "staff.manage",
  "roles.view",
  "selling-settings.view",
  "tenders.manage",
  "devices.view",
  "devices.manage",
];

/** Whether the role can read how far each step is and do every one of them. */
export function mayDoFirstSteps({ permissions }: Session): boolean {
  return neededPermissions.every((each) => permissions.includes(each));
}

export type FirstSteps = {
  /** What the business has for each step. A step without anything is open. */
  counts: Record<"outlet" | "product" | "staff" | "payment" | "device", number>;
  /** Of one active outlet. Undefined without any. */
  outletName: string | undefined;
};

/**
 * How far a new business is with its first steps. Null for one that has sold
 * something or has done them all.
 */
export function firstStepsQuery(session: Session) {
  return queryOptions({
    // Without the outlets of the session. The steps would go away for a moment
    // when somebody makes one in another tab.
    queryKey: [...getListSalesQueryKey({ limit: 1 }), "first-steps"],
    queryFn: ({ signal }) => readFirstSteps(session, signal),
    // Null is the last word of a visit, and asking again could only fail.
    staleTime: ({ state }) => (state.data === null ? Infinity : 0),
    // Whoever comes back from the page of a step never sees it open again.
    gcTime: 0,
  });
}

async function readFirstSteps(
  { staffId }: Session,
  signal: AbortSignal,
): Promise<FirstSteps | null> {
  // Alone, because a business that has sold needs none of the others.
  const sales = await listSales({ limit: 1 }, { signal });
  if (sales.result.length > 0) return null;

  const [outlets, products, staff, tenders, devices] = await Promise.all([
    readAllPages((page) =>
      listOutlets({ ...page, isActive: true }, { signal }),
    ),
    listItems({ isActive: true, isIngredient: false, pageSize: 1 }, { signal }),
    readAllPages((page) => listStaff({ ...page, isActive: true }, { signal })),
    readAllPages((page) =>
      listTenders({ ...page, isActive: true }, { signal }),
    ),
    readAllPages((page) => listDevices(page, { signal })),
  ]);
  // Somebody who works in some outlets sees the sales of those only, and the
  // business can have sold in the others. The page does not ask for them, but
  // their profile can come later than the report.
  const me = staff.rows.find(({ id }) => id === staffId);
  if (!me?.hasAllOutlets) return null;
  // A new tender is on at no outlet, and a till offers only those of its own.
  // Without one besides cash, no outlet has to be asked.
  const accepted = tenders.rows.some(({ kind }) => kind !== "cash")
    ? await Promise.all(
        outlets.rows.map(({ id }) =>
          // One page. An outlet accepts 20 tenders at most.
          listOutletTenders(id, { pageSize: 200 }, { signal }),
        ),
      )
    : [];
  const offered = accepted
    .flatMap(({ result }) => result)
    .filter(({ kind }) => kind !== "cash");

  const counts = {
    // Every list by page has a total. Its type is optional, because all answers
    // share one type of `meta`.
    outlet: outlets.rows.length,
    product: products.meta.total ?? 0,
    // Sign-up makes the profile of the owner, without a PIN, and the tender for
    // cash.
    staff: staff.rows.filter(({ isPinSet }) => isPinSet).length,
    payment: new Set(offered.map(({ id }) => id)).size,
    // A locked till still works, and a revoked one is out for good.
    device: devices.rows.filter(({ state }) => state !== "revoked").length,
  };
  const isDone = Object.values(counts).every((count) => count > 0);
  return isDone ? null : { counts, outletName: outlets.rows.at(0)?.name };
}
