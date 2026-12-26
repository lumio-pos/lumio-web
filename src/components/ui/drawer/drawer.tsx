import { XIcon } from "@phosphor-icons/react";
import { type ReactNode, useId } from "react";
import { Heading } from "react-aria-components";
import { defineMessage, FormattedMessage } from "react-intl";
import { useDiscardQuestion } from "../../discard-guard.tsx";
import { Button } from "../button/button.tsx";
import {
  Layer,
  LayerForm,
  type LayerProps,
  useLayer,
} from "../dialog/layer.tsx";
import styles from "./drawer.module.css";

const closeMessage = defineMessage({
  id: "ui.drawer.close",
  defaultMessage: "Tutup",
});

type DrawerProps = LayerProps & {
  /** Before the title, 40 high: an Avatar. */
  icon?: ReactNode;
  /** At the other end of the footer, away from what saves and closes. */
  footerStart?: ReactNode;
  /** Something is typed. Every way to close the drawer asks first. */
  isDirty?: boolean;
};

/** A record or a form beside its list. A press outside closes it. */
export function Drawer({
  title,
  subtitle,
  icon,
  banner,
  children,
  footer,
  footerStart,
  onSubmit,
  formRef,
  isDirty = false,
  isBusy,
  ...layerProps
}: DrawerProps) {
  const subtitleId = useId();
  const { ask, question } = useDiscardQuestion({ isDirty, isBusy });
  return (
    <Layer
      {...layerProps}
      isBusy={isBusy}
      isClosedByPressOutside
      confirmClose={isDirty ? ask : undefined}
      aria-describedby={subtitle ? subtitleId : undefined}
      className={styles.panel}
    >
      <div className={styles.head}>
        {icon}
        <div className={styles.titles}>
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
        <CloseIconButton />
      </div>
      <LayerForm onSubmit={onSubmit} formRef={formRef} className={styles.form}>
        <div className={styles.body}>
          {banner}
          {children}
        </div>
        {footer && (
          <div className={styles.footer}>
            {footerStart}
            <div className={styles.actions}>{footer}</div>
          </div>
        )}
      </LayerForm>
      {question}
    </Layer>
  );
}

function CloseIconButton() {
  const { isBusy, close } = useLayer();
  return (
    <Button
      variant="ghost"
      icon={<XIcon />}
      isIconOnly
      isDisabled={isBusy}
      onPress={close}
    >
      <FormattedMessage {...closeMessage} />
    </Button>
  );
}
