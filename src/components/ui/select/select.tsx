import { CaretDownIcon, type Icon } from "@phosphor-icons/react";
import {
  Button,
  Select as AriaSelect,
  SelectValue,
} from "react-aria-components";
import { SelectMenu, type SelectOption } from "./select-menu.tsx";
import styles from "./select.module.css";

type SelectProps = {
  /** Read by screen readers only. */
  label: string;
  icon?: Icon;
  /** The id of an option. */
  value: string;
  onChange: (id: string) => void;
  isDisabled?: boolean;
  options: SelectOption[];
};

/** As wide as the element around it, and its menu is as wide as the field. */
export function Select({
  label,
  icon: LeadingIcon,
  value,
  onChange,
  isDisabled,
  options,
}: SelectProps) {
  return (
    <AriaSelect
      aria-label={label}
      value={value}
      onChange={(id) => {
        if (id !== null) onChange(String(id));
      }}
      isDisabled={isDisabled}
    >
      <Button className={`lumio-text-body-l ${styles.field}`}>
        {LeadingIcon && <LeadingIcon aria-hidden className={styles.icon} />}
        {/* Without a text of ours, React Aria writes "Select an item" when no
            option has the value. */}
        <SelectValue className={styles.text}>
          {({ selectedText }) => (
            // The line is cut when the field is too narrow.
            <span title={selectedText || undefined}>{selectedText}</span>
          )}
        </SelectValue>
        <CaretDownIcon aria-hidden className={styles.icon} />
      </Button>
      <SelectMenu options={options} />
    </AriaSelect>
  );
}
