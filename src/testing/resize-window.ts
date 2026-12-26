import { act } from "@testing-library/react";
import { onTestFinished } from "vitest";

/** Every test starts in a window 1024 wide, where the sidebar has its place. */
export function resizeWindow(width: number): void {
  const before = window.innerWidth;
  onTestFinished(() => void (window.innerWidth = before));
  act(() => {
    window.innerWidth = width;
    window.dispatchEvent(new Event("resize"));
  });
}
