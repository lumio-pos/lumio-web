import { useQuery, useQueryClient } from "@tanstack/react-query";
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
import { formatDateTime } from "../../lib/format.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import { CreateRole } from "./create-role.tsx";
import { describeHolders, useHolders } from "./holders.ts";
import { RoleDetails } from "./role-details.tsx";
import { RoleForm } from "./role-form.tsx";
import { roleQuery } from "./role-query.ts";

const messages = defineMessages({
  roles: { id: "roles.page.roles", defaultMessage: "Peran" },
  failed: {
    id: "roles.page.failed",
    defaultMessage: "Peran ini belum bisa dibuka",
  },
  copy: { id: "roles.page.copy", defaultMessage: "Salin peran" },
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
  const queryClient = useQueryClient();
  const formId = useId();
  const canManage = session.permissions.includes("roles.manage");
  const lockReason = readOnlyReason(intl, session);
  // A refused save reads the session again. Asked at every render, this would
  // take the form away with everything that is changed in it.
  const [mayChange] = useState(canManage && lockReason === undefined);
  const [isCopying, setIsCopying] = useState(false);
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
      {data && isCopying && (
        <CreateRole
          session={session}
          source={data}
          onClose={() => setIsCopying(false)}
          returnFocusTo={titleRef}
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
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
        }),
    ];
    return sentences.filter(Boolean).join(" ");
  }

  function renderActions() {
    if (isForm) {
      return (
        <Button
          type="submit"
          form={formId}
          isPending={save.isPending}
          unavailableReason={lockReason}
        >
          <FormattedMessage {...messages.save} />
        </Button>
      );
    }
    return (
      data &&
      canManage && (
        <Button
          variant="secondary"
          unavailableReason={lockReason}
          onPress={() => setIsCopying(true)}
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
