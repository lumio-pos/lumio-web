import {
  createRootRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router";
import type { ReactNode } from "react";

const router = createRouter({ routeTree: createRootRoute() });

/** For a part whose links only need an address. None of them leads anywhere. */
export const inRouter = (part: ReactNode) => (
  <RouterContextProvider router={router}>{part}</RouterContextProvider>
);
