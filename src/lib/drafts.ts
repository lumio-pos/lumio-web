import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useState } from "react";
import { getGetSessionQueryKey } from "./api/generated/endpoints.ts";

type Drafts = { accountId: string; byForm: Map<string, unknown> };

// In memory only: what somebody typed must not reach the address, the history
// or web storage.
const lastDrafts = new WeakMap<QueryClient, Drafts>();

/** For the end of a session: the open form leaves its input for the next one of the account. */
export function keepDrafts(queryClient: QueryClient, accountId: string): void {
  lastDrafts.set(queryClient, { accountId, byForm: new Map() });
}

export function forgetDrafts(queryClient: QueryClient): void {
  lastDrafts.delete(queryClient);
}

/**
 * What a form held when the last session of the account ended on it. For forms
 * that take longer to fill in than a session waits. `form` also names what the
 * form is about, such as an outlet.
 */
export function useDraft<Draft>(
  accountId: string,
  form: string,
): Draft | undefined {
  const queryClient = useQueryClient();
  const [draft] = useState(() => {
    const drafts = lastDrafts.get(queryClient);
    return drafts?.accountId === accountId
      ? drafts.byForm.get(form)
      : undefined;
  });
  return draft as Draft | undefined;
}

/**
 * Leaves the draft that `useDraft` gives. A person who saves the form or leaves
 * it starts with an empty one.
 */
export function useKeepDraft(
  accountId: string,
  form: string,
  toDraft: () => unknown,
): void {
  const queryClient = useQueryClient();
  const readForm = useEffectEvent(toDraft);
  useEffect(
    () => () => {
      const drafts = lastDrafts.get(queryClient);
      if (drafts?.accountId !== accountId) return;
      const isSessionOver = !queryClient.getQueryData(getGetSessionQueryKey());
      if (isSessionOver) drafts.byForm.set(form, readForm());
      else drafts.byForm.delete(form);
    },
    [queryClient, accountId, form],
  );
}
