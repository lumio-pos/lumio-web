import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { renderPart } from "./render-part.tsx";

/** Renders a part that has links, alone on every address. */
export async function renderInRouter(part: ReactNode, url = "/") {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => <main id="content">{part}</main>,
      notFoundComponent: () => null,
    }),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  const { user } = renderPart(<RouterProvider router={router} />);
  await screen.findByRole("main");
  return { user, router };
}
