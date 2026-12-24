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
import { Button } from "../../components/ui/button/button.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import {
  getListOutletTendersQueryOptions,
  replaceOutletTenders,
} from "../../lib/api/generated/endpoints.ts";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../lib/api/request.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { OutletField } from "./outlet-field.tsx";
import styles from "./outlet-tenders-card.module.css";
import {
  type Draft,
  isReordered,
  isSameList,
  toId,
  toSelection,
  withLaterOnes,
} from "./outlet-tenders.ts";
import pageStyles from "./payments-page.module.css";
import { SettingNotSaved } from "./setting-not-saved.tsx";
import { TenderChoices } from "./tender-choices.tsx";
import { tendersQuery } from "./tender-queries.ts";
import { useChosenOutlet } from "./use-chosen-outlet.ts";

const messages = defineMessages({
  title: { id: "settings.outletTenders.title", defaultMessage: "Di outlet" },
  description: {
    id: "settings.outletTenders.description",
    defaultMessage:
      "Centang metode bayar yang diterima outlet ini. Urutannya sama dengan urutan di kasir. Tunai selalu ada.",
  },
  outletsFailed: {
    id: "settings.outletTenders.outletsFailed",
    defaultMessage: "Daftar outlet belum bisa dibuka",
  },
  loadFailed: {
    id: "settings.outletTenders.loadFailed",
    defaultMessage: "Metode bayar outlet ini belum bisa dibuka",
  },
  noOutlet: {
    id: "settings.outletTenders.noOutlet",
    defaultMessage: "Belum ada outlet",
  },
  noOutletDescription: {
    id: "settings.outletTenders.noOutletDescription",
    defaultMessage:
      "Metode bayar dicentang per outlet, jadi baru bisa setelah ada outlet.",
  },
  reordered: {
    id: "settings.outletTenders.reordered",
    defaultMessage: "Urutan berubah dan belum disimpan.",
  },
  changed: {
    id: "settings.outletTenders.changed",
    defaultMessage: "Pilihan berubah dan belum disimpan.",
  },
  cancel: { id: "settings.outletTenders.cancel", defaultMessage: "Batal" },
  save: { id: "settings.outletTenders.save", defaultMessage: "Simpan" },
  notSaved: {
    id: "settings.outletTenders.notSaved",
    defaultMessage: "Urutan belum tersimpan",
  },
});
const savedMessage = defineMessage<{ outlet: string }>({
  id: "settings.outletTenders.saved",
  defaultMessage: "Metode bayar {outlet} tersimpan",
});
const lostOutletMessage = defineMessage<{ outlet: string }>({
  id: "settings.outletTenders.lostOutlet",
  defaultMessage: "Kamu tidak lagi bekerja di {outlet}.",
});
const droppedMessage = defineMessage<{ names: string }>({
  id: "settings.outletTenders.dropped",
  defaultMessage:
    "{names} baru saja dinonaktifkan di semua outlet, jadi dikeluarkan dari daftar ini. Periksa urutannya, lalu simpan lagi.",
});

type OutletTendersCardProps = {
  session: Session;
  outletId: string | undefined;
  onOutletChange: (outletId: string) => void;
  onSaved: () => void;
};

/** What one outlet accepts, in the order of its till. */
export function OutletTendersCard({
  session,
  outletId,
  onOutletChange,
  onSaved,
}: OutletTendersCardProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const [lastDraft, setDraft] = useState<Draft>();
  const { outletList, outlets, outlet } = useChosenOutlet(
    session,
    // Another one that comes first by name does not take its place.
    outletId ?? lastDraft?.outlet.id,
  );
  const tenderList = useQuery(tendersQuery);
  const outletTenderList = useQuery({
    ...getListOutletTendersQueryOptions(outlet?.id ?? ""),
    enabled: outlet !== undefined,
  });
  const { titleRef, retry } = useRetry([
    hasFailed(outletList) ? outletList : outletTenderList,
    tenderList,
  ]);
  // A refused save reads the session again. Asked at every render, this would
  // take the button away while the text says to press it once more.
  const [mayWrite] = useState(() =>
    session.permissions.includes("tenders.manage"),
  );
  const locked = readOnlyReason(intl, session);

  const draft = lastDraft?.outlet.id === outlet?.id ? lastDraft : undefined;
  const isLost =
    lastDraft?.ids !== undefined &&
    outletList.data?.every(({ id }) => id !== lastDraft.outlet.id);
  const { savedIds, accepted, others, dropped } = toSelection(
    outletTenderList.data?.result ?? [],
    tenderList.data ?? [],
    draft,
  );
  const ids = accepted.map(toId);
  const seen = [...new Set([...(draft?.seen ?? []), ...ids])];
  const isDirty = !isSameList(ids, savedIds);

  const save = useMutation({
    mutationFn: async (mine: Required<Draft>) => {
      const { id } = mine.outlet;
      const newest = await queryClient.fetchQuery(
        getListOutletTendersQueryOptions(id),
      );
      const tenderIds = withLaterOnes(mine, newest.result.map(toId));
      return replaceOutletTenders(id, { tenderIds });
    },
    onSuccess: async (answer, { outlet: { id, name } }) => {
      const { queryKey } = getListOutletTendersQueryOptions(id);
      // An older answer that is still on its way would replace this one.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, answer);
      setDraft((last) => (last?.outlet.id === id ? undefined : last));
      showToast(intl.formatMessage(savedMessage, { outlet: name }));
      onSaved();
    },
    onError: async (error, { outlet: { id } }) => {
      const { queryKey } = getListOutletTendersQueryOptions(id);
      // It can be saved although no answer came.
      void queryClient.invalidateQueries({ queryKey });
      if (!(error instanceof ApiError && error.hasCode("E-140005"))) return;
      // Somebody has turned one of them off. This list says which.
      await queryClient.invalidateQueries({ queryKey: tendersQuery.queryKey });
    },
  });
  // The save can still be the one of the outlet before.
  const isOfOutlet = save.variables?.outlet.id === outlet?.id;
  const isSaving = save.isPending && isOfOutlet;

  function change(next: string[]) {
    if (!outlet) return;
    // The banner about the ones that were turned off stays until the next try.
    setDraft({ outlet, seen, ids: [...next, ...dropped.map(toId)] });
  }

  function discard() {
    if (outlet) setDraft({ outlet, seen });
    save.reset();
  }

  // Also a list without a change goes out. An earlier try can have stored
  // another one, although its answer got lost.
  function submit() {
    if (!outlet) return;
    const shown = { outlet, seen, ids };
    setDraft(shown);
    save.mutate(shown);
  }

  return (
    <>
      <DiscardGuard isDirty={isDirty} isBusy={isSaving} onDiscard={discard} />
      {renderFailure()}
      <Card
        ref={titleRef}
        title={intl.formatMessage(messages.title)}
        description={<FormattedMessage {...messages.description} />}
      >
        {renderContent()}
      </Card>
    </>
  );

  function renderFailure() {
    const error = isOfOutlet ? save.error : null;
    const reason = toReason();
    if (!reason && !error) return null;
    const title = intl.formatMessage(messages.notSaved);
    return (
      <div className={pageStyles.banner}>
        {reason ? (
          <StatusBanner tone="error" title={title}>
            {reason}
          </StatusBanner>
        ) : (
          <SettingNotSaved error={error} session={session} title={title} />
        )}
      </div>
    );
  }

  /** What the lists tell better than the code of the API. */
  function toReason() {
    if (isLost) {
      const { name } = lastDraft.outlet;
      return intl.formatMessage(lostOutletMessage, { outlet: name });
    }
    if (dropped.length === 0) return undefined;
    const names = intl.formatList(dropped.map(({ name }) => name));
    return intl.formatMessage(droppedMessage, { names });
  }

  function renderContent() {
    if (hasFailed(outletList)) {
      return renderLoadFailed(messages.outletsFailed);
    }
    if (outlets?.length === 0) {
      return (
        <EmptyState
          icon={StorefrontIcon}
          title={intl.formatMessage(messages.noOutlet)}
          description={<FormattedMessage {...messages.noOutletDescription} />}
        />
      );
    }
    return (
      <>
        <OutletField
          outlets={outlets}
          outlet={outlet}
          expectedCount={session.outletIds.length}
          onChange={onOutletChange}
        />
        {renderChoices()}
      </>
    );
  }

  function renderLoadFailed(title: { id: string; defaultMessage: string }) {
    return (
      <LoadFailed
        title={intl.formatMessage(title)}
        isRetrying={
          outletList.isFetching ||
          outletTenderList.isFetching ||
          tenderList.isFetching
        }
        onRetry={() => void retry()}
      />
    );
  }

  function renderChoices() {
    if (hasFailed(outletTenderList) || hasFailed(tenderList)) {
      return renderLoadFailed(messages.loadFailed);
    }
    if (!outletTenderList.data || !tenderList.data) {
      return (
        <div className={styles.skeleton}>
          {[120, 90, 150, 110].map((width) => (
            <SkeletonBar key={width} width={width} />
          ))}
        </div>
      );
    }
    return (
      <>
        <TenderChoices
          accepted={accepted}
          others={others}
          hasOrderButtons={mayWrite}
          isLocked={!mayWrite || locked !== undefined || isSaving}
          onChange={change}
        />
        {mayWrite && (
          <div>
            {/* There from the start, because a screen reader stays silent about
                a live region that arrives together with its message. */}
            <p role="status" className={`lumio-text-body-m ${styles.unsaved}`}>
              {isDirty && (
                <FormattedMessage
                  {...(isReordered(savedIds, ids)
                    ? messages.reordered
                    : messages.changed)}
                />
              )}
            </p>
            <div className={styles.buttons}>
              {isDirty && (
                <Button
                  variant="secondary"
                  isDisabled={isSaving}
                  onPress={() => {
                    discard();
                    titleRef.current?.focus({ preventScroll: true });
                  }}
                >
                  <FormattedMessage {...messages.cancel} />
                </Button>
              )}
              <Button
                isPending={isSaving}
                unavailableReason={locked}
                onPress={submit}
              >
                <FormattedMessage {...messages.save} />
              </Button>
            </div>
          </div>
        )}
      </>
    );
  }
}
