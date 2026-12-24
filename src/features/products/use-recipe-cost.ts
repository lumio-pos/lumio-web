import { useQueries, useQuery } from "@tanstack/react-query";
import type {
  Item,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { parseDecimal } from "../../lib/decimal.ts";
import { outletsQuery } from "../../lib/outlets.ts";
import { hasFailed, isLoading } from "../../lib/query-state.ts";
import { type IngredientLine, quantityRules } from "./ingredient-lines.ts";
import { stockLevelQuery } from "./queries.ts";
import { lineCost } from "./recipe-cost.ts";

/**
 * In ten-millionths of a rupiah. Null when nothing counts, as for an ingredient
 * whose stock is not tracked.
 */
export type Cost = bigint | "loading" | "failed" | null;

const permissions = ["outlets.view", "stock.view", "costs.view"] as const;

/**
 * What the lines of a recipe cost at the average cost of their ingredients.
 * Every outlet has an average of its own, so there is one answer only for a
 * person with one outlet. Undefined for everybody else.
 */
export function useRecipeCost(
  session: Session,
  lines: IngredientLine[],
  ingredients: Item[],
) {
  const canView = permissions.every((each) =>
    session.permissions.includes(each),
  );
  const outlets = useQuery({ ...outletsQuery(session), enabled: canView });
  const active = outlets.data?.filter(({ isActive }) => isActive) ?? [];
  const outletId = canView && active.length === 1 ? active[0].id : undefined;

  const used = ingredients.filter(({ id }) =>
    lines.some(({ ingredientId }) => ingredientId === id),
  );
  const tracked = outletId ? used.filter(({ isStocked }) => isStocked) : [];
  const levels = useQueries({
    queries: tracked.map(({ id }) => stockLevelQuery(outletId ?? "", id)),
  });
  if (!outletId) return undefined;

  const costs = lines.map(costOf);
  return {
    lines: costs,
    total: addUp(costs),
    untracked: used.filter(({ isStocked }) => !isStocked),
    withoutCost: tracked.filter((_, index) => unitCostAt(index) === null),
  };

  function costOf({ ingredientId, quantity }: IngredientLine): Cost {
    const index = tracked.findIndex(({ id }) => id === ingredientId);
    if (index < 0) return null;
    const unitCost = unitCostAt(index);
    const parsed = parseDecimal(quantity, quantityRules);
    if (unitCost === null || !("value" in parsed)) return null;
    if (unitCost === "loading" || unitCost === "failed") return unitCost;
    return lineCost(parsed.value, unitCost);
  }

  function unitCostAt(index: number) {
    const level = levels[index];
    if (isLoading(level)) return "loading";
    if (hasFailed(level)) return "failed";
    const cost = level.data?.averageCostAmount ?? null;
    // 0 until the first goods come in.
    return Number(cost) > 0 ? cost : null;
  }
}

function addUp(costs: Cost[]): Cost {
  if (costs.includes("loading")) return "loading";
  if (costs.includes("failed")) return "failed";
  const known = costs.filter((cost) => typeof cost === "bigint");
  return known.length > 0 ? known.reduce((sum, cost) => sum + cost, 0n) : null;
}
