import { CheckIcon } from "@phosphor-icons/react";
import { ListBox, ListBoxItem, Popover } from "react-aria-components";
import menuStyles from "../menu/menu.module.css";
import styles from "./select.module.css";

export type SelectOption = { id: string; name: string };

/** Belongs in a Select of React Aria. As wide as the field that opens it. */
export function SelectMenu({ options }: { options: SelectOption[] }) {
  return (
    <Popover
      offset={4}
      maxHeight={320}
      className={`${menuStyles.menu} ${styles.menu}`}
    >
      <ListBox items={options} className={menuStyles.list}>
        {({ name }) => (
          <ListBoxItem
            textValue={name}
            className={`lumio-text-body-m ${menuStyles.item}`}
          >
            {({ isSelected }) => (
              <>
                {/* The line is cut when the menu is too narrow. */}
                <span className={menuStyles.text} title={name}>
                  {name}
                </span>
                {isSelected && (
                  <CheckIcon aria-hidden className={menuStyles.icon} />
                )}
              </>
            )}
          </ListBoxItem>
        )}
      </ListBox>
    </Popover>
  );
}
