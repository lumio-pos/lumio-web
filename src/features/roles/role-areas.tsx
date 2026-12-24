import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { type ReactNode, useId, useState } from "react";
import {
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import { Card } from "../../components/ui/card/card.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import type { Permission } from "../../lib/api/generated/model/index.valibot.ts";
import { permissionTexts, type RoleArea } from "../../lib/permissions.ts";
import { AreaList } from "./area-list.tsx";
import styles from "./role-areas.module.css";
import { useCardInView } from "./use-card-in-view.ts";

const messages = defineMessages({
  emptyArea: {
    id: "roles.areas.empty",
    defaultMessage: "Tidak ada izin di area ini.",
  },
  noMatchTitle: {
    id: "roles.areas.noMatchTitle",
    defaultMessage: "Tidak ada izin yang cocok",
  },
  noMatchDescription: {
    id: "roles.areas.noMatchDescription",
    defaultMessage: "Coba kata lain, misalnya stok atau shift.",
  },
});

type RoleAreasProps = {
  areas: RoleArea[];
  /** What the role holds is still to come. */
  isLoading?: boolean;
  /** Which permissions stand in the card of an area. */
  shown: "held" | "permissions";
  /** Above the cards of the areas. */
  lead?: ReactNode;
  /** Below the list of the areas. In one column it comes last. */
  aside?: ReactNode;
  /** For a whole area. A search takes it away, because it hides some of them. */
  renderAction?: (area: RoleArea, titleId: string) => ReactNode;
  children: (permission: Permission) => ReactNode;
};

/** The permissions in a card for each area, a search and the way to a card. */
export function RoleAreas({
  areas,
  isLoading = false,
  shown,
  lead,
  aside,
  renderAction,
  children,
}: RoleAreasProps) {
  const intl = useIntl();
  const idPrefix = useId();
  const [search, setSearch] = useState("");
  const cards = areas
    .map((area) => ({
      area,
      titleId: `${idPrefix}-${area.id}`,
      found: area[shown].filter((permission) =>
        matches(intl, permission, search),
      ),
    }))
    .filter(({ found }) => isLoading || !search || found.length > 0);
  const shownIds = cards.map(({ area }) => area.id);
  const { inView, register, choose } = useCardInView(shownIds);
  return (
    <div aria-busy={isLoading} className={styles.columns}>
      <div className={styles.side}>
        <div className={styles.list}>
          <AreaList
            areas={areas}
            isLoading={isLoading}
            shownIds={shownIds}
            selectedId={inView}
            onSelect={choose}
            search={search}
            onSearch={setSearch}
          />
        </div>
        {aside && <div className={styles.aside}>{aside}</div>}
      </div>
      <div className={styles.areas}>
        {lead}
        <div role="status" className={styles.noMatch}>
          {cards.length === 0 && (
            <EmptyState
              icon={MagnifyingGlassIcon}
              title={intl.formatMessage(messages.noMatchTitle)}
              headingLevel={2}
              description={
                <FormattedMessage {...messages.noMatchDescription} />
              }
            />
          )}
        </div>
        {cards.map(({ area, titleId, found }) => (
          <div key={area.id} ref={register(area.id)} className={styles.area}>
            <Card
              title={intl.formatMessage(area.name)}
              titleId={titleId}
              description={intl.formatMessage(area.note)}
              action={!search && renderAction?.(area, titleId)}
            >
              {isLoading && <SkeletonBar width={240} />}
              {!isLoading && found.length === 0 && (
                <p className={`lumio-text-body-m ${styles.empty}`}>
                  <FormattedMessage {...messages.emptyArea} />
                </p>
              )}
              {found.length > 0 && (
                <ul className={styles.permissions}>
                  {found.map((permission) => (
                    <li key={permission}>{children(permission)}</li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        ))}
      </div>
    </div>
  );
}

/** For the cards of `aside`. */
export function TextCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Card title={title}>
      <div className={`lumio-text-body-m ${styles.text}`}>{children}</div>
    </Card>
  );
}

function matches(
  intl: IntlShape,
  permission: Permission,
  search: string,
): boolean {
  const { name, note } = permissionTexts[permission];
  return [name, note].some((text) =>
    intl.formatMessage(text).toLowerCase().includes(search.toLowerCase()),
  );
}
