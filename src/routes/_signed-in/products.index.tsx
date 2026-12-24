import { createFileRoute } from "@tanstack/react-router";
import * as v from "valibot";
import { useSession } from "../../features/auth/session.ts";
import { ProductsPage } from "../../features/products/products-page.tsx";
import {
  choiceParam,
  idParam,
  pageParam,
  textParam,
} from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/products/")({
  validateSearch: v.object({
    search: textParam,
    categoryId: idParam,
    status: choiceParam("active", "archived"),
    page: pageParam,
  }),
  component: ProductsRoute,
});

function ProductsRoute() {
  const session = useSession();
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    session && (
      <ProductsPage
        session={session}
        filters={filters}
        onFilterChange={(changes) =>
          void navigate({
            // A new filter starts at the first page.
            search: (last) => ({ ...last, page: undefined, ...changes }),
            replace: true,
            resetScroll: false,
          })
        }
      />
    )
  );
}
