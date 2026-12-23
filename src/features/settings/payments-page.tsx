import { useIsFetching } from "@tanstack/react-query";
import { PendingStatus } from "../../components/pending-status.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { isLoading } from "../../lib/query-state.ts";
import styles from "./payments-page.module.css";
import { SettingsPage } from "./settings-page.tsx";
import { TendersCard } from "./tenders-card.tsx";

export function PaymentsPage({ session }: { session: Session }) {
  // Each card asks for what it shows, so only the cache knows when all of it is
  // there.
  const loadingCount = useIsFetching({
    predicate: ({ state }) => isLoading(state),
  });
  return (
    <SettingsPage session={session} part="payments">
      <PendingStatus isPending={loadingCount > 0} />
      <div className={styles.cards}>
        <TendersCard session={session} />
      </div>
    </SettingsPage>
  );
}
