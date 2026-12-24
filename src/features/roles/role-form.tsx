import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import * as v from "valibot";
import { DiscardGuard } from "../../components/discard-guard.tsx";
import { fieldProps } from "../../components/form/field-props.ts";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import { showRefusal } from "../../components/form/show-refusal.ts";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import { Checkbox } from "../../components/ui/checkbox/checkbox.tsx";
import { TextField } from "../../components/ui/text-field/text-field.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import { readOnlyReason } from "../../lib/access.ts";
import type {
  ErrorDetail,
  Permission,
  Role,
  RoleUpdate,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import {
  areasOf,
  permissionTexts,
  type RoleArea,
} from "../../lib/permissions.ts";
import { canGive, clear, tick, whatNeeds } from "./permission-pairs.ts";
import { RoleAreas, TextCard } from "./role-areas.tsx";
import styles from "./role-form.module.css";
import {
  changesTo,
  describeRefusedName,
  type RoleInput,
  roleNameField,
} from "./role-input.ts";

const messages = defineMessages({
  info: { id: "roles.form.info", defaultMessage: "Info peran" },
  name: { id: "roles.form.name", defaultMessage: "Nama peran" },
  selectAll: { id: "roles.form.selectAll", defaultMessage: "Pilih semua" },
  clearAll: { id: "roles.form.clearAll", defaultMessage: "Kosongkan" },
  whenTitle: { id: "roles.form.whenTitle", defaultMessage: "Kapan berlaku" },
  whenBackOffice: {
    id: "roles.form.whenBackOffice",
    defaultMessage:
      "Di back office: langsung, saat staf membuka halaman berikutnya.",
  },
  whenTill: {
    id: "roles.form.whenTill",
    defaultMessage: "Di tablet kasir: setelah sinkron berikutnya.",
  },
  whenInvited: {
    id: "roles.form.whenInvited",
    defaultMessage:
      "Izin back office hanya terpakai kalau stafnya sudah diundang ke back office.",
  },
  pairsTitle: {
    id: "roles.form.pairsTitle",
    defaultMessage: "Izin yang saling perlu",
  },
  pairs: {
    id: "roles.form.pairs",
    defaultMessage:
      "Mencentang izin mengubah ikut mencentang izin melihatnya. Mengosongkan izin melihat ikut mengosongkan izin yang memerlukannya.",
  },
  saved: { id: "roles.form.saved", defaultMessage: "Perubahan disimpan" },
  notSaved: {
    id: "roles.form.notSaved",
    defaultMessage: "Peran belum tersimpan",
  },
  missingRight: {
    id: "roles.form.missingRight",
    defaultMessage:
      "Ada izin yang tidak kamu punya, jadi tidak bisa kamu berikan.",
  },
});
const pairMessages = defineMessages<{
  alsoTicked: { count: number; name: string };
  alsoCleared: { count: number; name: string };
  isMissing: { names: string };
}>({
  alsoTicked: {
    id: "roles.form.alsoTicked",
    defaultMessage:
      "{count, plural, =1 {{name}} other {{count, number} izin lain}} ikut dicentang",
  },
  alsoCleared: {
    id: "roles.form.alsoCleared",
    defaultMessage:
      "{count, plural, =1 {{name}} other {{count, number} izin lain}} ikut dikosongkan",
  },
  isMissing: {
    id: "roles.form.isMissing",
    defaultMessage: "Belum dicentang, padahal diperlukan {names}.",
  },
});

const toInput = ({ name, permissions }: Role): RoleInput => ({
  name,
  permissions,
});

type RoleFormProps = {
  /** For the save button, which stands in the header of the page. */
  id: string;
  session: Session;
  role: Role;
  isSaving: boolean;
  /** Gives the role as it is then. Rejects with the error of the API. */
  onSave: (changes: RoleUpdate) => Promise<Role>;
};

/** The name of a role and what it may do, for changing. */
export function RoleForm({
  id,
  session,
  role,
  isSaving,
  onSave,
}: RoleFormProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  /** The role that the draft started from. */
  const [base, setBase] = useState(role);
  /** By a save that failed. It can be stored although no answer came. */
  const [sentBefore, setSentBefore] = useState<RoleUpdate>({});
  const form = useForm({
    defaultValues: toInput(base),
    validationLogic: revalidateLogic(),
    validators: {
      // The list can hold what only a newer API knows, so nothing checks it.
      onDynamic: v.object({ name: roleNameField(intl), permissions: v.any() }),
    },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(formRef.current, formApi),
    onSubmit: async ({ value, formApi }) => {
      const changes = changesTo(base, value, sentBefore);
      try {
        if (Object.keys(changes).length > 0) startFrom(await onSave(changes));
        showToast(intl.formatMessage(messages.saved));
      } catch (error) {
        if (!showRefusal(formRef.current, formApi, error, toRefusedField)) {
          setSentBefore(changes);
          setFailure(error as Error);
        }
      }
    },
  });
  const draft = useStore(form.store, (state) => state.values);
  const isDirty = Object.keys(changesTo(base, draft, sentBefore)).length > 0;

  function startFrom(next: Role) {
    setBase(next);
    setSentBefore({});
    form.reset(toInput(next));
  }

  // What somebody else has saved since never takes the place of a change here.
  const isOutdated = role.version > base.version && !isDirty;
  const takeNewer = useEffectEvent(() => startFrom(role));
  useEffect(() => {
    if (isOutdated) takeNewer();
  }, [isOutdated]);

  function toRefusedField(detail: ErrorDetail) {
    const message = describeRefusedName(intl, queryClient, draft.name, detail);
    return message === undefined ? undefined : { name: "name", message };
  }

  const lockReason = readOnlyReason(intl, session);
  const isLocked = isSaving || lockReason !== undefined;
  const { permissions } = draft;
  // The API lets nobody add a permission that they lack themselves. What the
  // role had before is not added.
  const givable = [...session.permissions, ...base.permissions];

  function change(asked: Permission[], isTicked: boolean) {
    const next = (isTicked ? tick : clear)(permissions, asked);
    form.setFieldValue("permissions", next);
    const others = [...permissions, ...next].filter(
      (each) =>
        permissions.includes(each) !== next.includes(each) &&
        !asked.includes(each),
    );
    if (others.length === 0) return;
    showToast(
      intl.formatMessage(
        isTicked ? pairMessages.alsoTicked : pairMessages.alsoCleared,
        { count: others.length, name: nameOf(others[0]) },
      ),
    );
  }

  const nameOf = (permission: Permission) =>
    intl.formatMessage(permissionTexts[permission].name);

  function renderAction(area: RoleArea, titleId: string) {
    const missing = area.permissions.filter(
      (each) => !permissions.includes(each) && canGive(givable, each),
    );
    const isFull = missing.length === 0;
    return (
      <Button
        variant="ghost"
        size="small"
        isDisabled={isSaving}
        unavailableReason={lockReason}
        aria-describedby={titleId}
        onPress={() => change(isFull ? area.permissions : missing, !isFull)}
      >
        <FormattedMessage
          {...(isFull ? messages.clearAll : messages.selectAll)}
        />
      </Button>
    );
  }

  return (
    <>
      <DiscardGuard isDirty={isDirty} isBusy={isSaving} />
      <SaveFailed
        error={failure}
        session={session}
        title={intl.formatMessage(messages.notSaved)}
        messages={{ "E-130005": intl.formatMessage(messages.missingRight) }}
      />
      <RoleAreas
        areas={areasOf({ isOwner: false, permissions })}
        shown="permissions"
        renderAction={renderAction}
        lead={
          <Card title={intl.formatMessage(messages.info)}>
            <form
              id={id}
              ref={formRef}
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                if (form.state.isSubmitting) return;
                setFailure(null);
                void form.handleSubmit();
              }}
            >
              <form.Field name="name">
                {(field) => (
                  <TextField
                    label={intl.formatMessage(messages.name)}
                    // Not the name of the person at the keyboard.
                    autoComplete="off"
                    {...fieldProps(field)}
                    isReadOnly={isLocked}
                  />
                )}
              </form.Field>
            </form>
          </Card>
        }
        aside={
          <>
            <TextCard title={intl.formatMessage(messages.whenTitle)}>
              <p>
                <FormattedMessage {...messages.whenBackOffice} />
              </p>
              <p>
                <FormattedMessage {...messages.whenTill} />
              </p>
              <p>
                <FormattedMessage {...messages.whenInvited} />
              </p>
            </TextCard>
            <TextCard title={intl.formatMessage(messages.pairsTitle)}>
              <p>
                <FormattedMessage {...messages.pairs} />
              </p>
            </TextCard>
          </>
        }
      >
        {(permission) => {
          const isTicked = permissions.includes(permission);
          const dependents = isTicked ? [] : whatNeeds(permission, permissions);
          return (
            <Checkbox
              label={nameOf(permission)}
              description={
                <>
                  <FormattedMessage {...permissionTexts[permission].note} />
                  {dependents.length > 0 && (
                    <span className={styles.missing}>
                      <FormattedMessage
                        {...pairMessages.isMissing}
                        values={{
                          names: intl.formatList(dependents.map(nameOf)),
                        }}
                      />
                    </span>
                  )}
                </>
              }
              value={isTicked}
              onChange={(isTickedNow) => change([permission], isTickedNow)}
              isReadOnly={
                isLocked || (!isTicked && !canGive(givable, permission))
              }
            />
          );
        }}
      </RoleAreas>
    </>
  );
}
