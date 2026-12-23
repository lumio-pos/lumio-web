import { useQuery, useQueryClient } from "@tanstack/react-query";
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
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../lib/api/request.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import { describeHolders, useHolders } from "./holders.ts";
import { RoleDetails } from "./role-details.tsx";
import { roleQuery } from "./role-query.ts";

const messages = defineMessages({
  roles: { id: "roles.page.roles", defaultMessage: "Peran" },
  failed: {
    id: "roles.page.failed",
    defaultMessage: "Peran ini belum bisa dibuka",
  },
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

type RolePageProps = { session: Session; roleId: string };

export function RolePage({ session, roleId }: RolePageProps) {
  const intl = useIntl();
  const role = useQuery(roleQuery(useQueryClient(), roleId));
  const holders = useHolders(session);
  const { titleRef, retry } = useRetry([role]);

  // Somebody can delete the role while its page is open.
  if (role.error instanceof ApiError && role.error.hasCode("E-130003")) {
    return <RoleNotFoundPage />;
  }
  const title = role.data?.name ?? intl.formatMessage(messages.roles);
  return (
    <Page
      documentTitle={intl.formatMessage(documentTitleMessage, { page: title })}
    >
      <PendingStatus isPending={isLoading(role) || holders.isLoading} />
      <BackLink to="/roles">{intl.formatMessage(messages.roles)}</BackLink>
      <PageHeader ref={titleRef} title={title} subtitle={renderSubtitle()} />
      {hasFailed(role) ? (
        <LoadFailedPage
          title={intl.formatMessage(messages.failed)}
          error={role.error}
          isRetrying={role.isFetching}
          onRetry={() => void retry()}
        />
      ) : (
        <RoleDetails role={role.data} holders={holders} />
      )}
    </Page>
  );

  function renderSubtitle() {
    if (hasFailed(role) || !holders.canView) return undefined;
    if (!role.data || holders.isLoading) return <SkeletonBar width={200} />;
    return describeHolders(intl, holders, role.data);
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
