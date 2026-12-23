import { renderHook } from "@testing-library/react";
import { StrictMode } from "react";
import { expect, test } from "vitest";
import { createQueryClient } from "../../lib/query-client.ts";
import { Providers } from "../../providers.tsx";
import { leaveSignInNotice, useSignInNotice } from "./sign-in-notice.ts";

test("a notice stays for one visit of the sign-in page", () => {
  const queryClient = createQueryClient();
  const visit = () =>
    renderHook(useSignInNotice, {
      wrapper: ({ children }) => (
        <StrictMode>
          <Providers queryClient={queryClient}>{children}</Providers>
        </StrictMode>
      ),
    });
  leaveSignInNotice(queryClient, { kind: "account-ready" });

  const first = visit();
  first.rerender();
  expect(first.result.current).toEqual({ kind: "account-ready" });
  first.unmount();

  expect(visit().result.current).toBeUndefined();
});
