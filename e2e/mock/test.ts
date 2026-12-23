import { test as base, expect } from "@playwright/test";

export { expect };

export const test = base.extend<{ unansweredApiRequests: void }>({
  // The preview would pass the request on to an API that happens to run on this
  // machine. Routes a test adds later are asked first, so only requests
  // that no test answered arrive here.
  unansweredApiRequests: [
    async ({ context }, use) => {
      const unanswered: string[] = [];
      await context.route(
        (url) => url.pathname.startsWith("/api/"),
        async (route) => {
          const request = route.request();
          unanswered.push(
            `${request.method()} ${new URL(request.url()).pathname}`,
          );
          await route.abort();
        },
      );
      await use();
      expect(unanswered, "API requests that no test answered").toEqual([]);
    },
    { auto: true },
  ],
});
