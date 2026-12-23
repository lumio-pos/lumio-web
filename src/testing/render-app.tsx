import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { render } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { forgetCsrfToken } from "../lib/api/request.ts";
import { createQueryClient } from "../lib/query-client.ts";
import { Providers } from "../providers.tsx";
import { createAppRouter } from "../router.tsx";

/** Opens the app like a page load, so nothing in memory outlives the last one. */
export function renderApp(url: string) {
  forgetCsrfToken();
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient);
  const user = userEvent.setup();
  render(
    <Providers queryClient={queryClient}>
      <RouterProvider
        router={router}
        history={createMemoryHistory({ initialEntries: [url] })}
      />
    </Providers>,
  );
  return { user, router, queryClient };
}
