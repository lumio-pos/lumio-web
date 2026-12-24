import { PlusIcon, PrinterIcon } from "@phosphor-icons/react";
import { useId } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { Badge } from "../../components/ui/badge/badge.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import {
  DetailsSection,
  DetailsText,
} from "../../components/ui/details-section/details-section.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import type {
  DevicePrinter,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { connectionNames, limitMessage, paperNames } from "./printer-names.ts";
import styles from "./printers-section.module.css";
import type { Printers } from "./use-printers.ts";

const messages = defineMessages({
  title: { id: "devices.printers.title", defaultMessage: "Printer" },
  intro: {
    id: "devices.printers.intro",
    defaultMessage:
      "Printer utama mencetak struk dan tiket pesanan. Perubahan dari sini sampai ke tablet saat sinkron berikutnya.",
  },
  main: { id: "devices.printers.main", defaultMessage: "Utama" },
  change: { id: "devices.printers.change", defaultMessage: "Ubah" },
  add: { id: "devices.printers.add", defaultMessage: "Tambah printer" },
  failed: {
    id: "devices.printers.failed",
    defaultMessage: "Printer belum bisa dibuka",
  },
  noneTitle: {
    id: "devices.printers.noneTitle",
    defaultMessage: "Belum ada printer",
  },
  none: {
    id: "devices.printers.none",
    defaultMessage:
      "Tablet ini belum bisa mencetak struk. Tambah printer dari aplikasi kasir di tablet, supaya alamatnya terisi sendiri.",
  },
  noneFromHere: {
    id: "devices.printers.noneFromHere",
    defaultMessage: "Dari sini, alamat printer kamu isi sendiri.",
  },
});
const messagesWithValues = defineMessages<{
  count: { count: number; max: number };
  paperOfOutlet: { width: string };
}>({
  count: {
    id: "devices.printers.count",
    defaultMessage: "{count, number} dari {max, number}",
  },
  paperOfOutlet: {
    id: "devices.printers.paperOfOutlet",
    defaultMessage: "{width} (ikut outlet)",
  },
});

/** The API takes no more for one device. */
const maxPrinters = 5;

type PrintersSectionProps = {
  session: Session;
  printers: Printers;
  onAdd: () => void;
  onChange: (printer: DevicePrinter) => void;
};

/** The printers of a device, in its details. */
export function PrintersSection({
  session,
  printers: { all, outletPaper, hasFailed, isRetrying, onRetry, titleRef },
  onAdd,
  onChange,
}: PrintersSectionProps) {
  const intl = useIntl();
  const canManage = session.permissions.includes("printers.manage");
  const unavailableReason = readOnlyReason(intl, session);
  const isFull = all !== undefined && all.length >= maxPrinters;

  return (
    <DetailsSection
      title={intl.formatMessage(messages.title)}
      titleRef={titleRef}
      aside={
        all &&
        intl.formatMessage(messagesWithValues.count, {
          count: all.length,
          max: maxPrinters,
        })
      }
    >
      {renderPrinters()}
    </DetailsSection>
  );

  function renderPrinters() {
    if (hasFailed) {
      return (
        <LoadFailed
          title={intl.formatMessage(messages.failed)}
          isRetrying={isRetrying}
          onRetry={onRetry}
        />
      );
    }
    if (!all) {
      return [280, 180].map((width) => (
        <SkeletonBar key={width} width={width} />
      ));
    }
    if (all.length === 0) {
      return (
        <div className={styles.none}>
          <EmptyState
            icon={PrinterIcon}
            title={intl.formatMessage(messages.noneTitle)}
            description={<FormattedMessage {...messages.none} />}
            action={
              canManage && (
                <>
                  {renderAdd()}
                  <p className={`lumio-text-caption ${styles.fromHere}`}>
                    <FormattedMessage {...messages.noneFromHere} />
                  </p>
                </>
              )
            }
          />
        </div>
      );
    }
    return (
      <>
        <DetailsText>
          <FormattedMessage {...messages.intro} />
        </DetailsText>
        <ul className={styles.list}>
          {all.map((printer) => (
            <PrinterRow
              key={printer.id}
              printer={printer}
              paper={describePaper(printer)}
              unavailableReason={unavailableReason}
              onChange={canManage ? () => onChange(printer) : undefined}
            />
          ))}
        </ul>
        {canManage && <div>{renderAdd()}</div>}
        {canManage && isFull && !unavailableReason && (
          <DetailsText>
            <FormattedMessage {...limitMessage} />
          </DetailsText>
        )}
      </>
    );
  }

  function renderAdd() {
    return (
      <Button
        variant="secondary"
        size="small"
        icon={<PlusIcon />}
        isDisabled={isFull && !unavailableReason}
        unavailableReason={unavailableReason}
        onPress={onAdd}
      >
        <FormattedMessage {...messages.add} />
      </Button>
    );
  }

  function describePaper({ paperWidth }: DevicePrinter) {
    const width = paperWidth ?? outletPaper;
    if (!width) return intl.formatMessage(paperNames.outlet);
    const name = intl.formatMessage(paperNames[width]);
    return paperWidth
      ? name
      : intl.formatMessage(messagesWithValues.paperOfOutlet, { width: name });
  }
}

type PrinterRowProps = {
  printer: DevicePrinter;
  paper: string;
  unavailableReason: string | undefined;
  /** Undefined for a role that may not. */
  onChange: (() => void) | undefined;
};

function PrinterRow({
  printer: { name, connection, address, isDefault },
  paper,
  unavailableReason,
  onChange,
}: PrinterRowProps) {
  const intl = useIntl();
  const nameId = useId();
  return (
    <li className={styles.row}>
      <span className={styles.tile}>
        <PrinterIcon aria-hidden className={styles.tileIcon} />
      </span>
      <div className={styles.facts}>
        <div className={styles.nameLine}>
          <span id={nameId} className="lumio-text-label">
            {name}
          </span>
          {isDefault && (
            <Badge tone="success">
              <FormattedMessage {...messages.main} />
            </Badge>
          )}
        </div>
        <span className="lumio-text-body-m">
          {`${intl.formatMessage(connectionNames[connection])} · ${paper}`}
        </span>
        <span className="lumio-text-caption">{address}</span>
      </div>
      {onChange && (
        <Button
          variant="ghost"
          size="small"
          aria-describedby={nameId}
          unavailableReason={unavailableReason}
          onPress={onChange}
        >
          <FormattedMessage {...messages.change} />
        </Button>
      )}
    </li>
  );
}
