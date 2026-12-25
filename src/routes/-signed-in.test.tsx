import { HouseIcon } from "@phosphor-icons/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  lazyRouteComponent,
  type RouteComponent,
  useBlocker,
} from "@tanstack/react-router";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import { expect, onTestFinished, test, vi } from "vitest";
import {
  getSession,
  revokeDevice,
  useListDevices,
} from "../lib/api/generated/endpoints.ts";
import type { Session } from "../lib/api/generated/model/index.valibot.ts";
import { ApiError, forgetCsrfToken } from "../lib/api/request.ts";
import type { createAppRouter } from "../router.tsx";
import { apiServer, fail, ok } from "../testing/api-server.ts";
import { hold } from "../testing/hold.ts";
import { openPage } from "../testing/open-page.tsx";
import { without } from "../testing/permissions.ts";
import { renderApp } from "../testing/render-app.tsx";
import { resizeWindow } from "../testing/resize-window.ts";
import { session } from "../testing/session.ts";
import { findShell } from "../testing/signed-in.ts";
import { staff } from "../testing/staff.ts";
import { tenant } from "../testing/tenant.ts";
import { navigation } from "./-navigation.ts";

const SESSION = "/api/auth/get-session";
const SIGN_OUT = "/api/auth/sign-out";
const TENANT = "/api/tenant";
const STAFF = "/api/staff/:staffId";
const REVOKE = "/api/devices/:deviceId/revoke";
const email = session().email;

async function openShell(changes?: Partial<Session>) {
  apiServer.use(http.get(SESSION, () => ok(session(changes))));
  const app = renderApp("/");
  await findShell();
  return app;
}

/** Keeps the code of the sign-in page back until the test lets it through. */
function holdSignInPage(router: ReturnType<typeof createAppRouter>) {
  const { released, release } = hold();
  const signIn = router.routesById["/sign-in"];
  const { component } = signIn.options;
  onTestFinished(() => {
    signIn.update({ component });
  });
  signIn.update({
    component: lazyRouteComponent(async () => {
      await released;
      return { default: () => <h1>Sign-in page</h1> };
    }),
  });
  return release;
}

test("shows who is signed in beside the page", async () => {
  await openShell();

  const sidebar = within(screen.getByRole("banner"));
  expect(sidebar.getByText(email)).toBeInTheDocument();
  expect(sidebar.getByText("Owner")).toBeInTheDocument();
  expect(screen.getAllByRole("main")).toHaveLength(1);
  await waitFor(() => expect(document.title).toBe("Beranda · Lumio"));
});

test("shows the names of the business and the person", async () => {
  apiServer.use(http.get(STAFF, () => ok(staff())));
  await openShell();

  const sidebar = within(screen.getByRole("banner"));
  expect(await sidebar.findByText("Rina Wijaya")).toBeInTheDocument();
  expect(sidebar.getByText("RW")).toBeInTheDocument();
  expect(sidebar.getByText("Kopi Senja")).toBeInTheDocument();
  expect(sidebar.queryByText(email)).not.toBeInTheDocument();
});

test.each([
  {
    name: "a profile named after the business",
    answer: () => ok(staff({ name: "Kopi Senja" })),
  },
  {
    name: "a profile that the person cannot see",
    answer: () => fail(404, "E-160001"),
  },
])("$name leaves the email in the sidebar", async ({ answer }) => {
  apiServer.use(http.get(STAFF, answer));
  const { queryClient } = await openShell();
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));

  const sidebar = within(screen.getByRole("banner"));
  expect(sidebar.getByText(email)).toBeInTheDocument();
  expect(sidebar.getByText("S")).toBeInTheDocument();
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
    /^Selamat \w+$/,
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("a role that may not read staff does not ask for the profile", async () => {
  const asked = vi.fn(() => ok(staff()));
  apiServer.use(http.get(STAFF, asked));
  const { queryClient } = await openShell({ permissions: ["reports.view"] });
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));

  expect(screen.getByText("Kopi Senja")).toBeInTheDocument();
  expect(screen.getByText(email)).toBeInTheDocument();
  expect(asked).not.toHaveBeenCalled();
});

test("a role that lost staff.view shows the email again", async () => {
  apiServer.use(http.get(STAFF, () => ok(staff())));
  await openShell();
  await screen.findByText("Rina Wijaya");
  apiServer.use(
    http.get(SESSION, () => ok(session({ permissions: ["reports.view"] }))),
  );

  window.dispatchEvent(new Event("visibilitychange"));

  expect(await screen.findByText(email)).toBeInTheDocument();
  expect(screen.queryByText("Rina Wijaya")).not.toBeInTheDocument();
});

test("coming back to the tab asks for the names again only after 5 minutes", async () => {
  const asked = vi.fn(() => ok(tenant()));
  apiServer.use(http.get(TENANT, asked));
  const { queryClient } = await openShell();
  await screen.findByText("Kopi Senja");
  onTestFinished(() => void vi.useRealTimers());
  const comeBackAfter = async (minutes: number) => {
    vi.useFakeTimers({
      toFake: ["Date"],
      now: Date.now() + minutes * 60_000,
    });
    window.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  };

  await comeBackAfter(4);
  expect(asked).toHaveBeenCalledOnce();
  await comeBackAfter(2);
  expect(asked).toHaveBeenCalledTimes(2);
});

test("as long as the business has no name, the person has none and nothing complains", async () => {
  const refused = vi.fn(() => fail(503, "E-100004"));
  apiServer.use(
    http.get(TENANT, refused),
    http.get(STAFF, () => ok(staff())),
  );
  const { queryClient } = await openShell();
  await waitFor(() => {
    expect(refused).toHaveBeenCalled();
    expect(
      queryClient.getQueryData([`/api/staff/${session().staffId}`]),
    ).toBeDefined();
  });

  const sidebar = within(screen.getByRole("banner"));
  expect(sidebar.getByText("Lumio")).toBeInTheDocument();
  expect(sidebar.getByText(email)).toBeInTheDocument();
  expect(screen.queryByText("Rina Wijaya")).not.toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("after a change of the account nothing of the last one shows, at any moment", async () => {
  apiServer.use(http.get(STAFF, () => ok(staff())));
  const { queryClient } = await openShell();
  await screen.findByText("Rina Wijaya");
  const lastAccount = /Kopi Senja|Rina|RW|Owner|siti@/;
  const page = () => document.documentElement.innerHTML;
  expect(page()).toMatch(lastAccount);

  const next = session({
    accountId: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c00",
    staffId: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c01",
    staffName: "Budi Santoso",
    email: "budi@warungbudi.example",
    role: { ...session().role, name: "Manager" },
  });
  // Late names cannot cover up the old ones.
  const { released, release } = hold();
  apiServer.use(
    http.get(SESSION, () => ok(next)),
    http.get(TENANT, async () => {
      await released;
      return ok(tenant({ name: "Warung Budi" }));
    }),
    http.get(STAFF, async () => {
      await released;
      return ok(staff({ name: "Budi Santoso" }));
    }),
  );
  const mixedPages: string[] = [];
  const observer = new MutationObserver(() => {
    if (page().includes(next.email) && lastAccount.test(page())) {
      mixedPages.push(page());
    }
  });
  onTestFinished(() => observer.disconnect());
  observer.observe(document, {
    attributes: true,
    characterData: true,
    childList: true,
    subtree: true,
  });

  window.dispatchEvent(new Event("visibilitychange"));

  await screen.findByText(next.email);
  expect(page()).not.toMatch(lastAccount);
  const cached = queryClient.getQueryCache().getAll();
  expect(JSON.stringify(cached.map(({ state }) => state.data))).not.toMatch(
    lastAccount,
  );
  release();
  expect(await screen.findByText("Budi Santoso")).toBeInTheDocument();
  expect(screen.getByText("Warung Budi")).toBeInTheDocument();
  expect(mixedPages).toEqual([]);
});

test("another account does not get the address of the last one", async () => {
  const { router } = openPage("/tidak-ada?search=rina");
  await findShell();
  const next = session({
    accountId: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c00",
    email: "budi@warungbudi.example",
  });
  apiServer.use(http.get(SESSION, () => ok(next)));
  const shownWith: string[] = [];
  const observer = new MutationObserver(() => {
    if (screen.queryByText(next.email)) {
      shownWith.push(router.state.location.href);
    }
  });
  onTestFinished(() => observer.disconnect());
  observer.observe(document, { childList: true, subtree: true });

  window.dispatchEvent(new Event("visibilitychange"));

  await screen.findByText(next.email);
  expect(new Set(shownWith)).toEqual(new Set(["/"]));
  expect(router.history.length).toBe(1);
});

test("another account does not see that the sign-out of the last one failed", async () => {
  const { user } = await openShell();
  apiServer.use(http.post(SIGN_OUT, () => fail(503, "E-100003")));
  await user.click(screen.getByRole("button", { name: "Keluar" }));
  await screen.findByRole("alert");
  const next = session({
    accountId: "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c00",
    email: "budi@warungbudi.example",
  });
  apiServer.use(http.get(SESSION, () => ok(next)));

  window.dispatchEvent(new Event("visibilitychange"));

  await screen.findByText(next.email);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test.each([
  { name: "both", permissions: ["reports.view", "outlets.view"], links: 1 },
  { name: "only one", permissions: ["reports.view"], links: 0 },
] as const)(
  "a role with $name of the permissions of Beranda gets $links link",
  async ({ permissions, links }) => {
    await openShell({ permissions: [...permissions] });

    expect(
      within(await findShell()).queryAllByRole("link", { name: "Beranda" }),
    ).toHaveLength(links);
  },
);

/** Puts a page in place of Beranda that asks the API for something. */
function replaceHome(
  router: ReturnType<typeof createAppRouter>,
  component: RouteComponent,
) {
  const home = router.routesById["/_signed-in/"];
  const { component: original } = home.options;
  onTestFinished(() => {
    home.update({ component: original });
  });
  home.update({ component });
}

function PageWithData({ ask }: { ask: () => string }) {
  const { data } = useQuery({ queryKey: ["reports"], queryFn: ask });
  return <h1>{data}</h1>;
}

function PageWithDevices() {
  const { error } = useListDevices();
  return error ? <button type="button">Coba lagi</button> : null;
}

test("a page that the role may not open says so and asks the API for nothing", async () => {
  apiServer.use(
    http.get(SESSION, () => ok(session({ permissions: ["reports.view"] }))),
  );
  const { user, router, queryClient } = renderApp("/tidak-ada");
  const ask = vi.fn(() => "Penjualan");
  replaceHome(router, () => <PageWithData ask={ask} />);
  await user.click(await screen.findByRole("link", { name: "Ke Beranda" }));

  expect(
    await screen.findByRole("heading", {
      level: 2,
      name: "Kamu tidak punya akses ke Beranda",
    }),
  ).toBeInTheDocument();
  const heading = screen.getByRole("heading", { level: 1 });
  expect(heading).toHaveTextContent(/^Beranda$/);
  expect(heading).toHaveFocus();
  expect(document.title).toBe("Beranda · Lumio");
  const main = within(screen.getByRole("main"));
  expect(main.queryByRole("link")).not.toBeInTheDocument();
  expect(main.queryByRole("button")).not.toBeInTheDocument();
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  expect(ask).not.toHaveBeenCalled();
});

test("a page that the role may not open leads on to the first one that it may", async () => {
  // A role without Beranda, so the way goes on to its own first page.
  addPage();
  const { user, router } = openPage("/billing", {
    permissions: ["shifts.view"],
  });
  await screen.findByRole("heading", {
    name: "Kamu tidak punya akses ke Langganan",
  });

  const main = within(screen.getByRole("main"));
  await user.click(main.getByRole("link", { name: "Ke Beranda" }));

  await waitFor(() => expect(router.state.location.pathname).toBe("/uji"));
});

test("a page that the role lost says so and does not offer to try again", async () => {
  const { user, router } = openPage("/tidak-ada");
  replaceHome(router, PageWithDevices);
  const link = await screen.findByRole("link", { name: "Ke Beranda" });
  apiServer.use(
    http.get("/api/devices", () => fail(403, "E-110011")),
    http.get(SESSION, () =>
      ok(session({ permissions: without("reports.view") })),
    ),
  );

  await user.click(link);

  expect(
    await screen.findByText("Kamu tidak punya akses ke Beranda"),
  ).toBeInTheDocument();
});

/**
 * Adds a page to the sidebar for a role with `shifts.view`. No route has its
 * address, so where it opens it says that there is no such page.
 */
function addPage() {
  navigation.push({
    position: 100,
    // The types refuse an address without a route.
    to: "/uji" as "/",
    icon: HouseIcon,
    name: { id: "test.uji", defaultMessage: "Uji" },
    permissions: ["shifts.view"],
  });
  onTestFinished(() => void navigation.pop());
}

test.each(["/uji", "/uji/", "/uji/0196a3f0", "/uji/0196a3f0/ubah?langkah=2"])(
  "%s needs the permission of its page",
  async (url) => {
    addPage();
    openPage(url, { permissions: without("shifts.view") });
    const noAccess = { name: "Kamu tidak punya akses ke Uji" };
    expect(await screen.findByRole("heading", noAccess)).toBeInTheDocument();
    const sidebar = within(await findShell());
    expect(sidebar.queryByRole("link", { name: "Uji" })).toBeNull();

    // The role gets the permission while the person looks at the page.
    apiServer.use(
      http.get(SESSION, () => ok(session({ permissions: ["shifts.view"] }))),
    );
    window.dispatchEvent(new Event("visibilitychange"));

    expect(await sidebar.findByRole("link", { name: "Uji" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.queryByRole("heading", noAccess)).not.toBeInTheDocument();
  },
);

test("an address that only begins like the one of a page does not belong to it", async () => {
  addPage();
  openPage("/ujian/1", { permissions: without("shifts.view") });

  expect(
    await screen.findByRole("heading", { name: "Halaman tidak ditemukan" }),
  ).toBeInTheDocument();
});

test("a role without Beranda starts at the first page that it may open", async () => {
  addPage();
  const { router, untilIdle } = openPage("/", { permissions: ["shifts.view"] });
  const ask = vi.fn(() => "Penjualan");
  replaceHome(router, () => <PageWithData ask={ask} />);

  const sidebar = within(await findShell());
  expect(sidebar.getByRole("link", { name: "Uji" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(router.state.location.href).toBe("/uji");
  // Back must not lead to an address that only sends on.
  expect(router.history.length).toBe(1);
  await untilIdle();
  expect(ask).not.toHaveBeenCalled();
});

test("a role that changes while its page is open closes and opens the page", async () => {
  addPage();
  await openShell();
  const comeBackWith = (changes?: Partial<Session>) => {
    apiServer.use(http.get(SESSION, () => ok(session(changes))));
    window.dispatchEvent(new Event("visibilitychange"));
  };

  // The role has another page now, and the person still learns what happened.
  comeBackWith({ permissions: ["shifts.view"] });
  expect(
    await screen.findByText("Kamu tidak punya akses ke Beranda"),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("heading", { name: /^Selamat/ }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "Beranda" }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Uji" })).toBeInTheDocument();

  comeBackWith();
  expect(
    await screen.findByRole("heading", { name: /^Selamat/ }),
  ).toBeInTheDocument();
  expect(
    screen.queryByText("Kamu tidak punya akses ke Beranda"),
  ).not.toBeInTheDocument();
});

function PageWithForm() {
  const { mutate, error, isSuccess } = useMutation({
    mutationFn: () => revokeDevice("till"),
  });
  return (
    <>
      <input aria-label="Alasan" />
      <button type="button" onClick={() => mutate()}>
        Cabut
      </button>
      {error && <p>Belum dicabut</p>}
      {isSuccess && <p>Sudah dicabut</p>}
    </>
  );
}

test("a write that the role may not do shows the rights of now and keeps what is typed", async () => {
  addPage();
  const { user, router } = openPage("/tidak-ada");
  replaceHome(router, PageWithForm);
  await user.click(await screen.findByRole("link", { name: "Ke Beranda" }));
  await user.type(await screen.findByLabelText("Alasan"), "Tablet hilang");
  expect(screen.getByRole("link", { name: "Uji" })).toBeInTheDocument();
  apiServer.use(
    http.post(REVOKE, () => fail(403, "E-110011")),
    http.get(SESSION, () =>
      ok(session({ permissions: without("shifts.view") })),
    ),
  );

  await user.click(screen.getByRole("button", { name: "Cabut" }));

  await waitFor(() =>
    expect(screen.queryByRole("link", { name: "Uji" })).not.toBeInTheDocument(),
  );
  expect(screen.getByText("Belum dicabut")).toBeInTheDocument();
  expect(screen.getByLabelText("Alasan")).toHaveValue("Tablet hilang");
});

test("a write that was refused for its token goes through at the next press", async () => {
  const { user, router, untilIdle } = openPage("/tidak-ada");
  replaceHome(router, PageWithForm);
  await user.click(await screen.findByRole("link", { name: "Ke Beranda" }));
  // Another tab has signed in again in the meantime.
  const csrfToken = "b".repeat(64);
  apiServer.use(
    http.post(REVOKE, ({ request }) =>
      request.headers.get("x-csrf-token") === csrfToken
        ? ok(null)
        : fail(403, "E-110007"),
    ),
    http.get(SESSION, () => ok(session({ csrfToken }))),
  );
  const revoke = await screen.findByRole("button", { name: "Cabut" });

  await user.click(revoke);
  expect(await screen.findByText("Belum dicabut")).toBeInTheDocument();
  await untilIdle();
  await user.click(revoke);

  expect(await screen.findByText("Sudah dicabut")).toBeInTheDocument();
});

test.each([
  { name: "an error of its own", error: new Error("broken page") },
  {
    name: "a failed request",
    error: new ApiError(503),
  },
])(
  "a page that breaks with $name keeps the shell, and the next page opens",
  async ({ error }) => {
    vi.mocked(console.error).mockImplementation(() => {});
    apiServer.use(http.get(SESSION, () => ok(session())));
    const { user, router } = renderApp("/tidak-ada");
    replaceHome(router, () => {
      throw error;
    });
    await user.click(await screen.findByRole("link", { name: "Ke Beranda" }));

    const heading = { name: "Ada yang tidak beres" };
    expect(await screen.findByRole("heading", heading)).toHaveFocus();
    expect(
      screen.getByRole("button", { name: "Muat ulang halaman" }),
    ).toBeInTheDocument();
    expect(document.title).toBe("Lumio");
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(
      within(await findShell()).getByRole("link", { name: "Beranda" }),
    ).toBeInTheDocument();

    router.history.back();
    expect(
      await screen.findByRole("heading", { name: "Halaman tidak ditemukan" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", heading)).not.toBeInTheDocument();
    expect(console.error).toHaveBeenCalled();
    vi.mocked(console.error).mockClear();
  },
);

test("a page whose code did not load opens at a second press on its link", async () => {
  vi.mocked(console.error).mockImplementation(() => {});
  apiServer.use(http.get(SESSION, () => ok(session())));
  const { user, router } = renderApp("/tidak-ada");
  const load = vi
    .fn(() => Promise.resolve({ default: () => <h1>Home page</h1> }))
    .mockRejectedValueOnce(new Error("no connection"));
  replaceHome(router, lazyRouteComponent(load));
  await user.click(await screen.findByRole("link", { name: "Ke Beranda" }));
  await screen.findByRole("heading", { name: "Ada yang tidak beres" });

  await user.click(screen.getByRole("link", { name: "Beranda" }));

  expect(
    await screen.findByRole("heading", { name: "Home page" }),
  ).toBeInTheDocument();
  expect(load).toHaveBeenCalledTimes(2);
  expect(console.error).toHaveBeenCalled();
  vi.mocked(console.error).mockClear();
});

test("after a page load the first Tab reaches the skip link, which leads to the page", async () => {
  const { user } = await openShell();

  await user.tab();
  expect(screen.getByRole("link", { name: "Langsung ke isi" })).toHaveFocus();
  await user.keyboard("{Enter}");

  expect(screen.getByRole("main")).toHaveFocus();
});

test("a page opened from another page gives its heading the focus", async () => {
  apiServer.use(http.get(SESSION, () => ok(session())));
  const { user, router } = renderApp("/tidak-ada");
  await user.click(await screen.findByRole("link", { name: "Ke Beranda" }));

  const home = await screen.findByRole("heading", { name: /^Selamat/ });
  expect(home).toHaveFocus();

  router.history.back();
  expect(
    await screen.findByRole("heading", { name: "Halaman tidak ditemukan" }),
  ).toHaveFocus();
});

test.each(["/tidak-ada", "/a/b", "/sign-up/tidak-ada"])(
  "%s is an address without a page, and the shell stays around that message",
  async (url) => {
    apiServer.use(http.get(SESSION, () => ok(session())));
    const { user, router } = renderApp(url);

    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(
      /^Halaman tidak ditemukan$/,
    );
    expect(document.title).toBe("Halaman tidak ditemukan · Lumio");
    expect(screen.getAllByRole("main")).toHaveLength(1);
    const navigation = within(await findShell());
    expect(
      navigation.getByRole("link", { name: "Beranda" }),
    ).not.toHaveAttribute("aria-current");
    // After a page load the first Tab goes to the skip link.
    expect(document.body).toHaveFocus();

    await user.click(screen.getByRole("link", { name: "Ke Beranda" }));
    await waitFor(() => expect(document.title).toBe("Beranda · Lumio"));
    expect(router.state.location.pathname).toBe("/");
  },
);

test("a signed-out person with an unknown address gets the sign-in page", async () => {
  apiServer.use(http.get(SESSION, () => fail(401, "E-110006")));
  const { router } = renderApp("/tidak-ada");

  await screen.findByRole("heading", { name: "Masuk ke Lumio" });
  expect(router.state.location.href).toBe("/sign-in");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test.each([
  { name: "a finished sign-out", answer: () => ok(null) },
  {
    name: "a session that was over already",
    answer: () => fail(401, "E-110006"),
  },
])("$name opens the sign-in page without a notice", async ({ answer }) => {
  const { router, user, queryClient } = await openShell();
  queryClient.setQueryData(["reports"], "data of the old session");
  let csrfToken: string | null = null;
  let isSessionRead = false;
  apiServer.use(
    http.post(SIGN_OUT, ({ request }) => {
      csrfToken = request.headers.get("x-csrf-token");
      return answer();
    }),
    http.get(SESSION, () => {
      isSessionRead = true;
      return fail(401, "E-110006");
    }),
  );

  await user.click(screen.getByRole("button", { name: "Keluar" }));

  await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
  expect(router.state.location.href).toBe("/sign-in");
  expect(router.history.length).toBe(1);
  expect(csrfToken).toBe(session().csrfToken);
  // Only a sign-in page without a notice reads the session.
  await waitFor(() => expect(isSessionRead).toBe(true));
  expect(queryClient.getQueryData(["reports"])).toBeUndefined();
  expect(queryClient.getQueryData([SESSION])).toBeUndefined();
});

const findUserMenu = () => screen.findByRole("button", { name: /^Akun / });
const menuItem = (name: string) => screen.getByRole("menuitem", { name });

test("the menu of the person signs out too, and says when that failed", async () => {
  const { router, user } = await openShell();
  apiServer.use(http.post(SIGN_OUT, () => fail(503, "E-100003")));
  await user.click(await findUserMenu());
  await user.click(menuItem("Keluar"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Lumio sedang ada gangguan. Coba lagi beberapa menit lagi.",
  );
  expect(router.state.location.pathname).toBe("/");

  const sent = vi.fn(() => ok(null));
  apiServer.use(
    http.post(SIGN_OUT, sent),
    http.get(SESSION, () => fail(401, "E-110006")),
  );
  await user.click(await findUserMenu());
  await user.click(menuItem("Keluar"));

  await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
  expect(sent).toHaveBeenCalledOnce();
  expect(router.state.location.href).toBe("/sign-in");
});

test("the menu of the person opens the account, and its title gets the focus", async () => {
  const { router, user } = await openShell();
  await user.click(await findUserMenu());

  await user.click(menuItem("Akun saya"));

  const title = await screen.findByRole("heading", { name: "Akun saya" });
  await waitFor(() => expect(title).toHaveFocus());
  expect(router.state.location.href).toBe("/account");
  expect(
    within(await findShell()).queryByRole("link", { current: "page" }),
  ).not.toBeInTheDocument();
});

test.each([
  { page: "Beranda", url: "/", before: "/" },
  { page: "the account", url: "/account", before: undefined },
])(
  "the menu on $page opens the change of the password above the account",
  async ({ url, before }) => {
    const { router, user } = openPage(url);
    await user.click(await findUserMenu());

    await user.click(menuItem("Ganti kata sandi"));

    await screen.findByRole("dialog", { name: "Ganti kata sandi" });
    expect(router.state.location.href).toBe("/account?dialog=change-password");
    await waitFor(() =>
      expect(screen.getByLabelText("Kata sandi saat ini")).toHaveFocus(),
    );

    await user.keyboard("{Escape}");

    await waitFor(() => expect(router.state.location.href).toBe("/account"));
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    // No entry of the dialog stays in the history.
    expect(router.history.canGoBack()).toBe(before !== undefined);
    if (before === undefined) return;
    act(() => router.history.back());
    await waitFor(() => expect(router.state.location.href).toBe(before));
  },
);

test("the menu of a narrow window closes on the page it opens, and the title has the focus", async () => {
  resizeWindow(1023);
  const { router, user } = openPage("/account");
  const menuButton = await screen.findByRole("button", { name: "Menu" });
  await user.click(menuButton);
  await user.click(screen.getByRole("link", { name: "Beranda" }));

  const home = await screen.findByRole("heading", { name: /^Selamat/ });
  await waitFor(() => expect(home).toHaveFocus());
  expect(router.state.location.href).toBe("/");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  await user.click(menuButton);
  await user.click(screen.getByRole("link", { name: "Beranda" }));

  await waitFor(() => expect(home).toHaveFocus());
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("a sign-out from the menu of a narrow window says on the page that it failed", async () => {
  resizeWindow(1023);
  apiServer.use(http.post(SIGN_OUT, () => fail(503, "E-100003")));
  const { user } = openPage("/");
  await user.click(await screen.findByRole("button", { name: "Menu" }));

  await user.click(screen.getByRole("button", { name: "Keluar" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Lumio sedang ada gangguan. Coba lagi beberapa menit lagi.",
  );
  await user.click(screen.getByRole("button", { name: "Menu" }));
  expect(screen.getByRole("button", { name: "Keluar" })).toBeEnabled();
});

test("two quick presses sign out once", async () => {
  await openShell();
  const sent = vi.fn(() => ok(null));
  apiServer.use(
    http.post(SIGN_OUT, sent),
    http.get(SESSION, () => fail(401, "E-110006")),
  );

  const signOut = screen.getByRole("button", { name: "Keluar" });
  fireEvent.click(signOut);
  fireEvent.click(signOut);

  await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
  expect(sent).toHaveBeenCalledOnce();
});

test("a sign-out goes on while the person opens another page", async () => {
  apiServer.use(http.get(SESSION, () => ok(session())));
  const { user, router } = renderApp("/tidak-ada");
  const signOut = await screen.findByRole("button", { name: "Keluar" });
  const { released, release } = hold();
  const sent = vi.fn();
  apiServer.use(
    http.post(SIGN_OUT, async () => {
      sent();
      await released;
      return ok(null);
    }),
    // The sign-in page opens although nobody can check the session now.
    http.get(SESSION, () => fail(503, "E-100003")),
  );
  await user.click(signOut);
  await user.click(screen.getByRole("link", { name: "Ke Beranda" }));
  await waitFor(() => expect(document.title).toBe("Beranda · Lumio"));

  expect(signOut).toHaveAccessibleName(/Memuat/);
  await user.click(signOut);
  release();

  await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
  expect(router.state.location.href).toBe("/sign-in");
  expect(sent).toHaveBeenCalledOnce();
});

test("a sign-out that ends on another page leaves the person there", async () => {
  apiServer.use(http.get(SESSION, () => ok(session())));
  const { user, router, queryClient } = renderApp("/reset-password");
  await screen.findByRole("heading");
  act(() => router.history.push("/"));
  const { released, release } = hold();
  apiServer.use(
    http.post(SIGN_OUT, async () => {
      await released;
      return ok(null);
    }),
  );
  await user.click(await screen.findByRole("button", { name: "Keluar" }));
  act(() => router.history.back());
  await waitFor(() =>
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument(),
  );
  release();

  await waitFor(() =>
    expect(queryClient.getQueryData([SESSION])).toBeUndefined(),
  );
  await waitFor(() => expect(router.state.status).toBe("idle"));
  expect(router.state.location.pathname).toBe("/reset-password");
});

test.each([
  {
    name: "a sign-out",
    end: () => fireEvent.click(screen.getByRole("button", { name: "Keluar" })),
  },
  {
    name: "a refusal of the API",
    end: () => void getSession().catch(() => {}),
  },
])(
  "$name takes the shell away before the sign-in page shows",
  async ({ end }) => {
    const { router, queryClient } = await openShell();
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    const release = holdSignInPage(router);
    const askedAfterEnd = vi.fn(() => fail(401, "E-110006"));
    apiServer.use(
      http.post(SIGN_OUT, async () => {
        // No real answer is there before the button shows that it waits.
        await delay(20);
        return ok(null);
      }),
      http.get(SESSION, () => fail(401, "E-110006")),
      http.get(TENANT, askedAfterEnd),
      http.get(STAFF, askedAfterEnd),
    );

    end();

    await waitFor(() =>
      expect(screen.queryByRole("navigation")).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(email)).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Memuat" })).toBeInTheDocument();
    release();
    expect(
      await screen.findByRole("heading", { name: "Sign-in page" }),
    ).toBeInTheDocument();
    expect(askedAfterEnd).not.toHaveBeenCalled();
  },
);

function PageWithUnsavedInput() {
  useBlocker({ shouldBlockFn: () => true, enableBeforeUnload: false });
  return <h1>Unsaved input</h1>;
}

test.each([
  {
    name: "a sign-out",
    end: () => fireEvent.click(screen.getByRole("button", { name: "Keluar" })),
  },
  {
    name: "a refusal of the API",
    end: () => void getSession().catch(() => {}),
  },
])("unsaved input does not hold back $name", async ({ end }) => {
  apiServer.use(http.get(SESSION, () => ok(session())));
  const { user, router } = renderApp("/tidak-ada");
  replaceHome(router, PageWithUnsavedInput);
  await user.click(await screen.findByRole("link", { name: "Ke Beranda" }));
  await screen.findByRole("heading", { name: "Unsaved input" });
  apiServer.use(
    http.post(SIGN_OUT, () => ok(null)),
    http.get(SESSION, () => fail(401, "E-110006")),
  );

  end();

  await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
  expect(router.state.location.href).toBe("/sign-in");
});

test("a refusal that the session-ended handler ignores is a sign-out too", async () => {
  const { router, user } = await openShell();
  forgetCsrfToken();
  apiServer.use(
    http.post(SIGN_OUT, () => fail(401, "E-110006")),
    http.get(SESSION, () => fail(401, "E-110006")),
  );

  await user.click(screen.getByRole("button", { name: "Keluar" }));

  await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
  expect(router.state.location.href).toBe("/sign-in");
});

test.each([
  {
    name: "an outage",
    answer: () => fail(503, "E-100003"),
    text: "Lumio sedang ada gangguan. Coba lagi beberapa menit lagi.",
  },
  {
    name: "no connection",
    answer: () => HttpResponse.error(),
    text: "Tidak bisa terhubung ke Lumio. Cek internetmu, lalu coba lagi.",
  },
])(
  "$name keeps the person signed in, and a second try works",
  async ({ answer, text }) => {
    const { router, user } = await openShell();
    apiServer.use(http.post(SIGN_OUT, answer));

    await user.click(screen.getByRole("button", { name: "Keluar" }));

    const banner = await screen.findByRole("alert");
    expect(banner).toHaveTextContent(text);
    expect(screen.getByRole("main")).not.toContainElement(banner);
    expect(router.state.location.pathname).toBe("/");
    expect(screen.getByText(email)).toBeInTheDocument();

    apiServer.use(
      http.post(SIGN_OUT, () => ok(null)),
      http.get(SESSION, () => fail(401, "E-110006")),
    );
    await user.click(screen.getByRole("button", { name: "Keluar" }));
    await waitFor(() => expect(document.title).toBe("Masuk · Lumio"));
  },
);

test("a sign-out that fails after a change of page says so on the next page", async () => {
  const { released, release } = hold();
  apiServer.use(
    http.get(SESSION, () => ok(session())),
    http.post(SIGN_OUT, async () => {
      await released;
      return fail(503, "E-100003");
    }),
  );
  const { user } = renderApp("/tidak-ada");
  await user.click(await screen.findByRole("button", { name: "Keluar" }));
  await user.click(screen.getByRole("link", { name: "Ke Beranda" }));
  await waitFor(() => expect(document.title).toBe("Beranda · Lumio"));

  release();

  expect(await screen.findByRole("alert")).toBeInTheDocument();
});

test("the message about a failed sign-out goes away with the page", async () => {
  apiServer.use(
    http.get(SESSION, () => ok(session())),
    http.post(SIGN_OUT, () => fail(503, "E-100003")),
  );
  const { user } = renderApp("/tidak-ada");
  await user.click(await screen.findByRole("button", { name: "Keluar" }));
  await screen.findByRole("alert");

  await user.click(screen.getByRole("link", { name: "Ke Beranda" }));

  await waitFor(() => expect(document.title).toBe("Beranda · Lumio"));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
