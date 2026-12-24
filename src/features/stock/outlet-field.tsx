import { StorefrontIcon } from "@phosphor-icons/react";
import { defineMessages, useIntl } from "react-intl";
import type { FieldProps } from "../../components/form/field-props.ts";
import { SelectField } from "../../components/ui/select-field/select-field.tsx";
import type { Outlet } from "../../lib/api/generated/model/index.valibot.ts";
import styles from "./stock.module.css";

const messages = defineMessages({
  label: { id: "stock.outletField.label", defaultMessage: "Outlet" },
});

type OutletFieldProps = Omit<FieldProps<string>, "label"> & {
  outlets: Outlet[];
};

/** For which outlet a form writes. With a single one there is no choice. */
export function OutletField({
  outlets,
  onChange,
  ...fieldProps
}: OutletFieldProps) {
  const intl = useIntl();
  const label = intl.formatMessage(messages.label);
  if (outlets.length === 1) {
    return (
      <div className={styles.onlyOutlet}>
        <p className="lumio-text-body-m">{label}</p>
        <p className="lumio-text-body-l">{outlets[0].name}</p>
      </div>
    );
  }
  return (
    <SelectField
      {...fieldProps}
      label={label}
      icon={StorefrontIcon}
      onChange={(id) => id !== null && onChange(id)}
      options={outlets}
    />
  );
}
