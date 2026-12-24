import { StorefrontIcon } from "@phosphor-icons/react";
import { defineMessages, useIntl } from "react-intl";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import styles from "./stock.module.css";

const messages = defineMessages({
  title: { id: "stock.noOutlet.title", defaultMessage: "Belum ada outlet" },
  description: {
    id: "stock.noOutlet.description",
    defaultMessage:
      "Stok dicatat per outlet, jadi baru ada setelah ada outlet.",
  },
});

/** Takes the place of the content before the first outlet. */
export function NoOutlet() {
  const intl = useIntl();
  return (
    <div className={`${styles.box} ${styles.noOutlet}`}>
      <EmptyState
        icon={StorefrontIcon}
        title={intl.formatMessage(messages.title)}
        headingLevel={2}
        description={intl.formatMessage(messages.description)}
      />
    </div>
  );
}
