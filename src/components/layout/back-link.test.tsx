import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  RouterProvider,
  useSearch,
} from "@tanstack/react-router";
import { screen, waitFor } from "@testing-library/react";
import { expect, test } from "vitest";
import { renderPart } from "../../testing/render-part.tsx";
import { BackLink } from "./back-link.tsx";
import { LeftListsContext } from "./use-list-link.ts";

function ItemPage() {
  // As a page does that reads its address.
  useSearch({ strict: false });
  return (
    <>
      <BackLink to="/sign-up" search={{ outletId: "kemang" }}>
        Stok
      </BackLink>
      <Link to="." search={{ part: "history" } as never}>
        Riwayat
      </Link>
      <Link to="/sign-in">Resep</Link>
    </>
  );
}

/** The list is at /sign-up, and the page of an item below it. */
function openStock(url: string) {
  const rootRoute = createRootRoute();
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/sign-up",
        component: () => <Link to="/sign-up/verify">Es Kopi</Link>,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/sign-up/verify",
        component: ItemPage,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/sign-in",
        component: () => (
          <>
            <Link to="/sign-up/verify">Stok menipis</Link>
            <Link to="/sign-up/verify" search={{ outletId: "bintaro" }}>
              Stok di Bintaro
            </Link>
          </>
        ),
      }),
    ]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  return {
    router,
    // As in the shell.
    ...renderPart(
      <LeftListsContext value={new Map()}>
        <RouterProvider router={router} />
      </LeftListsContext>,
    ),
  };
}

test("leads to the list as it was left", async () => {
  const { user, router } = openStock("/sign-up?search=kopi&page=3");
  await user.click(await screen.findByRole("link", { name: "Es Kopi" }));

  const back = await screen.findByRole("link", { name: "Stok" });
  await user.click(back);

  await waitFor(() =>
    expect(router.state.location.href).toBe("/sign-up?search=kopi&page=3"),
  );
});

test("on a page that was opened by its address it takes the search of the page", async () => {
  openStock("/sign-up/verify");

  expect(await screen.findByRole("link", { name: "Stok" })).toHaveAttribute(
    "href",
    "/sign-up?outletId=kemang",
  );
});

test("keeps the filters when the page changes its own address", async () => {
  const { user, router } = openStock("/sign-up?page=3");
  await user.click(await screen.findByRole("link", { name: "Es Kopi" }));
  await user.click(await screen.findByRole("link", { name: "Riwayat" }));

  await waitFor(() =>
    expect(router.state.resolvedLocation?.searchStr).toBe("?part=history"),
  );
  expect(screen.getByRole("link", { name: "Stok" })).toHaveAttribute(
    "href",
    "/sign-up?page=3",
  );
});

test("still leads there after a page below", async () => {
  const { user } = openStock("/sign-up?page=3");
  await user.click(await screen.findByRole("link", { name: "Es Kopi" }));
  await user.click(await screen.findByRole("link", { name: "Resep" }));
  await user.click(await screen.findByRole("link", { name: "Stok menipis" }));

  expect(await screen.findByRole("link", { name: "Stok" })).toHaveAttribute(
    "href",
    "/sign-up?page=3",
  );
});

test("another address of the page has nothing to do with that list", async () => {
  const { user } = openStock("/sign-up?page=3");
  await user.click(await screen.findByRole("link", { name: "Es Kopi" }));
  await user.click(await screen.findByRole("link", { name: "Resep" }));
  await user.click(
    await screen.findByRole("link", { name: "Stok di Bintaro" }),
  );

  expect(await screen.findByRole("link", { name: "Stok" })).toHaveAttribute(
    "href",
    "/sign-up?outletId=kemang",
  );
});

test("does not take over the search of a page that is not the list", async () => {
  const { user } = openStock("/sign-in?email=rina");
  await user.click(await screen.findByRole("link", { name: "Stok menipis" }));

  expect(await screen.findByRole("link", { name: "Stok" })).toHaveAttribute(
    "href",
    "/sign-up?outletId=kemang",
  );
});

test("leads to the record above the page", async () => {
  const rootRoute = createRootRoute({
    component: () => (
      <BackLink
        // The types know only the routes of the app.
        to={"/days/$date" as "/"}
        params={{ date: "2026-12-19" }}
      >
        Sab, 19 Des 2026
      </BackLink>
    ),
  });
  const router = createRouter({ routeTree: rootRoute });
  renderPart(<RouterProvider router={router} />);

  const back = await screen.findByRole("link", { name: "Sab, 19 Des 2026" });
  expect(back).toHaveAttribute("href", "/days/2026-12-19");
});

test("is not read as the open page when the list had no filters", async () => {
  const { user } = openStock("/sign-up");
  await user.click(await screen.findByRole("link", { name: "Es Kopi" }));

  expect(await screen.findByRole("link", { name: "Stok" })).not.toHaveAttribute(
    "aria-current",
  );
});
