import { useRef } from "react";
import { ApiError } from "./api/request.ts";

type Query = {
  data: unknown;
  errorUpdateCount: number;
  /** The data are those of the page or the filter before. */
  isPlaceholderData?: boolean;
};

/**
 * Whether there is nothing to show after a failure. It stays true while the
 * query asks again: its status is then pending, and a card that went by it
 * would take the pressed button away.
 */
export function hasFailed({
  data,
  errorUpdateCount,
  isPlaceholderData = false,
}: Query): boolean {
  return (data === undefined || isPlaceholderData) && errorUpdateCount > 0;
}

/** Whether the first answer is still to come. */
export function isLoading({ data, errorUpdateCount }: Query): boolean {
  return data === undefined && errorUpdateCount === 0;
}

/**
 * Whether the role lacks the permission. It can lose one after the session was
 * read.
 */
export function isForbidden({ error }: { error: Error | null }): boolean {
  return error instanceof ApiError && error.hasCode("E-110011");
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
