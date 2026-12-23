import { http } from "msw";
import type {
  Session,
  Tender,
  TenderCreate,
  TenderUpdate,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "./api-server.ts";
import { openPage } from "./open-page.tsx";
import { staff } from "./staff.ts";
import { tender, tenders } from "./tenders.ts";

type PaymentsOptions = Partial<Session> & {
  rows?: Tender[];
  hasAllOutlets?: boolean;
};

/** Opens the payment methods, with an API that keeps what it is sent. */
export function openPayments({
  rows = tenders,
  hasAllOutlets = true,
  ...user
}: PaymentsOptions = {}) {
  let saved = rows;
  const created: TenderCreate[] = [];
  const updated: TenderUpdate[] = [];
  apiServer.use(
    http.get("/api/staff/:staffId", () => ok(staff({ hasAllOutlets }))),
    http.get("/api/tenders", () => ok(saved, { total: saved.length })),
    http.post<never, TenderCreate>("/api/tenders", async ({ request }) => {
      const { id, kind, name } = await request.json();
      created.push({ id, kind, name });
      const added = tender(id, { kind, name, sortOrder: saved.length });
      saved = [...saved, added];
      return ok(added);
    }),
    http.patch<{ tenderId: string }, TenderUpdate>(
      "/api/tenders/:tenderId",
      async ({ params, request }) => {
        const changes = await request.json();
        updated.push(changes);
        saved = saved.map((each) =>
          each.id === params.tenderId
            ? ({ ...each, ...changes } as Tender)
            : each,
        );
        return ok(saved.find(({ id }) => id === params.tenderId) ?? null);
      },
    ),
  );
  const page = openPage("/settings/payments", user);
  return { ...page, created, updated };
}
