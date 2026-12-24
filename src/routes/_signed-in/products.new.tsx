import { createFileRoute } from "@tanstack/react-router";
import { useSession } from "../../features/auth/session.ts";
import { NewProductPage } from "../../features/products/new-product-page.tsx";

export const Route = createFileRoute("/_signed-in/products/new")({
  component: NewProductRoute,
});

function NewProductRoute() {
  const session = useSession();
  return session && <NewProductPage session={session} />;
}
