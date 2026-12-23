import { render } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { ReactNode } from "react";
import { createQueryClient } from "../lib/query-client.ts";
import { Providers } from "../providers.tsx";

/** Renders a part of a page inside the providers of the app. */
export function renderPart(part: ReactNode) {
  const user = userEvent.setup();
  const queryClient = createQueryClient();
  const { container, rerender } = render(part, {
    wrapper: ({ children }) => (
      <Providers queryClient={queryClient}>{children}</Providers>
    ),
  });
  return { user, queryClient, container, rerender };
}
