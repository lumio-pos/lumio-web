import { ArrowLeftIcon } from "@phosphor-icons/react";
import type { LinkProps } from "@tanstack/react-router";
import { ButtonLink } from "../ui/button/button-link.tsx";
import styles from "./back-link.module.css";
import { useListLink } from "./use-list-link.ts";

type BackLinkProps = {
  /** The list above the page. */
  to: LinkProps["to"];
  /** For a page that was opened by its address, such as the outlet it is of. */
  search?: Record<string, unknown>;
  children: string;
};

/** Stands above the header of a page, and leads to the list as it was left. */
export function BackLink({ to, search, children }: BackLinkProps) {
  return (
    <div className={styles.back}>
      <ButtonLink
        {...useListLink(to, search)}
        variant="ghost"
        size="small"
        icon={<ArrowLeftIcon />}
      >
        {children}
      </ButtonLink>
    </div>
  );
}
