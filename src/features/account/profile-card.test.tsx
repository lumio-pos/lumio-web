import { screen, waitFor } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import type { Outlet } from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import { openPage } from "../../testing/open-page.tsx";
import {
  bintaro,
  denpasar,
  kemang,
  outlet,
  sudirman,
} from "../../testing/outlets.ts";
import { without } from "../../testing/permissions.ts";
import { session } from "../../testing/session.ts";

const { email } = session();
const failed = "Belum bisa dimuat";

function answerOutlets(...outlets: Outlet[]) {
  apiServer.use(
    http.get("/api/outlets", () => ok(outlets, { total: outlets.length })),
  );
}

const findPage = () => screen.findByRole("heading", { name: "Akun saya" });
/** Each fact with its value. Undefined for one that still loads. */
const facts = () => {
  const values = screen.getAllByRole("definition");
  return Object.fromEntries(
    screen
      .getAllByRole("term")
      .map((term, index) => [
        term.textContent,
        values[index]?.textContent || undefined,
      ]),
  );
};

test("shows who signed in", async () => {
  const { asked, untilIdle } = openPage("/account");

  await findPage();

  await waitFor(() =>
    expect(facts()).toEqual({
      Nama: "Rina Wijaya",
      Email: email,
      Peran: "Owner",
      Outlet: "Semua outlet",
    }),
  );
  expect(
    screen.getByText("Data akun yang kamu pakai untuk masuk ke back office."),
  ).toBeVisible();
  expect(
    screen.getByText(
      "Nama, peran, outlet, dan PIN kasir diatur di halaman Staf.",
    ),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "Buka di Staf" })).toHaveAttribute(
    "href",
    `/staff?staffId=${session().staffId}`,
  );
  expect(document.title).toBe("Akun saya · Lumio");
  await untilIdle();
  expect(asked.filter((url) => url.startsWith("/api/outlets"))).toEqual([]);
});

test("shows the name as it is stored, also when it is the one of the business", async () => {
  openPage("/account", { staffName: "Kopi Senja" });

  await findPage();

  await waitFor(() => expect(facts()).toMatchObject({ Nama: "Kopi Senja" }));
});

test("the rest is there before the outlets have their names", async () => {
  const answer = hold();
  apiServer.use(
    http.get("/api/outlets", async () => {
      await answer.released;
      return ok([kemang], { total: 1 });
    }),
  );
  openPage("/account", { hasAllOutlets: false, outletIds: [kemang.id] });

  await findPage();

  expect(facts()).toEqual({
    Nama: "Rina Wijaya",
    Email: email,
    Peran: "Owner",
    Outlet: undefined,
  });
  expect(screen.getByText("Memuat")).toHaveRole("status");

  answer.release();
  await waitFor(() =>
    expect(facts()).toMatchObject({ Outlet: "Kopi Senja · Kemang" }),
  );
  expect(screen.queryByText("Memuat")).not.toBeInTheDocument();
});

test.each([
  {
    outlets: [bintaro, kemang],
    text: "Kopi Senja · Bintaro, Kopi Senja · Kemang",
  },
  {
    outlets: [{ ...bintaro, isActive: false }, kemang],
    text: "Kopi Senja · Bintaro (diarsipkan), Kopi Senja · Kemang",
  },
  {
    outlets: [
      bintaro,
      denpasar,
      kemang,
      sudirman,
      outlet("Tebet"),
      outlet("Ubud"),
      outlet("Wahid"),
    ],
    text: "Kopi Senja · Bintaro, Kopi Senja · Denpasar, Kopi Senja · Kemang, Kopi Senja · Sudirman, Kopi Senja · Tebet dan 2 lainnya",
  },
])("somebody of a few outlets reads $text", async ({ outlets, text }) => {
  const outletIds = outlets.map(({ id }) => id);
  answerOutlets(...outlets);
  openPage("/account", { hasAllOutlets: false, outletIds });

  await findPage();

  await waitFor(() => expect(facts()).toMatchObject({ Outlet: text }));
});

test.each([
  { hasAllOutlets: true, outlets: "Semua outlet" },
  {
    hasAllOutlets: false,
    outlets: "Kopi Senja · Kemang, Kopi Senja · Sudirman",
  },
])(
  "without a look at the staff the name is there, and the outlets read $outlets",
  async ({ hasAllOutlets, outlets }) => {
    answerOutlets(kemang, sudirman);
    const { asked, untilIdle } = openPage("/account", {
      permissions: ["outlets.view"],
      hasAllOutlets,
    });

    await findPage();

    await waitFor(() =>
      expect(facts()).toEqual({
        Nama: "Rina Wijaya",
        Email: email,
        Peran: "Owner",
        Outlet: outlets,
      }),
    );
    expect(
      screen.getByText("Hubungi pemilik untuk mengubahnya."),
    ).toBeVisible();
    await untilIdle();
    expect(asked.filter((url) => url.startsWith("/api/staff"))).toEqual([]);
  },
);

test.each(["staff.manage", "staff.view"] as const)(
  "without %s nothing leads to the page of the staff",
  async (missing) => {
    answerOutlets(kemang);
    openPage("/account", { permissions: without(missing) });

    await findPage();

    expect(
      screen.getByText("Hubungi pemilik untuk mengubahnya."),
    ).toBeVisible();
    expect(
      screen.queryByRole("link", { name: "Buka di Staf" }),
    ).not.toBeInTheDocument();
  },
);

test.each([
  { hasAllOutlets: true, expected: "Semua outlet" },
  { hasAllOutlets: false, expected: undefined },
])(
  "without a look at the outlets, one of all ($hasAllOutlets) reads $expected",
  async ({ hasAllOutlets, expected }) => {
    const { asked, untilIdle } = openPage("/account", {
      permissions: without("outlets.view"),
      hasAllOutlets,
    });

    await findPage();

    await waitFor(() => expect(facts()).toMatchObject({ Nama: "Rina Wijaya" }));
    expect(facts().Outlet).toBe(expected);
    await untilIdle();
    expect(asked.filter((url) => url.startsWith("/api/outlets"))).toEqual([]);
  },
);

test("a role without any permission opens the page, also in a business that may only read", async () => {
  const { asked, untilIdle } = openPage("/account", {
    permissions: [],
    role: { id: session().role.id, name: "Kasir" },
    subscriptionStatus: {
      ...session().subscriptionStatus,
      state: "read_only",
      sellingAllowed: false,
    },
  });

  await findPage();

  expect(facts()).toEqual({
    Nama: "Rina Wijaya",
    Email: email,
    Peran: "Kasir",
    Outlet: "Semua outlet",
  });
  await untilIdle();
  expect(asked.toSorted()).toEqual(["/api/auth/get-session", "/api/tenant"]);
});

test("outlets that do not load say so in their line", async () => {
  apiServer.use(http.get("/api/outlets", () => fail(403, "E-110011")));
  openPage("/account", { hasAllOutlets: false, outletIds: [kemang.id] });

  await findPage();

  await waitFor(() =>
    expect(facts()).toMatchObject({ Nama: "Rina Wijaya", Outlet: failed }),
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
