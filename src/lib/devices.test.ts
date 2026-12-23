import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, ok } from "../testing/api-server.ts";
import { device } from "../testing/devices.ts";
import { bintaro, kemang } from "../testing/outlets.ts";
import { session } from "../testing/session.ts";
import { devicesQuery } from "./devices.ts";
import { createQueryClient } from "./query-client.ts";

test("reads every till, the revoked ones too", async () => {
  const tills = [
    device(bintaro),
    device(kemang, { name: "Kasir Lama", state: "revoked" }),
  ];
  const asked: string[] = [];
  apiServer.use(
    http.get("/api/devices", ({ request }) => {
      asked.push(new URL(request.url).search);
      return ok(tills, { total: tills.length });
    }),
  );

  expect(await createQueryClient().fetchQuery(devicesQuery(session()))).toEqual(
    { rows: tills, isComplete: true },
  );
  // `state` would leave out one of the two.
  expect(asked).toEqual(["?page=1&pageSize=200"]);
});
