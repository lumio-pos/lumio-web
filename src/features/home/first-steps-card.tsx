import { CheckIcon, PlusIcon } from "@phosphor-icons/react";
import {
  type ReactNode,
  type RefObject,
  useId,
  useLayoutEffect,
  useRef,
} from "react";
import { VisuallyHidden } from "react-aria-components";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import ownerWithSetupChecklist from "../../assets/owner-with-setup-checklist.svg";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import styles from "./first-steps-card.module.css";
import type { FirstSteps } from "./first-steps.ts";

const messages = defineMessages({
  title: { id: "home.firstSteps.title", defaultMessage: "Siapkan tokomu" },
  done: { id: "home.firstSteps.done", defaultMessage: "Selesai" },
});
const progressMessage = defineMessage<{ count: number }>({
  id: "home.firstSteps.progress",
  defaultMessage: "{count, number} dari 5 selesai",
});

/** `outlet` is the name of the only one. */
type Done = { count: number; outlet: string | undefined };

const stepList = [
  {
    id: "outlet",
    to: "/outlets",
    hasPlus: true,
    title: defineMessage({
      id: "home.firstSteps.outlet.title",
      defaultMessage: "Buat outlet",
    }),
    open: defineMessage({
      id: "home.firstSteps.outlet.open",
      defaultMessage:
        "Tempat kamu berjualan. Produk, staf, dan perangkat menempel ke outlet.",
    }),
    done: defineMessage<Done>({
      id: "home.firstSteps.outlet.done",
      defaultMessage:
        "{count, plural, =1 {{outlet}} other {{count, number} outlet}} sudah dibuat.",
    }),
    button: defineMessage({
      id: "home.firstSteps.outlet.button",
      defaultMessage: "Buat outlet",
    }),
  },
  {
    id: "product",
    to: "/products/new",
    hasPlus: true,
    title: defineMessage({
      id: "home.firstSteps.product.title",
      defaultMessage: "Tambah produk",
    }),
    open: defineMessage({
      id: "home.firstSteps.product.open",
      defaultMessage: "Minimal satu produk supaya kasir bisa jualan.",
    }),
    done: defineMessage<Done>({
      id: "home.firstSteps.product.done",
      defaultMessage: "{count, number} produk sudah ditambahkan.",
    }),
    button: defineMessage({
      id: "home.firstSteps.product.button",
      defaultMessage: "Tambah produk",
    }),
  },
  {
    id: "staff",
    to: "/staff",
    hasPlus: true,
    title: defineMessage({
      id: "home.firstSteps.staff.title",
      defaultMessage: "Tambah staf dan PIN",
    }),
    open: defineMessage({
      id: "home.firstSteps.staff.open",
      defaultMessage: "Staf masuk ke kasir dengan PIN.",
    }),
    done: defineMessage<Done>({
      id: "home.firstSteps.staff.done",
      defaultMessage: "{count, number} staf sudah punya PIN.",
    }),
    button: defineMessage({
      id: "home.firstSteps.staff.button",
      defaultMessage: "Tambah staf",
    }),
  },
  {
    id: "payment",
    to: "/settings/payments",
    hasPlus: false,
    title: defineMessage({
      id: "home.firstSteps.payment.title",
      defaultMessage: "Atur pembayaran",
    }),
    open: defineMessage({
      id: "home.firstSteps.payment.open",
      defaultMessage: "Tunai selalu aktif. Tambah QRIS, kartu, atau transfer.",
    }),
    done: defineMessage<Done>({
      id: "home.firstSteps.payment.done",
      defaultMessage: "Selain tunai, ada {count, number} cara bayar.",
    }),
    button: defineMessage({
      id: "home.firstSteps.payment.button",
      defaultMessage: "Atur pembayaran",
    }),
  },
  {
    id: "device",
    to: "/devices",
    hasPlus: false,
    title: defineMessage({
      id: "home.firstSteps.device.title",
      defaultMessage: "Hubungkan perangkat kasir",
    }),
    open: defineMessage({
      id: "home.firstSteps.device.open",
      defaultMessage:
        "Buat kode di sini, lalu ketik di Lumio pada tablet atau komputer kasir.",
    }),
    done: defineMessage<Done>({
      id: "home.firstSteps.device.done",
      defaultMessage: "{count, number} perangkat sudah terhubung.",
    }),
    button: defineMessage({
      id: "home.firstSteps.device.button",
      defaultMessage: "Hubungkan perangkat",
    }),
  },
] as const;

type FirstStepsCardProps = {
  steps: FirstSteps;
  session: Session;
  /** Of the page. Takes the focus of a button that goes away. */
  titleRef: RefObject<HTMLHeadingElement | null>;
};

/** What a new business still has to set up, and what it has already. */
export function FirstStepsCard({
  steps: { counts, outletName },
  session,
  titleRef,
}: FirstStepsCardProps) {
  const intl = useIntl();
  const titleId = useId();
  const unavailableReason = readOnlyReason(intl, session);
  const doneCount = stepList.filter(({ id }) => counts[id] > 0).length;
  const next = stepList.find(({ id }) => counts[id] === 0);
  return (
    <section aria-labelledby={titleId} className={styles.card}>
      <div className={styles.checklist}>
        <div className={styles.head}>
          <h2 id={titleId} className={`lumio-text-title-l ${styles.title}`}>
            <FormattedMessage {...messages.title} />
          </h2>
          <div className={styles.progress}>
            {/* The text beside it says the same. */}
            <div aria-hidden className={styles.track}>
              <div
                className={styles.fill}
                style={{ width: `${(doneCount / stepList.length) * 100}%` }}
              />
            </div>
            <span className={`lumio-text-body-m ${styles.count}`}>
              <FormattedMessage
                {...progressMessage}
                values={{ count: doneCount }}
              />
            </span>
          </div>
        </div>
        <ol className={styles.steps}>
          {stepList.map((step, index) => {
            const count = counts[step.id];
            const isDone = count > 0;
            const isNext = step === next;
            return (
              <li
                key={step.id}
                aria-current={isNext ? "step" : undefined}
                className={`${styles.step} ${isDone ? styles.done : ""}`}
              >
                <div className={`lumio-text-label ${styles.marker}`}>
                  {isDone ? (
                    <>
                      <CheckIcon aria-hidden />
                      <VisuallyHidden>
                        <FormattedMessage {...messages.done} />
                      </VisuallyHidden>
                    </>
                  ) : (
                    <span aria-hidden>{index + 1}</span>
                  )}
                </div>
                <div className={styles.text}>
                  <span className="lumio-text-label">
                    <FormattedMessage {...step.title} />
                  </span>
                  <span className={`lumio-text-body-m ${styles.detail}`}>
                    {isDone ? (
                      <FormattedMessage
                        {...step.done}
                        values={{ count, outlet: outletName }}
                      />
                    ) : (
                      <FormattedMessage {...step.open} />
                    )}
                  </span>
                </div>
                {!isDone && (
                  <StepAction titleRef={titleRef}>
                    <ButtonLink
                      to={step.to}
                      variant={isNext ? "primary" : "secondary"}
                      size={isNext ? "medium" : "small"}
                      icon={isNext && step.hasPlus && <PlusIcon />}
                      unavailableReason={unavailableReason}
                    >
                      <FormattedMessage {...step.button} />
                    </ButtonLink>
                  </StepAction>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <div className={styles.panel}>
        {/* Lazy, so a narrow window, which hides the panel, never loads it. */}
        <img
          loading="lazy"
          src={ownerWithSetupChecklist}
          alt=""
          width={512}
          height={342}
        />
      </div>
    </section>
  );
}

type StepActionProps = {
  titleRef: RefObject<HTMLHeadingElement | null>;
  children: ReactNode;
};

/**
 * Holds the button of a step. When somebody does the step in another tab, the
 * button goes away here and the title takes over its focus.
 */
function StepAction({ titleRef, children }: StepActionProps) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const action = ref.current;
    const title = titleRef.current;
    return () => {
      if (!action?.contains(document.activeElement)) return;
      // By then a title that went away with the whole page takes no focus from
      // the next one.
      queueMicrotask(() => title?.focus({ preventScroll: true }));
    };
  }, [titleRef]);
  return (
    <div ref={ref} className={styles.action}>
      {children}
    </div>
  );
}
