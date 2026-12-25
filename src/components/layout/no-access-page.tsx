import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type MessageDescriptor,
  useIntl,
} from "react-intl";
import profileLocked from "../../assets/status-profile-locked.svg";
import { ButtonLink } from "../ui/button/button-link.tsx";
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

const homeMessage = defineMessage({
  id: "app.noAccess.home",
  defaultMessage: "Ke Beranda",
});

type NoAccessPageProps = {
  name: MessageDescriptor;
  /** Why the page is closed, when it is not the role. */
  reason?: string;
  /** The role may open no page at all, so there is nowhere to go. */
  hasNoPages?: boolean;
};

/** Stands in for a page that the person may not open. */
export function NoAccessPage({ name, reason, hasNoPages }: NoAccessPageProps) {
  const intl = useIntl();
  const page = intl.formatMessage(name);
  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle, { page })}>
      <PageHeader title={page} />
      <StateCard
        illustration={profileLocked}
        title={intl.formatMessage(messages.title, { page })}
        headingLevel={2}
        action={
          !hasNoPages && (
            // Leads on to the first page that the role may open.
            <ButtonLink to="/" activeOptions={{ exact: true }}>
              <FormattedMessage {...homeMessage} />
            </ButtonLink>
          )
        }
      >
        {reason ?? <FormattedMessage {...descriptionMessage} />}
      </StateCard>
    </Page>
  );
}
