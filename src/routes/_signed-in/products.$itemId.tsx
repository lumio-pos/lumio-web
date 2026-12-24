import { createFileRoute, useLocation } from "@tanstack/react-router";
import * as v from "valibot";
import { useSession } from "../../features/auth/session.ts";
import { forgetFailedPhoto } from "../../features/products/failed-photo.ts";
import {
  ProductNotFoundPage,
  ProductPage,
} from "../../features/products/product-page.tsx";
import { idParam } from "../../lib/search-params.ts";

export const Route = createFileRoute("/_signed-in/products/$itemId")({
  // Not when the page opens: a new product can bring the failure along.
  onLeave: ({ context, params }) =>
    forgetFailedPhoto(context.queryClient, params.itemId),
  component: ProductRoute,
});

function ProductRoute() {
  const session = useSession();
  const { itemId } = Route.useParams();
  const isPriceFirst = useLocation({
    select: ({ state }) => state.isPriceFirst ?? false,
  });
  const id = v.parse(idParam, itemId);
  if (!session) return null;
  // No product has such an id, and the API would refuse the request.
  if (id === undefined) return <ProductNotFoundPage />;
  return (
    <ProductPage
      // Nothing of one product may stay when Back leads to another one.
      key={id}
      session={session}
      itemId={id}
      isPriceFirst={isPriceFirst}
    />
  );
}
