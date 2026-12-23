import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "./styles/lumio-tokens.css";
import "./styles/global.css";
import { sessionQuery } from "./features/auth/session.ts";
import { ApiError } from "./lib/api/request.ts";
import { createQueryClient } from "./lib/query-client.ts";
import { reportBrowserError } from "./lib/report-browser-error.ts";
import { Providers } from "./providers.tsx";
import { createAppRouter } from "./router.tsx";

// The chunks of an older build are removed some time after a deploy, so a tab
// that stayed open longer reloads to fetch the new ones. The time check stops a
// reload loop when a chunk is missing for another reason.
const lastReloadKey = "lumio:preload-reload";
let isReloading = false;
window.addEventListener("vite:preloadError", (event) => {
  if (!navigator.onLine) {
    // A reload would swap the app for the offline page of the browser. The
    // router reloads for the message of the browser, so it gets another one.
    // Without any error it would not load the code again.
    event.payload.message = "The code of the page needs a connection";
    return;
  }
  const lastReload = Number(sessionStorage.getItem(lastReloadKey));
  if (Date.now() - lastReload < 10_000) return;
  sessionStorage.setItem(lastReloadKey, String(Date.now()));
  isReloading = true;
  window.location.reload();
});

// React hands the errors that no error page catches to the window.
window.addEventListener("error", ({ error }) => reportBrowserError(error));
window.addEventListener("unhandledrejection", ({ reason }) =>
  reportBrowserError(reason),
);

const queryClient = createQueryClient();
const router = createAppRouter(queryClient);

// Back can bring a whole page out of the memory of the browser, with the data
// of a person who has signed out since then. A page without a session stays as
// it was, with everything typed.
window.addEventListener("pageshow", ({ persisted }) => {
  if (persisted && queryClient.getQueryData(sessionQuery.queryKey)) {
    window.location.reload();
  }
});

createRoot(document.getElementById("root")!, {
  // React logs every error that an error page catches. A failed request is not
  // a bug, and its page already says what to do.
  onCaughtError: (error, { componentStack }) => {
    if (!(error instanceof ApiError)) console.error(error, componentStack);
    // The page that breaks for a missing chunk is about to come back whole.
    if (!isReloading) reportBrowserError(error);
  },
  // React puts its own error around the one that says what broke.
  onRecoverableError: (error) =>
    window.reportError(error instanceof Error ? (error.cause ?? error) : error),
}).render(
  <StrictMode>
    <Providers queryClient={queryClient}>
      <RouterProvider router={router} />
    </Providers>
  </StrictMode>,
);
