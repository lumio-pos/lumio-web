type DocumentTitleProps = { children: string };

/**
 * Each page renders exactly one, and index.html has none, because the browser
 * uses the first title it finds.
 */
export function DocumentTitle({ children }: DocumentTitleProps) {
  return <title>{children}</title>;
}
