import { useId } from "react";
import { Heading } from "react-aria-components";
import styles from "./dialog.module.css";
import { Layer, LayerForm, type LayerProps } from "./layer.tsx";

type DialogProps = LayerProps & { role?: "alertdialog" };

/**
 * A press outside does nothing. A dialog closes without a question, so a stray
 * press would lose what was typed.
 */
export function Dialog({
  title,
  subtitle,
  banner,
  children,
  footer,
  onSubmit,
  formRef,
  ...layerProps
}: DialogProps) {
  const subtitleId = useId();
  return (
    <Layer
      {...layerProps}
      aria-describedby={subtitle ? subtitleId : undefined}
      className={styles.panel}
    >
      <div className={styles.dialog}>
        <div className={styles.copy}>
          <Heading
            slot="title"
            className={`lumio-text-title-l ${styles.title}`}
          >
            {title}
          </Heading>
          {subtitle && (
            <div
              id={subtitleId}
              className={`lumio-text-body-m ${styles.subtitle}`}
            >
              {subtitle}
            </div>
          )}
        </div>
        <LayerForm
          onSubmit={onSubmit}
          formRef={formRef}
          className={styles.form}
        >
          <div className={styles.content}>
            {banner}
            {children}
          </div>
          {footer && <div className={styles.footer}>{footer}</div>}
        </LayerForm>
      </div>
    </Layer>
  );
}
