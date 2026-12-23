import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { render } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { createQueryClient } from "../lib/query-client.ts";
import { Providers } from "../providers.tsx";
import { createAppRouter } from "../router.tsx";

export function renderApp(url: string) {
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
