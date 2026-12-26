import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { ButtonLink } from "../../../components/ui/button/button-link.tsx";
import { StatusBanner } from "../../../components/ui/status-banner/status-banner.tsx";
import { useListSupportAccessRequests } from "../../../lib/api/generated/endpoints.ts";

const messages = defineMessages({
  name: {
    id: "settings.support.banner.name",
    defaultMessage: "Permintaan tim Lumio",
  },
  title: {
    id: "settings.support.banner.title",
    defaultMessage: "Tim Lumio minta izin melihat penjualanmu",
  },
  open: {
    id: "settings.support.banner.open",
    defaultMessage: "Lihat permintaan",
  },
});
const severalMessage = defineMessage<{ count: number }>({
  id: "settings.support.banner.several",
  defaultMessage: "{count, number} permintaan izin dari tim Lumio",
});
const reasonMessage = defineMessage<{ reason: string }>({
  id: "settings.support.banner.reason",
  defaultMessage: "Alasan: {reason}",
});

/**
 * Stands above every page while a request of Lumio support waits. Only for
 * people who may answer it. The shell makes a new one for every page, so it asks
 * as a page does that opens. A timer would keep the session of an idle person
 * alive.
 */
export function WaitingBanner() {
  const intl = useIntl();
  const { data, isError } = useListSupportAccessRequests(
    { state: "waiting", pageSize: 1 },
    {
      query: {
        staleTime: 60_000,
        refetchOnWindowFocus: "always",
        // The page of the requests can learn of an answer while this does not
        // show.
        gcTime: 0,
      },
    },
  );

  if (!data?.result[0] || isError) return null;
  const { reason } = data.result[0];
  const { total = 1 } = data.meta;
  const isOnlyOne = total === 1;
  return (
    <section aria-label={intl.formatMessage(messages.name)}>
      <StatusBanner
        tone="neutral"
        title={
          isOnlyOne
            ? intl.formatMessage(messages.title)
            : intl.formatMessage(severalMessage, { count: total })
        }
        isStatic
        action={
          <ButtonLink variant="secondary" to="/settings/support-access">
            <FormattedMessage {...messages.open} />
          </ButtonLink>
        }
      >
        {isOnlyOne &&
          intl.formatMessage(reasonMessage, {
            reason: withFullStop(reason),
          })}
      </StatusBanner>
    </section>
  );
}

function withFullStop(text: string): string {
  return /[.!?…]$/.test(text) ? text : `${text}.`;
}
