import { useMutation, useQueryClient } from "@tanstack/react-query";
import { getListSupportAccessRequestsQueryKey } from "../../../lib/api/generated/endpoints.ts";
import type {
  SupportAccessRequest,
  SupportAccessRequestBody,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../../lib/api/invalidate.ts";
import { ApiError, type ErrorCode } from "../../../lib/api/request.ts";
import { putRequest } from "./request-queries.ts";

/** The request is over, or somebody else was first. */
const tooLateCodes: ErrorCode[] = ["E-190001", "E-190002", "E-190003"];

export type WriteCallbacks = {
  /** A new try begins, so what the page said about the last one is old. */
  onStart: () => void;
  onDone: () => void;
  onTooLate: () => void;
};

type Write = (requestId: string) => Promise<SupportAccessRequestBody>;

/**
 * The writes on a request, one at a time. A repeat of any of them is harmless.
 */
export function useRequestWrite(
  { id }: SupportAccessRequest,
  { onStart, onDone, onTooLate }: WriteCallbacks,
) {
  const queryClient = useQueryClient();
  const [address] = getListSupportAccessRequestsQueryKey();
  const { mutate, isPending, variables, error } = useMutation({
    mutationFn: (write: Write) => write(id),
    onMutate: onStart,
    onSuccess: ({ result }) => {
      putRequest(queryClient, result);
      onDone();
    },
    onError: (failure) => {
      if (isTooLate(failure)) onTooLate();
    },
    // Also after a failure: the write can be stored although no answer came.
    onSettled: () => void invalidateReads(queryClient, address),
  });
  return {
    send: (write: Write) => mutate(write),
    /** The one that waits for its answer. */
    pending: isPending ? variables : undefined,
    /** Null for what the page says itself. */
    error: isTooLate(error) ? null : error,
  };
}

function isTooLate(error: Error | null): boolean {
  return (
    error instanceof ApiError &&
    tooLateCodes.some((code) => error.hasCode(code))
  );
}
