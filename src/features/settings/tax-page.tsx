import { useIsFetching } from "@tanstack/react-query";
import { PendingStatus } from "../../components/pending-status.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { isLoading } from "../../lib/query-state.ts";
import styles from "./cards.module.css";
import { OutletRatesCard } from "./outlet-rates-card.tsx";
import { PbjtCard } from "./pbjt-card.tsx";
import { SettingsPage } from "./settings-page.tsx";

export function TaxPage({ session }: { session: Session }) {
  const loadingCount = useIsFetching({
    predicate: ({ state }) => isLoading(state),
  });
  const hasOutlet = session.permissions.includes("outlets.view");
  return (
    <SettingsPage session={session} part="tax">
      <PendingStatus isPending={loadingCount > 0} />
      <div className={`${styles.cards} ${hasOutlet ? styles.hasOutlet : ""}`}>
        <PbjtCard session={session} />
        {hasOutlet && <OutletRatesCard session={session} />}
      </div>
    </SettingsPage>
  );
}
