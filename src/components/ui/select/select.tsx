import { CaretDownIcon, CheckIcon, type Icon } from "@phosphor-icons/react";
import {
  Button,
  ListBox,
  ListBoxItem,
  Popover,
  Select as AriaSelect,
  SelectValue,
} from "react-aria-components";
import styles from "./select.module.css";

type SelectProps = {
  /** Read by screen readers only. */
  label: string;
  icon: Icon;
  /** The id of an option. */
  value: string;
  onChange: (id: string) => void;
  isDisabled?: boolean;
  options: { id: string; name: string }[];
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
        <LeadingIcon aria-hidden className={styles.icon} />
        {/* Without a text of ours, React Aria writes "Select an item" when no
            option has the value. */}
        <SelectValue className={styles.text}>
          {({ selectedText }) => selectedText}
        </SelectValue>
        <CaretDownIcon aria-hidden className={styles.icon} />
      </Button>
      <Popover offset={4} maxHeight={320} className={styles.menu}>
        <ListBox items={options} className={styles.list}>
          {({ name }) => (
            <ListBoxItem
              textValue={name}
              className={`lumio-text-body-m ${styles.option}`}
            >
              {({ isSelected }) => (
                <>
                  <span className={styles.text}>{name}</span>
                  {isSelected && (
                    <CheckIcon aria-hidden className={styles.icon} />
                  )}
                </>
              )}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </AriaSelect>
  );
}
