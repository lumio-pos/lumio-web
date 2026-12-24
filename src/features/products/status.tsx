import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { Badge } from "../../components/ui/badge/badge.tsx";
import { Select } from "../../components/ui/select/select.tsx";
import type { Status } from "./queries.ts";
import styles from "./status.module.css";

const messages = defineMessages({
  label: { id: "products.status.label", defaultMessage: "Status" },
  all: { id: "products.status.all", defaultMessage: "Semua status" },
  active: { id: "products.status.active", defaultMessage: "Aktif" },
  archived: { id: "products.status.archived", defaultMessage: "Diarsipkan" },
});

const statuses = ["active", "archived"] as const;

export function StatusBadge({ isActive }: { isActive: boolean }) {
  return (
    <Badge tone={isActive ? "success" : "neutral"}>
      <FormattedMessage {...(isActive ? messages.active : messages.archived)} />
    </Badge>
  );
}

type StatusSelectProps = {
  /** Undefined for both. */
  status: Status | undefined;
  onChange: (status: Status | undefined) => void;
};

export function StatusSelect({ status, onChange }: StatusSelectProps) {
  const intl = useIntl();
  return (
    <div className={styles.select}>
      <Select
        label={intl.formatMessage(messages.label)}
        value={status ?? "all"}
        onChange={(id) => onChange(statuses.find((each) => each === id))}
        options={(["all", ...statuses] as const).map((id) => ({
          id,
          name: intl.formatMessage(messages[id]),
        }))}
      />
    </div>
  );
}
