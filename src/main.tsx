import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "./styles/lumio-tokens.css";
import "./styles/global.css";
import { createQueryClient } from "./lib/query-client.ts";
import { Providers } from "./providers.tsx";
import { createAppRouter } from "./router.tsx";

// A deploy removes the chunks of the previous build, so a tab opened before it
// reloads to fetch the new ones. The time check stops a reload loop when a
// chunk is missing for another reason.
const lastReloadKey = "lumio:preload-reload";
window.addEventListener("vite:preloadError", () => {
  const lastReload = Number(sessionStorage.getItem(lastReloadKey));
  if (Date.now() - lastReload < 10_000) return;
  sessionStorage.setItem(lastReloadKey, String(Date.now()));
  window.location.reload();
});

const queryClient = createQueryClient();
const router = createAppRouter(queryClient);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Providers queryClient={queryClient}>
      <RouterProvider router={router} />
    </Providers>
  </StrictMode>,
);
