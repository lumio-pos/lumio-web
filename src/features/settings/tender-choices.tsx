import { useId, useRef } from "react";
import { flushSync } from "react-dom";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { Checkbox } from "../../components/ui/checkbox/checkbox.tsx";
import { ReorderButtons } from "../../components/ui/reorder-buttons/reorder-buttons.tsx";
import type { Tender } from "../../lib/api/generated/model/index.valibot.ts";
import { moved, toId } from "./outlet-tenders.ts";
import styles from "./tender-choices.module.css";

const messages = defineMessages({
  order: {
    id: "settings.tenderChoices.order",
    defaultMessage: "Urutan di kasir",
  },
  unused: {
    id: "settings.tenderChoices.unused",
    defaultMessage: "Belum dipakai di outlet ini",
  },
  full: {
    id: "settings.tenderChoices.full",
    defaultMessage: "Paling banyak 20 metode di satu outlet.",
  },
});

const maxTenders = 20;

type TenderChoicesProps = {
  /** What the outlet accepts, in the order of the till. */
  accepted: Tender[];
  others: Tender[];
  /** Without it the person may only look. */
  hasOrderButtons: boolean;
  isLocked: boolean;
  onChange: (ids: string[]) => void;
};

/** The payment methods of an outlet: the accepted ones above the others. */
export function TenderChoices({
  accepted,
  others,
  hasOrderButtons,
  isLocked,
  onChange,
}: TenderChoicesProps) {
  const intl = useIntl();
  const captionId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const ids = accepted.map(toId);
  const isFull = ids.length >= maxTenders;

  function tick(id: string, isTicked: boolean) {
    flushSync(() =>
      onChange(isTicked ? [...ids, id] : ids.filter((each) => each !== id)),
    );
    // The box is in the other list now, and the focus goes with it.
    ref.current
      ?.querySelector<HTMLInputElement>(`[data-field="${id}"] input`)
      ?.focus();
  }

  return (
    <div ref={ref} className={styles.choices}>
      <ol
        aria-label={intl.formatMessage(messages.order)}
        className={styles.list}
      >
        {accepted.map(({ id, kind, name }, index) => (
          <li key={id} className={styles.row}>
            <div className={styles.name}>
              <Checkbox
                label={name}
                name={id}
                value
                onChange={(isTicked) => tick(id, isTicked)}
                // Every outlet takes cash.
                isReadOnly={isLocked || kind === "cash"}
              />
            </div>
            {hasOrderButtons && (
              <ReorderButtons
                name={name}
                position={index + 1}
                total={ids.length}
                isDisabled={isLocked}
                onMove={(step) => onChange(moved(ids, index, step))}
              />
            )}
          </li>
        ))}
      </ol>
      {others.length > 0 && (
        <div role="group" aria-labelledby={captionId}>
          <p id={captionId} className={`lumio-text-caption ${styles.caption}`}>
            <FormattedMessage {...messages.unused} />
          </p>
          {isFull && (
            <p className={`lumio-text-body-m ${styles.full}`}>
              <FormattedMessage {...messages.full} />
            </p>
          )}
          {others.map(({ id, name }) => (
            <Checkbox
              key={id}
              label={name}
              name={id}
              value={false}
              onChange={(isTicked) => tick(id, isTicked)}
              isReadOnly={isLocked || isFull}
            />
          ))}
        </div>
      )}
    </div>
  );
}
