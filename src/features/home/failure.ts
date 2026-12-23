import {
  type QueryKey,
  useQuery,
  type UseQueryOptions,
} from "@tanstack/react-query";
import { useRef } from "react";
import { ApiError } from "../../lib/api/request.ts";

type Query = { data: unknown; errorUpdateCount: number };

/**
 * Whether there is nothing to show after a failure. It stays true while the
 * query asks again: its status is then pending, and a card that went by it
 * would take the pressed button away.
 */
export function hasFailed({ data, errorUpdateCount }: Query): boolean {
  return data === undefined && errorUpdateCount > 0;
}

/** Whether the first answer is still to come. */
export function isLoading({ data, errorUpdateCount }: Query): boolean {
  return data === undefined && errorUpdateCount === 0;
}

type UndatedQuery<Data> = {
  /** False when the role lacks the permission, and the part is left out. */
  canView: boolean;
  /** Undefined while it loads and after it failed. */
  data: Data | undefined;
  /** By the clock of the browser. 0 before the first answer. */
  dataUpdatedAt: number;
  errorUpdateCount: number;
  isFetching: boolean;
  refetch: () => Promise<{ isSuccess: boolean }>;
};

/**
 * For an answer that has no time beside it. The cache keeps the last one after
 * a later failure and for a role that has lost the permission, and nobody could
 * tell that it is old, so it goes here. `enabled` tells whether the role has
 * the permission.
 */
export function useUndatedQuery<Answer, Data, Key extends QueryKey>(
  options: UseQueryOptions<Answer, Error, Data, Key>,
): UndatedQuery<Data> {
  const { data, dataUpdatedAt, error, errorUpdateCount, isFetching, refetch } =
    useQuery(options);
  // The role can lose the permission after the session was read.
  const isForbidden = error instanceof ApiError && error.hasCode("E-110011");
  const canView = options.enabled !== false && !isForbidden;
  return {
    canView,
    data: canView && !error ? data : undefined,
    dataUpdatedAt,
    errorUpdateCount,
    isFetching,
    refetch,
  };
}

/**
 * Asks again for what failed. After a success the button can be gone, so the
 * focus moves from it to the title that stands above.
 */
export function useRetry(
  queries: { refetch: () => Promise<{ isSuccess: boolean }> }[],
) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const retry = async () => {
    const button = document.activeElement;
    const answers = await Promise.all(queries.map(({ refetch }) => refetch()));
    // Not when the person has moved on in the meantime.
    const { activeElement } = document;
    const isStillThere =
      activeElement === button || activeElement === document.body;
    if (isStillThere && answers.some(({ isSuccess }) => isSuccess)) {
      titleRef.current?.focus({ preventScroll: true });
    }
  };
  return { titleRef, retry };
}
