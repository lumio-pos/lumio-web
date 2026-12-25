import { StorefrontIcon } from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { DiscardGuard } from "../../components/discard-guard.tsx";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { SaveFailed } from "../../components/save-failed.tsx";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import { ConfirmDialog } from "../../components/ui/dialog/confirm-dialog.tsx";
import { SelectField } from "../../components/ui/select-field/select-field.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { createStockCount } from "../../lib/api/generated/endpoints.ts";
import type {
  Session,
  StockCountCreate,
  StockLevel,
} from "../../lib/api/generated/model/index.valibot.ts";
import { outletsQuery } from "../../lib/outlets.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { maxLines } from "./count.ts";
import styles from "./first-stock-card.module.css";
import {
  allLevelsQuery,
  readStockAgain,
  toLevelsByItem,
} from "./stock-queries.ts";
import { stockFailures } from "./stock-write.ts";

const messages = defineMessages({
  title: { id: "stock.first.title", defaultMessage: "Stok awal" },
  outlet: {
    id: "stock.first.outlet",
    defaultMessage: "Outlet tempat barangnya ada",
  },
  choose: { id: "stock.first.choose", defaultMessage: "Pilih outlet" },
  outletMissing: {
    id: "stock.first.outletMissing",
    defaultMessage: "Pilih outlet dulu.",
  },
  noOutlet: {
    id: "stock.first.noOutlet",
    defaultMessage:
      "Belum ada outlet. Tambah outlet dulu, lalu pilih file ini lagi untuk mencatat stoknya.",
  },
  failed: {
    id: "stock.first.failed",
    defaultMessage: "Stok belum bisa dibuka",
  },
  nothingLeft: {
    id: "stock.first.nothingLeft",
    defaultMessage:
      "Semua produk di file ini sudah punya catatan stok di outlet ini. Kalau angkanya beda, pakai Koreksi stok atau Opname.",
  },
  skip: {
    id: "stock.first.skip",
    defaultMessage:
      "Kalau dilewati, stoknya mulai dari 0. Pilih file ini lagi kapan saja untuk mencatatnya.",
  },
  record: { id: "stock.first.record", defaultMessage: "Catat stok" },
  effect: {
    id: "stock.first.effect",
    defaultMessage:
      "Angkanya dari kolom Stok di file, dan tidak bisa dibatalkan. Kalau ada yang salah, perbaiki lewat Koreksi stok.",
  },
  notRecorded: {
    id: "stock.first.notRecorded",
    defaultMessage: "Stok belum tercatat semua",
  },
  toStock: { id: "stock.first.toStock", defaultMessage: "Lihat stok" },
});
const countMessages = defineMessages<
  Record<"found" | "missingRight" | "kept" | "recordMany", { count: number }>
>({
  found: {
    id: "stock.first.found",
    defaultMessage: "File ini punya angka stok untuk {count, number} produk.",
  },
  missingRight: {
    id: "stock.first.missingRight",
    defaultMessage:
      "File ini punya angka stok untuk {count, number} produk, tapi peranmu tidak bisa mencatat stok. Minta orang yang mengelola stok mencatatnya lewat Opname.",
  },
  kept: {
    id: "stock.first.kept",
    defaultMessage:
      "{count, number} produk sudah punya catatan stok di outlet ini, jadi tidak diubah.",
  },
  recordMany: {
    id: "stock.first.recordMany",
    defaultMessage: "Catat stok {count, number} produk",
  },
});
const questionMessage = defineMessage<{ count: number; outlet: string }>({
  id: "stock.first.question",
  defaultMessage: "Catat stok {count, number} produk di {outlet}?",
});
const doneMessage = defineMessage<{ outlet: string }>({
  id: "stock.first.done",
  defaultMessage: "Stok awal sudah dicatat di {outlet}.",
});
const countNameMessage = defineMessage<{ part: number; parts: number }>({
  id: "stock.first.countName",
  defaultMessage:
    "Stok awal dari file{parts, plural, =1 {} other { ({part, number} dari {parts, number})}}",
});

const permissions = ["stock.view", "stock.manage", "outlets.view"] as const;

type Lines = StockCountCreate["lines"];

/**
 * What was counted in the outlet since the file was made stays. Below 0 more was
 * sold than anybody had written down, so nothing was counted there either.
 */
function withoutStock(
  lines: Lines,
  levels: ReadonlyMap<string, StockLevel>,
): Lines {
  return lines.filter(
    ({ itemId }) => levels.get(itemId)?.onHand.startsWith("-") ?? true,
  );
}

type FirstStockCardProps = {
  session: Session;
  /** What stands in the file, for products that are in Lumio by now. */
  lines: Lines;
};

/** Writes the stock in an imported file down as the first one of an outlet. */
export function FirstStockCard({ session, lines }: FirstStockCardProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const canRecord = permissions.every((each) =>
    session.permissions.includes(each),
  );
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const outletList = useQuery({ ...outletsQuery(session), enabled: canRecord });
  const outlets = outletList.data?.filter(({ isActive }) => isActive);
  const outlet =
    outlets?.length === 1
      ? outlets[0]
      : outlets?.find(({ id }) => id === chosenId);
  const levels = useQuery({
    ...allLevelsQuery(outlet?.id ?? "", Infinity),
    enabled: outlet !== undefined,
    select: toLevelsByItem,
  });
  const missing = levels.data && withoutStock(lines, levels.data);
  const read = hasFailed(outletList) ? outletList : levels;
  const { titleRef, retry } = useRetry([read]);

  const record = useMutation({
    /** Answers how many products it was for. */
    mutationFn: async (outletId: string) => {
      // Read again: somebody can have counted there since, and a try before can
      // have stored what got no answer.
      const stored = await queryClient.query({
        ...allLevelsQuery(outletId, Infinity),
        staleTime: 0,
      });
      const left = withoutStock(lines, toLevelsByItem(stored));
      const parts = Math.ceil(left.length / maxLines);
      for (let part = 1; part <= parts; part += 1) {
        await createStockCount(outletId, {
          id: crypto.randomUUID(),
          name: intl.formatMessage(countNameMessage, { part, parts }),
          lines: left.slice((part - 1) * maxLines, part * maxLines),
        });
      }
      return left.length;
    },
    onSuccess: () => setIsAsking(false),
    // After a failure too: some of the parts can be stored.
    onSettled: (_nothing, _error, outletId) =>
      void readStockAgain(queryClient, outletId),
  });

  return (
    <Card
      ref={titleRef}
      title={intl.formatMessage(messages.title)}
      description={intl.formatMessage(
        canRecord ? countMessages.found : countMessages.missingRight,
        { count: lines.length },
      )}
    >
      <DiscardGuard isDirty={record.isPending} isBusy />
      {canRecord && renderContent()}
    </Card>
  );

  function renderContent() {
    if (hasFailed(read)) {
      return (
        <LoadFailed
          title={intl.formatMessage(messages.failed)}
          isRetrying={read.isFetching}
          onRetry={() => void retry()}
        />
      );
    }
    if (record.data && outlet) {
      return (
        <StatusBanner
          tone="success"
          action={
            <ButtonLink
              to="/stock"
              search={{ outletId: outlet.id }}
              variant="secondary"
            >
              <FormattedMessage {...messages.toStock} />
            </ButtonLink>
          }
        >
          {intl.formatMessage(doneMessage, { outlet: outlet.name })}
        </StatusBanner>
      );
    }
    if (outlets?.length === 0) {
      return (
        <p className={`lumio-text-body-m ${styles.note}`}>
          <FormattedMessage {...messages.noOutlet} />
        </p>
      );
    }
    return (
      <>
        {outlets && outlets.length > 1 && (
          <div className={styles.outlet}>
            <SelectField
              label={intl.formatMessage(messages.outlet)}
              icon={StorefrontIcon}
              value={chosenId}
              onChange={setChosenId}
              options={outlets}
              placeholder={intl.formatMessage(messages.choose)}
            />
          </div>
        )}
        {missing?.length === 0 ? (
          <p className={`lumio-text-body-m ${styles.note}`}>
            <FormattedMessage {...messages.nothingLeft} />
          </p>
        ) : (
          renderButton()
        )}
      </>
    );
  }

  function renderButton() {
    const kept = missing ? lines.length - missing.length : 0;
    return (
      <>
        {kept > 0 && (
          <p className={`lumio-text-body-m ${styles.note}`}>
            {intl.formatMessage(countMessages.kept, { count: kept })}
          </p>
        )}
        <div className={styles.record}>
          <Button
            isPending={!outlets || (outlet !== undefined && !missing)}
            unavailableReason={
              outlets && !outlet
                ? intl.formatMessage(messages.outletMissing)
                : undefined
            }
            onPress={() => setIsAsking(true)}
          >
            {missing
              ? intl.formatMessage(countMessages.recordMany, {
                  count: missing.length,
                })
              : intl.formatMessage(messages.record)}
          </Button>
          <p className={`lumio-text-caption ${styles.hint}`}>
            <FormattedMessage {...messages.skip} />
          </p>
        </div>
        {isAsking && missing && outlet && (
          <ConfirmDialog
            title={intl.formatMessage(questionMessage, {
              count: missing.length,
              outlet: outlet.name,
            })}
            confirmLabel={intl.formatMessage(messages.record)}
            tone="primary"
            isPending={record.isPending}
            failure={
              <SaveFailed
                error={record.error}
                session={session}
                title={intl.formatMessage(messages.notRecorded)}
                messages={stockFailures(intl)}
              />
            }
            onConfirm={() => record.mutate(outlet.id)}
            onClose={() => {
              setIsAsking(false);
              // Or the next question would open with why this one has failed.
              record.reset();
            }}
            returnFocusTo={titleRef}
          >
            <FormattedMessage {...messages.effect} />
          </ConfirmDialog>
        )}
      </>
    );
  }
}
