import {
  type ComponentProps,
  createContext,
  type ReactNode,
  type Ref,
  type RefObject,
  useContext,
  useEffect,
  useRef,
} from "react";
import {
  Dialog as AriaDialog,
  Modal,
  ModalOverlay,
} from "react-aria-components";
import styles from "./layer.module.css";

/** What a drawer and a dialog have in common. */
export type LayerProps = {
  title: string;
  subtitle?: ReactNode;
  /** First in the content: SaveFailed, or a StatusBanner. */
  banner?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  /** Makes content and footer one form. */
  onSubmit?: () => void;
  formRef?: Ref<HTMLFormElement>;
  /** A request runs: Escape, the close buttons and a press outside do nothing. */
  isBusy?: boolean;
  /** The person closed it. The parent stops rendering it. */
  onClose: () => void;
  /**
   * Takes the focus when the parent removes the layer after a save. When the
   * person closes it, the opener does.
   */
  returnFocusTo?: RefObject<HTMLElement | null>;
};

type FrameProps = Pick<
  LayerProps,
  "children" | "isBusy" | "onClose" | "returnFocusTo"
> & {
  role?: "alertdialog";
  "aria-describedby"?: string;
  className: string;
  isClosedByPressOutside?: boolean;
  /** Asks the person first. False keeps the layer open. */
  confirmClose?: () => Promise<boolean>;
};

const LayerContext = createContext({ isBusy: false, close: () => {} });

/** For the buttons that close the layer around them, the way Escape does. */
export const useLayer = () => useContext(LayerContext);

/** Open for as long as it is rendered, so what is in it starts fresh. */
export function Layer({
  role,
  "aria-describedby": describedBy,
  className,
  isClosedByPressOutside = false,
  confirmClose,
  isBusy = false,
  onClose,
  returnFocusTo,
  children,
}: FrameProps) {
  const wasClosedByPerson = useRef(false);
  // The first one that can take it.
  const nextFocus = useRef<(Element & HTMLOrSVGElement)[]>([]);

  // React Aria gives the focus back in the frame after the layer is gone. When
  // an answer of the API closed it, React clears the effects only after that
  // frame, and until then the page is inert and takes no focus. The microtask
  // comes when all of them are cleared.
  useEffect(
    () => () =>
      queueMicrotask(() => {
        for (const target of nextFocus.current) {
          if (document.activeElement !== document.body) return;
          target.focus({ preventScroll: true });
        }
      }),
    [],
  );

  const close = () => {
    wasClosedByPerson.current = true;
    onClose();
  };
  const tryToClose = () => {
    if (isBusy) return;
    if (!confirmClose) return close();
    void confirmClose().then((isConfirmed) => {
      if (isConfirmed) close();
    });
  };

  return (
    <ModalOverlay
      isOpen
      onOpenChange={tryToClose}
      isDismissable={isClosedByPressOutside}
      // The lists answer after a save has closed the layer. The opener is still
      // there then, and goes a moment later with the focus.
      restoreFocus={({ defaultTarget: opener }) => {
        const other = returnFocusTo?.current;
        nextFocus.current = (
          wasClosedByPerson.current ? [opener, other] : [other, opener]
        ).filter((target) => target != null);
        // Below a drawer that stays open, the title of the page takes no focus.
        return (
          nextFocus.current.find((target) => !target.closest("[inert]")) ??
          nextFocus.current[0] ??
          null
        );
      }}
      onMouseDown={keepFocus}
      className={styles.scrim}
    >
      <Modal className={`${styles.panel} ${className}`}>
        <LayerContext value={{ isBusy, close: tryToClose }}>
          <AriaDialog
            // A question that turns into a dialog is another one: it takes the
            // focus and is read out.
            key={role}
            role={role}
            aria-describedby={describedBy}
            className={styles.dialog}
          >
            {children}
          </AriaDialog>
        </LayerContext>
      </Modal>
    </ModalOverlay>
  );
}

/**
 * A press on the scrim leaves the focus in the layer. Not while a search shows
 * its menu, which closes only when the field loses the focus.
 */
const keepFocus: ComponentProps<typeof ModalOverlay>["onMouseDown"] = (
  event,
) => {
  if (event.target !== event.currentTarget) return;
  if (document.activeElement?.matches("[role=combobox][aria-expanded=true]")) {
    return;
  }
  event.preventDefault();
};

type LayerFormProps = Pick<LayerProps, "onSubmit" | "formRef"> & {
  className: string;
  children: ReactNode;
};

/** Content and footer, as one form when there is something to submit. */
export function LayerForm({
  onSubmit,
  formRef,
  className,
  children,
}: LayerFormProps) {
  if (!onSubmit) return <div className={className}>{children}</div>;
  return (
    <form
      ref={formRef}
      className={className}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        // React hands the event on to the form that a dialog was opened from.
        event.stopPropagation();
        onSubmit();
      }}
    >
      {children}
    </form>
  );
}
