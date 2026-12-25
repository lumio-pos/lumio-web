import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { ButtonLink } from "../../../components/ui/button/button-link.tsx";
import { Button } from "../../../components/ui/button/button.tsx";
import {
  DetailsSection,
  DetailsText,
} from "../../../components/ui/details-section/details-section.tsx";
import { SkeletonBar } from "../../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { readOnlyReason } from "../../../lib/access.ts";
import type {
  AuditEvent,
  Permission,
  Session,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { shortName } from "../../../lib/display-name.ts";
import type { DataName } from "./entry-actions.ts";
import {
  nounOf,
  type RecordKind,
  startUpper,
  watched,
} from "./entry-records.ts";
import { findSubject, lockOf, subjectOf } from "./entry-subject.ts";
import { useNames } from "./use-names.ts";

const messages = defineMessages({
  history: {
    id: "settings.activity.record.history",
    defaultMessage: "Lihat semua riwayatnya",
  },
  openProduct: {
    id: "settings.activity.record.openProduct",
    defaultMessage: "Buka produk",
  },
  openStaff: {
    id: "settings.activity.record.openStaff",
    defaultMessage: "Buka staf",
  },
});
const templates = defineMessages<{
  thisRecord: { noun: string };
  whoChanged: { name: string };
  changePrice: { name: string };
  setPin: { name: string };
}>({
  thisRecord: {
    id: "settings.activity.record.this",
    defaultMessage: "{noun} ini",
  },
  whoChanged: {
    id: "settings.activity.record.whoChanged",
    defaultMessage: "Lihat siapa saja yang pernah mengubah {name}.",
  },
  changePrice: {
    id: "settings.activity.record.changePrice",
    defaultMessage:
      "Lihat siapa saja yang pernah mengubah {name}, atau buka produknya untuk mengganti harga lagi.",
  },
  setPin: {
    id: "settings.activity.record.setPin",
    defaultMessage:
      "Atur PIN baru di detail staf supaya {name} bisa masuk lagi.",
  },
});

/** The data that holds the entries of a record. A sale has only the one. */
const historyOf: Partial<Record<RecordKind, DataName>> = {
  staff: "staff",
  invitee: "staff",
  role: "role",
  product: "item",
  item: "item",
  category: "category",
  optionGroup: "modifier_group",
  discount: "discount",
  device: "device",
  printer: "device_printer",
  outlet: "outlet",
  legalEntity: "legal_entity",
  tender: "tender",
};

export type RecordSectionProps = {
  entry: AuditEvent;
  session: Session;
  /** Shows the entries of this record only. */
  onHistoryOpen: (record: { entityType: DataName; entityId: string }) => void;
};

/** What can be done about the record of an entry. */
export function RecordSection({
  entry,
  session,
  onHistoryOpen,
}: RecordSectionProps) {
  const intl = useIntl();
  const subject = subjectOf(entry);
  const { value: record, isLoading } = useNames(session, (lookUp) =>
    watched({ lookUp }, (watching) =>
      subject ? findSubject(subject, watching.lookUp) : undefined,
    ),
  );
  const entityType = subject && historyOf[subject.kind];
  if (!subject || !record || !entityType || subject.ids.length !== 1) {
    return null;
  }
  // Nobody knows which record it is.
  if (subject.isGuess && record.state === "unknown") return null;

  const { kind } = subject;
  const found = record.state === "found" ? record : undefined;
  // The id of an invitation is not the one of its person.
  const entityId = kind === "invitee" ? found?.id : subject.ids[0];
  if (!entityId) return null;
  const isProduct = entityType === "item" && found && !found.isIngredient;
  const thisRecord = intl.formatMessage(templates.thisRecord, {
    noun: nounOf(intl, kind, record),
  });
  const name = "name" in record ? record.name : thisRecord;
  return (
    <DetailsSection
      title={startUpper(thisRecord)}
      actions={
        <>
          <Button
            variant="secondary"
            size="small"
            onPress={() => onHistoryOpen({ entityType, entityId })}
          >
            <FormattedMessage {...messages.history} />
          </Button>
          {isProduct && (
            <ButtonLink
              to="/products/$itemId"
              params={{ itemId: entityId }}
              variant="secondary"
              size="small"
            >
              <FormattedMessage {...messages.openProduct} />
            </ButtonLink>
          )}
          {entityType === "staff" && found && (
            <ButtonLink
              to="/staff"
              search={{ staffId: entityId }}
              variant="secondary"
              size="small"
            >
              <FormattedMessage {...messages.openStaff} />
            </ButtonLink>
          )}
        </>
      }
    >
      <DetailsText>
        {isLoading ? <SkeletonBar width={280} /> : describeNext()}
      </DetailsText>
    </DetailsSection>
  );

  function describeNext(): string {
    const lock = lockOf(entry);
    const isStillLocked =
      lock && lock !== "timed_lock" && found?.lockState === "hard";
    if (isStillLocked && canDo("staff.manage")) {
      return intl.formatMessage(templates.setPin, { name: shortName(name) });
    }
    const isPriceChange =
      entry.action === "item.update" && entry.after?.price !== undefined;
    return intl.formatMessage(
      isPriceChange && isProduct && canDo("catalogue.manage")
        ? templates.changePrice
        : templates.whoChanged,
      { name },
    );
  }

  function canDo(permission: Permission): boolean {
    return (
      session.permissions.includes(permission) &&
      readOnlyReason(intl, session) === undefined
    );
  }
}
