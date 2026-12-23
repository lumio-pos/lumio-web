import { useIsFetching } from "@tanstack/react-query";
import { NoOutletAccess } from "../../components/layout/no-outlet-access.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { isLoading } from "../../lib/query-state.ts";
import { OutletTendersCard } from "./outlet-tenders-card.tsx";
import styles from "./payments-page.module.css";
import { SettingsPage } from "./settings-page.tsx";
import { TendersCard } from "./tenders-card.tsx";

type PaymentsPageProps = {
  session: Session;
  /** Without it the first outlet by name is shown. */
  outletId: string | undefined;
  onOutletChange: (outletId: string) => void;
};

export function PaymentsPage({
  session,
  outletId,
  onOutletChange,
}: PaymentsPageProps) {
  // Each card asks for what it shows, so only the cache knows when all of it is
  // there.
  const loadingCount = useIsFetching({
    predicate: ({ state }) => isLoading(state),
  });
  const hasOutlet = session.permissions.includes("outlets.view");

  if (outletId !== undefined && !session.outletIds.includes(outletId)) {
    return (
      <SettingsPage session={session} part="payments">
        <NoOutletAccess hasOtherOutlets={false} />
      </SettingsPage>
    );
  }
  return (
    <SettingsPage session={session} part="payments">
      <PendingStatus isPending={loadingCount > 0} />
      <div className={`${styles.cards} ${hasOutlet ? styles.hasOutlet : ""}`}>
        <TendersCard session={session} />
        {hasOutlet && (
          <OutletTendersCard
            session={session}
            outletId={outletId}
            onOutletChange={onOutletChange}
          />
        )}
      </div>
    </SettingsPage>
  );
}
