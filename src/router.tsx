import type { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { PagePending } from "./components/page-pending.tsx";
import { forgetSession, sessionQuery } from "./features/auth/session.ts";
import { leaveSignInNotice } from "./features/auth/sign-in-notice.ts";
import { getDeleteSessionMutationKey } from "./lib/api/generated/endpoints.ts";
import { setSessionEndedHandler } from "./lib/api/request.ts";
import { routeTree } from "./routeTree.gen.ts";

export function createAppRouter(queryClient: QueryClient) {
  const router = createRouter({
    routeTree,
    context: { queryClient },
    // TanStack Query decides when a preloaded route fetches again.
    defaultPreloadStaleTime: 0,
    defaultPendingComponent: PagePending,
    scrollRestoration: true,
  });

  // The router has just scrolled the new page to its top. On a short screen that
  // hides a field that opened with the focus.
  router.subscribe("onRendered", () => {
    if (document.activeElement instanceof HTMLInputElement) {
      document.activeElement.scrollIntoView({ block: "nearest" });
    }
  });

  setSessionEndedHandler(() => {
    const isSigningOut =
      queryClient.isMutating({ mutationKey: getDeleteSessionMutationKey() }) >
      0;
    if (!isSigningOut) {
      leaveSignInNotice(queryClient, {
        kind: "session-ended",
        email: queryClient.getQueryData(sessionQuery.queryKey)?.email,
      });
    }
    forgetSession(queryClient);
    void router.navigate({ to: "/sign-in", replace: true });
  });

  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
