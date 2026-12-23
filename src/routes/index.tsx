import { createFileRoute } from "@tanstack/react-router";
import { DocumentTitle } from "../components/document-title.tsx";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  return (
    <main>
      <DocumentTitle>Lumio</DocumentTitle>
      <h1>Lumio</h1>
    </main>
  );
}
