import { PlusIcon, XIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { type Ref, useId, useRef, useState } from "react";
import { Menu, MenuItem, MenuTrigger, Popover } from "react-aria-components";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import menuStyles from "../../components/ui/menu/menu.module.css";
import { ReorderButtons } from "../../components/ui/reorder-buttons/reorder-buttons.tsx";
import {
  Table,
  TableActionCell,
  TableCell,
  TableHeaderCell,
  TableRow,
  TableSkeleton,
} from "../../components/ui/table/table.tsx";
import type { ModifierGroup } from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, useRetry } from "../../lib/query-state.ts";
import { partNames } from "./catalogue-access.ts";
import { moved } from "./moved.ts";
import styles from "./option-groups-card.module.css";
import {
  describeOptions,
  describeRule,
  optionGroupsFailedMessage,
} from "./option-groups.ts";
import { optionGroupsQuery } from "./queries.ts";
import { StatusBadge } from "./status.tsx";

const messages = defineMessages({
  description: {
    id: "products.groups.description",
    defaultMessage:
      "Kasir memilih ini tiap kali produk dijual, misalnya ukuran atau level gula. Urutannya sama di kasir.",
  },
  order: { id: "products.groups.order", defaultMessage: "Urutan" },
  group: { id: "products.groups.group", defaultMessage: "Grup" },
  rule: { id: "products.groups.rule", defaultMessage: "Aturan" },
  actions: { id: "products.groups.actions", defaultMessage: "Aksi" },
  empty: {
    id: "products.groups.empty",
    defaultMessage:
      "Belum ada grup pilihan. Barang kemasan biasanya tidak perlu.",
  },
  add: { id: "products.groups.add", defaultMessage: "Tambah grup pilihan" },
  create: { id: "products.groups.create", defaultMessage: "Buat grup pilihan" },
  full: {
    id: "products.groups.full",
    defaultMessage: "Satu produk paling banyak 20 grup pilihan.",
  },
  noOther: {
    id: "products.groups.noOther",
    defaultMessage: "Tidak ada grup pilihan lain yang aktif.",
  },
});
const removeMessage = defineMessage<{ name: string }>({
  id: "products.groups.remove",
  defaultMessage: "Hapus {name}",
});

/** As many as the API takes. */
const maxGroups = 20;

type OptionGroupsCardProps = {
  /** The groups of the product in the order of the till. */
  value: string[];
  onChange: (value: string[]) => void;
  /** Without the right there is no button at all. */
  canManage: boolean;
  isReadOnly: boolean;
};

export function OptionGroupsCard({
  value: ids,
  onChange,
  canManage,
  isReadOnly,
}: OptionGroupsCardProps) {
  const intl = useIntl();
  const titleId = useId();
  const list = useQuery(optionGroupsQuery);
  const { titleRef, retry } = useRetry([list]);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const removeButtons = useRef(new Map<string, HTMLButtonElement>());
  const groups = list.data;

  return (
    <Card
      ref={titleRef}
      titleId={titleId}
      title={intl.formatMessage(partNames.optionGroups)}
      description={intl.formatMessage(messages.description)}
    >
      {hasFailed(list) ? (
        <LoadFailed
          title={intl.formatMessage(optionGroupsFailedMessage)}
          isRetrying={list.isFetching}
          onRetry={() => void retry()}
        />
      ) : (
        <>
          {ids.length > 0 ? (
            renderTable()
          ) : (
            <p className={`lumio-text-body-m ${styles.empty}`}>
              <FormattedMessage {...messages.empty} />
            </p>
          )}
          {canManage && <div>{renderAddButton()}</div>}
        </>
      )}
    </Card>
  );

  function renderTable() {
    return (
      <Table
        aria-labelledby={titleId}
        // The card has no more in a window of 1280 with a scrollbar, and the last
        // buttons would hide behind its edge.
        minWidth={canManage ? 512 : 416}
        isBusy={!groups}
      >
        <thead>
          <tr>
            {canManage && (
              <TableHeaderCell width={96} isLabelHidden>
                <FormattedMessage {...messages.order} />
              </TableHeaderCell>
            )}
            <TableHeaderCell>
              <FormattedMessage {...messages.group} />
            </TableHeaderCell>
            <TableHeaderCell width={200}>
              <FormattedMessage {...messages.rule} />
            </TableHeaderCell>
            {canManage && (
              <TableHeaderCell width={72} isLabelHidden>
                <FormattedMessage {...messages.actions} />
              </TableHeaderCell>
            )}
          </tr>
        </thead>
        <tbody>
          {groups ? (
            ids.map((id, index) => {
              const group = groups.find((each) => each.id === id);
              return group && renderRow(group, index);
            })
          ) : (
            <TableSkeleton rows={ids.length} columns={canManage ? 4 : 2} />
          )}
        </tbody>
      </Table>
    );
  }

  function renderRow(group: ModifierGroup, index: number) {
    const { id, name, isActive } = group;
    return (
      <TableRow key={id}>
        {canManage && (
          <TableActionCell>
            <ReorderButtons
              name={name}
              position={index + 1}
              total={ids.length}
              isDisabled={isReadOnly}
              onMove={(step) => onChange(moved(ids, index, step))}
            />
          </TableActionCell>
        )}
        <TableCell isRowHeader secondary={describeOptions(intl, group)}>
          {isActive ? (
            name
          ) : (
            <span className={styles.archived}>
              <span className={styles.name}>{name}</span>
              <StatusBadge isActive={false} />
            </span>
          )}
        </TableCell>
        <TableCell>{describeRule(intl, group)}</TableCell>
        {canManage && (
          <TableActionCell>
            <Button
              ref={(button) => {
                if (button) removeButtons.current.set(id, button);
                return () => {
                  removeButtons.current.delete(id);
                };
              }}
              variant="ghost"
              size="small"
              icon={<XIcon />}
              isIconOnly
              isDisabled={isReadOnly}
              onPress={() => remove(id, index)}
            >
              {intl.formatMessage(removeMessage, { name })}
            </Button>
          </TableActionCell>
        )}
      </TableRow>
    );
  }

  function remove(id: string, index: number) {
    // The pressed button goes away with its row.
    const next = ids[index + 1] ?? ids[index - 1];
    const button = next
      ? removeButtons.current.get(next)
      : addButtonRef.current;
    button?.focus();
    onChange(ids.filter((each) => each !== id));
  }

  function renderAddButton() {
    if (groups?.length === 0) {
      return (
        <ButtonLink
          to="/products/option-groups"
          variant="secondary"
          size="small"
          isDisabled={isReadOnly}
        >
          <FormattedMessage {...messages.create} />
        </ButtonLink>
      );
    }
    const others = groups?.filter(
      ({ id, isActive }) => isActive && !ids.includes(id),
    );
    return (
      <AddGroupMenu
        ref={addButtonRef}
        groups={others ?? []}
        isDisabled={isReadOnly || !others}
        unavailableReason={
          ids.length >= maxGroups
            ? intl.formatMessage(messages.full)
            : others?.length === 0
              ? intl.formatMessage(messages.noOther)
              : undefined
        }
        onAdd={(id) => onChange([...ids, id])}
      />
    );
  }
}

type AddGroupMenuProps = {
  /** Those that can be added, by name. */
  groups: ModifierGroup[];
  isDisabled: boolean;
  unavailableReason: string | undefined;
  onAdd: (id: string) => void;
  ref: Ref<HTMLButtonElement>;
};

function AddGroupMenu({
  groups,
  isDisabled,
  unavailableReason,
  onAdd,
  ref,
}: AddGroupMenuProps) {
  const intl = useIntl();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <MenuTrigger
      isOpen={isOpen}
      // The press on a button with a reason still arrives here.
      onOpenChange={(next) =>
        setIsOpen(next && unavailableReason === undefined)
      }
    >
      <Button
        ref={ref}
        variant="secondary"
        size="small"
        icon={<PlusIcon />}
        isDisabled={isDisabled}
        unavailableReason={unavailableReason}
      >
        <FormattedMessage {...messages.add} />
      </Button>
      <Popover
        placement="bottom start"
        offset={4}
        className={`${menuStyles.menu} ${styles.menu}`}
      >
        <Menu className={menuStyles.list}>
          {groups.map((group) => (
            <MenuItem
              key={group.id}
              textValue={group.name}
              className={`${menuStyles.item} ${styles.item}`}
              onAction={() => onAdd(group.id)}
            >
              <div className={`lumio-text-body-m ${menuStyles.text}`}>
                {group.name}
              </div>
              {/* Two groups can have the same name. */}
              <div className={`lumio-text-caption ${styles.options}`}>
                {describeOptions(intl, group)}
              </div>
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
