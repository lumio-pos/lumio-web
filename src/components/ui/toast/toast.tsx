import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import styles from "./toast.module.css";

const ToastContext = createContext<((text: string) => void) | undefined>(
  undefined,
);

/** Confirms in a few words what has just happened. Never an error. */
export function useToast(): (text: string) => void {
  const showToast = useContext(ToastContext);
  if (!showToast) throw new Error("useToast needs a ToastProvider above it.");
  return showToast;
}

/** Shows one toast at a time, for four seconds. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ id: number; text: string }>();
  const showToast = useCallback((text: string) => {
    // A new id brings a new element, so the same text is read out again.
    setToast((last) => ({ id: (last?.id ?? 0) + 1, text }));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(undefined), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext value={showToast}>
      {children}
      {/* There from the start, because a screen reader stays silent about a
          live region that arrives together with its message. An open drawer or
          dialog hides everything beside it but what has this attribute. */}
      <div role="status" data-react-aria-top-layer className={styles.region}>
        {toast && (
          <div key={toast.id} className={`lumio-text-body-m ${styles.toast}`}>
            {toast.text}
          </div>
        )}
      </div>
    </ToastContext>
  );
}
