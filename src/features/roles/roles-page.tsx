import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import { Toolbar } from "../../components/layout/toolbar.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import { allRolesQuery } from "../../lib/roles.ts";
import { useHolders } from "./holders.ts";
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

export function RolesPage({ session }: { session: Session }) {
  const intl = useIntl();
  const titleId = useId();
  const roles = useQuery({ ...allRolesQuery, staleTime: 60 * 1000 });
  const holders = useHolders(session);
  const { titleRef, retry } = useRetry([roles]);

  const canManage = session.permissions.includes("roles.manage");
  const rows =
    roles.data &&
    [...roles.data.rows].sort((a, b) => Number(b.isOwner) - Number(a.isOwner));
  return (
    <Page documentTitle={intl.formatMessage(messages.documentTitle)}>
      <PageHeader
        ref={titleRef}
        title={intl.formatMessage(messages.title)}
        titleId={titleId}
        subtitle={intl.formatMessage(
          canManage ? messages.subtitle : messages.readerSubtitle,
        )}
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
              rows &&
              intl.formatMessage(countMessages.roles, { count: rows.length })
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
            roles={rows}
            holders={holders}
            session={session}
          />
        </>
      )}
    </Page>
  );
}
