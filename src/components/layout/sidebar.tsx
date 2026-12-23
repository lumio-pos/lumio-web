import { type Icon, SignOutIcon } from "@phosphor-icons/react";
import { Link, type LinkProps } from "@tanstack/react-router";
import {
  defineMessages,
  FormattedMessage,
  type MessageDescriptor,
  useIntl,
} from "react-intl";
import { Button } from "../ui/button/button.tsx";
import styles from "./sidebar.module.css";

const messages = defineMessages({
  brand: { id: "app.sidebar.brand", defaultMessage: "Lumio" },
  navigation: { id: "app.sidebar.navigation", defaultMessage: "Menu utama" },
  signOut: { id: "app.sidebar.signOut", defaultMessage: "Keluar" },
});

export type SidebarItem = {
  to: LinkProps["to"];
  icon: Icon;
  name: MessageDescriptor;
};

type SidebarProps = {
  items: SidebarItem[];
  userName: string;
  roleName: string;
  isSigningOut: boolean;
  onSignOut: () => void;
};

export function Sidebar({
  items,
  userName,
  roleName,
  isSigningOut,
  onSignOut,
}: SidebarProps) {
  const intl = useIntl();
  return (
    <header className={styles.sidebar}>
      <p className={`lumio-text-title-l ${styles.brand}`}>
        <FormattedMessage {...messages.brand} />
      </p>
      <nav
        aria-label={intl.formatMessage(messages.navigation)}
        className={styles.navigation}
      >
        <ul className={styles.items}>
          {items.map(({ to, icon: ItemIcon, name }) => (
            <li key={to}>
              <Link
                to={to}
                activeOptions={{ includeSearch: false }}
                // Firefox keeps :active, and so the pressed look, after a link
                // is dragged.
                draggable={false}
                className={`lumio-text-body-m ${styles.item}`}
              >
                <ItemIcon aria-hidden className={styles.icon} />
                <FormattedMessage {...name} />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className={styles.user}>
        <span aria-hidden className={`lumio-text-caption ${styles.avatar}`}>
          {userName.charAt(0).toUpperCase()}
        </span>
        <div className={styles.who}>
          <p
            title={userName}
            className={`lumio-text-body-m ${styles.singleLine}`}
          >
            {userName}
          </p>
          <p
            title={roleName}
            className={`lumio-text-caption ${styles.singleLine} ${styles.secondary}`}
          >
            {roleName}
          </p>
        </div>
        <Button
          variant="ghost"
          size="small"
          icon={<SignOutIcon />}
          isIconOnly
          isPending={isSigningOut}
          onPress={onSignOut}
        >
          <FormattedMessage {...messages.signOut} />
        </Button>
      </div>
    </header>
  );
}
