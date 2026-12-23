import { createFileRoute } from "@tanstack/react-router";
import { LinkSentPage } from "../features/auth/password-reset/link-sent-page.tsx";

export const Route = createFileRoute("/forgot-password/sent")({
  // Part of the first load, so that opening it needs no request. When a chunk
  // fails to load, the app reloads, which would drop the address and its wait.
  codeSplitGroupings: [],
  component: LinkSentPage,
});
