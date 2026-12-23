import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { render, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, onTestFinished, vi } from "vitest";
import { forgetCsrfToken } from "../lib/api/request.ts";
import { createQueryClient } from "../lib/query-client.ts";
import { Providers } from "../providers.tsx";
import { createAppRouter } from "../router.tsx";
import { apiServer } from "./api-server.ts";

/** Opens the app like a page load, so nothing in memory outlives the last one. */
export function renderApp(url: string) {
  forgetCsrfToken();
  /** The address of each request. */
  const asked: string[] = [];
  apiServer.events.on("request:start", ({ request }) => {
    const { pathname, search } = new URL(request.url);
    asked.push(`${pathname}${search}`);
  });
  onTestFinished(() => apiServer.events.removeAllListeners());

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

  const untilIdle = () =>
    waitFor(() => expect(queryClient.isFetching()).toBe(0));
  /**
   * The person is back in the tab, and all that the page asks for then has its
   * answer. `asked` starts anew with the return.
   */
  const comeBackAt = async (time: string) => {
    // An answer that is still to come would be as young as the return.
    await untilIdle();
    asked.length = 0;
    vi.setSystemTime(time);
    onTestFinished(() => void vi.useRealTimers());
    window.dispatchEvent(new Event("visibilitychange"));
    // The requests start a moment after the event.
    await new Promise((done) => setTimeout(done));
    await untilIdle();
  };
  return { user, router, queryClient, asked, untilIdle, comeBackAt };
}
