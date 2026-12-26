import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import { subscriptions } from "../../../testing/billing.ts";
import {
  answerRequests,
  openSupportAccess,
  supportAddress,
} from "../../../testing/open-support-access.ts";
import { denpasar } from "../../../testing/outlets.ts";
import { without } from "../../../testing/permissions.ts";
import {
  endedByShop,
  otherRunning,
  pastRequests,
  running,
  supportRequest,
  waiting,
} from "../../../testing/support-access.ts";

const REQUESTS = "/api/support-access-requests";
const WRITE = `${REQUESTS}/:requestId`;

const findCard = (name: string) => screen.findByRole("region", { name });
const waitingTitle = "Intan Permata dari tim Lumio minta izin";
const runningTitle = "Intan Permata sedang punya akses";
const press = (name: string) => screen.getByRole("button", { name });
const title = () =>
  screen.getByRole("heading", { level: 2, name: "Akses tim Lumio" });
const historyTable = () =>
  screen.findByRole("table", { name: "Riwayat akses" });
const rows = async () => {
  await screen.findAllByRole("rowheader");
  const [, ...bodyRows] = within(await historyTable()).getAllByRole("row");
  return bodyRows.map((row) =>
    [...row.children].map(({ textContent }) => textContent),
  );
};

test("a request says who asks, until when, why, and what an access means", async () => {
  openSupportAccess({ requests: [waiting] });

  const card = await findCard(waitingTitle);
  expect(card).toHaveTextContent(
    "Diminta hari ini, 14.40. Berlaku sampai 31 Des 2026, 14.40 kalau belum dijawab.",
  );
  expect(card).toHaveTextContent(
    "AlasanKasir A di Kemang gagal mengirim 3 penjualan",
  );
  const facts = within(card)
    .getAllByRole("term")
    .map(({ textContent }) => textContent);
  expect(facts).toEqual([
    "Bisa dilihat",
    "Tidak pernah dilihat",
    "Bisa diubah",
    "Berlaku",
  ]);
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(document.title).toBe("Akses tim Lumio · Pengaturan · Lumio");
});

test("a request of another day says its date", async () => {
  openSupportAccess({
    requests: [waiting],
    time: "2026-12-26T02:00:00.000Z",
  });

  expect(await findCard(waitingTitle)).toHaveTextContent(
    "Diminta 24 Des 2026, 14.40.",
  );
});

test("allowing makes the request a running access at once", async () => {
  const { user, asked } = openSupportAccess({ requests: [waiting] });
  await findCard(waitingTitle);
  apiServer.use(http.post(`${WRITE}/allow`, () => ok(running)));
  answerRequests([running]);

  await user.click(press("Izinkan 24 jam"));

  const card = await findCard(runningTitle);
  expect(card).toHaveTextContent("Berjalan");
  expect(card).toHaveTextContent(
    "Sisa 21 jam 14 menit, sampai 25 Des 2026, 14.56",
  );
  expect(screen.queryByRole("region", { name: waitingTitle })).toBeNull();
  expect(asked).toContain(`${REQUESTS}/${waiting.id}/allow`);
  expect(title()).toHaveFocus();
});

test("refusing moves the request to the history", async () => {
  const { user } = openSupportAccess({ requests: [waiting] });
  await findCard(waitingTitle);
  const refused = supportRequest({
    state: "refused",
    answeredAt: "2026-12-24T10:42:00.000Z",
    answeredByName: "Rina Wijaya",
  });
  apiServer.use(http.post(`${WRITE}/refuse`, () => ok(refused)));
  answerRequests([refused]);

  await user.click(press("Tolak"));

  expect(await rows()).toEqual([
    [
      "24 Des 202614.40",
      "Intan PermataTim Lumio",
      waiting.reason,
      "DitolakRina Wijaya",
      "",
    ],
  ]);
  expect(screen.queryByRole("region", { name: waitingTitle })).toBeNull();
});

test("ending an access touches no other one", async () => {
  const { user } = openSupportAccess({ requests: [running, otherRunning] });
  const card = await findCard(runningTitle);
  apiServer.use(http.post(`${WRITE}/end`, () => ok(endedByShop)));
  answerRequests([endedByShop, otherRunning]);

  await user.click(within(card).getByRole("button", { name: "Akhiri akses" }));

  expect(
    await screen.findByText("Akses tim Lumio sudah berakhir"),
  ).toBeInTheDocument();
  expect(await rows()).toHaveLength(1);
  expect(await findCard("Bagas Pratama sedang punya akses")).toBeVisible();
  expect(screen.queryByRole("region", { name: runningTitle })).toBeNull();
});

test.each([
  ["Izinkan 24 jam", "allow", "E-190002", waiting],
  ["Tolak", "refuse", "E-190002", waiting],
  ["Akhiri akses", "end", "E-190003", running],
] as const)(
  "%s on a request that is over shows what became of it",
  async (button, path, code, request) => {
    const { user } = openSupportAccess({ requests: [request] });
    await screen.findByRole("button", { name: button });
    apiServer.use(http.post(`${WRITE}/${path}`, () => fail(409, code)));
    answerRequests([pastRequests[0]]);

    await user.click(press(button));

    expect(
      await screen.findByText("Permintaan ini sudah tidak bisa dijawab"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Sudah dijawab orang lain, lewat 7 hari, atau dibatalkan Lumio.",
      ),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: button })).toBeNull(),
    );
    expect((await rows())[0][3]).toBe("Tidak dijawab");
  },
);

test("an answer that got lost shows as stored once the list says so", async () => {
  const { user } = openSupportAccess({ requests: [waiting] });
  await findCard(waitingTitle);
  apiServer.use(http.post(`${WRITE}/allow`, () => HttpResponse.error()));
  answerRequests([running]);

  await user.click(press("Izinkan 24 jam"));

  expect(await findCard(runningTitle)).toBeInTheDocument();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a second answer takes the error of the first away", async () => {
  const { user } = openSupportAccess({ requests: [waiting] });
  await findCard(waitingTitle);
  apiServer.use(
    http.post(`${WRITE}/allow`, () => fail(400, "E-100001")),
    http.post(`${WRITE}/refuse`, () => fail(403, "E-110011")),
  );
  await user.click(press("Izinkan 24 jam"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Halaman ini bermasalah",
  );

  await user.click(press("Tolak"));

  expect(await screen.findByText("Jawabanmu belum tersimpan")).toBeVisible();
  expect(screen.queryByText(/Halaman ini bermasalah/)).toBeNull();
});

test("an access that runs out becomes a row without a reload", async () => {
  openSupportAccess({
    requests: [running],
    time: "2026-12-25T07:55:59.500Z",
  });
  expect(await findCard(runningTitle)).toHaveTextContent(
    "Sisa kurang dari 1 menit, sampai 25 Des 2026, 14.56",
  );
  answerRequests([{ ...running, state: "ended", endedAt: running.expiresAt }]);

  expect((await rows())[0]).toEqual([
    "24 Des 202614.56–14.56",
    "Intan PermataTim Lumio",
    running.reason,
    "24 jam habis",
    "",
  ]);
  expect(screen.queryByRole("region", { name: runningTitle })).toBeNull();
});

test("the history says how each request came to its end", async () => {
  openSupportAccess({ requests: pastRequests });

  expect((await rows()).map(([when, who, , how]) => [when, who, how])).toEqual([
    ["24 Des 202614.40", "Intan PermataTim Lumio", "Tidak dijawab"],
    ["20 Des 202609.05–09.05", "Bagas PratamaTim Lumio", "24 jam habis"],
    ["12 Des 202616.20", "Bagas PratamaTim Lumio", "DitolakRina Wijaya"],
    ["8 Des 202613.02–13.47", "Dimas AryantoTim Lumio", "DiakhiriLumio"],
    ["2 Des 202610.15–11.40", "Intan PermataTim Lumio", "DiakhiriRina Wijaya"],
  ]);
});

test("the pages of the history have every request that is over once", async () => {
  const idOf = (index: number) =>
    `0196a3f0-7b3c-7d2e-9c1a-${String(index).padStart(12, "0")}`;
  const past = Array.from({ length: 230 }, (_, index) =>
    supportRequest({
      ...pastRequests[0],
      id: idOf(index),
      reason: `Alasan ${index}`,
    }),
  );
  // Those that wait or run stand between the others.
  const all = [waiting, ...past.slice(0, 60), running, ...past.slice(60)];
  // A new request has come in between the two parts that the page reads.
  const listed = [...all.slice(0, 200), ...all.slice(199)];
  const { user, asked, router } = openSupportAccess({ requests: listed });

  const seen: (string | null)[] = [];
  const last = 5;
  for (let page = 1; page <= last; page += 1) {
    if (page > 1) await user.click(press("Halaman berikutnya"));
    const from = (page - 1) * 50 + 1;
    await screen.findByText(
      `Menampilkan ${from}–${Math.min(page * 50, 230)} dari 230 akses`,
    );
    seen.push(...(await rows()).map((cells) => cells[2]));
  }

  expect(seen).toEqual(past.map(({ reason }) => reason));
  expect(router.state.location.search).toEqual({ page: 5 });
  expect(asked.filter((url) => url.startsWith(REQUESTS))).toEqual([
    `${REQUESTS}?page=1&pageSize=200`,
    `${REQUESTS}?page=2&pageSize=200`,
  ]);
}, 20_000);

test("a shop that was never asked reads what the page is for", async () => {
  openSupportAccess({ requests: [] });

  expect(
    await screen.findByRole("heading", { name: "Belum pernah ada permintaan" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("table")).toBeNull();
});

test.each([
  ["read-only", subscriptions.readOnly.status],
  ["suspended", subscriptions.suspended.status],
])("a %s shop can still answer and end", async (_state, subscriptionStatus) => {
  const { user } = openSupportAccess({
    requests: [waiting, otherRunning],
    subscriptionStatus,
  });
  await findCard(waitingTitle);
  for (const name of ["Izinkan 24 jam", "Tolak", "Akhiri akses"]) {
    expect(press(name)).toBeEnabled();
    expect(press(name)).not.toHaveAttribute("aria-disabled");
  }
  apiServer.use(http.post(`${WRITE}/allow`, () => ok(running)));
  answerRequests([running, otherRunning]);

  await user.click(press("Izinkan 24 jam"));

  expect(await findCard(runningTitle)).toBeInTheDocument();
});

test.each([
  [
    "lacks the permission",
    { permissions: without("support-access.manage") },
    /minta pemilik usaha mengubah peranmu/,
  ],
  [
    "works in some outlets only",
    { hasAllOutlets: false },
    /oleh orang yang mengelola semua outlet/,
  ],
])("who %s has no way in and reads why", async (_who, user, reason) => {
  const { asked, untilIdle } = openSupportAccess(user);

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Akses tim Lumio",
    }),
  ).toBeInTheDocument();
  expect(screen.getByText(reason)).toBeInTheDocument();
  await untilIdle();
  expect(asked.filter((url) => url.startsWith(REQUESTS))).toEqual([]);
});

test("who has lost an outlet since is told so on the next read", async () => {
  const { asked, comeBackAt } = openSupportAccess();
  await rows();
  const session = "/api/auth/get-session";
  apiServer.use(http.get(REQUESTS, () => fail(403, "E-180002")));

  await comeBackAt("2026-12-24T10:42:10.000Z");

  expect(
    await screen.findByRole("heading", {
      name: "Kamu tidak punya akses ke Akses tim Lumio",
    }),
  ).toBeInTheDocument();
  await waitFor(() => expect(asked).toContain(session));
});

test("a list that cannot be read offers to try again", async () => {
  const { user } = openSupportAccess();
  apiServer.use(http.get(REQUESTS, () => fail(400, "E-100001")));

  expect(
    await screen.findByRole("heading", {
      name: "Akses tim Lumio belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  answerRequests([endedByShop]);
  await user.click(press("Coba lagi"));
  expect(await rows()).toHaveLength(1);
});

test("the times are those of the outlets, with the zone when it is another", async () => {
  openSupportAccess({ requests: [endedByShop], outlets: [denpasar] });

  expect((await rows())[0][0]).toBe("24 Des 202615.56–19.02 WITA");
});

test("an address of a request that waits or is not there opens nothing", async () => {
  const { router } = openSupportAccess({
    requests: [waiting],
    url: `${supportAddress}?requestId=${waiting.id}`,
  });

  await findCard(waitingTitle);
  await waitFor(() => expect(router.state.location.search).toEqual({}));
  expect(screen.queryByRole("dialog")).toBeNull();
});
