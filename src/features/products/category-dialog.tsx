import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import * as v from "valibot";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import {
  refusedTextMessage,
  showRefusal,
} from "../../components/form/show-refusal.ts";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import { Dialog } from "../../components/ui/dialog/dialog.tsx";
import type { LayerProps } from "../../components/ui/dialog/layer.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import type {
  Category,
  ErrorDetail,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { sharedReason } from "./catalogue-access.ts";
import { useChangeCategory, useCreateCategory } from "./category-writes.ts";
import { categoriesQuery } from "./queries.ts";

const messages = defineMessages({
  add: { id: "products.category.add", defaultMessage: "Tambah kategori" },
  edit: { id: "products.category.edit", defaultMessage: "Ubah kategori" },
  name: { id: "products.category.name", defaultMessage: "Nama kategori" },
  helper: {
    id: "products.category.helper",
    defaultMessage: "Jadi tab baru di kasir, paling akhir. Maks. 60 karakter.",
  },
  editHelper: {
    id: "products.category.editHelper",
    defaultMessage: "Jadi tab di kasir. Maks. 60 karakter.",
  },
  nameEmpty: {
    id: "products.category.nameEmpty",
    defaultMessage: "Tulis nama kategori.",
  },
  nameTooLong: {
    id: "products.category.nameTooLong",
    defaultMessage: "Nama terlalu panjang. Pakai maksimal 60 karakter.",
  },
  nameTaken: {
    id: "products.category.nameTaken",
    defaultMessage: "Nama ini sudah dipakai kategori lain.",
  },
  cancel: { id: "products.category.cancel", defaultMessage: "Batal" },
  saveNew: {
    id: "products.category.saveNew",
    defaultMessage: "Simpan kategori",
  },
  saveChange: {
    id: "products.category.saveChange",
    defaultMessage: "Simpan perubahan",
  },
  added: { id: "products.category.added", defaultMessage: "Kategori disimpan" },
  changed: {
    id: "products.category.changed",
    defaultMessage: "Perubahan disimpan",
  },
  notSaved: {
    id: "products.category.notSaved",
    defaultMessage: "Kategori belum tersimpan",
  },
  savedBefore: {
    id: "products.category.savedBefore",
    defaultMessage:
      "Kategori ini sudah tersimpan dengan isian sebelumnya. Tutup, lalu ubah dari daftar.",
  },
});
const nameTakenByMessage = defineMessage<{ name: string; isActive: string }>({
  id: "products.category.nameTakenBy",
  defaultMessage:
    "Nama ini sudah dipakai kategori {name}{isActive, select, false { yang diarsipkan} other {}}.",
});

type CategoryDialogProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  /** Undefined for a new one. */
  category: Category | undefined;
  onAdded: () => void;
};

/** Adds a category as the last tab of the till, or gives one another name. */
export function CategoryDialog({
  session,
  category,
  onAdded,
  onClose,
  returnFocusTo,
}: CategoryDialogProps) {
  const intl = useIntl();
  const showToast = useToast();
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const { data: categories = [] } = useQuery(categoriesQuery);
  const create = useCreateCategory();
  const change = useChangeCategory();
  const isPending = create.isPending || change.isPending;
  const [failure, setFailure] = useState<Error | null>(null);
  // Both are the same for every try. The API knows a repeat by them, so an
  // answer that got lost never makes a second category.
  const [id] = useState(() => crypto.randomUUID());
  const sortOrder = useRef<number>(undefined);

  const schema = v.object({
    name: v.pipe(
      v.string(),
      v.trim(),
      v.nonEmpty(intl.formatMessage(messages.nameEmpty)),
      v.maxCodePoints(60, intl.formatMessage(messages.nameTooLong)),
    ),
  });
  const form = useForm({
    defaultValues: { name: category?.name ?? "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      const { name } = v.parse(schema, value);
      try {
        await save(name);
      } catch (error) {
        const toField = (detail: ErrorDetail) => toRefusedField(detail, name);
        if (!showRefusal(formRef.current, formApi, error, toField)) {
          setFailure(error as Error);
        }
        return;
      }
      onClose();
    },
  });

  async function save(name: string) {
    if (!category) {
      sortOrder.current ??= await findLastPlace();
      const place = { sortOrder: sortOrder.current, isActive: true };
      await create.mutateAsync({ id, name, ...place });
      showToast(intl.formatMessage(messages.added));
      // Not after Back: it would take the person to this page again.
      if (formRef.current) onAdded();
      // What failed can be stored although no answer came.
    } else if (name !== category.name || change.isError) {
      await change.mutateAsync({ id: category.id, changes: { name } });
      showToast(intl.formatMessage(messages.changed));
    }
  }

  async function findLastPlace() {
    const { rows } = await queryClient.ensureQueryData(categoriesQuery);
    return Math.max(-1, ...rows.map((each) => each.sortOrder)) + 1;
  }

  function toRefusedField({ code, field }: ErrorDetail, name: string) {
    if (code === "E-100005" && field === "name") {
      return { name: field, message: intl.formatMessage(refusedTextMessage) };
    }
    if (code !== "E-210003") return undefined;
    // The API compares without regard to capitals.
    const holder = categories.find(
      (each) =>
        each.id !== category?.id &&
        each.name.toLowerCase() === name.toLowerCase(),
    );
    const message = holder
      ? intl.formatMessage(nameTakenByMessage, {
          name: holder.name,
          isActive: String(holder.isActive),
        })
      : intl.formatMessage(messages.nameTaken);
    return { name: "name", message };
  }

  return (
    <Dialog
      title={intl.formatMessage(category ? messages.edit : messages.add)}
      formRef={formRef}
      isBusy={isPending}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
      banner={
        <SaveFailed
          error={failure}
          session={session}
          title={intl.formatMessage(messages.notSaved)}
          messages={{
            "E-100009": intl.formatMessage(messages.savedBefore),
            "E-180002": sharedReason(intl, "categories"),
          }}
        />
      }
      onSubmit={() => {
        if (form.state.isSubmitting) return;
        setFailure(null);
        void form.handleSubmit();
      }}
      footer={
        <>
          <CloseButton>
            <FormattedMessage {...messages.cancel} />
          </CloseButton>
          <Button type="submit" isPending={isPending}>
            <FormattedMessage
              {...(category ? messages.saveChange : messages.saveNew)}
            />
          </Button>
        </>
      }
    >
      <form.Field name="name">
        {(field) => (
          <TextField
            label={intl.formatMessage(messages.name)}
            description={intl.formatMessage(
              category ? messages.editHelper : messages.helper,
            )}
            autoComplete="off"
            autoFocus
            {...fieldProps(field)}
            isReadOnly={isPending}
          />
        )}
      </form.Field>
    </Dialog>
  );
}
