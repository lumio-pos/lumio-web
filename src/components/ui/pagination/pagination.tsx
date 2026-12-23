import { ArrowLeftIcon, ArrowRightIcon } from "@phosphor-icons/react";
import { useEffect } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { Button } from "../button/button.tsx";
import styles from "./pagination.module.css";

const messages = defineMessages({
  previous: {
    id: "ui.pagination.previous",
    defaultMessage: "Halaman sebelumnya",
  },
  next: { id: "ui.pagination.next", defaultMessage: "Halaman berikutnya" },
});
const shownMessage = defineMessage<{
  from: string;
  to: string;
  total: string;
  noun: string;
}>({
  id: "ui.pagination.shown",
  defaultMessage: "Menampilkan {from}–{to} dari {total} {noun}",
});

/** The rows of a page in every list that the server pages. */
export const pageSize = 50;

type PaginationProps = {
  /** From 1 on. */
  page: number;
  /** Of all pages together. */
  total: number;
  /** What the rows are, as in "312 staf". */
  noun: string;
  onChange: (page: number) => void;
};

/** Shows nothing while all rows fit on one page. */
export function Pagination({ page, total, noun, onChange }: PaginationProps) {
  const intl = useIntl();
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  const isPastEnd = page > lastPage;

  // An old address, or somebody took away the rows of the last page.
  useEffect(() => {
    if (isPastEnd) onChange(lastPage);
  }, [isPastEnd, lastPage, onChange]);

  if (lastPage === 1 || isPastEnd) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <div className={styles.pagination}>
      <p aria-live="polite" className={`lumio-text-body-m ${styles.shown}`}>
        <FormattedMessage
          {...shownMessage}
          values={{
            from: intl.formatNumber(from),
            to: intl.formatNumber(to),
            total: intl.formatNumber(total),
            noun,
          }}
        />
      </p>
      {/* At an end a button keeps the focus, which a disabled one would lose. */}
      <Button
        variant="secondary"
        size="small"
        icon={<ArrowLeftIcon />}
        isIconOnly
        aria-disabled={page === 1}
        onPress={() => {
          if (page > 1) onChange(page - 1);
        }}
      >
        {intl.formatMessage(messages.previous)}
      </Button>
      <Button
        variant="secondary"
        size="small"
        icon={<ArrowRightIcon />}
        isIconOnly
        aria-disabled={page === lastPage}
        onPress={() => {
          if (page < lastPage) onChange(page + 1);
        }}
      >
        {intl.formatMessage(messages.next)}
      </Button>
    </div>
  );
}
