import { DotsThreeIcon } from "@phosphor-icons/react";
import { createLink, type LinkProps } from "@tanstack/react-router";
import { type ComponentProps, type RefObject, useId, useRef } from "react";
import {
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
  TooltipTrigger,
} from "react-aria-components";
import { defineMessage, useIntl } from "react-intl";
import { Button } from "../button/button.tsx";
import { Tooltip } from "../tooltip/tooltip.tsx";
import menuStyles from "./menu.module.css";
import styles from "./row-menu.module.css";

const nameMessage = defineMessage<{ name: string }>({
  id: "ui.rowMenu.name",
  defaultMessage: "Aksi untuk {name}",
});

export type MenuAction = {
  id: string;
  label: string;
  /** Why this cannot be done now. The item can be reached and does nothing. */
  unavailableReason?: string;
} & (
  | { onAction: () => void }
  // The two left out belong to an <a>, and the item is none.
  | { link: Omit<LinkProps, "activeProps" | "inactiveProps"> }
);

type RowMenuProps = {
  /** What the row is about. */
  name: string;
  /** Those the role has. Without one there is no menu. */
  actions: MenuAction[];
};

export function RowMenu({ name, actions }: RowMenuProps) {
  const intl = useIntl();
  const menuRef = useRef<HTMLDivElement>(null);
  if (actions.length === 0) return null;
  return (
    <MenuTrigger>
      <Button variant="ghost" size="small" isIconOnly icon={<DotsThreeIcon />}>
        {intl.formatMessage(nameMessage, { name })}
      </Button>
      <Popover
        placement="bottom end"
        offset={4}
        className={`${menuStyles.menu} ${styles.menu}`}
      >
        <Menu ref={menuRef} className={menuStyles.list}>
          {actions.map((action) => toItem(action, menuRef))}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

const LinkItem = createLink(MenuItem);
const itemClassName = `lumio-text-body-m ${menuStyles.item}`;

function toItem(action: MenuAction, menuRef: RefObject<HTMLElement | null>) {
  const { id, label, unavailableReason } = action;
  if (unavailableReason !== undefined) {
    return (
      <UnavailableItem
        key={id}
        label={label}
        reason={unavailableReason}
        menuRef={menuRef}
      />
    );
  }
  return "link" in action ? (
    <LinkItem
      key={id}
      {...action.link}
      textValue={label}
      className={itemClassName}
    >
      <ItemText>{label}</ItemText>
    </LinkItem>
  ) : (
    <MenuItem
      key={id}
      onAction={action.onAction}
      textValue={label}
      className={itemClassName}
    >
      <ItemText>{label}</ItemText>
    </MenuItem>
  );
}

function ItemText({ children }: { children: string }) {
  return (
    <span className={menuStyles.text} title={children}>
      {children}
    </span>
  );
}

type UnavailableItemProps = {
  label: string;
  reason: string;
  menuRef: RefObject<HTMLElement | null>;
};

function UnavailableItem({ label, reason, menuRef }: UnavailableItemProps) {
  const reasonId = useId();
  const itemRef = useRef<HTMLDivElement>(null);
  return (
    <MenuItem
      ref={itemRef}
      textValue={label}
      shouldCloseOnSelect={false}
      aria-describedby={reasonId}
      // With isDisabled the arrow keys and the mouse would pass it by.
      render={(itemProps) => (
        <div {...(itemProps as ComponentProps<"div">)} aria-disabled />
      )}
      className={itemClassName}
    >
      {({ isFocused }) => (
        <>
          <ItemText>{label}</ItemText>
          <span id={reasonId} hidden>
            {reason}
          </span>
          {/* A Tooltip crashes without a trigger around it. */}
          <TooltipTrigger isOpen={isFocused}>
            {/* A narrow window has no room beside the menu. */}
            {window.innerWidth < 600 ? (
              <Tooltip triggerRef={menuRef} placement="bottom end">
                {reason}
              </Tooltip>
            ) : (
              <Tooltip triggerRef={itemRef} placement="left" offset={12}>
                {reason}
              </Tooltip>
            )}
          </TooltipTrigger>
        </>
      )}
    </MenuItem>
  );
}
