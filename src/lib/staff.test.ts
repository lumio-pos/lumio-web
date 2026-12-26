import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, ok } from "../testing/api-server.ts";
import { session } from "../testing/session.ts";
import { staff } from "../testing/staff.ts";
import { createQueryClient } from "./query-client.ts";
import { allStaffQuery } from "./staff.ts";

test("reads every profile by name, the deactivated ones too", async () => {
  const everybody = [
    staff({ id: "budi", name: "Budi Santoso", isActive: false }),
    staff({ id: "rina" }),
  ];
  const asked: string[] = [];
  apiServer.use(
    http.get("/api/staff", ({ request }) => {
      asked.push(new URL(request.url).search);
      return ok(everybody, { total: everybody.length });
    }),
  );

  expect(
    await createQueryClient().fetchQuery(allStaffQuery(session())),
  ).toEqual({ rows: everybody, isComplete: true });
  // `isActive` would leave out one of the two.
  expect(asked).toEqual(["?page=1&pageSize=200&sort=name"]);
});

test("a person who gets other outlets does not see the staff of before", () => {
  const keyFor = (...outletIds: string[]) =>
    allStaffQuery(session({ outletIds })).queryKey;

  expect(keyFor("kemang", "bintaro")).toEqual(keyFor("bintaro", "kemang"));
  expect(keyFor("kemang", "bintaro")).not.toEqual(keyFor("kemang"));
});
