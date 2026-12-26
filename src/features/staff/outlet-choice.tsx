import { WarningCircleIcon } from "@phosphor-icons/react";
import { useId } from "react";
import { defineMessages, useIntl } from "react-intl";
import type { FieldProps } from "../../components/form/field-props.ts";
import { Checkbox } from "../../components/ui/checkbox/checkbox.tsx";
import styles from "./outlet-choice.module.css";
import type { OutletsInput, StaffChoices } from "./staff-input.ts";

const messages = defineMessages({
  all: {
    id: "staff.outletChoice.all",
    defaultMessage: "Semua outlet, termasuk yang dibuka nanti",
  },
});

type OutletChoiceProps = Omit<
  FieldProps<OutletsInput>,
  "description" | "autoFocus"
> &
  Pick<StaffChoices, "outlets" | "canGiveAll">;

/** A box for each outlet, and one that takes them all. */
export function OutletChoice({
  label,
  name,
  value: { hasAll, ids },
  onChange,
  error,
  isReadOnly = false,
  outlets,
  canGiveAll,
}: OutletChoiceProps) {
  const intl = useIntl();
  const labelId = useId();
  const errorId = useId();
  const choose = (chosen: string[]) =>
    onChange({ hasAll: false, ids: [...new Set(chosen)].sort() });

  return (
    <div
      role="group"
      data-field={name}
      aria-labelledby={labelId}
      aria-describedby={error ? errorId : undefined}
      className={styles.group}
    >
      <div id={labelId} className="lumio-text-body-m">
        {label}
      </div>
      <div className={styles.boxes}>
        {canGiveAll && (
          <Checkbox
            label={intl.formatMessage(messages.all)}
            value={hasAll}
            onChange={(isTicked) => {
              // Taken off again, the boxes below stay as they looked: ticked.
              if (isTicked) onChange({ hasAll: true, ids });
              else choose([...ids, ...outlets.map(({ id }) => id)]);
            }}
            isReadOnly={isReadOnly}
          />
        )}
        {outlets.map((outlet) => (
          <Checkbox
            key={outlet.id}
            label={outlet.name}
            value={hasAll || ids.includes(outlet.id)}
            onChange={(isTicked) =>
              choose(
                isTicked
                  ? [...ids, outlet.id]
                  : ids.filter((id) => id !== outlet.id),
              )
            }
            isReadOnly={isReadOnly || hasAll}
          />
        ))}
      </div>
      {error && (
        <p id={errorId} className={`lumio-text-caption ${styles.error}`}>
          <WarningCircleIcon aria-hidden className={styles.errorIcon} />
          {error}
        </p>
      )}
    </div>
  );
}
