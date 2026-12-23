import { useIsFetching } from "@tanstack/react-query";
import { PendingStatus } from "../../components/pending-status.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { isLoading } from "../../lib/query-state.ts";
import styles from "./cards.module.css";
import { PbjtCard } from "./pbjt-card.tsx";
import { SettingsPage } from "./settings-page.tsx";

export function TaxPage({ session }: { session: Session }) {
  const loadingCount = useIsFetching({
    predicate: ({ state }) => isLoading(state),
  });
  return (
    <SettingsPage session={session} part="tax">
      <PendingStatus isPending={loadingCount > 0} />
      <div className={styles.cards}>
        <PbjtCard session={session} />
      </div>
    </SettingsPage>
  );
}
