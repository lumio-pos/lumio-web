import {
  useIsMutating,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import {
  deleteSession,
  getDeleteSessionMutationKey,
} from "../../lib/api/generated/endpoints.ts";
import { ApiError } from "../../lib/api/request.ts";
import { forgetSession, sessionQuery } from "./session.ts";

// The session-ended handler of the router looks for this key.
const mutationKey = getDeleteSessionMutationKey();

export function useSignOut() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { mutate, error, reset } = useMutation({
    mutationKey,
    mutationFn: endSession,
    onMutate: () => queryClient.getQueryData(sessionQuery.queryKey)?.csrfToken,
    // Also runs when the person left this page before the answer. By then the
    // next person may have signed in, and that session stays.
    onSuccess: (_result, _variables, endedToken) => {
      const current = queryClient.getQueryData(sessionQuery.queryKey);
      if (current?.csrfToken !== endedToken) return;
      forgetSession(queryClient);
      const isBehindSignIn = router.state.matches.some(
        ({ routeId }) => routeId === "/_signed-in",
      );
      if (isBehindSignIn) {
        void router.navigate({
          to: "/sign-in",
          replace: true,
          // A page with unsaved input is gone already and could not ask.
          ignoreBlocker: true,
        });
      }
    },
  });
  // Not isPending of this mutation: a sign-out of an earlier visit may still run.
  const isSigningOut = useIsMutating({ mutationKey }) > 0;

  // The next page does not start with a message about something done before it.
  useEffect(() => {
    if (error) return router.subscribe("onBeforeNavigate", reset);
  }, [error, reset, router]);

  function signOut() {
    // The button is pending only after the next render, and a quick second
    // press comes before it.
    if (queryClient.isMutating({ mutationKey }) > 0) return;
    mutate();
  }

  return { signOut, isSigningOut, error };
}

async function endSession(): Promise<void> {
  try {
    await deleteSession();
  } catch (error) {
    const wasOver = error instanceof ApiError && error.hasCode("E-110006");
    if (!wasOver) throw error;
  }
}
