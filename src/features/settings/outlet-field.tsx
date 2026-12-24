import { defineMessage, useIntl } from "react-intl";
import { SelectField } from "../../components/ui/select-field/select-field.tsx";
import type { Outlet } from "../../lib/api/generated/model/index.valibot.ts";
import { FieldSkeleton } from "./field-skeleton.tsx";

const labelMessage = defineMessage({
  id: "settings.outletField.label",
  defaultMessage: "Outlet",
});

type OutletFieldProps = {
  /** The active ones. Undefined while they load. */
  outlets: Outlet[] | undefined;
  outlet: Outlet | undefined;
  /** How many the session says there are, for the time before the names. */
  expectedCount: number;
  onChange: (outletId: string) => void;
};

/** Which outlet a card is about. A single one is no choice. */
export function OutletField({
  outlets,
  outlet,
  expectedCount,
  onChange,
}: OutletFieldProps) {
  const intl = useIntl();
  if ((outlets?.length ?? expectedCount) < 2) return null;
  if (!outlets) return <FieldSkeleton />;
  return (
    <SelectField
      label={intl.formatMessage(labelMessage)}
      value={outlet?.id ?? null}
      onChange={(id) => {
        if (id !== null) onChange(id);
      }}
      options={outlets}
    />
  );
}
