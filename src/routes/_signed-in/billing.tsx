import { createFileRoute } from "@tanstack/react-router";
import { BillingPage } from "../../features/billing/billing-page.tsx";

export const Route = createFileRoute("/_signed-in/billing")({
  component: BillingPage,
});
