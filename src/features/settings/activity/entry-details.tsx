import { DeviceTabletIcon, UserIcon } from "@phosphor-icons/react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { Avatar } from "../../../components/ui/avatar/avatar.tsx";
import { DetailList } from "../../../components/ui/detail-list/detail-list.tsx";
import {
  DetailsSection,
  DetailsText,
} from "../../../components/ui/details-section/details-section.tsx";
import { CloseButton } from "../../../components/ui/dialog/close-button.tsx";
import type { LayerProps } from "../../../components/ui/dialog/layer.tsx";
import { Drawer } from "../../../components/ui/drawer/drawer.tsx";
import { SkeletonBar } from "../../../components/ui/skeleton-bar/skeleton-bar.tsx";
import {
  Table,
  TableCell,
  TableHeaderCell,
  TableRow,
} from "../../../components/ui/table/table.tsx";
import type { AuditEvent } from "../../../lib/api/generated/model/index.valibot.ts";
import { formatDateTime } from "../../../lib/format.ts";
import styles from "./entry-details.module.css";
import { describeFacts } from "./entry-facts.ts";
import { type Change, changesOf } from "./entry-fields.ts";
import { type Watched, watched } from "./entry-records.ts";
import { type Lock, lockOf } from "./entry-subject.ts";
import {
  type Actor,
  describeActor,
  entryTitle,
  namesOfLock,
  valueContext,
} from "./entry-texts.ts";
import type { EntryContext } from "./entry-values.ts";
import { RecordSection, type RecordSectionProps } from "./record-section.tsx";
import { useNames } from "./use-names.ts";

const messages = defineMessages({
  story: {
    id: "settings.activity.entry.story",
    defaultMessage: "Yang terjadi",
  },
  changes: {
    id: "settings.activity.entry.changes",
    defaultMessage: "Perubahan",
  },
  field: {
    id: "settings.activity.entry.field",
    defaultMessage: "Yang berubah",
  },
  before: { id: "settings.activity.entry.before", defaultMessage: "Sebelum" },
  after: { id: "settings.activity.entry.after", defaultMessage: "Sesudah" },
  facts: { id: "settings.activity.entry.facts", defaultMessage: "Catatan" },
  missingTitle: {
    id: "settings.activity.entry.missingTitle",
    defaultMessage: "Catatan tidak ditemukan",
  },
  missing: {
    id: "settings.activity.entry.missing",
    defaultMessage:
      "Catatan ini tidak ada di daftar yang sudah dimuat. Muat lebih banyak, atau cari dengan filter.",
  },
  seeList: {
    id: "settings.activity.entry.seeList",
    defaultMessage: "Lihat daftar",
  },
});
const subtitleMessage = defineMessage<{ actor: string; time: string }>({
  id: "settings.activity.entry.subtitle",
  defaultMessage: "{actor} · {time}",
});
const stories = defineMessages<Record<Lock, { name: string; device: string }>>({
  hard_lock: {
    id: "settings.activity.lock.hard.story",
    defaultMessage:
      "PIN {name} salah 10 kali di {device}, jadi PIN itu dikunci. Tablet mencatatnya sendiri, tanpa nama orang yang menekan PIN.",
  },
  timed_lock: {
    id: "settings.activity.lock.timed.story",
    defaultMessage:
      "PIN {name} salah 5 kali di {device}, jadi PIN itu dikunci 15 menit. Tablet mencatatnya sendiri, tanpa nama orang yang menekan PIN.",
  },
  ignored_lock: {
    id: "settings.activity.lock.ignored.story",
    defaultMessage:
      "PIN {name} salah 10 kali di {device}. Tidak ada yang berubah. Tablet mencatatnya sendiri, tanpa nama orang yang menekan PIN.",
  },
});

type EntryDetailsProps = Pick<LayerProps, "onClose" | "returnFocusTo"> &
  RecordSectionProps & { zone: EntryContext["zone"] };

/** One entry of the log, beside the list. */
export function EntryDetails({
  entry,
  session,
  zone,
  onHistoryOpen,
  ...layerProps
}: EntryDetailsProps) {
  const intl = useIntl();
  const { actor, changes, facts, story } = useNames(session, (lookUp) => {
    const context = { intl, lookUp, zone };
    return {
      actor: watched(context, (watching) => describeActor(entry, watching)),
      changes: changesOf(entry, valueContext(entry, context)),
      facts: describeFacts(entry, context),
      story: watched(context, (watching) => tellStory(entry, watching)),
    };
  });
  // Looked up apart from the many items that a recipe can name.
  const title = useNames(session, (lookUp) =>
    watched({ intl, lookUp, zone }, (watching) =>
      entryTitle(entry, changes, watching),
    ),
  );
  // Only by its address does an entry open before its row has the name.
  if (title.isLoading) return null;
  const time = formatDateTime(intl, entry.at, zone);
  return (
    <Drawer
      {...layerProps}
      title={title.value}
      subtitle={
        actor.isLoading ? (
          <SkeletonBar width={200} />
        ) : (
          intl.formatMessage(subtitleMessage, { actor: actor.value.text, time })
        )
      }
      icon={<ActorIcon {...actor.value} />}
    >
      <div className={styles.sections}>
        {lockOf(entry) && (
          <DetailsSection title={intl.formatMessage(messages.story)}>
            <DetailsText>
              {story.isLoading ? <SkeletonBar width={280} /> : story.value}
            </DetailsText>
          </DetailsSection>
        )}
        {changes.length > 0 && (
          <DetailsSection title={intl.formatMessage(messages.changes)}>
            <ChangesTable changes={changes} />
          </DetailsSection>
        )}
        <DetailsSection title={intl.formatMessage(messages.facts)}>
          <DetailList
            items={facts.map(({ label, ...texts }) => ({
              label,
              value: <Texts {...texts} />,
            }))}
          />
        </DetailsSection>
        <RecordSection
          entry={entry}
          session={session}
          onHistoryOpen={onHistoryOpen}
        />
      </div>
    </Drawer>
  );
}

function tellStory(entry: AuditEvent, context: EntryContext) {
  const lock = lockOf(entry);
  return (
    lock &&
    context.intl.formatMessage(stories[lock], namesOfLock(entry, context))
  );
}

function ActorIcon({ isPerson, name }: Actor) {
  if (name) return <Avatar name={name} size={40} />;
  const Icon = isPerson ? UserIcon : DeviceTabletIcon;
  return (
    <span className={styles.tile}>
      <Icon aria-hidden className={styles.tileIcon} />
    </span>
  );
}

function ChangesTable({ changes }: { changes: Change[] }) {
  const intl = useIntl();
  return (
    <Table aria-label={intl.formatMessage(messages.changes)} minWidth={360}>
      <thead>
        <tr>
          <TableHeaderCell>
            <FormattedMessage {...messages.field} />
          </TableHeaderCell>
          <TableHeaderCell width={130}>
            <FormattedMessage {...messages.before} />
          </TableHeaderCell>
          <TableHeaderCell width={130}>
            <FormattedMessage {...messages.after} />
          </TableHeaderCell>
        </tr>
      </thead>
      <tbody>
        {changes.map(({ label, before, after }) => (
          <TableRow key={label}>
            <TableCell isRowHeader>
              <span className={styles.cell}>{label}</span>
            </TableCell>
            <TableCell>
              <span className={styles.cell}>
                <Texts {...before} />
              </span>
            </TableCell>
            <TableCell>
              <span className={styles.cell}>
                <Texts {...after} />
              </span>
            </TableCell>
          </TableRow>
        ))}
      </tbody>
    </Table>
  );
}

/** The parts of a value, a line for each. */
function Texts({ value, isLoading }: Watched<string[]>) {
  return isLoading ? (
    <SkeletonBar width={90} />
  ) : (
    <span className={styles.texts}>{value.join("\n")}</span>
  );
}

/** For an address whose entry is not among those that the list has. */
export function MissingEntry(
  layerProps: Pick<LayerProps, "onClose" | "returnFocusTo">,
) {
  const intl = useIntl();
  return (
    <Drawer
      {...layerProps}
      title={intl.formatMessage(messages.missingTitle)}
      footer={
        <CloseButton>
          <FormattedMessage {...messages.seeList} />
        </CloseButton>
      }
    >
      <DetailsText>
        <FormattedMessage {...messages.missing} />
      </DetailsText>
    </Drawer>
  );
}
