import { useInfiniteQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Badge } from "../../components/ui/badge/badge.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import { Drawer } from "../../components/ui/drawer/drawer.tsx";
import { LoadMore } from "../../components/ui/load-more/load-more.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import type {
  Item,
  RecipeVersion,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { formatDateTime } from "../../lib/format.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { sharedReason } from "./catalogue-access.ts";
import { describeLine, sortLines } from "./ingredient-lines.ts";
import { recipeVersionsQuery } from "./queries.ts";
import { describeChanges } from "./recipe-changes.ts";
import styles from "./recipe-history.module.css";
import { useCreateRecipeVersion } from "./recipe-writes.ts";

const messages = defineMessages({
  title: { id: "products.history.title", defaultMessage: "Riwayat resep" },
  current: { id: "products.history.current", defaultMessage: "Dipakai" },
  noLines: { id: "products.history.noLines", defaultMessage: "Tanpa bahan" },
  reuse: { id: "products.history.reuse", defaultMessage: "Pakai lagi" },
  saveFirst: {
    id: "products.history.saveFirst",
    defaultMessage: "Simpan dulu perubahan resepnya.",
  },
  close: { id: "products.history.close", defaultMessage: "Tutup" },
  failed: {
    id: "products.history.failed",
    defaultMessage: "Riwayat resep belum bisa dibuka",
  },
  notSaved: {
    id: "products.history.notSaved",
    defaultMessage: "Versi ini belum dipakai lagi",
  },
  unusable: {
    id: "products.history.unusable",
    defaultMessage: "Ada bahan di versi ini yang tidak bisa dipakai lagi.",
  },
});
const messagesWithValues = defineMessages<{
  intro: { name: string };
  version: { version: number };
  changes: { changes: string };
}>({
  intro: {
    id: "products.history.intro",
    defaultMessage:
      "{name}. Versi lama tidak bisa diubah. Untuk kembali, pakai lagi versi lama sebagai versi baru.",
  },
  version: {
    id: "products.history.version",
    defaultMessage: "Versi {version}",
  },
  changes: {
    id: "products.history.changes",
    defaultMessage: "Perubahan: {changes}",
  },
});
const reusedMessage = defineMessage<{ old: number; version: number }>({
  id: "products.history.reused",
  defaultMessage: "Versi {old} dipakai lagi sebagai versi {version}",
});

type RecipeHistoryProps = {
  session: Session;
  product: Pick<Item, "id" | "name">;
  ingredients: Item[];
  /** The page holds lines that are not saved, and another recipe would end them. */
  isChanged: boolean;
  canReuse: boolean;
  onClose: () => void;
};

/** Every version of a recipe. None of them is ever changed. */
export function RecipeHistory({
  session,
  product,
  ingredients,
  isChanged,
  canReuse,
  onClose,
}: RecipeHistoryProps) {
  const intl = useIntl();
  const showToast = useToast();
  const list = useInfiniteQuery(recipeVersionsQuery(product.id));
  const { titleRef: introRef, retry } = useRetry([list]);
  const { createVersion, isPending } = useCreateRecipeVersion(product.id);
  const [pressed, setPressed] = useState<string>();
  const [failure, setFailure] = useState<Error | null>(null);

  async function reuse({ id, versionNumber, lines }: RecipeVersion) {
    if (isPending) return;
    setPressed(id);
    setFailure(null);
    try {
      const { versionNumber: version } = await createVersion(lines);
      showToast(
        intl.formatMessage(reusedMessage, { old: versionNumber, version }),
      );
    } catch (error) {
      setFailure(error as Error);
    }
  }

  return (
    <Drawer
      title={intl.formatMessage(messages.title)}
      isBusy={isPending}
      onClose={onClose}
      banner={
        <SaveFailed
          error={failure}
          session={session}
          title={intl.formatMessage(messages.notSaved)}
          messages={{
            "E-180002": sharedReason(intl, "products"),
            "E-210007": intl.formatMessage(messages.unusable),
          }}
        />
      }
      footer={
        <CloseButton>
          <FormattedMessage {...messages.close} />
        </CloseButton>
      }
    >
      <p
        ref={introRef}
        tabIndex={-1}
        className={`lumio-text-body-m ${styles.intro}`}
      >
        {intl.formatMessage(messagesWithValues.intro, { name: product.name })}
      </p>
      {renderVersions()}
    </Drawer>
  );

  function renderVersions() {
    if (hasFailed(list)) {
      return (
        <LoadFailed
          title={intl.formatMessage(messages.failed)}
          isRetrying={list.isFetching}
          onRetry={() => void retry()}
        />
      );
    }
    if (!list.data) {
      return (
        <>
          <PendingStatus isPending />
          <SkeletonBar width={200} />
          <SkeletonBar width={280} />
        </>
      );
    }
    const versions = uniqueVersions(
      list.data.pages.flatMap(({ result }) => result),
    );
    // What a version changed shows only with the one before it.
    const shown = list.hasNextPage ? versions.slice(0, -1) : versions;
    return (
      <>
        <ul className={styles.versions}>
          {shown.map((version, index) => (
            <VersionCard
              key={version.id}
              version={version}
              before={versions.at(index + 1)}
              ingredients={ingredients}
              isCurrent={index === 0}
              onReuse={
                canReuse && index > 0 ? () => void reuse(version) : undefined
              }
              isPending={isPending && pressed === version.id}
              unavailableReason={
                isChanged ? intl.formatMessage(messages.saveFirst) : undefined
              }
            />
          ))}
        </ul>
        <LoadMore
          hasMore={list.hasNextPage}
          isLoading={list.isFetchingNextPage}
          hasFailed={list.isFetchNextPageError}
          onLoadMore={() => void list.fetchNextPage()}
        />
      </>
    );
  }
}

/** A new version moves the others down, so that two parts can hold the same. */
function uniqueVersions(versions: RecipeVersion[]): RecipeVersion[] {
  return [...new Map(versions.map((each) => [each.id, each])).values()];
}

type VersionCardProps = {
  version: RecipeVersion;
  /** The one in front of it. Undefined for the first. */
  before: RecipeVersion | undefined;
  ingredients: Item[];
  isCurrent: boolean;
  /** Undefined when it cannot become the recipe. */
  onReuse: (() => void) | undefined;
  isPending: boolean;
  unavailableReason: string | undefined;
};

function VersionCard({
  version: { versionNumber, validFrom, lines },
  before,
  ingredients,
  isCurrent,
  onReuse,
  isPending,
  unavailableReason,
}: VersionCardProps) {
  const intl = useIntl();
  const titleId = useId();
  return (
    <li className={`${styles.version} ${isCurrent ? styles.current : ""}`}>
      <div className={styles.head}>
        <h3 id={titleId} className={`lumio-text-label ${styles.title}`}>
          {intl.formatMessage(messagesWithValues.version, {
            version: versionNumber,
          })}
        </h3>
        {isCurrent && (
          <Badge tone="success">
            <FormattedMessage {...messages.current} />
          </Badge>
        )}
      </div>
      <p className={`lumio-text-caption ${styles.time}`}>
        {formatDateTime(intl, validFrom, {
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        })}
      </p>
      <p className={`lumio-text-body-m ${styles.lines}`}>
        {sortLines(lines, ingredients)
          .map((line) => describeLine(intl, line, ingredients))
          // No line starts with the dot.
          .join("\u00a0· ") || intl.formatMessage(messages.noLines)}
      </p>
      <p className={`lumio-text-caption ${styles.changes}`}>
        {intl.formatMessage(messagesWithValues.changes, {
          changes: describeChanges(intl, lines, before?.lines, ingredients),
        })}
      </p>
      {onReuse && (
        <Button
          variant="secondary"
          size="small"
          isPending={isPending}
          unavailableReason={unavailableReason}
          aria-describedby={titleId}
          onPress={onReuse}
        >
          <FormattedMessage {...messages.reuse} />
        </Button>
      )}
    </li>
  );
}
