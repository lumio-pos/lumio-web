import { CheckIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import { useState } from "react";
import {
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import { Card } from "../../components/ui/card/card.tsx";
import { EmptyState } from "../../components/ui/empty-state/empty-state.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import type {
  Permission,
  Role,
} from "../../lib/api/generated/model/index.valibot.ts";
import { AreaList } from "./area-list.tsx";
import type { Holders } from "./holders.ts";
import { areasOf, permissionTexts } from "./permissions.ts";
import styles from "./role-details.module.css";
import { useCardInView } from "./use-card-in-view.ts";

const messages = defineMessages({
  ownerNote: {
    id: "roles.details.ownerNote",
    defaultMessage:
      "Peran Pemilik selalu punya semua izin dan tidak bisa diubah atau dihapus.",
  },
  emptyArea: {
    id: "roles.details.emptyArea",
    defaultMessage: "Tidak ada izin di area ini.",
  },
  noMatchTitle: {
    id: "roles.details.noMatchTitle",
    defaultMessage: "Tidak ada izin yang cocok",
  },
  noMatchDescription: {
    id: "roles.details.noMatchDescription",
    defaultMessage: "Coba kata lain, misalnya stok atau shift.",
  },
  holders: { id: "roles.details.holders", defaultMessage: "Dipegang" },
  holdersInScope: {
    id: "roles.details.holdersInScope",
    defaultMessage: "Dipegang di outletmu",
  },
});
const holderMessages = defineMessages<{
  names: { names: string };
  owners: { names: string };
}>({
  names: { id: "roles.details.names", defaultMessage: "{names}." },
  owners: {
    id: "roles.details.owners",
    defaultMessage:
      "{names}. Harus selalu ada satu Pemilik aktif yang punya akses back office.",
  },
});

type RoleDetailsProps = {
  /** Undefined while it loads. */
  role: Role | undefined;
  holders: Holders;
};

/** What a role may do, for reading. */
export function RoleDetails({ role, holders }: RoleDetailsProps) {
  const intl = useIntl();
  const [search, setSearch] = useState("");
  const areas = areasOf(role ?? { isOwner: false, permissions: [] });
  const cards = areas
    .map((area) => ({
      ...area,
      found: area.held.filter((permission) =>
        matches(intl, permission, search),
      ),
    }))
    .filter(({ found }) => !role || !search || found.length > 0);
  const shownIds = cards.map(({ id }) => id);
  const { inView, register, choose } = useCardInView(shownIds);
  const names = role && holders.namesOf(role);
  return (
    <div aria-busy={!role} className={styles.columns}>
      <div className={styles.side}>
        <div className={styles.list}>
          <AreaList
            areas={areas}
            isLoading={!role}
            shownIds={shownIds}
            selectedId={inView}
            onSelect={choose}
            search={search}
            onSearch={setSearch}
          />
        </div>
        {names && names.length > 0 && (
          <div className={styles.holders}>
            <Card
              title={intl.formatMessage(
                holders.isScoped ? messages.holdersInScope : messages.holders,
              )}
            >
              <p className={`lumio-text-body-m ${styles.text}`}>
                <FormattedMessage
                  {...(role?.isOwner
                    ? holderMessages.owners
                    : holderMessages.names)}
                  values={{ names: names.join(", ") }}
                />
              </p>
            </Card>
          </div>
        )}
      </div>
      <div className={styles.areas}>
        {role?.isOwner && (
          <StatusBanner tone="neutral" isStatic>
            <FormattedMessage {...messages.ownerNote} />
          </StatusBanner>
        )}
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
        {cards.map(({ id, name, note, found }) => (
          <div key={id} ref={register(id)} className={styles.area}>
            <Card
              title={intl.formatMessage(name)}
              description={intl.formatMessage(note)}
            >
              {role ? (
                <Granted permissions={found} />
              ) : (
                <SkeletonBar width={240} />
              )}
            </Card>
          </div>
        ))}
      </div>
    </div>
  );
}

function Granted({ permissions }: { permissions: Permission[] }) {
  if (permissions.length === 0) {
    return (
      <p className={`lumio-text-body-m ${styles.text}`}>
        <FormattedMessage {...messages.emptyArea} />
      </p>
    );
  }
  return (
    <ul className={styles.permissions}>
      {permissions.map((permission) => (
        <li key={permission} className={styles.permission}>
          <CheckIcon aria-hidden className={styles.check} />
          <span className="lumio-text-body-m">
            <FormattedMessage {...permissionTexts[permission].name} />
          </span>
          <span className={`lumio-text-caption ${styles.note}`}>
            <FormattedMessage {...permissionTexts[permission].note} />
          </span>
        </li>
      ))}
    </ul>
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
