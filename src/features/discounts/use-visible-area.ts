import { useEffect, useState } from "react";

type Area = { top: number; height: number; isZoomed: boolean };

/** React Aria can count a press for 80 ms after the finger has left. */
const pressEnds = 100;

/**
 * What a keyboard on the screen leaves free of the window. The page itself keeps
 * its height, and the browser can move the free part down over it. During a
 * press the height stays, so that nothing moves away under the finger. The top
 * goes along at once, because the finger moves over the page with it.
 */
export function useVisibleArea(): Area {
  const [area, setArea] = useState(readArea);
  useEffect(() => {
    const viewport = window.visualViewport ?? window;
    let isPressed = false;
    let timer: number | undefined;
    const update = () => {
      const now = readArea();
      setArea((area) => {
        const height = isPressed ? area.height : now.height;
        return area.top === now.top &&
          area.height === height &&
          area.isZoomed === now.isZoomed
          ? area
          : { ...now, height };
      });
    };
    const press = () => {
      window.clearTimeout(timer);
      isPressed = true;
    };
    const release = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        isPressed = false;
        update();
      }, pressEnds);
    };
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("pointerup", release, true);
    window.addEventListener("pointercancel", release, true);
    return () => {
      window.clearTimeout(timer);
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      window.removeEventListener("pointerdown", press, true);
      window.removeEventListener("pointerup", release, true);
      window.removeEventListener("pointercancel", release, true);
    };
  }, []);
  return area;
}

function readArea(): Area {
  const { visualViewport } = window;
  if (!visualViewport)
    return { top: 0, height: window.innerHeight, isZoomed: false };
  const { offsetTop, height, scale } = visualViewport;
  const isZoomed = scale > 1;
  // Zooming changes it by parts of a pixel.
  const natural = Math.round(height * scale);
  // Somebody who zooms in moves over the page, and the panel stays where it is.
  // Some browsers make innerHeight smaller then, and clientHeight can leave out
  // the room of a hidden address bar.
  const { clientHeight } = document.documentElement;
  const page = Math.max(window.innerHeight, clientHeight);
  const lowest = Math.max(0, page - natural);
  return {
    top: Math.round(isZoomed ? Math.min(offsetTop, lowest) : offsetTop),
    height: natural,
    isZoomed,
  };
}
