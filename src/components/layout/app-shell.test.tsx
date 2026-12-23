import { screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { renderPart } from "../../testing/render-part.tsx";
import { useToast } from "../ui/toast/toast.tsx";
import { AppShell } from "./app-shell.tsx";

test("a toast outlives the page that shows it", async () => {
  function FormPage() {
    const showToast = useToast();
    return (
      <button type="button" onClick={() => showToast("Produk ditambahkan")}>
        Simpan
      </button>
    );
  }
  const { user, rerender } = renderPart(
    <AppShell sidebar={null} banner={null}>
      <FormPage />
    </AppShell>,
  );

  await user.click(screen.getByRole("button", { name: "Simpan" }));
  rerender(
    <AppShell sidebar={null} banner={null}>
      Daftar produk
    </AppShell>,
  );

  expect(screen.getByRole("status")).toHaveTextContent("Produk ditambahkan");
});
