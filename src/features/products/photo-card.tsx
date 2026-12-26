import {
  CircleNotchIcon,
  type Icon,
  ImageIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { type DragEvent, type ReactNode, useRef, useState } from "react";
import { FileTrigger } from "react-aria-components";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type MessageDescriptor,
  useIntl,
} from "react-intl";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import type {
  Item,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import dropStyles from "./file-drop.module.css";
import type { useItemPhoto } from "./item-photo.ts";
import styles from "./photo-card.module.css";
import {
  checkPhoto,
  describePhotoRefusals,
  type PhotoFault,
  photoTypes,
} from "./photo-file.ts";

export const photoTitle = defineMessage({
  id: "products.photo.title",
  defaultMessage: "Foto",
});
const messages = defineMessages({
  description: {
    id: "products.photo.description",
    defaultMessage: "Tampil di tombol produk pada kasir.",
  },
  drop: { id: "products.photo.drop", defaultMessage: "Seret foto ke sini" },
  limits: {
    id: "products.photo.limits",
    defaultMessage: "JPG, PNG, atau WebP. Maks. 5 MB.",
  },
  choose: { id: "products.photo.choose", defaultMessage: "Pilih file" },
  replace: { id: "products.photo.replace", defaultMessage: "Ganti foto" },
  remove: { id: "products.photo.remove", defaultMessage: "Hapus foto" },
  sending: {
    id: "products.photo.sending",
    defaultMessage: "Foto sedang dikirim",
  },
  processing: {
    id: "products.photo.processing",
    defaultMessage: "Foto sedang diproses",
  },
  processingHint: {
    id: "products.photo.processingHint",
    defaultMessage: "Kasir menerima foto ini setelah selesai.",
  },
  broken: {
    id: "products.photo.broken",
    defaultMessage: "Foto tidak bisa diproses",
  },
  brokenHint: {
    id: "products.photo.brokenHint",
    defaultMessage: "Pilih foto lain.",
  },
  empty: { id: "products.photo.empty", defaultMessage: "Belum ada foto." },
  saved: { id: "products.photo.saved", defaultMessage: "Foto disimpan" },
  removed: { id: "products.photo.removed", defaultMessage: "Foto dihapus" },
  notSaved: {
    id: "products.photo.notSaved",
    defaultMessage: "Foto belum tersimpan",
  },
  notRemoved: {
    id: "products.photo.notRemoved",
    defaultMessage: "Foto belum dihapus",
  },
});

type ShownPhoto =
  | { status: "sending" | "processing" | "failed" }
  | { status: "ready"; url: string; alt: string };

type PhotoCardProps = {
  photo: ShownPhoto | undefined;
  /** Says why the last change failed. */
  failure?: ReactNode;
  /** Without the right there is no button at all. */
  canManage: boolean;
  isReadOnly: boolean;
  isRemoving?: boolean;
  /** Gets only what the API takes. */
  onChoose: (file: File) => void;
  onRemove: () => void;
};

export function PhotoCard({
  photo,
  failure,
  canManage,
  isReadOnly,
  isRemoving = false,
  onChoose,
  onRemove,
}: PhotoCardProps) {
  const intl = useIntl();
  const chooseButtonRef = useRef<HTMLButtonElement>(null);
  const [fault, setFault] = useState<PhotoFault>();
  const [isFileOver, setIsFileOver] = useState(false);
  const isSending = photo?.status === "sending";
  const canDrop = canManage && !isReadOnly && !isSending;

  async function choose(file: File | undefined) {
    if (!file) return;
    setFault(undefined);
    const found = await checkPhoto(file);
    if (found) setFault(found);
    else onChoose(file);
  }

  function handleDragOver(event: DragEvent) {
    if (!canDrop || !event.dataTransfer.types.includes("Files")) return;
    // Or the browser opens the file in place of the page.
    event.preventDefault();
    setIsFileOver(true);
  }

  function handleDrop(event: DragEvent) {
    if (!isFileOver) return;
    event.preventDefault();
    setIsFileOver(false);
    void choose(event.dataTransfer.files[0]);
  }

  return (
    <Card
      title={intl.formatMessage(photoTitle)}
      description={intl.formatMessage(messages.description)}
    >
      {fault ? (
        <StatusBanner
          tone="error"
          title={intl.formatMessage(messages.notSaved)}
        >
          {describePhotoRefusals(intl)[fault]}
        </StatusBanner>
      ) : (
        failure
      )}
      {photo || canManage ? (
        // The buttons keep their place in the page, and with it the focus, when
        // a photo comes or goes.
        <div
          className={`${photo ? styles.photo : dropStyles.drop} ${isFileOver ? dropStyles.over : ""}`}
          onDragOver={handleDragOver}
          onDragLeave={() => setIsFileOver(false)}
          onDrop={handleDrop}
        >
          <div className={`${dropStyles.message} ${photo ? styles.box : ""}`}>
            {renderBox()}
          </div>
          {canManage && renderButtons()}
        </div>
      ) : (
        <p className={`lumio-text-body-m ${styles.empty}`}>
          <FormattedMessage {...messages.empty} />
        </p>
      )}
    </Card>
  );

  function renderBox() {
    switch (photo?.status) {
      case undefined:
        return renderMessage(ImageIcon, messages.drop, messages.limits);
      case "sending":
        return renderMessage(CircleNotchIcon, messages.sending);
      case "processing":
        return renderMessage(
          CircleNotchIcon,
          messages.processing,
          messages.processingHint,
        );
      case "failed":
        return renderMessage(
          WarningCircleIcon,
          messages.broken,
          canManage ? messages.brokenHint : undefined,
        );
      case "ready":
        return <img src={photo.url} alt={photo.alt} className={styles.image} />;
    }
  }

  function renderMessage(
    MessageIcon: Icon,
    text: MessageDescriptor,
    hint?: MessageDescriptor,
  ) {
    const isWaiting = MessageIcon === CircleNotchIcon;
    return (
      <>
        <MessageIcon
          className={`${dropStyles.icon} ${isWaiting ? dropStyles.spinner : ""}`}
          aria-hidden
        />
        <p className="lumio-text-label">
          <FormattedMessage {...text} />
        </p>
        {hint && (
          <p className={`lumio-text-caption ${dropStyles.hint}`}>
            <FormattedMessage {...hint} />
          </p>
        )}
      </>
    );
  }

  function renderButtons() {
    return (
      <div className={dropStyles.actions}>
        <FileTrigger
          acceptedFileTypes={photoTypes}
          onSelect={(files) => void choose(files?.[0])}
        >
          <Button
            ref={chooseButtonRef}
            variant="secondary"
            size="small"
            isPending={isSending}
            isDisabled={isReadOnly}
          >
            <FormattedMessage
              {...(photo ? messages.replace : messages.choose)}
            />
          </Button>
        </FileTrigger>
        {photo && (
          <Button
            variant="ghost"
            size="small"
            isPending={isRemoving}
            isDisabled={isReadOnly || isSending}
            onPress={() => {
              // This button goes away with the photo.
              chooseButtonRef.current?.focus();
              setFault(undefined);
              onRemove();
            }}
          >
            <FormattedMessage {...messages.remove} />
          </Button>
        )}
      </div>
    );
  }
}

type ItemPhotoCardProps = Pick<PhotoCardProps, "canManage" | "isReadOnly"> & {
  session: Session;
  product: Item;
  itemPhoto: ReturnType<typeof useItemPhoto>;
};

/** The photo of a product that exists. Its buttons act at once. */
export function ItemPhotoCard({
  session,
  product,
  itemPhoto,
  ...rights
}: ItemPhotoCardProps) {
  const intl = useIntl();
  const showToast = useToast();
  const { changePhoto, isSending, isRemoving, sendError, removeError } =
    itemPhoto;
  const error = sendError ?? removeError;
  return (
    <PhotoCard
      {...rights}
      photo={isSending ? { status: "sending" } : toShownPhoto(product)}
      failure={
        <SaveFailed
          error={error}
          session={session}
          title={intl.formatMessage(
            removeError ? messages.notRemoved : messages.notSaved,
          )}
          messages={describePhotoRefusals(intl, error)}
        />
      }
      isRemoving={isRemoving}
      onChoose={(file) =>
        changePhoto(file, {
          onSuccess: () => showToast(intl.formatMessage(messages.saved)),
        })
      }
      onRemove={() =>
        changePhoto(null, {
          onSuccess: () => showToast(intl.formatMessage(messages.removed)),
        })
      }
    />
  );
}

function toShownPhoto({ name, photo }: Item): ShownPhoto | undefined {
  if (!photo) return undefined;
  if (photo.status !== "ready") return { status: photo.status };
  // The largest one stands last.
  const url = photo.thumbnails.at(-1)?.url ?? photo.originalUrl;
  return { status: "ready", url, alt: name };
}
