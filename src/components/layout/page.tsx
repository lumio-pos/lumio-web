import type { ReactNode } from "react";
import { DocumentTitle } from "../document-title.tsx";
import styles from "./page.module.css";

type PageProps = { documentTitle: string; children: ReactNode };

/** The part of the shell that changes with the address. */
export function Page({ documentTitle, children }: PageProps) {
  return (
    // The skip link of the shell leads to this id.
    <main id="content" tabIndex={-1} className={styles.page}>
      <DocumentTitle>{documentTitle}</DocumentTitle>
      {children}
    </main>
  );
}
