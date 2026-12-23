import { WarningCircleIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { FieldError } from "react-aria-components";
import styles from "./text-field.module.css";

type FieldHelpProps = {
  /** For the aria-describedby of the field, which finds the error by itself. */
  helperId?: string;
  helper?: ReactNode;
  error: string | undefined;
};

/** The texts below a field. Belongs in a field of React Aria. */
export function FieldHelp({ helperId, helper, error }: FieldHelpProps) {
  return (
    <>
      {helper && (
        <div id={helperId} className={`lumio-text-body-m ${styles.helper}`}>
          {helper}
        </div>
      )}
      <FieldError className={`lumio-text-body-m ${styles.error}`}>
        <WarningCircleIcon aria-hidden className={styles.errorIcon} />
        <span className={styles.errorText}>{error}</span>
      </FieldError>
    </>
  );
}
