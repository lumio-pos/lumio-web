import { Link, type LinkProps } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import styles from "./tab-links.module.css";

type TabLinksProps = {
  /** Names the tabs for a screen reader. */
  label: string;
  tabs: (Omit<LinkProps, "children"> & { id: string; name: string })[];
};

/** The parts of a page that each have an address. Links, so no arrow keys. */
export function TabLinks({ label, tabs }: TabLinksProps) {
  const tabsRef = useRef<HTMLElement>(null);

  // Each tab is a page of its own, so its row starts at the left again, where a
  // narrow window can hide the selected one.
  useEffect(() => {
    tabsRef.current
      ?.querySelector("[aria-current=page]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, []);

  return (
    <nav ref={tabsRef} aria-label={label} className={styles.tabs}>
      {tabs.map(({ id, name, ...link }) => (
        <Link
          key={id}
          {...link}
          // The address of the first tab begins those of the others, and a
          // filter in the address would leave no tab selected.
          activeOptions={{ exact: true, includeSearch: false }}
          className={`lumio-text-label ${styles.tab}`}
        >
          {name}
        </Link>
      ))}
    </nav>
  );
}
