import { requestPasswordReset } from "../../../lib/api/generated/endpoints.ts";
import { createRequestLimit } from "../request-limit.ts";

/** Outlives the pages: the server counts on when a person leaves and comes back. */
export const linkRequests = createRequestLimit(15 * 60 * 1000, (email) =>
  requestPasswordReset({ email }),
);
