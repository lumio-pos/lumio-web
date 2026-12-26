import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

export type SignInNotice = {
  kind:
    | "session-ended"
    | "account-ready"
    | "password-changed"
    | "account-may-exist";
  email?: string;
};

// In memory only: the email must not reach the URL, the history or web storage.
const notices = new WeakMap<QueryClient, SignInNotice>();

/** Leaves a notice for the next visit of the sign-in page. */
export function leaveSignInNotice(
  queryClient: QueryClient,
  notice: SignInNotice,
): void {
  notices.set(queryClient, notice);
}

/** The notice of this visit. The next visit starts without it. */
export function useSignInNotice(): SignInNotice | undefined {
  const queryClient = useQueryClient();
  const [notice] = useState(() => notices.get(queryClient));

  // Not while rendering, because React may render a page twice before it shows.
  useEffect(() => {
    notices.delete(queryClient);
  }, [queryClient]);

  return notice;
}
