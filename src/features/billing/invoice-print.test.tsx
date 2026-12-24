import { act, screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { beforeEach, expect, test, vi } from "vitest";
import type { Invoice } from "../../lib/api/generated/model/index.valibot.ts";
import { apiServer } from "../../testing/api-server.ts";
import { invoice, openInvoice, subscriptions } from "../../testing/billing.ts";
import { hold } from "../../testing/hold.ts";
import { answerInvoices, openBilling } from "../../testing/open-billing.ts";

const paid = invoice();

/** What the browser finds each time that it is asked to print. */
const printed: { title: string; sheet: string[] }[] = [];
beforeEach(() => {
  printed.length = 0;
  // jsdom cannot print.
  vi.spyOn(window, "print").mockImplementation(() => {
    printed.push({ title: document.title, sheet: sheetTexts() });
  });
});

/** Each text of what only paper shows. */
function sheetTexts(): string[] {
  const title = screen.queryByText(/^Tagihan LUM/, { selector: "h1" });
  const sheet = title?.parentElement;
  if (!sheet) return [];
  const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
  const texts: string[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode.nodeValue!);
  // Intl puts a no-break space into an amount.
  return texts.map((text) => text.replaceAll("\u00a0", " "));
}

const addressOf = ({ id }: Invoice) => `/billing?invoiceId=${id}`;
const findDrawer = ({ number }: Invoice) =>
  screen.findByRole("dialog", { name: number });
const rowMenu = ({ number }: Invoice) =>
  screen.getByRole("button", { name: `Aksi untuk ${number}` });

test("prints the invoice that stands open, with every line and where to transfer", async () => {
  const { user } = openBilling({ url: addressOf(openInvoice) });
  const drawer = await findDrawer(openInvoice);
  expect(printed).toEqual([]);

  await user.click(within(drawer).getByRole("button", { name: "Cetak" }));

  expect(printed).toEqual([
    {
      title: "Tagihan LUM-2026-00142 · Lumio",
      sheet: [
        ...["Lumio", "Tagihan LUM-2026-00142"],
        ...["Belum dibayar", "Rp 873.032", "Bayar sebelum 31 Des 2026"],
        ...["Untuk", "Kopi Senja"],
        ...["Periode", "1–31 Jan 2027 · bulanan"],
        ...["Terbit", "17 Des 2026"],
        ...["4 outlet × Rp 199.000", "1–31 Jan 2027", "Rp 796.000"],
        ...["1 outlet, 12 hari", "Outlet baru, 20–31 Des 2026", "Rp 77.032"],
        ...["PPN", "Lumio belum memungut PPN", "Rp 0"],
        ...["Total", "Rp 873.032"],
        ...["Transfer ke", "Bank", "BCA"],
        ...["No. rekening", "0123 456 789"],
        ...["Atas nama", "PT Lumio Kasir Indonesia"],
        ...["Berita", "LUM-2026-00142"],
        ...["Jumlah", "Rp 873.032"],
      ],
    },
  ]);
});

test("prints an invoice from its row once, and shows which one it was", async () => {
  const { user, comeBackAt } = openBilling();
  await screen.findByRole("rowheader", { name: /LUM-2026-00118/ });

  await user.click(rowMenu(paid));
  await user.click(screen.getByRole("menuitem", { name: "Cetak" }));

  expect(await findDrawer(paid)).toBeInTheDocument();
  expect(printed).toHaveLength(1);
  const [{ title, sheet }] = printed;
  expect(title).toBe("Tagihan LUM-2026-00118 · Lumio");
  expect(sheet).toContain("Lunas");
  expect(sheet).toContain("BCA 2811 0442");
  expect(sheet).not.toContain("Transfer ke");

  // A new answer brings a new invoice object.
  apiServer.use(
    http.get("/api/invoices", ({ request }) =>
      answerInvoices(request, [openInvoice, { ...paid, buyerName: "Senja" }]),
    ),
  );
  await comeBackAt("2026-12-21T07:32:00.000Z");
  expect(sheetTexts()).toContain("Senja");
  expect(printed).toHaveLength(1);
});

test("prints an invoice from its row only when it stands open", async () => {
  const { user } = openBilling();
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/subscription", () => released.then(() => undefined)),
  );
  await screen.findByRole("rowheader", { name: /LUM-2026-00118/ });

  await user.click(rowMenu(paid));
  await user.click(screen.getByRole("menuitem", { name: "Cetak" }));
  await waitFor(() => expect(rowMenu(paid)).toHaveFocus());
  expect(document.title).toBe("Langganan · Lumio");
  expect(printed).toEqual([]);

  release();
  await findDrawer(paid);
  expect(printed).toHaveLength(1);
  expect(printed[0].sheet).toContain("BCA 2811 0442");
});

test("does not print later what somebody left before it had opened", async () => {
  const { user, router } = openBilling();
  const { released, release } = hold();
  apiServer.use(
    http.get("/api/subscription", () => released.then(() => undefined)),
  );
  await screen.findByRole("rowheader", { name: /LUM-2026-00118/ });
  await user.click(rowMenu(paid));
  await user.click(screen.getByRole("menuitem", { name: "Cetak" }));
  await waitFor(() =>
    expect(router.state.location.search).toEqual({ invoiceId: paid.id }),
  );
  act(() => router.history.back());
  await waitFor(() => expect(router.state.location.search).toEqual({}));
  release();
  await screen.findByRole("radiogroup");

  await user.click(rowMenu(paid));
  await user.click(screen.getByRole("menuitem", { name: "Lihat tagihan" }));

  await findDrawer(paid);
  expect(printed).toEqual([]);
});

test("keeps nothing for paper once the invoice is closed", async () => {
  const { user } = openBilling();
  await screen.findByRole("rowheader", { name: /LUM-2026-00118/ });
  await user.click(rowMenu(paid));
  await user.click(screen.getByRole("menuitem", { name: "Cetak" }));
  await findDrawer(paid);

  await user.click(screen.getByRole("button", { name: "Selesai" }));

  await waitFor(() => expect(rowMenu(paid)).toHaveFocus());
  expect(document.title).toBe("Langganan · Lumio");
  expect(sheetTexts()).toEqual([]);
});

test("paper says too that an invoice is late", async () => {
  openBilling({
    url: addressOf(openInvoice),
    subscription: subscriptions.grace,
  });
  await findDrawer(openInvoice);

  expect(sheetTexts()).toContain("Lewat jatuh tempo 31 Des 2026");
});
