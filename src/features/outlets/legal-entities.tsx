import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { VisuallyHidden } from "react-aria-components";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import * as v from "valibot";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import { showRefusal } from "../../components/form/show-refusal.ts";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import {
  type LayerProps,
  useLayer,
} from "../../components/ui/dialog/layer.tsx";
import { Drawer } from "../../components/ui/drawer/drawer.tsx";
import { RowMenu } from "../../components/ui/menu/row-menu.tsx";
import {
  Table,
  TableActionCell,
  TableCell,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import { useCreateLegalEntity } from "../../lib/api/generated/endpoints.ts";
import type {
  LegalEntity,
  Outlet,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import styles from "./legal-entities.module.css";
import { legalEntitySchema } from "./legal-entity-input.ts";
import { legalEntitiesQuery } from "./outlet-queries.ts";
import { refusedText } from "./refused-text.ts";
import { RenameLegalEntity } from "./rename-legal-entity.tsx";

const messages = defineMessages({
  title: { id: "outlets.legalEntities.title", defaultMessage: "Badan usaha" },
  intro: {
    id: "outlets.legalEntities.intro",
    defaultMessage:
      "Opsional. Pakai kalau outletmu terdaftar atas nama PT atau CV.",
  },
  list: {
    id: "outlets.legalEntities.list",
    defaultMessage: "Daftar badan usaha",
  },
  failed: {
    id: "outlets.legalEntities.failed",
    defaultMessage: "Badan usaha belum bisa dibuka",
  },
  rename: { id: "outlets.legalEntities.rename", defaultMessage: "Ubah nama" },
  name: {
    id: "outlets.legalEntities.name",
    defaultMessage: "Tambah badan usaha",
  },
  namePlaceholder: {
    id: "outlets.legalEntities.namePlaceholder",
    defaultMessage: "Contoh: PT Kopi Senja Nusantara",
  },
  add: { id: "outlets.legalEntities.add", defaultMessage: "Tambah" },
  added: {
    id: "outlets.legalEntities.added",
    defaultMessage: "Badan usaha ditambahkan",
  },
  notSaved: {
    id: "outlets.legalEntities.notSaved",
    defaultMessage: "Badan usaha belum tersimpan",
  },
  note: {
    id: "outlets.legalEntities.note",
    defaultMessage:
      "Badan usaha tidak bisa dihapus. Ganti namanya lewat menu ⋯, atau lepaskan dari outlet di pengaturan outlet.",
  },
  done: { id: "outlets.legalEntities.done", defaultMessage: "Selesai" },
});
const usageMessage = defineMessage<{ count: number }>({
  id: "outlets.legalEntities.usage",
  defaultMessage:
    "{count, plural, =0 {Belum dipakai outlet mana pun} other {# outlet}}",
});

type LegalEntitiesProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  /** All of the business. Undefined when the person may not see each of them. */
  outlets: Outlet[] | undefined;
};

export function LegalEntities({
  session,
  outlets,
  ...layerProps
}: LegalEntitiesProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const listId = useId();
  const legalEntities = useQuery(legalEntitiesQuery);
  const { titleRef, retry } = useRetry([legalEntities]);
  const [renamed, setRenamed] = useState<LegalEntity>();
  const locked = readOnlyReason(intl, session);

  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  // The same for every try with a name, so that an answer that got lost never
  // makes a second one. Nobody could delete it.
  const [nextId, setNextId] = useState(() => crypto.randomUUID());
  const create = useCreateLegalEntity({
    mutation: {
      // Before the list is read again, which can take long or fail. It has the
      // new one already when an earlier answer got lost.
      onSuccess: ({ result }) => {
        queryClient.setQueryData(
          legalEntitiesQuery.queryKey,
          (list) =>
            list && {
              ...list,
              rows: [...list.rows.filter(({ id }) => id !== result.id), result],
            },
        );
      },
      onSettled: () => void invalidateReads(queryClient, "/api/legal-entities"),
    },
  });
  const schema = legalEntitySchema(intl);
  const form = useForm({
    defaultValues: { name: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      try {
        const { name } = v.parse(schema, value);
        await create.mutateAsync({ data: { id: nextId, name } });
        showToast(intl.formatMessage(messages.added));
        setNextId(crypto.randomUUID());
        formApi.reset();
        nameRef.current?.focus();
      } catch (error) {
        const toField = refusedText(intl, "name");
        if (!showRefusal(formRef.current, formApi, error, toField)) {
          setFailure(error as Error);
        }
      }
    },
  });
  const isDirty = useStore(form.store, (state) => !state.isDefaultValue);

  const countOutlets = ({ id }: LegalEntity) =>
    outlets?.filter(({ legalEntityId }) => legalEntityId === id).length;

  return (
    <Drawer
      {...layerProps}
      title={intl.formatMessage(messages.title)}
      isDirty={isDirty}
      isBusy={create.isPending}
      footer={<DoneButton />}
    >
      <div className={styles.content}>
        <p className={`lumio-text-body-m ${styles.text}`}>
          <FormattedMessage {...messages.intro} />
        </p>
        <VisuallyHidden>
          <h3 ref={titleRef} id={listId} tabIndex={-1}>
            <FormattedMessage {...messages.list} />
          </h3>
        </VisuallyHidden>
        {renderList()}
        <form
          ref={formRef}
          className={styles.form}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (form.state.isSubmitting) return;
            setFailure(null);
            void form.handleSubmit();
          }}
        >
          <SaveFailed
            error={failure}
            session={session}
            title={intl.formatMessage(messages.notSaved)}
          />
          <div className={styles.add}>
            <div className={styles.name}>
              <form.Field name="name">
                {(field) => (
                  <TextField
                    ref={nameRef}
                    label={intl.formatMessage(messages.name)}
                    placeholder={intl.formatMessage(messages.namePlaceholder)}
                    {...fieldProps(field)}
                    isReadOnly={locked !== undefined || create.isPending}
                  />
                )}
              </form.Field>
            </div>
            <div className={styles.submit}>
              <Button
                type="submit"
                variant="secondary"
                isPending={create.isPending}
                unavailableReason={locked}
              >
                <FormattedMessage {...messages.add} />
              </Button>
            </div>
          </div>
        </form>
        <p className={`lumio-text-body-m ${styles.text}`}>
          <FormattedMessage {...messages.note} />
        </p>
      </div>
      {renamed && (
        <RenameLegalEntity
          session={session}
          legalEntity={renamed}
          outletCount={countOutlets(renamed)}
          onClose={() => setRenamed(undefined)}
        />
      )}
    </Drawer>
  );

  function renderList() {
    if (hasFailed(legalEntities)) {
      return (
        <LoadFailed
          title={intl.formatMessage(messages.failed)}
          isRetrying={legalEntities.isFetching}
          onRetry={() => void retry()}
        />
      );
    }
    if (legalEntities.data?.length === 0) return null;
    return (
      <Table aria-labelledby={listId} isBusy={!legalEntities.data}>
        <colgroup>
          <col />
          <col width={72} />
        </colgroup>
        <tbody>
          {!legalEntities.data && <TableSkeleton rows={2} columns={2} />}
          {legalEntities.data?.map(toRow)}
        </tbody>
      </Table>
    );
  }

  function toRow(legalEntity: LegalEntity) {
    const count = countOutlets(legalEntity);
    return (
      <tr key={legalEntity.id}>
        <TableCell
          isRowHeader
          secondary={
            count !== undefined && intl.formatMessage(usageMessage, { count })
          }
        >
          {legalEntity.name}
        </TableCell>
        <TableActionCell>
          <RowMenu
            name={legalEntity.name}
            actions={[
              {
                id: "rename",
                label: intl.formatMessage(messages.rename),
                unavailableReason: locked,
                onAction: () => setRenamed(legalEntity),
              },
            ]}
          />
        </TableActionCell>
      </tr>
    );
  }
}

/** Closes the way Escape does, so a name that is still in the field counts. */
function DoneButton() {
  const { isBusy, close } = useLayer();
  return (
    <Button isDisabled={isBusy} onPress={close}>
      <FormattedMessage {...messages.done} />
    </Button>
  );
}
