import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import { Toolbar } from "../../components/layout/toolbar.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import type {
  Role,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import { CreateRole } from "./create-role.tsx";
import { DeleteRole } from "./delete-role.tsx";
import { useHolders } from "./holders.ts";
import { rolesQuery } from "./role-query.ts";
import styles from "./roles-page.module.css";
import { RolesTable } from "./roles-table.tsx";

const messages = defineMessages({
  documentTitle: {
    id: "roles.list.documentTitle",
    defaultMessage: "Peran · Lumio",
  },
  title: { id: "roles.list.title", defaultMessage: "Peran" },
  subtitle: {
    id: "roles.list.subtitle",
    defaultMessage:
      "Atur apa yang bisa dilakukan staf di kasir dan back office.",
  },
  readerSubtitle: {
    id: "roles.list.readerSubtitle",
    defaultMessage: "Apa yang bisa dilakukan staf di kasir dan back office.",
  },
  create: { id: "roles.list.create", defaultMessage: "Buat peran" },
  hint: {
    id: "roles.list.hint",
    defaultMessage:
      "Satu staf memegang satu peran. Pilih peran untuk melihat atau mengubah izinnya.",
  },
  readerHint: {
    id: "roles.list.readerHint",
    defaultMessage:
      "Kamu bisa melihat izin tiap peran. Hanya Pemilik yang bisa mengubahnya.",
  },
  failed: {
    id: "roles.list.failed",
    defaultMessage: "Daftar peran belum bisa dibuka",
  },
});
const countMessages = defineMessages<{ roles: { count: number } }>({
  roles: { id: "roles.list.count", defaultMessage: "{count, number} peran" },
});

type Layer =
  | { kind: "create"; source?: Role }
  | { kind: "delete"; role: Role }
  | undefined;

export function RolesPage({ session }: { session: Session }) {
  const intl = useIntl();
  const titleId = useId();
  const [layer, setLayer] = useState<Layer>();
  const roles = useQuery(rolesQuery);
  const holders = useHolders(session);
  const { titleRef, retry } = useRetry([roles]);

  const canManage = session.permissions.includes("roles.manage");
  const closeLayer = () => setLayer(undefined);
  const layerProps = {
    session,
    onClose: closeLayer,
    returnFocusTo: titleRef,
  };
  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <PageHeader
        ref={titleRef}
        title={intl.formatMessage(messages.title)}
        titleId={titleId}
        subtitle={intl.formatMessage(
          canManage ? messages.subtitle : messages.readerSubtitle,
        )}
        actions={
          canManage &&
          // A new role is a copy of one of them.
          !hasFailed(roles) && (
            <Button
              icon={<PlusIcon />}
              unavailableReason={readOnlyReason(intl, session)}
              onPress={() => setLayer({ kind: "create" })}
            >
              <FormattedMessage {...messages.create} />
            </Button>
          )
        }
      />
      {hasFailed(roles) ? (
        <LoadFailedPage
          title={intl.formatMessage(messages.failed)}
          error={roles.error}
          isRetrying={roles.isFetching}
          onRetry={() => void retry()}
        />
      ) : (
        <>
          <PendingStatus isPending={isLoading(roles) || holders.isLoading} />
          <Toolbar
            end={
              roles.data &&
              intl.formatMessage(countMessages.roles, {
                count: roles.data.length,
              })
            }
          >
            <p className={`lumio-text-body-m ${styles.hint}`}>
              <FormattedMessage
                {...(canManage ? messages.hint : messages.readerHint)}
              />
            </p>
          </Toolbar>
          <RolesTable
            titleId={titleId}
            roles={roles.data}
            holders={holders}
            session={session}
            onCopy={(source) => setLayer({ kind: "create", source })}
            onDelete={(role) => setLayer({ kind: "delete", role })}
          />
        </>
      )}
      {layer?.kind === "create" && (
        <CreateRole {...layerProps} source={layer.source} />
      )}
      {layer?.kind === "delete" && (
        <DeleteRole
          {...layerProps}
          role={layer.role}
          holders={holders}
          onDeleted={closeLayer}
        />
      )}
    </Page>
  );
}
