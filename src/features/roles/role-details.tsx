import { CheckIcon } from "@phosphor-icons/react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import type { Role } from "../../lib/api/generated/model/index.valibot.ts";
import { areasOf, permissionTexts } from "../../lib/permissions.ts";
import type { Holders } from "./holders.ts";
import { RoleAreas, TextCard } from "./role-areas.tsx";
import styles from "./role-details.module.css";

const messages = defineMessages({
  ownerNote: {
    id: "roles.details.ownerNote",
    defaultMessage:
      "Peran Pemilik selalu punya semua izin dan tidak bisa diubah atau dihapus.",
  },
  copyNote: {
    id: "roles.details.copyNote",
    defaultMessage: "Salin peran ini kalau butuh peran yang mirip.",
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
  canCopy: boolean;
};

/** What a role may do, for reading. */
export function RoleDetails({ role, holders, canCopy }: RoleDetailsProps) {
  const intl = useIntl();
  const names = role && holders.namesOf(role);
  return (
    <RoleAreas
      areas={areasOf(role ?? { isOwner: false, permissions: [] })}
      isLoading={!role}
      shown="held"
      lead={
        role?.isOwner && (
          <StatusBanner tone="neutral" isStatic>
            <FormattedMessage {...messages.ownerNote} />
            {canCopy && (
              <>
                {" "}
                <FormattedMessage {...messages.copyNote} />
              </>
            )}
          </StatusBanner>
        )
      }
      aside={
        names &&
        names.length > 0 && (
          <TextCard
            title={intl.formatMessage(
              holders.isScoped ? messages.holdersInScope : messages.holders,
            )}
          >
            <p>
              <FormattedMessage
                {...(role?.isOwner
                  ? holderMessages.owners
                  : holderMessages.names)}
                values={{ names: names.join(", ") }}
              />
            </p>
          </TextCard>
        )
      }
    >
      {(permission) => (
        <div className={styles.permission}>
          <CheckIcon aria-hidden className={styles.check} />
          <span className="lumio-text-body-m">
            <FormattedMessage {...permissionTexts[permission].name} />
          </span>
          <span className={`lumio-text-caption ${styles.note}`}>
            <FormattedMessage {...permissionTexts[permission].note} />
          </span>
        </div>
      )}
    </RoleAreas>
  );
}
