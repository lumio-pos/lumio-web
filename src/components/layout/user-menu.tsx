import { createLink, useMatchRoute } from "@tanstack/react-router";
import {
  Button,
  Header,
  Menu,
  MenuItem,
  MenuSection,
  MenuTrigger,
  Popover,
  Separator,
  VisuallyHidden,
} from "react-aria-components";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { opensRecord } from "../../lib/record-in-address.ts";
import { Avatar } from "../ui/avatar/avatar.tsx";
import menuStyles from "../ui/menu/menu.module.css";
import styles from "./user-menu.module.css";

const messages = defineMessages({
  /** Read out before the name and the role that the button shows. */
  prefix: { id: "app.userMenu.prefix", defaultMessage: "Akun" },
  account: { id: "app.userMenu.account", defaultMessage: "Akun saya" },
  changePassword: {
    id: "app.userMenu.changePassword",
    defaultMessage: "Ganti kata sandi",
  },
  signOut: { id: "app.userMenu.signOut", defaultMessage: "Keluar" },
});

const LinkItem = createLink(MenuItem);
const itemClassName = `lumio-text-body-m ${menuStyles.item}`;

type UserMenuProps = {
  /** Undefined while it loads and when there is none. The email stands in. */
  userName: string | undefined;
  /** The name may still come. */
  isNameLoading: boolean;
  email: string;
  roleName: string;
  /** An item with a page was chosen. */
  onNavigate?: () => void;
  onSignOut: () => void;
};

/** Who is signed in, and what they can do about their own account. */
export function UserMenu({
  userName,
  isNameLoading,
  email,
  roleName,
  onNavigate,
  onSignOut,
}: UserMenuProps) {
  const intl = useIntl();
  const isAccountOpen = Boolean(useMatchRoute()({ to: "/account" }));
  const name = userName ?? email;
  const standIn = isNameLoading ? styles.standIn : "";
  return (
    <MenuTrigger>
      <Button className={styles.trigger}>
        <span className={styles.avatar}>
          <span className={standIn}>
            <Avatar name={name} size={32} />
          </span>
        </span>
        <span className={styles.who}>
          <VisuallyHidden elementType="span">
            <FormattedMessage {...messages.prefix} />{" "}
          </VisuallyHidden>
          <span
            title={name}
            className={`lumio-text-body-m ${styles.line} ${standIn}`}
          >
            {name}
          </span>{" "}
          <span
            title={roleName}
            className={`lumio-text-caption ${styles.line} ${styles.secondary}`}
          >
            {roleName}
          </span>
        </span>
      </Button>
      {/* Turns to below the row where there is no room above it. */}
      <Popover
        placement="top start"
        offset={16}
        className={`${menuStyles.menu} ${styles.menu}`}
      >
        <Menu className={styles.list}>
          <MenuSection>
            <Header className={styles.identity}>
              {userName !== undefined && (
                <div className={`lumio-text-body-m ${styles.fullName}`}>
                  {userName}
                </div>
              )}
              <div className={`lumio-text-caption ${styles.secondary}`}>
                {email}
              </div>
            </Header>
            <LinkItem
              to="/account"
              onAction={onNavigate}
              className={itemClassName}
            >
              {intl.formatMessage(messages.account)}
            </LinkItem>
            <LinkItem
              to="/account"
              search={{ dialog: "change-password" }}
              // Closing the dialog then leads back to this entry.
              {...(isAccountOpen && opensRecord)}
              onAction={onNavigate}
              className={itemClassName}
            >
              {intl.formatMessage(messages.changePassword)}
            </LinkItem>
          </MenuSection>
          <Separator className={styles.separator} />
          <MenuItem onAction={onSignOut} className={itemClassName}>
            {intl.formatMessage(messages.signOut)}
          </MenuItem>
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
