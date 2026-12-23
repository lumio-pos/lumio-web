import { http } from "msw";
import type {
  Discount,
  Session,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "./api-server.ts";
import { discounts as designDiscounts } from "./discounts.ts";
import { openPage } from "./open-page.tsx";
import { staff } from "./staff.ts";

type Discounts = {
  url?: string;
  /** A test that adds one to this array also adds it to the answers. */
  discounts?: Discount[];
  user?: Partial<Session>;
  /** Whether the person works in every outlet. */
  hasAllOutlets?: boolean;
};

/** Opens the page Diskon as the design draws it, with the changes of the test. */
export function openDiscounts({
  url = "/discounts",
  discounts = designDiscounts,
  user,
  hasAllOutlets = true,
}: Discounts = {}) {
  apiServer.use(
    http.get("/api/discounts", () =>
      ok(discounts, { total: discounts.length }),
    ),
    http.get("/api/staff/:staffId", () => ok(staff({ hasAllOutlets }))),
  );
  return openPage(url, user);
}
