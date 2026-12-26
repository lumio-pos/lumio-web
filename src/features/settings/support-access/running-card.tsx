import { defineMessage, defineMessages, useIntl } from "react-intl";
import { SaveFailed } from "../../../components/save-failed.tsx";
import { Badge } from "../../../components/ui/badge/badge.tsx";
import { ButtonLink } from "../../../components/ui/button/button-link.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import { Card } from "../../../components/ui/card/card.tsx";
import { DetailList } from "../../../components/ui/detail-list/detail-list.tsx";
import { useToast } from "../../../components/ui/toast/toast.tsx";
import { endSupportAccess } from "../../../lib/api/generated/endpoints.ts";
import type {
  Session,
  SupportAccessRequest,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { formatDateTime } from "../../../lib/format.ts";
import { opensRecord } from "../../../lib/record-in-address.ts";
import { useCountdown } from "../../../lib/use-countdown.ts";
import type { PageZone } from "./request-texts.ts";
import styles from "./support-access.module.css";
import { useRequestWrite, type WriteCallbacks } from "./use-request-write.ts";

const messages = defineMessages({
  running: { id: "settings.support.running", defaultMessage: "Berjalan" },
  reason: { id: "settings.support.reason", defaultMessage: "Alasan" },
  seeOpened: {
    id: "settings.support.seeOpened",
    defaultMessage: "Lihat yang dibuka",
  },
  end: { id: "settings.support.end", defaultMessage: "Akhiri akses" },
  ended: {
    id: "settings.support.endedToast",
    defaultMessage: "Akses tim Lumio sudah berakhir",
  },
  failed: {
    id: "settings.support.endFailed",
    defaultMessage: "Akses belum diakhiri",
  },
});
const titleMessage = defineMessage<{ name: string }>({
  id: "settings.support.runningTitle",
  defaultMessage: "{name} sedang punya akses",
});
const leftMessages = defineMessages<
  Record<
    "hours" | "minutes" | "lessThanMinute",
    { hours: number; minutes: number; end: string }
  >
>({
  hours: {
    id: "settings.support.left.hours",
    defaultMessage:
      "Sisa {hours, number} jam {minutes, number} menit, sampai {end}",
  },
  minutes: {
    id: "settings.support.left.minutes",
    defaultMessage: "Sisa {minutes, number} menit, sampai {end}",
  },
  lessThanMinute: {
    id: "settings.support.left.lessThanMinute",
    defaultMessage: "Sisa kurang dari 1 menit, sampai {end}",
  },
});

type RunningCardProps = WriteCallbacks & {
  session: Session;
  request: SupportAccessRequest;
  zone: PageZone;
};

/** Somebody of Lumio can read the sales now. */
export function RunningCard({
  session,
  request,
  zone,
  onDone,
  ...callbacks
}: RunningCardProps) {
  const intl = useIntl();
  const showToast = useToast();
  const { send, pending, error } = useRequestWrite(request, {
    ...callbacks,
    onDone: () => {
      showToast(intl.formatMessage(messages.ended));
      onDone();
    },
  });
  const { id, staffName, reason, expiresAt } = request;
  return (
    <Card
      title={intl.formatMessage(titleMessage, { name: staffName })}
      badge={
        <Badge tone="success">{intl.formatMessage(messages.running)}</Badge>
      }
      description={expiresAt && <TimeLeft until={expiresAt} zone={zone} />}
      action={
        <div className={styles.actions}>
          <ButtonLink
            variant="secondary"
            to="."
            search={(last) => ({ ...last, requestId: id })}
            {...opensRecord}
          >
            {intl.formatMessage(messages.seeOpened)}
          </ButtonLink>
          <Button
            variant="secondary"
            isPending={pending !== undefined}
            onPress={() => send(endSupportAccess)}
          >
            {intl.formatMessage(messages.end)}
          </Button>
        </div>
      }
    >
      <SaveFailed
        error={error}
        session={session}
        title={intl.formatMessage(messages.failed)}
      />
      <DetailList
        items={[{ label: intl.formatMessage(messages.reason), value: reason }]}
      />
    </Card>
  );
}

/** A part of its own, so that a tick of the clock draws nothing else. */
function TimeLeft({ until, zone }: { until: string; zone: PageZone }) {
  const intl = useIntl();
  const allMinutes = Math.floor(useCountdown(Date.parse(until)) / 60);
  const hours = Math.floor(allMinutes / 60);
  const unit =
    hours > 0 ? "hours" : allMinutes > 0 ? "minutes" : "lessThanMinute";
  return intl.formatMessage(leftMessages[unit], {
    hours,
    minutes: allMinutes % 60,
    end: formatDateTime(intl, until, zone),
  });
}
