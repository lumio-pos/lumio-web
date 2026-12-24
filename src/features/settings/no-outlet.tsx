import { StorefrontIcon } from "@phosphor-icons/react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";

const messages = defineMessages({
  title: { id: "settings.noOutlet.title", defaultMessage: "Belum ada outlet" },
  description: {
    id: "settings.noOutlet.description",
    defaultMessage:
      "Bagian ini diatur per outlet, jadi baru bisa setelah ada outlet.",
  },
});

export const outletsFailedMessage = defineMessage({
  id: "settings.noOutlet.failed",
  defaultMessage: "Daftar outlet belum bisa dibuka",
});

/** In a card about one outlet, or about each of them. */
export function NoOutlet() {
  const intl = useIntl();
  return (
    <EmptyState
      icon={StorefrontIcon}
      title={intl.formatMessage(messages.title)}
      description={<FormattedMessage {...messages.description} />}
    />
  );
}
