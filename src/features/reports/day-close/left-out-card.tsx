import type { ReactNode } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { Badge } from "../../../components/ui/badge/badge.tsx";
import { Card } from "../../../components/ui/card/card.tsx";
import type { DayCloseReport } from "../../../lib/api/generated/model/index.valibot.ts";
import styles from "./left-out-card.module.css";

const messages = defineMessages({
  title: { id: "reports.leftOut.title", defaultMessage: "Belum masuk total" },
  description: {
    id: "reports.leftOut.description",
    defaultMessage:
      "Angka di halaman ini belum termasuk data berikut. Status hari tidak berubah karenanya.",
  },
  unreadableStatus: {
    id: "reports.leftOut.unreadable.status",
    defaultMessage: "Diperiksa Lumio",
  },
  unreadable: {
    id: "reports.leftOut.unreadable",
    defaultMessage:
      "Penjualan di dalamnya belum masuk total. Tim Lumio memeriksanya. Hubungi Lumio kalau kamu butuh angkanya segera.",
  },
  waitingStatus: {
    id: "reports.leftOut.waiting.status",
    defaultMessage: "Menunggu tablet",
  },
  waiting: {
    id: "reports.leftOut.waiting",
    defaultMessage:
      "Penjualan, kas, atau tutup shift ini belum masuk total. Terhitung sendiri setelah data buka shift masuk. Nyalakan semua tablet dan sambungkan ke internet.",
  },
});
const unreadableTitleMessage = defineMessage<{ count: number }>({
  id: "reports.leftOut.unreadable.title",
  defaultMessage: "{count, number} data dari tablet tidak bisa dibaca",
});
const waitingTitleMessage = defineMessage<{ count: number }>({
  id: "reports.leftOut.waiting.title",
  defaultMessage: "{count, number} data menunggu pembukaan shift",
});

/** What the server has of a day and could not count. */
export function LeftOutCard({ day }: { day: DayCloseReport }) {
  const intl = useIntl();
  const {
    quarantinedOperationCount: unreadable,
    unknownShiftOperationCount: waiting,
  } = day;
  if (unreadable === 0 && waiting === 0) return null;
  return (
    <Card
      title={intl.formatMessage(messages.title)}
      description={<FormattedMessage {...messages.description} />}
    >
      <div className={styles.parts}>
        {unreadable > 0 && (
          <Part
            title={intl.formatMessage(unreadableTitleMessage, {
              count: unreadable,
            })}
            status={intl.formatMessage(messages.unreadableStatus)}
          >
            <FormattedMessage {...messages.unreadable} />
          </Part>
        )}
        {waiting > 0 && (
          <Part
            title={intl.formatMessage(waitingTitleMessage, { count: waiting })}
            status={intl.formatMessage(messages.waitingStatus)}
          >
            <FormattedMessage {...messages.waiting} />
          </Part>
        )}
      </div>
    </Card>
  );
}

type PartProps = { title: string; status: string; children: ReactNode };

function Part({ title, status, children }: PartProps) {
  return (
    <div className={styles.part}>
      <div className={styles.head}>
        <h3 className={`lumio-text-label ${styles.title}`}>{title}</h3>
        <Badge tone="neutral">{status}</Badge>
      </div>
      <p className={`lumio-text-body-m ${styles.text}`}>{children}</p>
    </div>
  );
}
