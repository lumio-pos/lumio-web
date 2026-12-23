import { http } from "msw";
import type {
  Category,
  Item,
  Outlet,
  Session,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "./api-server.ts";
import { openPage } from "./open-page.tsx";
import { categories, listProducts, outlets, products } from "./products.ts";
import { staff } from "./staff.ts";

type Catalogue = {
  products?: Item[];
  categories?: Category[];
  outlets?: Outlet[];
  user?: Partial<Session>;
  /** Whether the person works in every outlet. */
  hasAllOutlets?: boolean;
};

/**
 * Opens a page of the catalogue that the design draws, with the changes of the
 * test. The list of the products answers to its address as the API does.
 */
export function openProducts(
  url: string,
  {
    products: stored = products,
    categories: allCategories = categories,
    outlets: allOutlets = outlets,
    user,
    hasAllOutlets = true,
  }: Catalogue = {},
) {
  apiServer.use(
    http.get("/api/staff/:staffId", () => ok(staff({ hasAllOutlets }))),
    http.get("/api/outlets", () =>
      ok(allOutlets, { total: allOutlets.length }),
    ),
    http.get("/api/categories", () =>
      ok(allCategories, { total: allCategories.length }),
    ),
    http.get("/api/items", ({ request }) => {
      const { result, meta } = listProducts(stored, new URL(request.url));
      return ok(result, meta);
    }),
  );
  return openPage(url, {
    outletIds: allOutlets.map(({ id }) => id),
    ...user,
  });
}
