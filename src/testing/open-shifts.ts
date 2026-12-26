import { http } from "msw";
import type { Shift } from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, ok } from "./api-server.ts";
import { openDayClose } from "./open-day-close.ts";
import { shiftsFor } from "./shift-list.ts";

type Answers = NonNullable<Parameters<typeof openDayClose>[1]> & {
  shifts?: Shift[];
};

/** Opens the list of shifts. The API filters them as the page asks. */
export function openShifts(url: string, { shifts, ...answers }: Answers = {}) {
  apiServer.use(
    http.get("/api/shifts", ({ request }) => {
      const { result, meta } = shiftsFor(new URL(request.url), shifts);
      return ok(result, meta);
    }),
  );
  return openDayClose(url, answers);
}
