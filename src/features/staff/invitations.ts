import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { readAllPages } from "../../lib/api/all-pages.ts";
import {
  getListInvitationsQueryKey,
  listInvitations,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Invitation,
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { outletScope } from "../../lib/outlets.ts";

/** Those whose link still works, at most one for a person. */
export function openInvitationsQuery(session: Session) {
  const params = { status: "pending" } as const;
  return queryOptions({
    // Not the key of a single page, which holds another answer.
    queryKey: [
      ...getListInvitationsQueryKey(params),
      "all",
      outletScope(session),
    ],
    queryFn: ({ signal }) =>
      readAllPages((page) =>
        listInvitations({ ...params, ...page }, { signal }),
      ),
    staleTime: 60_000,
  });
}

/** Puts what the API has answered into the list, before that is read again. */
export function keepInvitation(
  queryClient: QueryClient,
  session: Session,
  answer: Invitation,
): void {
  queryClient.setQueryData(
    openInvitationsQuery(session).queryKey,
    (list) =>
      list && {
        ...list,
        rows: [
          ...list.rows.filter(({ staffId }) => staffId !== answer.staffId),
          ...(answer.status === "pending" ? [answer] : []),
        ],
      },
  );
}

/** Undefined for a person without one, and while nobody can tell. */
export function invitationOf(
  { id, isActive, hasBackOfficeAccess }: Staff,
  invitations: Invitation[] | undefined,
): Invitation | undefined {
  // The list can be older than the profile. Who is deactivated has lost the
  // invitation, and who has an account has accepted it.
  if (!isActive || hasBackOfficeAccess) return undefined;
  return invitations?.find(({ staffId }) => staffId === id);
}
