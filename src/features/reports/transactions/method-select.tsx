import { defineMessages, useIntl } from "react-intl";
import { Select } from "../../../components/ui/select/select.tsx";
import type { Tender } from "../../../lib/api/generated/model/index.valibot.ts";
import { tenderKindMessages, tenderKinds } from "./labels.ts";
import styles from "./method-select.module.css";

const messages = defineMessages({
  label: { id: "reports.transactions.methods", defaultMessage: "Metode" },
  all: {
    id: "reports.transactions.allMethods",
    defaultMessage: "Semua metode",
  },
});

type MethodSelectProps = {
  /** Undefined for all of them. */
  method: Tender["kind"] | undefined;
  onChange: (method: Tender["kind"] | undefined) => void;
};

/** How it was paid, or paid back, in the toolbar of a list. */
export function MethodSelect({ method, onChange }: MethodSelectProps) {
  const intl = useIntl();
  return (
    <div className={styles.method}>
      <Select
        label={intl.formatMessage(messages.label)}
        value={method ?? "all"}
        onChange={(id) => onChange(tenderKinds.find((kind) => kind === id))}
        options={[
          { id: "all", name: intl.formatMessage(messages.all) },
          ...tenderKinds.map((kind) => ({
            id: kind,
            name: intl.formatMessage(tenderKindMessages[kind]),
          })),
        ]}
      />
    </div>
  );
}
