import {
  type ComponentProps,
  createContext,
  type ReactNode,
  type Ref,
  type RefObject,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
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
   * person closes it, the opener does, for as long as it is there.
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

type FocusTarget = Element & HTMLOrSVGElement;

const isInert = (target: Element) => target.closest("[inert]") !== null;

/** Nothing has the focus, or only the drawer around the target as a whole. */
function isFree(target: Element) {
  const { activeElement } = document;
  return (
    activeElement === document.body ||
    (activeElement?.role === "dialog" && activeElement.contains(target))
  );
}

/** The time that the second press of a double click takes, at most. */
export const doubleClick = 500;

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
  const opener = useRef(document.activeElement as FocusTarget | null);
  const findTargets = () => {
    const other = returnFocusTo?.current;
    const inOrder = wasClosedByPerson.current
      ? [opener.current, other]
      : [other, opener.current];
    return inOrder.filter((target) => target != null);
  };

  // React Aria gives the focus back in the frame after the layer is gone. That
  // can be too early: when an answer of the API closed it, React clears the
  // effects only after that frame, and until then the page is inert and takes
  // no focus. And too late: a drawer below takes the focus itself when it opened
  // half a second ago. The microtask comes when all effects are cleared.
  const giveFocusBack = useEffectEvent(() => {
    for (const target of findTargets()) {
      // The entry of a menu or a select. React Aria is still to find its button.
      if (target.closest("[role=menu], [role=listbox]")) return;
      if (!target.isConnected || isInert(target)) continue;
      if (isFree(target)) target.focus({ preventScroll: true });
      return;
    }
  });
  useEffect(() => () => queueMicrotask(() => giveFocusBack()), []);

  // The second press of a double click comes when the first one has opened this.
  // It does not close the layer, and the first field keeps the focus: the styles
  // let the press through to the dialog, which would take it.
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = performance.now();
  }, []);
  const isSecondPress = () =>
    performance.now() - openedAt.current < doubleClick;

  useFieldAboveKeyboard();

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
      shouldCloseOnInteractOutside={() => !isSecondPress()}
      // The lists answer after a save has closed the layer. The opener is still
      // there then, and goes a moment later with the focus.
      restoreFocus={({ defaultTarget }) => {
        opener.current = defaultTarget;
        const targets = findTargets();
        // Below a drawer that stays open, the title of the page takes no focus.
        return targets.find((target) => !isInert(target)) ?? targets[0] ?? null;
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
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && isSecondPress()) {
                event.preventDefault();
              }
            }}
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
 * A keyboard on the screen makes the layer lower after a field has got the
 * focus, and the field can then lie below the part that shows.
 */
function useFieldAboveKeyboard() {
  const [height, setHeight] = useState(() => {
    const viewport = window.visualViewport;
    return viewport ? viewport.height * viewport.scale : 0;
  });
  const lastHeight = useRef(height);
  useEffect(() => {
    const viewport = window.visualViewport;
    // As React Aria does, which sets the height of the layer: not while the
    // person zooms.
    const update = () => {
      if (viewport?.scale === 1) setHeight(viewport.height);
    };
    viewport?.addEventListener("resize", update);
    return () => viewport?.removeEventListener("resize", update);
  }, []);
  // The layer has its new height in the same render. With more room the person
  // stays where they have scrolled to.
  useEffect(() => {
    const isLower = height < lastHeight.current;
    lastHeight.current = height;
    if (!isLower) return;
    document.activeElement
      ?.closest("[role=dialog] [data-field], [role=alertdialog] [data-field]")
      ?.scrollIntoView({ block: "nearest" });
  }, [height]);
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
