import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  RouterProvider,
} from "@tanstack/react-router";
import { screen, waitFor } from "@testing-library/react";
import { expect, test } from "vitest";
import { renderPart } from "../../testing/render-part.tsx";
import { BackLink } from "./back-link.tsx";

function openStock(url: string) {
  const rootRoute = createRootRoute();
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/sign-in",
        component: () => <Link to="/sign-up">Es Kopi</Link>,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/sign-up",
        component: () => (
          <BackLink to="/sign-in" search={{ outletId: "kemang" }}>
            Stok
          </BackLink>
        ),
      }),
    ]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  return { router, ...renderPart(<RouterProvider router={router} />) };
}

test("leads to the list as it was left", async () => {
  const { user, router } = openStock("/sign-in?search=kopi&page=3");
  await user.click(await screen.findByRole("link", { name: "Es Kopi" }));

  const back = await screen.findByRole("link", { name: "Stok" });
  expect(back).not.toHaveAttribute("aria-current");
  await user.click(back);

  await waitFor(() =>
    expect(router.state.location.href).toBe("/sign-in?search=kopi&page=3"),
  );
});

test("on a page that was opened by its address it takes the search of the page", async () => {
  openStock("/sign-up");

  expect(await screen.findByRole("link", { name: "Stok" })).toHaveAttribute(
    "href",
    "/sign-in?outletId=kemang",
  );
});
