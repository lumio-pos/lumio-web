import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { Card } from "../../components/ui/card/card.tsx";
import { SearchField } from "../../components/ui/search-field/search-field.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import type { AreaId, RoleArea } from "../../lib/permissions.ts";
import styles from "./area-list.module.css";

const messages = defineMessages({
  title: { id: "roles.areaList.title", defaultMessage: "Izin" },
  search: { id: "roles.areaList.search", defaultMessage: "Cari izin" },
});
const countMessages = defineMessages<{
  held: { held: number; total: number };
}>({
  held: {
    id: "roles.areaList.held",
    defaultMessage: "{held, number} dari {total, number}",
  },
});

type AreaListProps = {
  /** All of them, whatever the search is. */
  areas: RoleArea[];
  /** What the role holds is still to come. */
  isLoading: boolean;
  /** Those with a card. */
  shownIds: AreaId[];
  selectedId: AreaId | undefined;
  onSelect: (id: AreaId) => void;
  search: string;
  onSearch: (search: string) => void;
};

/** The search of the permissions, and the way to the card of each area. */
export function AreaList({
  areas,
  isLoading,
  shownIds,
  selectedId,
  onSelect,
  search,
  onSearch,
}: AreaListProps) {
  const intl = useIntl();
  return (
    <Card
      title={intl.formatMessage(messages.title)}
      action={
        <Count
          held={areas.flatMap(({ held }) => held)}
          permissions={areas.flatMap(({ permissions }) => permissions)}
          isLoading={isLoading}
        />
      }
    >
      <div className={styles.block}>
        <SearchField
          label={intl.formatMessage(messages.search)}
          value={search}
          onChange={onSearch}
        />
        <ul className={styles.items}>
          {areas
            .filter(({ id }) => shownIds.includes(id))
            .map((area) => (
              <li key={area.id}>
                <button
                  type="button"
                  aria-current={area.id === selectedId ? "true" : undefined}
                  className={`lumio-text-body-m ${styles.item}`}
                  onClick={() => onSelect(area.id)}
                >
                  <span className={styles.name}>
                    <FormattedMessage {...area.name} />
                  </span>
                  <Count {...area} isLoading={isLoading} />
                </button>
              </li>
            ))}
        </ul>
      </div>
    </Card>
  );
}

type CountProps = Pick<RoleArea, "held" | "permissions"> & {
  isLoading: boolean;
};

function Count({ held, permissions, isLoading }: CountProps) {
  return (
    <span className={`lumio-text-body-m ${styles.count}`}>
      {isLoading ? (
        <SkeletonBar width={52} />
      ) : (
        <FormattedMessage
          {...countMessages.held}
          values={{ held: held.length, total: permissions.length }}
        />
      )}
    </span>
  );
}
