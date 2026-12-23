import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type MessageDescriptor,
  useIntl,
} from "react-intl";
import profileLocked from "../../assets/status-profile-locked.svg";
import { PageHeader } from "./page-header.tsx";
import { Page } from "./page.tsx";
import { StateCard } from "./state-card.tsx";

const messages = defineMessages<{
  documentTitle: { page: string };
  title: { page: string };
}>({
  documentTitle: {
    id: "app.noAccess.documentTitle",
    defaultMessage: "{page} · Lumio",
  },
  title: {
    id: "app.noAccess.title",
    defaultMessage: "Kamu tidak punya akses ke {page}",
  },
});
const descriptionMessage = defineMessage({
  id: "app.noAccess.description",
  defaultMessage:
    "Peranmu tidak bisa membuka halaman ini. Kalau kamu perlu membukanya, minta pemilik usaha mengubah peranmu.",
});

type NoAccessPageProps = {
  name: MessageDescriptor;
  /** Why the page is closed, when it is not the role. */
  reason?: string;
};

/** Stands in for a page that the person may not open. */
export function NoAccessPage({ name, reason }: NoAccessPageProps) {
  const intl = useIntl();
  const page = intl.formatMessage(name);
  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle, { page })}>
      <PageHeader title={page} />
      <StateCard
        illustration={profileLocked}
        title={intl.formatMessage(messages.title, { page })}
        headingLevel={2}
      >
        {reason ?? <FormattedMessage {...descriptionMessage} />}
      </StateCard>
    </Page>
  );
}
