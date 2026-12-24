import { useQuery } from "@tanstack/react-query";
import { defineMessages, useIntl } from "react-intl";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import { Checkbox } from "../../components/ui/checkbox/checkbox.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { outletsQuery } from "../../lib/outlets.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import styles from "./sold-at-card.module.css";

const messages = defineMessages({
  title: { id: "products.soldAt.title", defaultMessage: "Dijual di" },
  description: {
    id: "products.soldAt.description",
    defaultMessage: "Produk tidak muncul di kasir outlet yang tidak dicentang.",
  },
  all: { id: "products.soldAt.all", defaultMessage: "Semua outlet" },
  failed: {
    id: "products.soldAt.failed",
    defaultMessage: "Daftar outlet belum bisa dibuka",
  },
});

/** From this many on, one box ticks them all and the list scrolls. */
const manyOutlets = 10;

type SoldAtCardProps = {
  session: Session;
  /**
   * The outlets that do not sell the product. It can name some that are not
   * shown: archived ones, and those of others.
   */
  value: string[];
  onChange: (value: string[]) => void;
  isReadOnly: boolean;
};

export function SoldAtCard({
  session,
  value: unavailableIds,
  onChange,
  isReadOnly,
}: SoldAtCardProps) {
  const intl = useIntl();
  const list = useQuery(outletsQuery(session));
  const { titleRef, retry } = useRetry([list]);
  const outlets = list.data?.filter(({ isActive }) => isActive);
  if (outlets?.length === 0) return null;
  return (
    <Card
      ref={titleRef}
      title={intl.formatMessage(messages.title)}
      description={intl.formatMessage(messages.description)}
    >
      {renderOutlets()}
    </Card>
  );

  function renderOutlets() {
    if (hasFailed(list)) {
      return (
        <LoadFailed
          title={intl.formatMessage(messages.failed)}
          isRetrying={list.isFetching}
          onRetry={() => void retry()}
        />
      );
    }
    if (!outlets) {
      return (
        <div aria-busy>
          <SkeletonBar width={160} />
        </div>
      );
    }
    const boxes = outlets.map(({ id, name }) => (
      <Checkbox
        key={id}
        label={name}
        value={isSold(id)}
        onChange={(isTicked) => sell([id], isTicked)}
        isReadOnly={isReadOnly}
      />
    ));
    if (outlets.length < manyOutlets) return <div>{boxes}</div>;
    const ids = outlets.map(({ id }) => id);
    return (
      <div>
        <Checkbox
          label={intl.formatMessage(messages.all)}
          value={ids.every(isSold)}
          onChange={(isTicked) => sell(ids, isTicked)}
          isReadOnly={isReadOnly}
        />
        <div className={styles.scroller}>{boxes}</div>
      </div>
    );
  }

  function isSold(id: string): boolean {
    return !unavailableIds.includes(id);
  }

  function sell(ids: string[], isTicked: boolean) {
    const others = unavailableIds.filter((id) => !ids.includes(id));
    // In the order of the API, so that a tick taken back is no change.
    onChange(isTicked ? others : [...others, ...ids].sort());
  }
}
