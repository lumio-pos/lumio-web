import {
  createRootRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router";
import { screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { expect, test } from "vitest";
import type { ItemSalesRow } from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "../../testing/api-server.ts";
import { hold } from "../../testing/hold.ts";
import {
  bintaro,
  denpasar,
  itemSales,
  kemang,
  outlets,
  sudirman,
} from "../../testing/home.ts";
import { renderPart } from "../../testing/render-part.tsx";
import { session } from "../../testing/session.ts";
import type { HomeOutlet } from "./outlets.ts";
import { TopProductsCard } from "./top-products-card.tsx";

/** Answers with one page of the lines and keeps what each request asked. */
function answerItemSales(lines: ItemSalesRow[], total = lines.length) {
  const asked: Record<string, string>[] = [];
  apiServer.use(
    http.get("/api/reports/item-sales", ({ request }) => {
      const params = Object.fromEntries(new URL(request.url).searchParams);
      asked.push(params);
      const pageSize = Number(params.pageSize);
      const start = (Number(params.page ?? 1) - 1) * pageSize;
      return ok(lines.slice(start, start + pageSize), { total });
    }),
  );
  return asked;
}

const renderCard = (inView: HomeOutlet[] | undefined) =>
  renderPart(
    <RouterContextProvider
      router={createRouter({ routeTree: createRootRoute() })}
    >
      <TopProductsCard outlets={inView} session={session()} />
    </RouterContextProvider>,
  );

const reportLink = () =>
  screen.queryByRole("link", { name: "Lihat laporan produk" });

async function findProducts() {
  const table = await screen.findByRole("table", { name: "Terlaris hari ini" });
  await within(table).findAllByRole("rowheader");
  return within(table)
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.textContent.replaceAll("\u00a0", " "));
}

const longName = "Croissant Cokelat Almond dengan Taburan Gula Halus";

test("adds up the outlets and shows the four that sold for the most", async () => {
  const asked = answerItemSales([
    itemSales(bintaro, "Americano", 20, 360_000),
    itemSales(bintaro, "Es Kopi Susu Gula Aren", 30, 660_000),
    itemSales(bintaro, "Aqua", 90, 450_000),
    itemSales(denpasar, "Es Kopi Susu Gula Aren", 34, 748_000),
    itemSales(denpasar, longName, 19, 532_000),
    itemSales(kemang, "Nasi Goreng Kampung Telur Mata Sapi", 21, 672_000),
    itemSales(sudirman, "Americano", 18, 324_000),
  ]);
  renderCard(outlets);

  expect(await findProducts()).toEqual([
    "Es Kopi Susu Gula Aren64 terjualRp 1.408.000",
    "Americano38 terjualRp 684.000",
    "Nasi Goreng Kampung Telur Mata Sapi21 terjualRp 672.000",
    `${longName}19 terjualRp 532.000`,
  ]);
  expect(asked).toEqual([
    {
      businessDateFrom: "2026-12-20",
      businessDateTo: "2026-12-20",
      sort: "businessDate",
      page: "1",
      pageSize: "200",
    },
  ]);
});

test("reads every page before it ranks", async () => {
  const lines = [
    ...Array.from({ length: 250 }, (_, index) =>
      itemSales(bintaro, `Produk ${index}`, 1, 1_000),
    ),
    itemSales(kemang, "Produk 7", 1, 1_000),
  ];
  const asked = answerItemSales(lines);
  renderCard(outlets);

  expect((await findProducts())[0]).toBe("Produk 72 terjualRp 2.000");
  expect(asked.map(({ page }) => page)).toEqual(["1", "2"]);
});

test("counts a line once that moved to the next page during the read", async () => {
  const twice = itemSales(bintaro, "Americano", 20, 360_000);
  answerItemSales([twice, twice]);
  renderCard(outlets);

  expect(await findProducts()).toEqual(["Americano20 terjualRp 360.000"]);
});

test("asks for an outlet when there are too many lines to add up", async () => {
  const asked = answerItemSales(
    [itemSales(bintaro, "Americano", 1, 18_000)],
    1001,
  );
  renderCard(outlets);

  expect(
    await screen.findByText("Pilih satu outlet untuk melihat produk terlaris."),
  ).toBeInTheDocument();
  expect(screen.queryByText("Americano")).not.toBeInTheDocument();
  expect(asked).toHaveLength(1);
  expect(reportLink()).toBeInTheDocument();
});

test("lets the API rank the products of one outlet", async () => {
  const asked = answerItemSales(
    [itemSales(kemang, "Americano", 38, 684_000)],
    60,
  );
  renderCard([kemang]);

  expect(await findProducts()).toEqual(["Americano38 terjualRp 684.000"]);
  expect(asked).toEqual([
    {
      businessDateFrom: "2026-12-20",
      businessDateTo: "2026-12-20",
      outletId: kemang.id,
      sort: "-itemsAmount",
      pageSize: "4",
    },
  ]);
});

test("counts each outlet on its own today, and no outlet out of view", async () => {
  // The next day has started in Denpasar only.
  const ahead = { ...denpasar, today: "2026-12-21" };
  const asked = answerItemSales([
    itemSales(kemang, "Americano", 3, 54_000),
    itemSales(kemang, "Americano", 100, 1_800_000, {
      businessDate: "2026-12-21",
    }),
    itemSales(ahead, "Americano", 2, 36_000),
    itemSales(ahead, "Americano", 100, 1_800_000, {
      businessDate: "2026-12-20",
    }),
    itemSales(sudirman, "Americano", 100, 1_800_000),
  ]);
  renderCard([ahead, kemang]);

  expect(await findProducts()).toEqual(["Americano5 terjualRp 90.000"]);
  expect(asked[0]).toMatchObject({
    businessDateFrom: "2026-12-20",
    businessDateTo: "2026-12-21",
  });
});

test.each([
  { inView: [kemang], search: `?outletId=${kemang.id}&from=2026-12-20` },
  { inView: outlets, search: "?from=2026-12-20" },
])("leads to the report of the same day in $search", async (_case) => {
  answerItemSales([itemSales(kemang, "Americano", 38, 684_000)]);
  renderCard(_case.inView);
  await findProducts();

  expect(reportLink()).toHaveAttribute(
    "href",
    `/reports/items${_case.search}&to=2026-12-20`,
  );
});

test("names a product as most of it was sold, and one that has no name", async () => {
  const kopi = { itemId: "kopi" };
  answerItemSales([
    itemSales(bintaro, "Kopi lama", 1, 10_000, kopi),
    itemSales(denpasar, "Kopi baru", 5, 50_000, kopi),
    itemSales(kemang, " ", 6, 60_000, kopi),
    itemSales(kemang, "", 1, 5_000),
  ]);
  renderCard(outlets);

  expect(await findProducts()).toEqual([
    "Kopi baru12 terjualRp 120.000",
    "Produk tanpa nama1 terjualRp 5.000",
  ]);
});

test("names what was only given away", async () => {
  answerItemSales([itemSales(kemang, "Air putih", 3, 0)]);
  renderCard(outlets);

  expect(await findProducts()).toEqual(["Air putih3 terjualRp 0"]);
});

test("says that nothing was sold", async () => {
  answerItemSales([]);
  renderCard(outlets);

  expect(
    await screen.findByText("Belum ada produk terjual hari ini."),
  ).toBeInTheDocument();
  expect(screen.queryByRole("rowheader")).not.toBeInTheDocument();
  expect(reportLink()).not.toBeInTheDocument();
});

test("holds its place and asks for nothing while the outlets load", async () => {
  const asked = answerItemSales([]);
  renderCard(undefined);
  await new Promise((resolve) => setTimeout(resolve, 50));

  expect(
    screen.getByRole("region", { name: "Terlaris hari ini" }),
  ).toHaveAttribute("aria-busy", "true");
  expect(screen.getByRole("columnheader", { name: "Produk" })).toBeVisible();
  expect(asked).toEqual([]);
});

test("is busy until the answer is there", async () => {
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/reports/item-sales", async () => {
      await released;
      return ok([itemSales(kemang, "Americano", 38, 684_000)], { total: 1 });
    }),
  );
  renderCard(outlets);
  const card = screen.getByRole("region", { name: "Terlaris hari ini" });

  expect(card).toHaveAttribute("aria-busy", "true");
  expect(screen.getByRole("columnheader", { name: "Produk" })).toBeVisible();

  release();
  await findProducts();

  expect(card).toHaveAttribute("aria-busy", "false");
});

test("keeps its button while it tries again, then gives the focus to the title", async () => {
  apiServer.use(
    http.get("/api/reports/item-sales", () => fail(400, "E-100008")),
  );
  const { user } = renderCard(outlets);
  expect(
    await screen.findByRole("heading", {
      name: "Produk terlaris belum bisa dibuka",
    }),
  ).toBeInTheDocument();
  const button = screen.getByRole("button", { name: "Coba lagi" });
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/reports/item-sales", async () => {
      await released;
      return ok([itemSales(kemang, "Americano", 38, 684_000)], { total: 1 });
    }),
  );

  await user.click(button);

  expect(await screen.findByRole("img", { name: "Memuat" })).toBeVisible();
  expect(button).toHaveFocus();

  release();
  await findProducts();

  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Terlaris hari ini" }),
    ).toHaveFocus(),
  );
});

test("an older ranking goes when a later request fails, also while it tries again", async () => {
  const lines = [itemSales(kemang, "Americano", 38, 684_000)];
  answerItemSales(lines);
  const { user, queryClient } = renderCard(outlets);
  await findProducts();
  apiServer.use(
    http.get("/api/reports/item-sales", () => fail(400, "E-100008")),
  );

  await queryClient.refetchQueries();

  const button = await screen.findByRole("button", { name: "Coba lagi" });
  expect(screen.queryByText("Americano")).not.toBeInTheDocument();
  expect(reportLink()).not.toBeInTheDocument();
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/reports/item-sales", async () => {
      await released;
      return ok(lines, { total: 1 });
    }),
  );

  await user.click(button);

  expect(await screen.findByRole("img", { name: "Memuat" })).toBeVisible();
  expect(screen.queryByText("Americano")).not.toBeInTheDocument();

  release();

  expect(await findProducts()).toEqual(["Americano38 terjualRp 684.000"]);
});

test("leaves the page when the role has lost the permission", async () => {
  apiServer.use(
    http.get("/api/reports/item-sales", () => fail(403, "E-110011")),
  );
  const { container } = renderCard(outlets);

  await waitFor(() => expect(container).toBeEmptyDOMElement());
});
