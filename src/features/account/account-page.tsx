import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { ProfileCard } from "./profile-card.tsx";

const messages = defineMessages({
  documentTitle: {
    id: "account.page.documentTitle",
    defaultMessage: "Akun saya · Lumio",
  },
  title: { id: "account.page.title", defaultMessage: "Akun saya" },
  subtitle: {
    id: "account.page.subtitle",
    defaultMessage: "Data akun yang kamu pakai untuk masuk ke back office.",
  },
});

export function AccountPage({ session }: { session: Session }) {
  const intl = useIntl();
  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <PageHeader
        title={intl.formatMessage(messages.title)}
        subtitle={<FormattedMessage {...messages.subtitle} />}
      />
      <ProfileCard session={session} />
    </Page>
  );
}
