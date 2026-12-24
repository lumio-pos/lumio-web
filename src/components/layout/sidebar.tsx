import { type Icon, ListIcon, SignOutIcon, XIcon } from "@phosphor-icons/react";
import { Link, type LinkProps, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Heading, VisuallyHidden } from "react-aria-components";
import {
  defineMessages,
  FormattedMessage,
  type MessageDescriptor,
  useIntl,
} from "react-intl";
import { Button } from "../ui/button/button.tsx";
import { Layer, useLayer } from "../ui/dialog/layer.tsx";
import { Logo } from "../ui/logo/logo.tsx";
import { pageTitle } from "./page-title.ts";
import styles from "./sidebar.module.css";
import { useIsWide } from "./use-is-wide.ts";
import { UserMenu } from "./user-menu.tsx";

const messages = defineMessages({
  brand: { id: "app.sidebar.brand", defaultMessage: "Lumio" },
  navigation: { id: "app.sidebar.navigation", defaultMessage: "Menu utama" },
  signOut: { id: "app.sidebar.signOut", defaultMessage: "Keluar" },
  menu: { id: "app.sidebar.menu", defaultMessage: "Menu" },
  closeMenu: { id: "app.sidebar.closeMenu", defaultMessage: "Tutup menu" },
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

/** Beside the page. A window without the room has it behind a button. */
export function Sidebar(props: SidebarProps) {
  const isWide = useIsWide();
  if (!isWide) return <MenuBar {...props} />;
  return (
    <header ref={passFocusOn} className={`${styles.content} ${styles.sidebar}`}>
      <Content {...props} />
    </header>
  );
}

/**
 * When the window crosses the width, the bar replaces the sidebar or the other
 * way round. The focus in the one that goes would be lost.
 */
function passFocusOn(part: HTMLElement) {
  return () => {
    if (part.contains(document.activeElement)) {
      pageTitle.current?.focus({ preventScroll: true });
    }
  };
}

function MenuBar(props: SidebarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const { history } = useRouter();
  const close = () => setIsOpen(false);

  // Back closes the menu, also when the person then stays with what they typed.
  // A page that replaces its own address, such as after a search, does not.
  useEffect(
    () =>
      history.subscribe(({ action }) => {
        if (action.type !== "REPLACE") setIsOpen(false);
      }),
    [history],
  );

  return (
    <header ref={passFocusOn} className={styles.bar}>
      <Brand businessName={props.businessName} />
      <Button
        variant="secondary"
        size="small"
        icon={<ListIcon />}
        isPending={props.isSigningOut}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onPress={() => setIsOpen(true)}
      >
        <FormattedMessage {...messages.menu} />
      </Button>
      {isOpen && (
        <Layer
          className={styles.layer}
          isClosedByPressOutside
          onClose={close}
          returnFocusTo={pageTitle}
        >
          <Menu {...props} onNavigate={close} />
        </Layer>
      )}
    </header>
  );
}

type ContentProps = SidebarProps & {
  /** A link was chosen, also one that leads to the open page. */
  onNavigate?: () => void;
};

function Menu({ onSignOut, ...props }: ContentProps) {
  const { close } = useLayer();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const menu = menuRef.current;
    const link =
      menu?.querySelector<HTMLElement>('nav [aria-current="page"]') ??
      menu?.querySelector<HTMLElement>("nav a");
    link?.focus();
  }, []);

  return (
    <div ref={menuRef} className={`${styles.content} ${styles.menu}`}>
      <VisuallyHidden>
        <Heading slot="title">
          <FormattedMessage {...messages.navigation} />
        </Heading>
      </VisuallyHidden>
      <div className={styles.close}>
        <Button variant="ghost" icon={<XIcon />} isIconOnly onPress={close}>
          <FormattedMessage {...messages.closeMenu} />
        </Button>
      </div>
      <Content
        {...props}
        // What comes of it shows on the page, which the menu covers.
        onSignOut={() => {
          close();
          onSignOut();
        }}
      />
    </div>
  );
}

function Content({
  items,
  businessName,
  userName,
  isNameLoading,
  email,
  roleName,
  isSigningOut,
  onSignOut,
  onNavigate,
}: ContentProps) {
  const intl = useIntl();
  return (
    <>
      <Brand businessName={businessName} />
      <nav
        aria-label={intl.formatMessage(messages.navigation)}
        className={styles.navigation}
      >
        <ul className={styles.items}>
          {items.map(({ to, icon: ItemIcon, name }) => (
            <li key={to}>
              <Link
                to={to}
                onClick={onNavigate}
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
          onNavigate={onNavigate}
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
    </>
  );
}

function Brand({ businessName }: Pick<SidebarProps, "businessName">) {
  return (
    <div className={styles.brand}>
      <Logo size={40} />
      <div className={styles.names}>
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
    </div>
  );
}
