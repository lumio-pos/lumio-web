import { ClockCounterClockwiseIcon, PlusIcon } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { VisuallyHidden } from "react-aria-components";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { fieldProps } from "../../components/form/field-props.ts";
import { LoadFailed } from "../../components/layout/load-failed.tsx";
import { SaveFailed } from "../../components/save-failed.tsx";
import { Badge } from "../../components/ui/badge/badge.tsx";
import { Button } from "../../components/ui/button/button.tsx";
import { Card } from "../../components/ui/card/card.tsx";
import { SkeletonBar } from "../../components/ui/skeleton-bar/skeleton-bar.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import type {
  Item,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../lib/api/request.ts";
import { formatDateTime, formatRupiah } from "../../lib/format.ts";
import { sharedReason } from "./catalogue-access.ts";
import { IngredientLineFields } from "./ingredient-line-fields.tsx";
import { newLine } from "./ingredient-lines.ts";
import styles from "./recipe-card.module.css";
import { toRupiah } from "./recipe-cost.ts";
import { RecipeHistory } from "./recipe-history.tsx";
import { type Cost, useRecipeCost } from "./use-recipe-cost.ts";
import type { RecipeForm } from "./use-recipe-form.ts";

const messages = defineMessages({
  title: { id: "products.recipe.title", defaultMessage: "Resep" },
  history: { id: "products.recipe.history", defaultMessage: "Riwayat versi" },
  none: {
    id: "products.recipe.none",
    defaultMessage:
      "Belum ada resep. Tambahkan bahan kalau produk ini dibuat dari bahan baku.",
  },
  ingredient: {
    id: "products.recipe.ingredient",
    defaultMessage: "Bahan baku",
  },
  cost: { id: "products.recipe.cost", defaultMessage: "Biaya" },
  add: { id: "products.recipe.add", defaultMessage: "Tambah bahan" },
  failed: {
    id: "products.recipe.failed",
    defaultMessage: "Resep belum bisa dibuka",
  },
  notSaved: {
    id: "products.recipe.notSaved",
    defaultMessage: "Produk tersimpan, resepnya belum",
  },
  saveAgain: {
    id: "products.recipe.saveAgain",
    defaultMessage: "Produk tersimpan, resepnya belum. Coba simpan lagi.",
  },
  unusable: {
    id: "products.recipe.unusable",
    defaultMessage: "Ada bahan yang tidak bisa dipakai lagi. Pilih bahan lain.",
  },
  savingMakesFirst: {
    id: "products.recipe.savingMakesFirst",
    defaultMessage:
      "Menyimpan resep ini membuat versi 1. Penjualan sebelumnya tidak ikut berubah.",
  },
});
const messagesWithValues = defineMessages<{
  version: { version: number };
  intro: { unit: string };
  validFrom: { version: number; time: string };
  perUnit: { unit: string };
  costPerUnit: { unit: string };
  share: { percent: string; price: string };
  untracked: { names: string };
  withoutCost: { names: string };
  savingMakes: { version: number };
}>({
  version: { id: "products.recipe.version", defaultMessage: "Versi {version}" },
  intro: {
    id: "products.recipe.intro",
    defaultMessage:
      "Bahan untuk 1 {unit}. Setiap produk ini terjual, stok bahan baku berkurang sesuai resep.",
  },
  validFrom: {
    id: "products.recipe.validFrom",
    defaultMessage: "Versi {version} berlaku sejak {time}.",
  },
  perUnit: { id: "products.recipe.perUnit", defaultMessage: "Per {unit}" },
  costPerUnit: {
    id: "products.recipe.costPerUnit",
    defaultMessage: "Biaya bahan per {unit}",
  },
  share: {
    id: "products.recipe.share",
    defaultMessage: "{percent} dari harga jual {price}.",
  },
  untracked: {
    id: "products.recipe.untracked",
    defaultMessage: "{names} tidak dilacak, jadi tidak dihitung.",
  },
  withoutCost: {
    id: "products.recipe.withoutCost",
    defaultMessage: "{names} belum punya harga beli, jadi tidak dihitung.",
  },
  savingMakes: {
    id: "products.recipe.savingMakes",
    defaultMessage:
      "Menyimpan perubahan resep membuat versi {version}. Penjualan sebelumnya tetap memakai versi lama.",
  },
});

/** The API takes no more. */
const maxLines = 100;

type RecipeCardProps = {
  session: Session;
  recipe: RecipeForm;
  /** Of the product. */
  name: string;
  /** As it stands in the form by now. */
  unit: string;
  price: number | null;
  /** The product or its recipe is being stored. */
  isSaving: boolean;
};

/** What one unit of a product is mixed from, and what that costs. */
export function RecipeCard({
  session,
  recipe,
  name,
  unit,
  price,
  isSaving,
}: RecipeCardProps) {
  const intl = useIntl();
  const addRef = useRef<HTMLButtonElement>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const { form, version, nextVersionNumber, lines, ingredients, canManage } =
    recipe;
  const isReadOnly = !canManage || recipe.isLocked || isSaving;
  const cost = useRecipeCost(session, lines, ingredients);
  const hasLines = lines.length > 0;
  // Also while its last lines are taken off, which is a change like any other.
  const hasRecipe = hasLines || (version !== null && version.lines.length > 0);

  if (recipe.hasFailed) {
    return (
      <Card ref={recipe.titleRef} title={intl.formatMessage(messages.title)}>
        <LoadFailed
          title={intl.formatMessage(messages.failed)}
          isRetrying={recipe.isRetrying}
          onRetry={() => void recipe.retry()}
        />
      </Card>
    );
  }
  return (
    <Card
      ref={recipe.titleRef}
      title={intl.formatMessage(messages.title)}
      badge={
        version &&
        hasRecipe && (
          <Badge tone="neutral">
            {intl.formatMessage(messagesWithValues.version, {
              version: version.versionNumber,
            })}
          </Badge>
        )
      }
      action={
        version && (
          <Button
            variant="ghost"
            size="small"
            icon={<ClockCounterClockwiseIcon />}
            onPress={() => setIsHistoryOpen(true)}
          >
            <FormattedMessage {...messages.history} />
          </Button>
        )
      }
    >
      <p className={`lumio-text-body-m ${styles.intro}`}>{renderIntro()}</p>
      {renderFailure()}
      {/* Also without lines: it knows when the last one was taken away. */}
      <form.Field name="lines">{() => hasLines && renderLines()}</form.Field>
      {canManage && (
        <Button
          ref={addRef}
          variant="ghost"
          size="small"
          icon={<PlusIcon />}
          isDisabled={isReadOnly || lines.length >= maxLines}
          onPress={() => form.pushFieldValue("lines", newLine)}
        >
          <FormattedMessage {...messages.add} />
        </Button>
      )}
      {hasLines && cost && (
        <div className={styles.total}>
          <div className={styles.totalText}>
            <p className="lumio-text-label">
              {intl.formatMessage(messagesWithValues.costPerUnit, { unit })}
            </p>
            <p className={`lumio-text-caption ${styles.note}`}>
              {describeTotal(cost)}
            </p>
          </div>
          <p className={`lumio-text-title-l ${styles.sum}`}>
            {renderCost(cost.total)}
          </p>
        </div>
      )}
      {canManage && hasRecipe && (
        <p className={`lumio-text-caption ${styles.caption}`}>
          {nextVersionNumber > 1
            ? intl.formatMessage(messagesWithValues.savingMakes, {
                version: nextVersionNumber,
              })
            : intl.formatMessage(messages.savingMakesFirst)}
        </p>
      )}
      {isHistoryOpen && (
        <RecipeHistory
          session={session}
          product={{ id: recipe.itemId, name }}
          ingredients={ingredients}
          isChanged={recipe.isDirty}
          canReuse={!isReadOnly}
          onClose={() => setIsHistoryOpen(false)}
        />
      )}
    </Card>
  );

  function renderLines() {
    return (
      <>
        {/* The fields say it themselves. */}
        <div
          aria-hidden
          className={`lumio-text-body-m ${styles.heads} ${canManage ? styles.withRemove : ""}`}
        >
          <span>
            <FormattedMessage {...messages.ingredient} />
          </span>
          <span>
            {intl.formatMessage(messagesWithValues.perUnit, { unit })}
          </span>
          {cost && (
            <span>
              <FormattedMessage {...messages.cost} />
            </span>
          )}
        </div>
        <ul className={styles.lines}>
          {lines.map((_, index) => (
            // The lines have no id, and the fields of the form go by place.
            <li key={index}>{renderLine(index)}</li>
          ))}
        </ul>
      </>
    );
  }

  function renderLine(index: number) {
    return (
      <form.Field name={`lines[${index}].ingredientId`}>
        {(ingredient) => (
          <form.Field name={`lines[${index}].quantity`}>
            {(quantity) => (
              <IngredientLineFields
                ingredient={fieldProps(ingredient)}
                quantity={fieldProps(quantity)}
                ingredients={ingredients}
                taken={lines.map(({ ingredientId }) => ingredientId)}
                cost={
                  cost && (
                    <>
                      <VisuallyHidden>
                        <FormattedMessage {...messages.cost} />
                      </VisuallyHidden>
                      {renderCost(cost.lines[index])}
                    </>
                  )
                }
                isReadOnly={isReadOnly}
                onRemove={canManage ? () => remove(index) : undefined}
              />
            )}
          </form.Field>
        )}
      </form.Field>
    );
  }

  function remove(index: number) {
    void form.removeFieldValue("lines", index);
    // The button of the last line goes away. The others move up to the next.
    if (index === lines.length - 1) addRef.current?.focus();
  }

  function renderFailure() {
    const { failure } = recipe;
    if (failure instanceof ApiError && failure.isWithoutClearAnswer) {
      return (
        <StatusBanner tone="error">
          {intl.formatMessage(messages.saveAgain)}
        </StatusBanner>
      );
    }
    return (
      <SaveFailed
        error={failure}
        session={session}
        title={intl.formatMessage(messages.notSaved)}
        messages={{
          "E-180002": sharedReason(intl, "products"),
          "E-210007": intl.formatMessage(messages.unusable),
        }}
      />
    );
  }

  function renderIntro() {
    if (!hasRecipe) return intl.formatMessage(messages.none);
    const intro = intl.formatMessage(messagesWithValues.intro, { unit });
    if (!version) return intro;
    const validFrom = intl.formatMessage(messagesWithValues.validFrom, {
      version: version.versionNumber,
      time: formatDateTime(intl, version.validFrom, {
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }),
    });
    return `${intro} ${validFrom}`;
  }

  function renderCost(amount: Cost) {
    if (amount === "loading") return <SkeletonBar width={64} />;
    if (amount === "unknown") return "–";
    if (amount === null) return "—";
    return formatRupiah(intl, toRupiah(amount));
  }

  function describeTotal({
    total,
    untracked,
    withoutCost,
  }: NonNullable<typeof cost>) {
    const listNames = (items: Item[]) =>
      intl.formatList(items.map(({ name }) => name));
    return [
      typeof total === "bigint" &&
        price &&
        intl.formatMessage(messagesWithValues.share, {
          percent: intl.formatNumber(toRupiah(total) / price, {
            style: "percent",
          }),
          price: formatRupiah(intl, price),
        }),
      untracked.length > 0 &&
        intl.formatMessage(messagesWithValues.untracked, {
          names: listNames(untracked),
        }),
      withoutCost.length > 0 &&
        intl.formatMessage(messagesWithValues.withoutCost, {
          names: listNames(withoutCost),
        }),
    ]
      .filter(Boolean)
      .join(" ");
  }
}
