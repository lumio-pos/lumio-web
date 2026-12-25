import { queryOptions, useQueries, useQuery } from "@tanstack/react-query";
import { useWorksInAllOutlets } from "../../../lib/access.ts";
import { type List, readAllPages } from "../../../lib/api/all-pages.ts";
import {
  getCategory,
  getDiscount,
  getGetCategoryQueryKey,
  getGetDiscountQueryKey,
  getGetItemQueryKey,
  getGetModifierGroupQueryKey,
  getGetRoleQueryKey,
  getItem,
  getListItemsQueryKey,
  getListAuditEventsQueryKey,
  getListLegalEntitiesQueryKey,
  getModifierGroup,
  getRole,
  listAuditEvents,
  listItems,
  listLegalEntities,
} from "../../../lib/api/generated/endpoints.ts";
import type {
  Permission,
  Session,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../../lib/api/request.ts";
import { devicesQuery } from "../../../lib/devices.ts";
import { outletsQuery } from "../../../lib/outlets.ts";
import { hasFailed } from "../../../lib/query-state.ts";
import { allStaffQuery } from "../../../lib/staff.ts";
import { inTurn } from "../in-turn.ts";
import { tendersQuery } from "../tender-queries.ts";
import type {
  KnownRecord,
  LookUp,
  NamedRecord,
  RecordKind,
} from "./entry-records.ts";

type Source = {
  permission: Permission;
  /** For the records that are looked up one by one. */
  single?: {
    keyOf: (id: string) => readonly unknown[];
    read: (
      id: string,
      options: { signal: AbortSignal },
    ) => Promise<{ result: NamedRecord }>;
  };
};

const itemSource: Source = {
  permission: "catalogue.view",
  single: { keyOf: getGetItemQueryKey, read: getItem },
};

/** Where the names are. The API has none for a printer or a sale. */
const sources: Partial<Record<RecordKind, Source>> = {
  staff: { permission: "staff.view" },
  invitee: { permission: "staff.view" },
  device: { permission: "devices.view" },
  outlet: { permission: "outlets.view" },
  legalEntity: { permission: "outlets.view" },
  tender: { permission: "selling-settings.view" },
  role: {
    permission: "roles.view",
    single: { keyOf: getGetRoleQueryKey, read: getRole },
  },
  product: itemSource,
  item: itemSource,
  category: {
    permission: "catalogue.view",
    single: { keyOf: getGetCategoryQueryKey, read: getCategory },
  },
  optionGroup: {
    permission: "catalogue.view",
    single: { keyOf: getGetModifierGroupQueryKey, read: getModifierGroup },
  },
  discount: {
    permission: "selling-settings.view",
    single: { keyOf: getGetDiscountQueryKey, read: getDiscount },
  },
};

const staleTime = 5 * 60_000;

// The keys below are not those of the plain answers, which are other ones.

function singleQuery(
  { keyOf, read }: NonNullable<Source["single"]>,
  id: string,
) {
  return queryOptions({
    queryKey: [...keyOf(id), "for its name"],
    // Here a record that is gone is an answer.
    queryFn: async ({ signal }) => {
      try {
        const { result } = await inTurn(() => read(id, { signal }));
        return result;
      } catch (error) {
        if (error instanceof ApiError && isGone(error)) return null;
        throw error;
      }
    },
    staleTime,
  });
}

/** Gives the id of the profile, which the entry of the invitation holds. */
function inviteeQuery(invitationId: string) {
  const params = {
    entityId: invitationId,
    action: "invitation.create",
    limit: 1,
  };
  return queryOptions({
    queryKey: [...getListAuditEventsQueryKey(params), "for its name"],
    queryFn: async ({ signal }) => {
      const { result } = await inTurn(() =>
        listAuditEvents(params, { signal }),
      );
      const staffId = result[0]?.after?.staffId;
      return typeof staffId === "string" ? staffId : null;
    },
    staleTime,
  });
}

/** A 404 without an error of the API comes from something in between. */
function isGone({ status, errors }: ApiError): boolean {
  return status === 404 && errors.length > 0;
}

/** From more items than these on, it takes fewer requests to read them all. */
const mostSingleItems = 10;

const allItemsQuery = queryOptions({
  queryKey: [...getListItemsQueryKey(), "for their names"],
  queryFn: ({ signal }) => readAllPages((page) => listItems(page, { signal })),
  staleTime,
});

const legalEntitiesQuery = queryOptions({
  queryKey: [...getListLegalEntitiesQueryKey(), "for their names"],
  queryFn: ({ signal }) =>
    readAllPages((page) => listLegalEntities(page, { signal })),
  staleTime,
});

/**
 * Looks up the records that `draw` asks for, as far as the role may see them,
 * and gives what it draws with them. An entry holds ids and hardly a name.
 */
export function useNames<Drawn>(
  session: Session,
  draw: (lookUp: LookUp) => Drawn,
): Drawn {
  // Drawn without a name first, which says what there is to look up.
  const wanted = new Map<string, RecordKind>();
  draw((kind, id) => {
    wanted.set(id, kind);
    return { state: "loading" };
  });
  const can = (kind: RecordKind) => {
    const permission = sources[kind]?.permission;
    return permission !== undefined && session.permissions.includes(permission);
  };
  const needs = (kind: RecordKind) =>
    can(kind) && [...wanted.values()].includes(kind);

  const worksInAllOutlets = useWorksInAllOutlets(session);
  const staff = useQuery({
    ...allStaffQuery(session),
    enabled: needs("staff") || needs("invitee"),
  });
  const devices = useQuery({
    ...devicesQuery(session),
    enabled: needs("device"),
  });
  const outlets = useQuery({
    ...outletsQuery(session),
    select: toList,
    enabled: needs("outlet"),
  });
  const tenders = useQuery({
    ...tendersQuery,
    select: toList,
    enabled: needs("tender"),
  });
  const legalEntities = useQuery({
    ...legalEntitiesQuery,
    enabled: needs("legalEntity"),
  });

  const isItem = (kind: RecordKind) => sources[kind] === itemSource;
  const hasManyItems =
    can("item") && [...wanted.values()].filter(isItem).length > mostSingleItems;
  const allItems = useQuery({ ...allItemsQuery, enabled: hasManyItems });
  // The list is cut after its first pages, and a shop can have more items.
  const isBeyondList = (id: string) =>
    allItems.data?.isComplete === false &&
    !allItems.data.rows.some((item) => item.id === id);
  const singles = [...wanted].flatMap(([id, kind]) => {
    const single = sources[kind]?.single;
    const isInList = hasManyItems && isItem(kind) && !isBeyondList(id);
    return single && can(kind) && !isInList ? { id, single } : [];
  });
  const answers = useQueries({
    queries: singles.map(({ id, single }) => singleQuery(single, id)),
  });
  const answerOf = new Map(
    singles.map(({ id }, index) => [id, answers[index]]),
  );

  const invitations = [...wanted].flatMap(([id, kind]) =>
    kind === "invitee" && can(kind) ? id : [],
  );
  const invitees = useQueries({ queries: invitations.map(inviteeQuery) });

  const unknown: KnownRecord = { state: "unknown" };
  const elsewhere: KnownRecord =
    worksInAllOutlets === false ? { state: "elsewhere" } : unknown;
  // Nobody can delete a tablet or an outlet.
  const missingPerson: KnownRecord = worksInAllOutlets
    ? { state: "deleted" }
    : elsewhere;
  return draw((kind, id) => {
    if (!can(kind)) return unknown;
    if (hasManyItems && isItem(kind) && !answerOf.has(id)) {
      return findIn(allItems, id, unknown);
    }
    switch (kind) {
      case "staff":
        return findIn(staff, id, missingPerson);
      case "invitee": {
        const answer = invitees[invitations.indexOf(id)];
        if (!answer) return unknown;
        if (answer.data) return findIn(staff, answer.data, missingPerson);
        const isOver = answer.data === null || hasFailed(answer);
        return { state: isOver ? "unknown" : "loading" };
      }
      case "device":
        return findIn(devices, id, elsewhere);
      case "outlet":
        return findIn(outlets, id, elsewhere);
      case "tender":
        return findIn(tenders, id, unknown);
      case "legalEntity":
        return findIn(legalEntities, id, unknown);
      default: {
        const answer = answerOf.get(id);
        if (!answer) return unknown;
        if (answer.data) return { ...answer.data, state: "found" };
        if (answer.data === null) return { state: "deleted" };
        return { state: hasFailed(answer) ? "unknown" : "loading" };
      }
    }
  });
}

type ListAnswer = Parameters<typeof hasFailed>[0] & {
  data: List<NamedRecord & { id: string }> | undefined;
  isFetching: boolean;
};

function findIn(
  answer: ListAnswer,
  id: string,
  missing: KnownRecord,
): KnownRecord {
  const { data, isFetching } = answer;
  const row = data?.rows.find((each) => each.id === id);
  if (row) return { ...row, state: "found" };
  if (!data) return { state: hasFailed(answer) ? "unknown" : "loading" };
  // One that is new can be in the answer that is on its way.
  return isFetching || !data.isComplete ? { state: "unknown" } : missing;
}

function toList<Row>(rows: Row[]): List<Row> {
  return { rows, isComplete: true };
}
