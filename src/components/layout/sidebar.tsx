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
import { UserMenu } from "./user-menu.tsx";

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
  businessName: string | undefined;
  userName: string | undefined;
  isNameLoading: boolean;
  email: string;
  roleName: string;
  isSigningOut: boolean;
  onSignOut: () => void;
};

export function Sidebar({
  items,
  businessName,
  userName,
  isNameLoading,
  email,
  roleName,
  isSigningOut,
  onSignOut,
}: SidebarProps) {
  const intl = useIntl();
  return (
    <header className={styles.sidebar}>
      <div className={styles.brand}>
        <p className={`lumio-text-title-l ${styles.singleLine}`}>
          <FormattedMessage {...messages.brand} />
        </p>
        <p
          title={businessName}
          className={`lumio-text-caption ${styles.singleLine} ${styles.secondary} ${styles.businessName}`}
        >
          {businessName}
        </p>
      </div>
      <nav
        aria-label={intl.formatMessage(messages.navigation)}
        className={styles.navigation}
      >
        <ul className={styles.items}>
          {items.map(({ to, icon: ItemIcon, name }) => (
            <li key={to}>
              <Link
                to={to}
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
        <UserMenu
          userName={userName}
          isNameLoading={isNameLoading}
          email={email}
          roleName={roleName}
          onSignOut={onSignOut}
        />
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
