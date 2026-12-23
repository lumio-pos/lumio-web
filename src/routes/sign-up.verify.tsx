import { createFileRoute } from "@tanstack/react-router";
import { VerifyPage } from "../features/auth/sign-up/verify-page.tsx";

export const Route = createFileRoute("/sign-up/verify")({
  // Part of the first load, so that opening it needs no request. When a chunk
  // fails to load, the app reloads, which would drop everything typed.
  codeSplitGroupings: [],
  component: VerifyPage,
});
