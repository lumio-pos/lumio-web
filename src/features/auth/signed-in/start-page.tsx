import { useQuery } from "@tanstack/react-query";
import { defineMessages, useIntl } from "react-intl";
import { DocumentTitle } from "../../../components/document-title.tsx";
import type { Session } from "../../../lib/api/generated/model/index.valibot.ts";
import { AuthHeading } from "../components/auth-heading.tsx";
import { AuthLayout } from "../components/auth-layout.tsx";
import { sessionQuery } from "../session.ts";

const messages = defineMessages({
  documentTitle: { id: "auth.start.documentTitle", defaultMessage: "Lumio" },
  title: { id: "auth.start.title", defaultMessage: "Kamu sudah masuk" },
});

type StartPageProps = { sessionOnArrival: Session };

export function StartPage({ sessionOnArrival }: StartPageProps) {
  const intl = useIntl();
  // The cache is empty from the end of the session until the sign-in page shows.
  const { data: session = sessionOnArrival } = useQuery(sessionQuery);

  return (
    <AuthLayout panel="back-office">
      <DocumentTitle>
        {intl.formatMessage(messages.documentTitle)}
      </DocumentTitle>
      <AuthHeading title={intl.formatMessage(messages.title)}>
        <span>{session.email}</span>
        <br />
        <span>{session.role.name}</span>
      </AuthHeading>
    </AuthLayout>
  );
}
