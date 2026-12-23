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
  businessName: string | undefined;
  /** The name of the person, or the email when there is none. */
  userName: string;
  /** The email stands in for now and may give way to the name. */
  isNameLoading: boolean;
  roleName: string;
  isSigningOut: boolean;
  onSignOut: () => void;
};

export function Sidebar({
  items,
  businessName,
  userName,
  isNameLoading,
  roleName,
  isSigningOut,
  onSignOut,
}: SidebarProps) {
  const intl = useIntl();
  const standIn = isNameLoading ? styles.standIn : "";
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
        <span aria-hidden className={`lumio-text-caption ${styles.avatar}`}>
          <span className={standIn}>{initials(userName)}</span>
        </span>
        <div className={styles.who}>
          <p
            title={userName}
            className={`lumio-text-body-m ${styles.singleLine} ${standIn}`}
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

/** Of the first and the last word. An email is one word and gives one letter. */
function initials(name: string): string {
  const words = name.split(" ");
  const ends = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return ends
    .map((word) => [...word][0])
    .join("")
    .toUpperCase();
}
