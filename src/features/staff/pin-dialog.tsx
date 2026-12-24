import { KeyIcon } from "@phosphor-icons/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { VisuallyHidden } from "react-aria-components";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { Button } from "../../components/ui/button/button.tsx";
import { CodeField } from "../../components/ui/code-field/code-field.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import { Dialog } from "../../components/ui/dialog/dialog.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { setStaffPin } from "../../lib/api/generated/endpoints.ts";
import type {
  Session,
  Staff,
} from "../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../lib/api/request.ts";
import styles from "./pin-dialog.module.css";
import { randomPin } from "./pin.ts";
import { useShortName } from "./staff-names.ts";
import { readStaffAgain } from "./staff-queries.ts";
import { StaffSaveFailed } from "./staff-save-failed.tsx";

const messages = defineMessages({
  pin: { id: "staff.pinDialog.pin", defaultMessage: "PIN" },
  another: { id: "staff.pinDialog.another", defaultMessage: "Buat PIN lain" },
  random: { id: "staff.pinDialog.random", defaultMessage: "Pakai PIN acak" },
  type: { id: "staff.pinDialog.type", defaultMessage: "Ketik sendiri" },
  later: { id: "staff.pinDialog.later", defaultMessage: "Nanti saja" },
  save: { id: "staff.pinDialog.save", defaultMessage: "Simpan PIN" },
  tooShort: {
    id: "staff.pinDialog.tooShort",
    defaultMessage: "PIN harus 6 angka.",
  },
  tooEasy: {
    id: "staff.pinDialog.tooEasy",
    defaultMessage: "PIN terlalu mudah ditebak. Pilih angka lain.",
  },
  failed: {
    id: "staff.pinDialog.failed",
    defaultMessage: "PIN belum tersimpan",
  },
});
const messagesWithName = defineMessages<
  Record<"title" | "intro" | "saved", { name: string }>
>({
  title: { id: "staff.pinDialog.title", defaultMessage: "PIN untuk {name}" },
  intro: {
    id: "staff.pinDialog.intro",
    defaultMessage:
      "Sampaikan PIN ini langsung ke {name}. Setelah dialog ditutup, PIN tidak bisa dilihat lagi.",
  },
  saved: {
    id: "staff.pinDialog.saved",
    defaultMessage: "PIN untuk {name} disimpan",
  },
});

type PinDialogProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  profile: Pick<Staff, "id" | "name">;
  session: Session;
};

/** The only place that ever shows a PIN. The API does not give one back. */
export function PinDialog({
  profile: { id, name },
  session,
  onClose,
  returnFocusTo,
}: PinDialogProps) {
  const intl = useIntl();
  const showToast = useToast();
  const queryClient = useQueryClient();
  const toShortName = useShortName();
  const refusalId = useId();
  const fieldRef = useRef<HTMLInputElement>(null);
  // A second press can come before isPending is rendered.
  const isSending = useRef(false);
  const [pin, setPin] = useState(randomPin);
  const [isTyped, setIsTyped] = useState(false);
  const [isTooShort, setIsTooShort] = useState(false);
  const { mutate, reset, isPending, error } = useMutation({
    mutationFn: () => setStaffPin(id, { pin }),
    // The function holds the PIN, so the cache must not hold the function.
    gcTime: 0,
    onSuccess: () => {
      onClose();
      showToast(intl.formatMessage(messagesWithName.saved, { name }));
    },
    onError: () => {
      if (isTyped) fieldRef.current?.focus();
    },
    onSettled: (_, failure) => {
      isSending.current = false;
      void readStaffAgain(queryClient, failure);
    },
  });

  const isRefusedWith = (code: "E-160002" | "E-160003") =>
    error instanceof ApiError && error.hasCode(code);
  const refusal =
    isTooShort || isRefusedWith("E-160002")
      ? messages.tooShort
      : isRefusedWith("E-160003")
        ? messages.tooEasy
        : undefined;

  function change(newPin: string) {
    setPin(newPin);
    setIsTooShort(false);
    reset();
  }

  function save() {
    if (pin.length < 6) {
      setIsTooShort(true);
      fieldRef.current?.focus();
    } else if (!isSending.current) {
      isSending.current = true;
      mutate();
    }
  }

  return (
    <Dialog
      title={intl.formatMessage(messagesWithName.title, { name })}
      subtitle={intl.formatMessage(messagesWithName.intro, {
        name: toShortName(name),
      })}
      banner={
        refusal ? (
          <StatusBanner tone="error" id={refusalId}>
            <FormattedMessage {...refusal} />
          </StatusBanner>
        ) : (
          <StaffSaveFailed
            error={error}
            session={session}
            title={intl.formatMessage(messages.failed)}
          />
        )
      }
      footer={
        <>
          <CloseButton>
            <FormattedMessage {...messages.later} />
          </CloseButton>
          <Button type="submit" isPending={isPending}>
            <FormattedMessage {...messages.save} />
          </Button>
        </>
      }
      onSubmit={save}
      isBusy={isPending}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
    >
      <CodeField
        // A new field for the typed PIN, because it takes the focus.
        key={isTyped ? "typed" : "random"}
        autoFocus={isTyped}
        ref={fieldRef}
        label={intl.formatMessage(messages.pin)}
        aria-describedby={refusal && refusalId}
        autoComplete="off"
        value={pin}
        onChange={change}
        isInvalid={refusal !== undefined}
        isReadOnly={!isTyped || isPending}
      />
      {/* Another random PIN comes without the focus, so nobody would hear it.
          The spaces make it digits and not a number. */}
      <VisuallyHidden role="status">
        {!isTyped && pin.split("").join(" ")}
      </VisuallyHidden>
      <div className={styles.choices}>
        <Button
          variant="ghost"
          size="small"
          icon={!isTyped && <KeyIcon />}
          isDisabled={isPending}
          onPress={() => {
            setIsTyped(false);
            change(randomPin());
          }}
        >
          <FormattedMessage
            {...(isTyped ? messages.random : messages.another)}
          />
        </Button>
        {!isTyped && (
          <Button
            variant="ghost"
            size="small"
            isDisabled={isPending}
            onPress={() => {
              setIsTyped(true);
              change("");
            }}
          >
            <FormattedMessage {...messages.type} />
          </Button>
        )}
      </div>
    </Dialog>
  );
}
