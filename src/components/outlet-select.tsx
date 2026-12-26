import { StorefrontIcon } from "@phosphor-icons/react";
import { defineMessages, useIntl } from "react-intl";
import type { Outlet } from "../lib/api/generated/model/index.valibot.ts";
import { Select } from "./ui/select/select.tsx";

const messages = defineMessages({
  label: { id: "app.outletSelect.label", defaultMessage: "Outlet" },
  all: { id: "app.outletSelect.all", defaultMessage: "Semua outlet" },
});

const allOutlets = "all";

type OutletSelectProps = {
  /** The active ones. Undefined while they load and after they failed. */
  outlets: Pick<Outlet, "id" | "name">[] | undefined;
  /** Undefined for all of them. The field stays empty for an unknown one. */
  outletId: string | undefined;
  onChange: (outletId: string | undefined) => void;
  /** False on a page that is always about one outlet. */
  hasAll?: boolean;
};

/** As wide as the element around it. */
export function OutletSelect({
  outlets = [],
  outletId,
  onChange,
  hasAll = true,
}: OutletSelectProps) {
  const intl = useIntl();
  return (
    <Select
      label={intl.formatMessage(messages.label)}
      icon={StorefrontIcon}
      value={outletId ?? allOutlets}
      onChange={(id) => onChange(id === allOutlets ? undefined : id)}
      isDisabled={outlets.length === 0}
      options={
        hasAll
          ? [
              { id: allOutlets, name: intl.formatMessage(messages.all) },
              ...outlets,
            ]
          : outlets
      }
    />
  );
}
