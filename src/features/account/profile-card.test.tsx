import { screen, waitFor } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import type {
  Outlet,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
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
import { staff } from "../../testing/staff.ts";

const { email } = session();
const failed = "Belum bisa dimuat";

function answerStaff(changes?: Partial<Staff>) {
  apiServer.use(http.get("/api/staff/:staffId", () => ok(staff(changes))));
}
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
  answerStaff();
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
  answerStaff({ name: "Kopi Senja" });
  openPage("/account");

  await findPage();

  await waitFor(() => expect(facts()).toMatchObject({ Nama: "Kopi Senja" }));
});

test("the email and the role are there before the rest", async () => {
  const answer = hold();
  apiServer.use(
    http.get("/api/staff/:staffId", async () => {
      await answer.released;
      return ok(staff({ hasAllOutlets: false, outletIds: [kemang.id] }));
    }),
  );
  answerOutlets(kemang);
  openPage("/account");

  await findPage();

  expect(facts()).toEqual({
    Nama: undefined,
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
  answerStaff({ hasAllOutlets: false, outletIds });
  answerOutlets(...outlets);
  openPage("/account", { outletIds });

  await findPage();

  await waitFor(() => expect(facts()).toMatchObject({ Outlet: text }));
});

test("without a look at the staff there is no name, and the outlets have theirs", async () => {
  answerStaff();
  answerOutlets(kemang, sudirman);
  const { asked, untilIdle } = openPage("/account", {
    permissions: ["outlets.view"],
  });

  await findPage();

  await waitFor(() =>
    expect(facts()).toEqual({
      Email: email,
      Peran: "Owner",
      Outlet: "Kopi Senja · Kemang, Kopi Senja · Sudirman",
    }),
  );
  expect(screen.getByText("Hubungi pemilik untuk mengubahnya.")).toBeVisible();
  await untilIdle();
  expect(asked.filter((url) => url.startsWith("/api/staff"))).toEqual([]);
});

test.each(["staff.manage", "staff.view"] as const)(
  "without %s nothing leads to the page of the staff",
  async (missing) => {
    answerStaff();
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

test("a role that may not see the staff any more loses the name as well", async () => {
  answerStaff();
  answerOutlets(kemang);
  openPage("/account");
  await waitFor(() => expect(facts()).toMatchObject({ Nama: "Rina Wijaya" }));

  apiServer.use(
    http.get("/api/auth/get-session", () =>
      ok(session({ permissions: without("staff.view") })),
    ),
  );
  window.dispatchEvent(new Event("visibilitychange"));

  await waitFor(() =>
    expect(facts()).toEqual({
      Email: email,
      Peran: "Owner",
      Outlet: "Kopi Senja · Kemang",
    }),
  );
});

test.each([
  { hasAllOutlets: true, expected: "Semua outlet" },
  { hasAllOutlets: false, expected: undefined },
])(
  "without a look at the outlets, one of all ($hasAllOutlets) reads $expected",
  async ({ hasAllOutlets, expected }) => {
    answerStaff({ hasAllOutlets, outletIds: hasAllOutlets ? [] : [kemang.id] });
    const { asked, untilIdle } = openPage("/account", {
      permissions: without("outlets.view"),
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

  expect(facts()).toEqual({ Email: email, Peran: "Kasir" });
  await untilIdle();
  expect(asked.toSorted()).toEqual(["/api/auth/get-session", "/api/tenant"]);
});

test("a profile that does not load leaves the rest, with the outlets by name", async () => {
  apiServer.use(http.get("/api/staff/:staffId", () => fail(403, "E-110011")));
  answerOutlets(kemang);
  openPage("/account");

  await findPage();

  await waitFor(() =>
    expect(facts()).toEqual({
      Nama: failed,
      Email: email,
      Peran: "Owner",
      Outlet: "Kopi Senja · Kemang",
    }),
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("outlets that do not load say so in their line", async () => {
  answerStaff({ hasAllOutlets: false, outletIds: [kemang.id] });
  apiServer.use(http.get("/api/outlets", () => fail(403, "E-110011")));
  openPage("/account");

  await findPage();

  await waitFor(() =>
    expect(facts()).toMatchObject({ Nama: "Rina Wijaya", Outlet: failed }),
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
