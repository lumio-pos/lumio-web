import styles from "./speak.module.css";

// In the page from the start, because a screen reader stays silent about a live
// region that arrives together with its message.
const region = document.createElement("div");
region.setAttribute("role", "status");
// React Aria hides everything beside an open drawer or dialog from screen
// readers, except what says that it is in the top layer.
region.dataset.reactAriaTopLayer = "true";
region.className = styles.region;
document.body.append(region);

/** Tells a screen reader what the page shows to everybody else. */
export function speak(message: string): void {
  // An image with a name, as React Aria does it, so that the visible text stays
  // the only one on the page with these words.
  const spoken = document.createElement("div");
  spoken.setAttribute("role", "img");
  spoken.setAttribute("aria-label", message);
  region.replaceChildren(spoken);
  // Long enough to be read, and gone before anyone comes across it later.
  setTimeout(() => spoken.remove(), 7000);
}
