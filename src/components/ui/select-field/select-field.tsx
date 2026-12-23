import { CaretDownIcon, type Icon } from "@phosphor-icons/react";
import { useId, useState } from "react";
import {
  Button,
  Label,
  Select as AriaSelect,
  SelectValue,
} from "react-aria-components";
import type { CompactProps, FieldProps } from "../../form/field-props.ts";
import { SelectMenu, type SelectOption } from "../select/select-menu.tsx";
import { FieldHelp } from "../text-field/field-help.tsx";
import fieldStyles from "../text-field/text-field.module.css";
import styles from "./select-field.module.css";

type SelectFieldProps = FieldProps<string | null> &
  Pick<CompactProps, "size"> & {
    icon?: Icon;
    options: (SelectOption & {
      /** The text of the closed field, when it is not the one of the menu. */
      chosenName?: string;
    })[];
    /** Shows as long as nothing is chosen. */
    placeholder?: string;
  };

/** A choice in a form. The value is the id of an option. */
export function SelectField({
  label,
  name,
  value,
  onChange,
  description,
  error,
  autoFocus,
  isReadOnly = false,
  size = "medium",
  icon: LeadingIcon,
  options,
  placeholder,
}: SelectFieldProps) {
  const helperId = useId();
  const helper = error ? undefined : description;
  const [isOpen, setIsOpen] = useState(false);
  const chosen = options.find((option) => option.id === value);
  const text =
    value === null ? placeholder : (chosen?.chosenName ?? chosen?.name);

  return (
    <AriaSelect
      data-field={name}
      value={value}
      onChange={(id) => {
        // The arrow keys and letters also choose while the menu is closed.
        if (!isReadOnly && id !== null) onChange(String(id));
      }}
      isOpen={isOpen}
      onOpenChange={(isAsked) => setIsOpen(isAsked && !isReadOnly)}
      autoFocus={autoFocus}
      isInvalid={Boolean(error)}
      validationBehavior="aria"
      aria-describedby={helper ? helperId : undefined}
      className={`${fieldStyles.field} ${fieldStyles[size]} ${styles.field}`}
      // React Aria knows no read-only select, and a disabled one would lose the
      // focus.
      data-readonly={isReadOnly || undefined}
      render={(rootProps) => (
        <div {...rootProps} aria-disabled={isReadOnly || undefined} />
      )}
    >
      <Label className={`lumio-text-body-m ${fieldStyles.label}`}>
        {label}
      </Label>
      <Button
        aria-disabled={isReadOnly || undefined}
        className={`lumio-text-body-l ${styles.trigger}`}
      >
        {LeadingIcon && <LeadingIcon aria-hidden className={styles.icon} />}
        <SelectValue className={styles.text}>
          {/* The line is cut when the field is too narrow. */}
          <span title={text}>{text}</span>
        </SelectValue>
        <CaretDownIcon aria-hidden className={styles.icon} />
      </Button>
      <SelectMenu options={options} />
      <FieldHelp helperId={helperId} helper={helper} error={error} />
    </AriaSelect>
  );
}
