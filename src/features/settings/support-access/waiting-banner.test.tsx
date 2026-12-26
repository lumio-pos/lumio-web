import { act, screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test, vi } from "vitest";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import { subscriptions } from "../../../testing/billing.ts";
import {
  answerRequests,
  openSupportAccess,
} from "../../../testing/open-support-access.ts";
import { without } from "../../../testing/permissions.ts";
import {
  otherRunning,
  running,
  supportRequest,
  waiting,
} from "../../../testing/support-access.ts";

const REQUESTS = "/api/support-access-requests";
const name = "Permintaan tim Lumio";
const findBanner = () => screen.findByRole("region", { name });
const queryBanner = () => screen.queryByRole("region", { name });
/** A page that asks for nothing itself. */
const elsewhere = { url: "/nowhere", requests: [waiting] };
const isRequest = (url: string) => url.startsWith(REQUESTS);

test("one request shows its reason and leads to the page", async () => {
  const { user, router, asked } = openSupportAccess(elsewhere);

  const banner = await findBanner();
  expect(banner).toHaveTextContent(
    "Tim Lumio minta izin melihat penjualanmu" +
      "Alasan: Kasir A di Kemang gagal mengirim 3 penjualan.",
  );
  expect(asked.filter(isRequest)).toEqual([
    `${REQUESTS}?state=waiting&pageSize=1`,
  ]);

  await user.click(
    within(banner).getByRole("link", { name: "Lihat permintaan" }),
  );
  await screen.findByRole("region", {
    name: "Intan Permata dari tim Lumio minta izin",
  });
  expect(router.state.location.pathname).toBe("/settings/support-access");
  expect(queryBanner()).toBeNull();
});

test("a reason that ends its sentence gets no second full stop", async () => {
  openSupportAccess({
    ...elsewhere,
    requests: [supportRequest({ reason: "Struk hilang?" })],
  });

  expect(await findBanner()).toHaveTextContent(/Alasan: Struk hilang\?Lihat/);
});

test("several requests show how many, without a reason", async () => {
  const other = supportRequest({ id: otherRunning.id });
  openSupportAccess({ ...elsewhere, requests: [waiting, other, running] });

  const banner = await findBanner();
  expect(banner).toHaveTextContent("2 permintaan izin dari tim Lumio");
  expect(banner).not.toHaveTextContent("Alasan");
});

test("it is gone right after the answer", async () => {
  const { user, router } = openSupportAccess(elsewhere);
  await user.click(
    within(await findBanner()).getByRole("link", { name: "Lihat permintaan" }),
  );
  const allow = await screen.findByRole("button", { name: "Izinkan 24 jam" });
  apiServer.use(http.post(`${REQUESTS}/:id/allow`, () => ok(running)));
  answerRequests([running]);
  await user.click(allow);
  await screen.findByRole("region", {
    name: "Intan Permata sedang punya akses",
  });

  await act(() => router.navigate({ to: "/account" }));

  await screen.findByRole("heading", { level: 1 });
  expect(queryBanner()).toBeNull();
});

test("the page has the request, also right after a visit without one", async () => {
  const { user, router, comeBackAt } = openSupportAccess({ requests: [] });
  await screen.findByRole("heading", { name: "Belum pernah ada permintaan" });
  await act(() => router.navigate({ href: "/nowhere" }));
  answerRequests([waiting]);
  await comeBackAt("2026-12-24T10:42:20.000Z");

  await user.click(
    within(await findBanner()).getByRole("link", { name: "Lihat permintaan" }),
  );

  expect(
    await screen.findByRole("region", {
      name: "Intan Permata dari tim Lumio minta izin",
    }),
  ).toBeInTheDocument();
});

test("it asks again when the person comes back, and on a page after a minute", async () => {
  const { router, asked, untilIdle, comeBackAt } = openSupportAccess({
    ...elsewhere,
    requests: [],
  });
  await screen.findByRole("heading", { name: "Halaman tidak ditemukan" });
  await untilIdle();
  expect(queryBanner()).toBeNull();

  answerRequests([waiting]);
  await comeBackAt("2026-12-24T10:42:10.000Z");
  expect(await findBanner()).toBeInTheDocument();
  expect(asked.filter(isRequest)).toHaveLength(1);

  asked.length = 0;
  await act(() => router.navigate({ href: "/nowhere-else" }));
  await untilIdle();
  expect(asked.filter(isRequest)).toHaveLength(0);

  vi.setSystemTime("2026-12-24T10:43:30.000Z");
  answerRequests([]);
  await act(() => router.navigate({ href: "/nowhere" }));
  await waitFor(() => expect(queryBanner()).toBeNull());
  expect(asked.filter(isRequest)).toHaveLength(1);
});

test("a failure shows nothing, also after an answer", async () => {
  const { comeBackAt } = openSupportAccess(elsewhere);
  await findBanner();
  apiServer.use(http.get(REQUESTS, () => fail(400, "E-100001")));

  await comeBackAt("2026-12-24T10:42:10.000Z");

  await waitFor(() => expect(queryBanner()).toBeNull());
  expect(screen.queryByRole("alert")).toBeNull();
});

test.each([
  ["lacks the permission", { permissions: without("support-access.manage") }],
  ["works in some outlets only", { hasAllOutlets: false }],
])("who %s is not asked", async (_who, user) => {
  const { asked, untilIdle } = openSupportAccess({ ...elsewhere, ...user });
  await screen.findByRole("heading", { name: "Halaman tidak ditemukan" });
  await untilIdle();

  expect(asked.filter(isRequest)).toEqual([]);
});

test("the banner of a suspended shop comes first", async () => {
  openSupportAccess({
    ...elsewhere,
    subscriptionStatus: subscriptions.suspended.status,
  });

  const banner = await findBanner();
  const other = await screen.findByRole("region", {
    name: "Status langganan",
  });
  expect(
    other.compareDocumentPosition(banner) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});
