import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import type {
  SupportAccessEvent,
  SupportAccessRequest,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../../testing/api-server.ts";
import { hold } from "../../../testing/hold.ts";
import {
  openSupportAccess,
  supportAddress,
} from "../../../testing/open-support-access.ts";
import {
  endedByShop,
  pastRequests,
  running,
  supportEvent,
  supportEvents,
  supportNow,
} from "../../../testing/support-access.ts";

const findDrawer = () => screen.findByRole("dialog");
const addressOf = ({ id }: SupportAccessRequest) =>
  `${supportAddress}?requestId=${id}`;

/** Each line as "time text", from top to bottom. */
async function pairs(drawer: HTMLElement, list: number) {
  const lists = await within(drawer).findAllByRole("term");
  const parents = [...new Set(lists.map((term) => term.closest("dl")!))];
  const texts = (selector: string) =>
    [...(parents[list]?.querySelectorAll(selector) ?? [])].map(
      ({ textContent }) => textContent,
    );
  const values = texts("dd");
  return texts("dt").map((term, index) => `${term} ${values[index]}`);
}

test("a row opens who allowed and ended the access, and every read", async () => {
  const { user, router } = openSupportAccess();
  await user.click(await screen.findByRole("link", { name: /24 Des 2026/ }));

  const drawer = await screen.findByRole("dialog", {
    name: "Akses 24 Des 2026",
  });
  expect(drawer).toHaveTextContent("Intan Permata · 14.56–18.02");
  expect(await pairs(drawer, 0)).toEqual([
    "Alasan Kasir A di Kemang gagal mengirim 3 penjualan",
    "Diizinkan Rina Wijaya, 14.56",
    "Diakhiri Rina Wijaya, 18.02",
  ]);
  await within(drawer).findByText("Penjualan SDR-A-000418");
  expect(await pairs(drawer, 1)).toEqual([
    "17.52 Daftar penjualan Kemang, 19 Des",
    "17.48 Data gagal E-400002 dari Kasir A, Kemang",
    "17.45 Data gagal E-200003 dari Kasir A, Kemang",
    "17.44 Daftar data yang gagal terkirim, semua outlet",
    "17.42 Penjualan SDR-A-000418",
    "17.41 Daftar penjualan semua outlet, 20–24 Des",
  ]);

  await user.click(within(drawer).getByRole("button", { name: "Tutup" }));
  expect(router.state.location.search).toEqual({});
});

test("a read that the page does not know is shown as it is", async () => {
  openSupportAccess({
    url: addressOf(endedByShop),
    events: [
      supportEvent(5, "open_shift", { details: { shiftId: "1" } }),
      // Without what the text needs.
      supportEvent(4, "open_sale", { details: { saleId: "1" } }),
      supportEvent(3, "open_failed_operation", {
        details: {
          errorCode: "E-200003",
          deviceName: "Kasir A",
          outletName: null,
        },
      }),
    ],
  });

  const drawer = await findDrawer();
  await within(drawer).findByText("support_access.open_shift");
  expect(await pairs(drawer, 1)).toEqual([
    "17.41 support_access.open_shift",
    "17.41 support_access.open_sale",
    "17.41 Data gagal E-200003 dari Kasir A",
  ]);
});

test("a time on another day than the access has its date", async () => {
  openSupportAccess({
    time: "2026-12-26T02:00:00.000Z",
    requests: [
      {
        ...endedByShop,
        endedAt: "2026-12-25T02:00:00.000Z",
        endedByName: null,
      },
    ],
    url: addressOf(endedByShop),
    events: [
      supportEvent(2, "open_shift", { at: "2026-12-25T01:00:00.000Z" }),
      supportEvent(1, "open_shift"),
    ],
  });

  const drawer = await findDrawer();
  await within(drawer).findAllByText("support_access.open_shift");
  expect((await pairs(drawer, 0)).at(-1)).toBe("Diakhiri Lumio, 25 Des, 09.00");
  expect(await pairs(drawer, 1)).toEqual([
    "25 Des, 08.00 support_access.open_shift",
    "17.41 support_access.open_shift",
  ]);
});

test("more reads come on demand", async () => {
  const events = Array.from({ length: 60 }, (_, index) =>
    supportEvent(index, "open_sale", {
      details: { receiptNumber: `KMG-A-${index}` },
    }),
  );
  const { user } = openSupportAccess({ url: addressOf(endedByShop), events });
  const drawer = await findDrawer();
  await within(drawer).findByText("Penjualan KMG-A-49");
  expect(within(drawer).queryByText("Penjualan KMG-A-50")).toBeNull();

  await user.click(
    within(drawer).getByRole("button", { name: "Muat lebih banyak" }),
  );

  expect(
    await within(drawer).findByText("Penjualan KMG-A-59"),
  ).toBeInTheDocument();
  expect(await pairs(drawer, 1)).toHaveLength(60);
});

test("an access without a read says so", async () => {
  const events = supportEvents.filter(({ actorKind }) => actorKind === "shop");
  openSupportAccess({ url: addressOf(endedByShop), events });

  expect(
    await screen.findByText("Tim Lumio belum membuka apa pun."),
  ).toBeInTheDocument();
});

test.each([
  ["runs", running, "mulai 14.56", ["Diizinkan Rina Wijaya, 14.56"]],
  [
    "was not answered",
    pastRequests[0],
    "14.40",
    ["Berakhir Tidak dijawab, 16.00"],
  ],
  [
    "ran out",
    pastRequests[1],
    "09.05–09.05",
    ["Diizinkan Rina Wijaya, 09.05", "Berakhir 24 jam habis, 21 Des, 09.05"],
  ],
  ["was refused", pastRequests[2], "16.20", ["Ditolak Rina Wijaya, 16.31"]],
])("the facts of one that %s", async (_state, request, hours, facts) => {
  openSupportAccess({ requests: [request], url: addressOf(request) });

  const drawer = await findDrawer();
  expect(drawer).toHaveTextContent(`${request.staffName} · ${hours}`);
  expect((await pairs(drawer, 0)).slice(1)).toEqual(facts);
});

test("reads that cannot be loaded can be asked for again", async () => {
  const { user } = openSupportAccess();
  apiServer.use(
    http.get("/api/support-access-events", () => fail(400, "E-100001")),
  );
  await user.click(await screen.findByRole("link", { name: /24 Des 2026/ }));
  const drawer = await findDrawer();
  const retry = await within(drawer).findByRole("button", {
    name: "Coba lagi",
  });
  apiServer.use(
    http.get("/api/support-access-events", () =>
      ok(supportEvents, { hasMore: false }),
    ),
  );

  await user.click(retry);

  expect(
    await within(drawer).findByText("Penjualan SDR-A-000418"),
  ).toBeInTheDocument();
});

const allSales = {
  outletId: null,
  outletName: null,
  businessDateFrom: "2026-12-20",
  businessDateTo: "2026-12-24",
};
const allSalesText = "Daftar penjualan semua outlet, 20–24 Des";
const failedText = "Daftar data yang gagal terkirim, semua outlet";
const listSales = (
  number: number,
  minute = 41,
  details: SupportAccessEvent["details"] = allSales,
) =>
  supportEvent(number, "list_sales", {
    at: `2026-12-24T10:${minute}:00.000Z`,
    details,
  });
const listFailed = (number: number) =>
  supportEvent(number, "list_failed_operations", {
    details: { outletId: null, outletName: null },
  });
const openSale = (number: number) =>
  supportEvent(number, "open_sale", { details: { receiptNumber: "KMG-A-1" } });

test("reads of the same list in a row are one line that opens to them", async () => {
  const { user } = openSupportAccess({
    url: addressOf(endedByShop),
    events: [
      listFailed(5),
      listFailed(4),
      listSales(3, 45),
      listSales(2, 43),
      listSales(1, 41),
    ],
  });
  const drawer = await findDrawer();
  const fold = await within(drawer).findByRole("button", {
    name: `${allSalesText}, 3 kali`,
  });
  const closed = [
    `17.41 ${failedText}, 2 kali`,
    `17.45 ${allSalesText}, 3 kali`,
  ];
  expect(await pairs(drawer, 1)).toEqual(closed);
  expect(fold).toHaveAttribute("aria-expanded", "false");

  while (document.activeElement !== fold) await user.tab();
  await user.keyboard("{Enter}");
  expect(fold).toHaveAttribute("aria-expanded", "true");
  expect(await pairs(drawer, 1)).toEqual([
    ...closed,
    `17.45 ${allSalesText}`,
    `17.43 ${allSalesText}`,
    `17.41 ${allSalesText}`,
  ]);

  await user.keyboard(" ");
  expect(fold).toHaveAttribute("aria-expanded", "false");
  expect(fold).toHaveFocus();
  expect(await pairs(drawer, 1)).toEqual(closed);
});

test("only equal reads of a known list with nothing in between are one line", async () => {
  const unknown = { page: 1 };
  openSupportAccess({
    url: addressOf(endedByShop),
    events: [
      listSales(9),
      listSales(8, 41, { ...allSales, businessDateFrom: "2026-12-24" }),
      listSales(7),
      openSale(6),
      openSale(5),
      listSales(4),
      supportEvent(3, "list_shifts", { details: unknown }),
      supportEvent(2, "list_shifts", { details: unknown }),
      // Without what the text needs.
      listSales(1, 41, unknown),
      listSales(0, 41, unknown),
    ],
  });
  const drawer = await findDrawer();
  await within(drawer).findAllByText(allSalesText);

  expect(await pairs(drawer, 1)).toEqual([
    `17.41 ${allSalesText}`,
    "17.41 Daftar penjualan semua outlet, 24 Des",
    `17.41 ${allSalesText}`,
    "17.41 Penjualan KMG-A-1",
    "17.41 Penjualan KMG-A-1",
    `17.41 ${allSalesText}`,
    "17.41 support_access.list_shifts",
    "17.41 support_access.list_shifts",
    "17.41 support_access.list_sales",
    "17.41 support_access.list_sales",
  ]);
});

test("reads that load later join the open line, which keeps the focus", async () => {
  const events = [
    openSale(0),
    ...Array.from({ length: 52 }, (_, index) => listSales(index + 1)),
    openSale(53),
  ];
  const { user } = openSupportAccess({ url: addressOf(endedByShop), events });
  const drawer = await findDrawer();
  const fold = await within(drawer).findByRole("button", {
    name: `${allSalesText}, 49+ kali`,
  });
  await user.click(fold);
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/support-access-events", async () => {
      await released;
      return ok(events.slice(50), { hasMore: false });
    }),
  );

  await user.click(
    within(drawer).getByRole("button", { name: "Muat lebih banyak" }),
  );
  fold.focus();
  release();

  await waitFor(() =>
    expect(fold).toHaveAccessibleName(`${allSalesText}, 52 kali`),
  );
  expect(fold).toHaveFocus();
  expect(fold).toHaveAttribute("aria-expanded", "true");
  expect(await pairs(drawer, 1)).toHaveLength(1 + 1 + 52 + 1);
});

test("a newer read joins the open line, which keeps the focus", async () => {
  const events = [listSales(2), listSales(1)];
  const { user, comeBackAt } = openSupportAccess({
    url: addressOf(endedByShop),
    events,
  });
  const drawer = await findDrawer();
  const fold = await within(drawer).findByRole("button", {
    name: `${allSalesText}, 2 kali`,
  });
  await user.click(fold);

  events.unshift(listSales(3, 42));
  await comeBackAt(supportNow);

  await waitFor(() =>
    expect(fold).toHaveAccessibleName(`${allSalesText}, 3 kali`),
  );
  expect(fold).toHaveFocus();
  expect((await pairs(drawer, 1))[0]).toBe(`17.42 ${allSalesText}, 3 kali`);
  expect(await pairs(drawer, 1)).toHaveLength(1 + 3);
});
