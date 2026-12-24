import {
  type QueryKey,
  useQuery,
  type UseQueryOptions,
} from "@tanstack/react-query";
import { isForbidden } from "../../lib/query-state.ts";

type UndatedQuery<Data> = {
  /** False when the role lacks the permission, and the part is left out. */
  canView: boolean;
  /** Undefined while it loads and after it failed. */
  data: Data | undefined;
  /** By the clock of the browser. 0 before the first answer. */
  dataUpdatedAt: number;
  error: Error | null;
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
  const canView = options.enabled !== false && !isForbidden({ error });
  return {
    canView,
    data: canView && !error ? data : undefined,
    dataUpdatedAt,
    error,
    errorUpdateCount,
    isFetching,
    refetch,
  };
}
