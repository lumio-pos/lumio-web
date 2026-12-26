import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test } from "vitest";
import { hold } from "../../testing/hold.ts";
import { useLinkToken } from "./use-link-token.ts";

const token =
  "3f9a1c5e7b2d40869e1a7c3b5d8f02a46c9e1b7d3a5f80c2e4b6d9a1c3e5f708";

/** Every token the page has shown, in the order of its renders. */
let shown: string[];
beforeEach(() => {
  shown = [];
});

function LinkPage() {
  const text = useLinkToken() ?? "none";
  shown.push(text);
  return <p>token: {text}</p>;
}

function openLink(url: string) {
  const history = createMemoryHistory({ initialEntries: [url] });
  const { released: nextPage, release: finishNextPage } = hold();
  const rootRoute = createRootRoute();
  const routeTree = rootRoute.addChildren([
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/link",
      component: LinkPage,
    }),
    createRoute({
      getParentRoute: () => rootRoute,
      path: "/next",
      loader: () => nextPage,
      component: () => <p>next page</p>,
    }),
  ]);
  const router = createRouter({ routeTree, history });
  render(<RouterProvider router={router} />);
  return { history, router, finishNextPage };
}

test("reads the token of the fragment", async () => {
  openLink(`/link#token=${token}`);

  expect(await screen.findByText(`token: ${token}`)).toBeInTheDocument();
});

test.each([
  "/link",
  "/link#",
  "/link#token=",
  `/link?token=${token}`,
  `/link#${token}`,
  `/link#token=${token.slice(1)}`,
  `/link#token=${token}0`,
  `/link#token=${token.toUpperCase()}`,
  `/link#token=${token.replace("3", "g")}`,
  `/link#token=${token}%0A`,
])("finds no token in %s", async (url) => {
  openLink(url);

  expect(await screen.findByText("token: none")).toBeInTheDocument();
});

test("follows a newer link that opens in the same tab", async () => {
  const { history } = openLink(`/link#token=${token}`);
  await screen.findByText(`token: ${token}`);
  const newer = token.replaceAll("3", "4");

  history.push(`/link#token=${newer}`);

  expect(await screen.findByText(`token: ${newer}`)).toBeInTheDocument();
});

test("keeps the token until the next page is loaded", async () => {
  const { history, router, finishNextPage } = openLink(`/link#token=${token}`);
  await screen.findByText(`token: ${token}`);

  act(() => history.replace("/next"));
  await waitFor(() => expect(router.state.location.pathname).toBe("/next"));
  expect(screen.getByText(`token: ${token}`)).toBeInTheDocument();
  finishNextPage();

  expect(await screen.findByText("next page")).toBeInTheDocument();
  expect(shown).not.toContain("none");
});

test("has the token at once when the page opens from another page", async () => {
  const { history, finishNextPage } = openLink("/next");
  finishNextPage();
  await screen.findByText("next page");

  act(() => history.push(`/link#token=${token}`));

  expect(await screen.findByText(`token: ${token}`)).toBeInTheDocument();
  expect(shown).not.toContain("none");
});
