import { defineMessage, defineMessages, useIntl } from "react-intl";
import { SaveFailed } from "../../../components/save-failed.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import { Card } from "../../../components/ui/card/card.tsx";
import { DetailList } from "../../../components/ui/detail-list/detail-list.tsx";
import {
  allowSupportAccess,
  refuseSupportAccess,
} from "../../../lib/api/generated/endpoints.ts";
import type {
  Session,
  SupportAccessRequest,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { dateAt } from "../../../lib/business-date.ts";
import { formatDateTime, formatTime } from "../../../lib/format.ts";
import type { PageZone } from "./request-texts.ts";
import styles from "./support-access.module.css";
import { useRequestWrite, type WriteCallbacks } from "./use-request-write.ts";

const messages = defineMessages({
  reason: { id: "settings.support.reason", defaultMessage: "Alasan" },
  sees: { id: "settings.support.sees", defaultMessage: "Bisa dilihat" },
  seesWhat: {
    id: "settings.support.seesWhat",
    defaultMessage:
      "Semua penjualan di semua outlet, termasuk pembayaran, refund, dan nama staf, serta data kasir yang gagal terkirim",
  },
  neverSees: {
    id: "settings.support.neverSees",
    defaultMessage: "Tidak pernah dilihat",
  },
  neverSeesWhat: {
    id: "settings.support.neverSeesWhat",
    defaultMessage: "PIN, kata sandi, token, dan harga modal",
  },
  changes: { id: "settings.support.changes", defaultMessage: "Bisa diubah" },
  changesWhat: {
    id: "settings.support.changesWhat",
    defaultMessage: "Tidak ada. Tim Lumio hanya bisa membaca",
  },
  lasts: { id: "settings.support.lasts", defaultMessage: "Berlaku" },
  lastsHow: {
    id: "settings.support.lastsHow",
    defaultMessage: "24 jam, dan bisa kamu akhiri kapan saja",
  },
  allow: { id: "settings.support.allow", defaultMessage: "Izinkan 24 jam" },
  refuse: { id: "settings.support.refuse", defaultMessage: "Tolak" },
  failed: {
    id: "settings.support.answerFailed",
    defaultMessage: "Jawabanmu belum tersimpan",
  },
});
const titleMessage = defineMessage<{ name: string }>({
  id: "settings.support.requestTitle",
  defaultMessage: "{name} dari tim Lumio minta izin",
});
const timesMessage = defineMessage<{ asked: string; answerBy: string }>({
  id: "settings.support.requestTimes",
  defaultMessage:
    "Diminta {asked}. Berlaku sampai {answerBy} kalau belum dijawab.",
});
const todayMessage = defineMessage<{ time: string }>({
  id: "settings.support.today",
  defaultMessage: "hari ini, {time}",
});

type RequestCardProps = WriteCallbacks & {
  session: Session;
  request: SupportAccessRequest;
  zone: PageZone;
};

/** Somebody of Lumio waits for an answer. */
export function RequestCard({
  session,
  request,
  zone,
  ...callbacks
}: RequestCardProps) {
  const intl = useIntl();
  const { send, pending, error } = useRequestWrite(request, callbacks);
  const { staffName, reason, requestedAt, answerBy } = request;
  const dayOf = (time: Date) => dateAt(time, zone.timeZone);
  const isFromToday = dayOf(new Date(requestedAt)) === dayOf(new Date());
  const asked = isFromToday
    ? intl.formatMessage(todayMessage, {
        time: formatTime(intl, requestedAt, zone),
      })
    : formatDateTime(intl, requestedAt, zone);
  const facts = [
    [messages.sees, messages.seesWhat],
    [messages.neverSees, messages.neverSeesWhat],
    [messages.changes, messages.changesWhat],
    [messages.lasts, messages.lastsHow],
  ];
  return (
    <Card
      title={intl.formatMessage(titleMessage, { name: staffName })}
      description={intl.formatMessage(timesMessage, {
        asked,
        answerBy: formatDateTime(intl, answerBy, zone),
      })}
    >
      <SaveFailed
        error={error}
        session={session}
        title={intl.formatMessage(messages.failed)}
      />
      <div className={styles.reason}>
        <span className={`lumio-text-caption ${styles.muted}`}>
          {intl.formatMessage(messages.reason)}
        </span>
        <span className="lumio-text-body-m">{reason}</span>
      </div>
      <DetailList
        items={facts.map(([label, value]) => ({
          label: intl.formatMessage(label),
          value: intl.formatMessage(value),
        }))}
      />
      <div className={styles.actions}>
        <Button
          isPending={pending === allowSupportAccess}
          isDisabled={pending === refuseSupportAccess}
          onPress={() => send(allowSupportAccess)}
        >
          {intl.formatMessage(messages.allow)}
        </Button>
        <Button
          variant="secondary"
          isPending={pending === refuseSupportAccess}
          isDisabled={pending === allowSupportAccess}
          onPress={() => send(refuseSupportAccess)}
        >
          {intl.formatMessage(messages.refuse)}
        </Button>
      </div>
    </Card>
  );
}
