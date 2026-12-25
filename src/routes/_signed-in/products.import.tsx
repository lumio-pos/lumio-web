import { createFileRoute } from "@tanstack/react-router";
import { useSession } from "../../features/auth/session.ts";
import { ImportPage } from "../../features/products/import-page.tsx";
import { FirstStockCard } from "../../features/stock/first-stock-card.tsx";

export const Route = createFileRoute("/_signed-in/products/import")({
  component: ImportRoute,
});

function ImportRoute() {
  const session = useSession();
  return (
    session && (
      <ImportPage
        session={session}
        renderStock={(lines) => (
          <FirstStockCard session={session} lines={lines} />
        )}
      />
    )
  );
}
