import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useId, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import emptySearch from "../../assets/empty-search.svg";
import { BackLink } from "../../components/layout/back-link.tsx";
import { LoadFailedPage } from "../../components/layout/load-failed-page.tsx";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { Page } from "../../components/layout/page.tsx";
import { StateCard } from "../../components/layout/state-card.tsx";
import { PendingStatus } from "../../components/pending-status.tsx";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import { useUpdateRole } from "../../lib/api/generated/endpoints.ts";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { browserZone, formatDateTime } from "../../lib/format.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import { CreateRole } from "./create-role.tsx";
import { DeleteRole } from "./delete-role.tsx";
import { describeHolders, useHolders } from "./holders.ts";
import { RoleDetails } from "./role-details.tsx";
import { RoleForm } from "./role-form.tsx";
import styles from "./role-page.module.css";
import { roleQuery } from "./role-query.ts";

const messages = defineMessages({
  roles: { id: "roles.page.roles", defaultMessage: "Peran" },
  failed: {
    id: "roles.page.failed",
    defaultMessage: "Peran ini belum bisa dibuka",
  },
  copy: { id: "roles.page.copy", defaultMessage: "Salin peran" },
  delete: { id: "roles.page.delete", defaultMessage: "Hapus peran" },
  save: { id: "roles.page.save", defaultMessage: "Simpan perubahan" },
  notFoundTitle: {
    id: "roles.notFound.title",
    defaultMessage: "Peran tidak ditemukan",
  },
  notFoundDescription: {
    id: "roles.notFound.description",
    defaultMessage: "Peran ini mungkin sudah dihapus.",
  },
  toList: { id: "roles.notFound.toList", defaultMessage: "Ke daftar peran" },
});
const documentTitleMessage = defineMessage<{ page: string }>({
  id: "roles.page.documentTitle",
  defaultMessage: "{page} · Lumio",
});
const changedMessage = defineMessage<{ time: string }>({
  id: "roles.page.changed",
  defaultMessage: "Terakhir diubah {time}.",
});

type RolePageProps = { session: Session; roleId: string };

export function RolePage({ session, roleId }: RolePageProps) {
  const intl = useIntl();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const formId = useId();
  const canManage = session.permissions.includes("roles.manage");
  const lockReason = readOnlyReason(intl, session);
  // A refused save reads the session again. Asked at every render, this would
  // take the form away with everything that is changed in it.
  const [mayChange] = useState(canManage && lockReason === undefined);
  const [layer, setLayer] = useState<"copy" | "delete">();
  const query = roleQuery(queryClient, roleId);
  const role = useQuery({
    ...query,
    // A form starts from what is stored now.
    staleTime: mayChange ? 0 : 60 * 1000,
  });
  const holders = useHolders(session);
  const { titleRef, retry } = useRetry([role]);
  const save = useUpdateRole({
    mutation: {
      onSuccess: ({ result }) =>
        void queryClient.setQueryData(query.queryKey, result),
      // After a failure too: somebody else can have deleted the role.
      onSettled: () => void invalidateReads(queryClient, "/api/roles"),
    },
  });

  if (role.data === null) return <RoleNotFoundPage />;
  const { data } = role;
  const isForm = data !== undefined && mayChange && !data.isOwner;
  const title = data?.name ?? intl.formatMessage(messages.roles);
  const layerProps = {
    session,
    onClose: () => setLayer(undefined),
    returnFocusTo: titleRef,
  };
  return (
    <Page
      documentTitle={intl.formatMessage(documentTitleMessage, { page: title })}
    >
      <PendingStatus isPending={isLoading(role) || holders.isLoading} />
      <BackLink to="/roles">{intl.formatMessage(messages.roles)}</BackLink>
      <PageHeader
        ref={titleRef}
        title={title}
        subtitle={renderSubtitle()}
        actions={renderActions()}
      />
      {renderContent()}
      {data && layer === "copy" && <CreateRole {...layerProps} source={data} />}
      {data && layer === "delete" && (
        <DeleteRole
          {...layerProps}
          role={data}
          onDeleted={async () => {
            // Left with the Back button meanwhile. A late answer must not move
            // the person.
            if (!titleRef.current) return;
            await navigate({
              to: "/roles",
              replace: true,
              // Nothing that was changed here matters any more.
              ignoreBlocker: true,
            });
          }}
        />
      )}
    </Page>
  );

  function renderSubtitle() {
    if (hasFailed(role)) return undefined;
    if (!data || holders.isLoading) {
      return holders.canView && <SkeletonBar width={200} />;
    }
    const sentences = [
      describeHolders(intl, holders, data),
      isForm &&
        intl.formatMessage(changedMessage, {
          time: formatDateTime(intl, data.updatedAt, {
            timeZone: browserZone(),
          }),
        }),
    ];
    return sentences.filter(Boolean).join(" ");
  }

  function renderActions() {
    if (isForm) {
      return (
        <div className={styles.actions}>
          <Button
            variant="secondary"
            isDisabled={save.isPending}
            unavailableReason={lockReason}
            onPress={() => setLayer("delete")}
          >
            <FormattedMessage {...messages.delete} />
          </Button>
          <Button
            type="submit"
            form={formId}
            isPending={save.isPending}
            unavailableReason={lockReason}
          >
            <FormattedMessage {...messages.save} />
          </Button>
        </div>
      );
    }
    return (
      data &&
      canManage && (
        <Button
          variant="secondary"
          unavailableReason={lockReason}
          onPress={() => setLayer("copy")}
        >
          <FormattedMessage {...messages.copy} />
        </Button>
      )
    );
  }

  function renderContent() {
    if (hasFailed(role)) {
      return (
        <LoadFailedPage
          title={intl.formatMessage(messages.failed)}
          error={role.error}
          isRetrying={role.isFetching}
          onRetry={() => void retry()}
        />
      );
    }
    if (!isForm) {
      return <RoleDetails role={data} holders={holders} canCopy={canManage} />;
    }
    return (
      <RoleForm
        id={formId}
        session={session}
        role={data}
        isSaving={save.isPending}
        onSave={async (changes) =>
          (await save.mutateAsync({ roleId, data: changes })).result
        }
      />
    );
  }
}

/** For an address without a role behind it. */
export function RoleNotFoundPage() {
  const intl = useIntl();
  const title = intl.formatMessage(messages.notFoundTitle);
  return (
    <Page
      documentTitle={intl.formatMessage(documentTitleMessage, { page: title })}
    >
      <BackLink to="/roles">{intl.formatMessage(messages.roles)}</BackLink>
      <StateCard
        illustration={emptySearch}
        title={title}
        action={
          // Or the router calls the list the open page.
          <ButtonLink to="/roles" activeOptions={{ exact: true }}>
            <FormattedMessage {...messages.toList} />
          </ButtonLink>
        }
      >
        <FormattedMessage {...messages.notFoundDescription} />
      </StateCard>
    </Page>
  );
}
