import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { type ReactNode, type RefObject, useRef, useState } from "react";
import { doubleClick } from "../components/ui/dialog/layer.tsx";
import { renderInRouter } from "./render-in-router.tsx";

/** What a page gives to its drawer or dialog. */
export type PageProps = {
  onClose: () => void;
  returnFocusTo: RefObject<HTMLElement | null>;
};
type RenderLayer = (page: PageProps) => ReactNode;

/** Opens a drawer or dialog from a button on a page, the way the pages do. */
export async function openLayer(renderLayer: RenderLayer) {
  const { user, router } = await renderInRouter(
    <PageWithLayer renderLayer={renderLayer} />,
  );
  const title = screen.getByRole("heading", { name: "Outlet" });
  const opener = screen.getByRole("button", { name: "Buka" });
  await user.click(opener);
  return { user, router, title, opener };
}

/** A press beside the top layer. It lands on the scrim, which covers the page. */
export async function pressOutside(user: UserEvent) {
  const scrims = document.querySelectorAll(
    "[style*='--visual-viewport-height']",
  );
  const top = scrims[scrims.length - 1];
  if (!top) throw new Error("No drawer or dialog is open.");
  // Earlier it can be the second press of a double click.
  await new Promise((done) => setTimeout(done, doubleClick));
  await user.click(top);
}

function PageWithLayer({ renderLayer }: { renderLayer: RenderLayer }) {
  const [isOpen, setIsOpen] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  return (
    <>
      <h1 ref={titleRef} tabIndex={-1}>
        Outlet
      </h1>
      <button type="button" onClick={() => setIsOpen(true)}>
        Buka
      </button>
      {isOpen &&
        renderLayer({
          onClose: () => setIsOpen(false),
          returnFocusTo: titleRef,
        })}
    </>
  );
}
