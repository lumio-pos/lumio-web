import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "@tanstack/react-router";
import { act, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, onTestFinished, test } from "vitest";
import { openPage } from "../testing/open-page.tsx";
import { session } from "../testing/session.ts";
import {
  endSession,
  findShell,
  signIn,
  signOut,
} from "../testing/signed-in.ts";
import { getGetSessionQueryKey } from "./api/generated/endpoints.ts";
import { useDraft, useKeepDraft } from "./drafts.ts";

const siti = session();
// Works in the same outlet, so that nothing but the account differs.
const budi = session({
  accountId: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c00",
  email: "budi@warungsiti.example",
});

type App = ReturnType<typeof openPage>;

/** Every address that has no page of its own shows a form about itself. */
function NotePage() {
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  // At the end of the session both change before the page goes.
  const [about] = useState(pathname);
  const [{ accountId }] = useState(
    () => queryClient.getQueryData(getGetSessionQueryKey()) as typeof siti,
  );
  const draft = useDraft<string>(accountId, about);
  const [note, setNote] = useState(draft ?? "");
  useKeepDraft(accountId, about, () => note);
  return (
    <input
      aria-label="Catatan"
      value={note}
      onChange={(event) => setNote(event.target.value)}
    />
  );
}

/** Opens the page and types into its form. */
async function openNote() {
  const app = openPage("/catatan", siti);
  const page = app.router.routesById["/_signed-in/$"];
  const { component } = page.options;
  onTestFinished(() => {
    page.update({ component });
  });
  page.update({ component: NotePage });
  await findShell();
  await app.user.type(await findNote(), "Susu 12.000 ml");
  return app;
}

const findNote = () => screen.findByRole("textbox", { name: "Catatan" });

const goTo = ({ router }: App, url: string) =>
  act(() => router.navigate({ href: url }));

test("the same account finds what it had typed when its session ended", async () => {
  const app = await openNote();
  await endSession();
  await signIn(app, siti);

  expect(await findNote()).toHaveValue("Susu 12.000 ml");

  // It can take more than one session.
  await app.user.type(await findNote(), ", kopi 2.000 g");
  await endSession();
  await signIn(app, siti);
  expect(await findNote()).toHaveValue("Susu 12.000 ml, kopi 2.000 g");
});

test("another account never sees it, nor does the first one after that", async () => {
  const app = await openNote();
  await endSession();
  await signIn(app, budi);
  await goTo(app, "/catatan");
  expect(await findNote()).toHaveValue("");

  await endSession();
  await signIn(app, siti);
  await goTo(app, "/catatan");
  expect(await findNote()).toHaveValue("");
});

test("each form has its own", async () => {
  const app = await openNote();
  await endSession();
  await signIn(app, siti);

  await goTo(app, "/");
  await goTo(app, "/catatan-lain");
  expect(await findNote()).toHaveValue("");
});

test("a form that the person has left starts empty, also after a sign-out", async () => {
  const app = await openNote();
  await endSession();
  await signIn(app, siti);
  await goTo(app, "/");
  await goTo(app, "/catatan");
  expect(await findNote()).toHaveValue("");

  await app.user.type(await findNote(), "Susu 12.000 ml");
  await signOut(app);
  await signIn(app, siti);
  await goTo(app, "/catatan");
  expect(await findNote()).toHaveValue("");
});
