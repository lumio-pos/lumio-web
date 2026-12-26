import { CaretDownIcon, CaretUpIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "react-aria-components";
import { defineMessages, useIntl } from "react-intl";
import type { SupportAccessEvent } from "../../../lib/api/generated/model/index.valibot.ts";
import { describeRead, type Fold, foldReads } from "./read-texts.ts";
import { formatMoment, type PageZone } from "./request-texts.ts";
import styles from "./support-access.module.css";

const templates = defineMessages<{
  fold: { read: string; count: number };
  unfinishedFold: { read: string; count: number };
}>({
  fold: {
    id: "settings.support.read.fold",
    defaultMessage: "{read}, {count, number} kali",
  },
  unfinishedFold: {
    id: "settings.support.read.unfinishedFold",
    defaultMessage: "{read}, {count, number}+ kali",
  },
});

type Clock = {
  /** The times of this date stand without it. */
  startDate: string;
  zone: PageZone;
};

type ReadListProps = Clock & {
  /** The newest first. */
  reads: SupportAccessEvent[];
  /** Older ones are left. */
  hasMore: boolean;
};

/** What support opened. Reads of one list that follow each other are one line. */
export function ReadList({ reads, hasMore, ...clock }: ReadListProps) {
  const folds = foldReads(reads);
  // Reads join a line at both ends, while it is open or its button has the
  // focus. So it keeps the key that it got first.
  const [lastKeys, setLastKeys] = useState<string[]>([]);
  const keys = folds.map(
    (fold) => (fold.find(({ id }) => lastKeys.includes(id)) ?? fold[0]).id,
  );
  if (keys.join() !== lastKeys.join()) setLastKeys(keys);

  return (
    <dl className={`lumio-text-body-m ${styles.reads}`}>
      {folds.map((fold, index) =>
        fold.length === 1 ? (
          <Read key={keys[index]} read={fold[0]} {...clock} />
        ) : (
          <FoldedReads
            key={keys[index]}
            fold={fold}
            isUnfinished={hasMore && index === folds.length - 1}
            {...clock}
          />
        ),
      )}
    </dl>
  );
}

type ReadProps = Clock & { read: SupportAccessEvent; isInFold?: boolean };

function Read({ read, isInFold, startDate, zone }: ReadProps) {
  const intl = useIntl();
  const foldStyle = isInFold ? styles.inFold : "";
  return (
    <>
      <dt className={`${styles.muted} ${foldStyle}`}>
        {formatMoment(intl, read.at, startDate, zone)}
      </dt>
      <dd className={foldStyle}>{describeRead(intl, read)}</dd>
    </>
  );
}

type FoldedReadsProps = Clock & {
  fold: Fold;
  /** The next reads that load can belong to it too. */
  isUnfinished: boolean;
};

/** One line with the time of the newest read, that opens to all of them. */
function FoldedReads({ fold, isUnfinished, ...clock }: FoldedReadsProps) {
  const intl = useIntl();
  const [isOpen, setIsOpen] = useState(false);
  const Caret = isOpen ? CaretUpIcon : CaretDownIcon;
  const [newest] = fold;
  const template = isUnfinished ? templates.unfinishedFold : templates.fold;
  return (
    <>
      <dt className={styles.muted}>
        {formatMoment(intl, newest.at, clock.startDate, clock.zone)}
      </dt>
      <dd className={styles.fold}>
        <Button
          aria-expanded={isOpen}
          onPress={() => setIsOpen(!isOpen)}
          className={styles.foldButton}
        >
          <span className={styles.foldText}>
            {intl.formatMessage(template, {
              read: describeRead(intl, newest),
              count: fold.length,
            })}
          </span>
          <Caret aria-hidden className={styles.caret} />
        </Button>
      </dd>
      {isOpen &&
        fold.map((read) => (
          <Read key={read.id} read={read} isInFold {...clock} />
        ))}
    </>
  );
}
