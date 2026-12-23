import { StorefrontIcon } from "@phosphor-icons/react";
import { defineMessages, useIntl } from "react-intl";
import { Select } from "../../components/ui/select/select.tsx";
import type { Outlet } from "../../lib/api/generated/model/index.valibot.ts";
import styles from "./outlet-select.module.css";

const messages = defineMessages({
  label: { id: "home.outletSelect.label", defaultMessage: "Outlet" },
  all: { id: "home.outletSelect.all", defaultMessage: "Semua outlet" },
});

const allOutlets = "all";

type OutletSelectProps = {
  /** The active ones. Undefined while they load and after they failed. */
  outlets: Outlet[] | undefined;
  /** Undefined for all of them. The field stays empty for an unknown one. */
  outletId: string | undefined;
  onChange: (outletId: string | undefined) => void;
};

export function OutletSelect({
  outlets = [],
  outletId,
  onChange,
}: OutletSelectProps) {
  const intl = useIntl();
  return (
    <div className={styles.select}>
      <Select
        label={intl.formatMessage(messages.label)}
        icon={StorefrontIcon}
        value={outletId ?? allOutlets}
        onChange={(id) => onChange(id === allOutlets ? undefined : id)}
        isDisabled={outlets.length === 0}
        options={[
          { id: allOutlets, name: intl.formatMessage(messages.all) },
          ...outlets,
        ]}
      />
    </div>
  );
}
