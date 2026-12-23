import { createFileRoute } from "@tanstack/react-router";
import { requireSession } from "../features/auth/session.ts";
import { SessionCheckFailed } from "../features/auth/signed-in/session-check.tsx";

export const Route = createFileRoute("/_signed-in")({
  // Keeps the error page in the main bundle. It says that there is no
  // connection, so it cannot be loaded over one.
  codeSplitGroupings: [],
  beforeLoad: async ({ context }) => ({
    session: await requireSession(context.queryClient),
  }),
  errorComponent: SessionCheckFailed,
});
