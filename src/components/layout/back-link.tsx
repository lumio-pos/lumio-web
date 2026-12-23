import { ArrowLeftIcon } from "@phosphor-icons/react";
import { type LinkProps, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { ButtonLink } from "../ui/button/button-link.tsx";
import styles from "./back-link.module.css";

type BackLinkProps = {
  /** The list above the page. */
  to: LinkProps["to"];
  /** For a page that was opened by its address, such as the outlet it is of. */
  search?: Record<string, unknown>;
  children: string;
};

/**
 * Stands above the header of a page. It leads to the list as the person left
 * it, with its filters and its page.
 */
export function BackLink({ to, search = {}, children }: BackLinkProps) {
  const router = useRouter();
  // While a page mounts, the last resolved location is still the one before it.
  const [cameFrom] = useState(() => router.state.resolvedLocation);
  return (
    <div className={styles.back}>
      <ButtonLink
        to={to}
        // The types know the search of a route only by its literal address.
        search={
          (cameFrom?.pathname === to ? cameFrom?.search : search) as never
        }
        // Or the router calls the list the open page.
        activeOptions={{ exact: true }}
        variant="ghost"
        size="small"
        icon={<ArrowLeftIcon />}
      >
        {children}
      </ButtonLink>
    </div>
  );
}
