import { createFileRoute } from "@tanstack/react-router";
import { SignInPage } from "../features/auth/sign-in/sign-in-page.tsx";

export const Route = createFileRoute("/sign-in")({
  // Part of the first load, so that opening it needs no request. When a chunk
  // fails to load, the app reloads, which would drop what a form keeps for the
  // next sign-in after the end of a session.
  codeSplitGroupings: [],
  component: SignInPage,
});
