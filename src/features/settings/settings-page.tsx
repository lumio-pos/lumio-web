import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import sidebarStyles from "../../components/layout/sidebar.module.css";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import styles from "./settings-page.module.css";
import {
  canOpenPart,
  settingsParts,
  type SettingsPartName,
} from "./settings-parts.ts";

const messages = defineMessages({
  title: { id: "settings.page.title", defaultMessage: "Pengaturan" },
  subtitle: {
    id: "settings.page.subtitle",
    defaultMessage: "Atur data usaha dan cara outlet berjualan.",
  },
  navigation: {
    id: "settings.page.navigation",
    defaultMessage: "Bagian pengaturan",
  },
});
const documentTitleMessage = defineMessage<{ part: string }>({
  id: "settings.page.documentTitle",
  defaultMessage: "{part} · Pengaturan · Lumio",
});

type SettingsPageProps = {
  session: Session;
  part: SettingsPartName;
  /** Banners and cards. */
  children: ReactNode;
};

/** The frame around each part: the title and the way to the other parts. */
export function SettingsPage({ session, part, children }: SettingsPageProps) {
  const intl = useIntl();
  return (
    <Page
      documentTitle={intl.formatMessage(documentTitleMessage, {
        part: intl.formatMessage(settingsParts[part].name),
      })}
    >
      <PageHeader
        title={intl.formatMessage(messages.title)}
        subtitle={<FormattedMessage {...messages.subtitle} />}
      />
      <div className={styles.columns}>
        <PartLinks session={session} />
        <div className={styles.panel}>{children}</div>
      </div>
    </Page>
  );
}

function PartLinks({ session }: { session: Session }) {
  const intl = useIntl();
  const linksRef = useRef<HTMLElement>(null);

  // Each part is a page of its own, so in a narrow window the line starts at
  // the left again, where it can hide the open part.
  useEffect(() => {
    linksRef.current
      ?.querySelector("[aria-current=page]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, []);

  return (
    <nav
      ref={linksRef}
      aria-label={intl.formatMessage(messages.navigation)}
      className={styles.navigation}
    >
      <ul className={styles.links}>
        {Object.values(settingsParts)
          .filter((part) => canOpenPart(session, part))
          .map(({ to, icon: PartIcon, name }) => (
            <li key={to}>
              <Link
                to={to}
                draggable={false}
                className={`lumio-text-body-m ${sidebarStyles.item}`}
              >
                <PartIcon aria-hidden className={sidebarStyles.icon} />
                <FormattedMessage {...name} />
              </Link>
            </li>
          ))}
      </ul>
    </nav>
  );
}
