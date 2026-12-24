import type { ReactNode, Ref } from "react";
import {
  Button,
  type ButtonProps,
} from "../../components/ui/button/button.tsx";
import { useLayer } from "../../components/ui/dialog/layer.tsx";
import styles from "./details-section.module.css";

type DetailsSectionProps = {
  title: string;
  /** For a title that takes the focus when a button below it goes away. */
  titleRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
  /** Buttons for what can be done about it. */
  actions?: ReactNode;
};

/** One part of the details. */
export function DetailsSection({
  title,
  titleRef,
  children,
  actions,
}: DetailsSectionProps) {
  return (
    <section className={styles.section}>
      <h3
        ref={titleRef}
        tabIndex={-1}
        className={`lumio-text-title-m ${styles.title}`}
      >
        {title}
      </h3>
      {children}
      {actions && <div className={styles.actions}>{actions}</div>}
    </section>
  );
}

/** For the actions. While one of them runs the others wait. */
export function DetailsButton(props: ButtonProps) {
  const { isBusy } = useLayer();
  return (
    <Button {...props} size="small" isDisabled={isBusy && !props.isPending} />
  );
}

export function DetailsText({ children }: { children: ReactNode }) {
  return <p className={`lumio-text-body-m ${styles.text}`}>{children}</p>;
}
