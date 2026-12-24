import { revalidateLogic, useForm, useStore } from "@tanstack/react-form";
import { useQuery } from "@tanstack/react-query";
import { useEffectEvent, useLayoutEffect, useState } from "react";
import { useIntl } from "react-intl";
import * as v from "valibot";
import { focusFirstInvalidField } from "../../components/form/focus-field.ts";
import { showRefusal } from "../../components/form/show-refusal.ts";
import { readOnlyReason } from "../../lib/access.ts";
import type {
  RecipeVersion,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";
import { useAccessAtOpening } from "./catalogue-access.ts";
import {
  type IngredientLine,
  hasSameLines,
  lineSchema,
  sortLines,
  toFormLines,
  toRefusedLine,
} from "./ingredient-lines.ts";
import { currentRecipeQuery, ingredientsQuery } from "./queries.ts";
import { useCreateRecipeVersion } from "./recipe-writes.ts";

export type RecipeForm = ReturnType<typeof useRecipeForm>;

/** What the lines started from, and how the fields held it then. */
type Start = {
  /** Null before the first version. */
  version: RecipeVersion | null;
  lines: IngredientLine[];
};

/**
 * The recipe is a form of its own inside that of its product. The API stores it
 * with a request of its own, a role can have the right to one of both only, and
 * a version that comes back from the history shows also while something else is
 * typed.
 */
export function useRecipeForm(session: Session, itemId: string) {
  const intl = useIntl();
  const { canManage, lacksOutlets } = useAccessAtOpening(
    session,
    "recipes.manage",
  );
  const newest = useQuery(currentRecipeQuery(itemId));
  const ingredients = useQuery(ingredientsQuery);
  const { titleRef, retry } = useRetry([newest, ingredients]);
  const {
    createVersion,
    hasOpenTry,
    isPending: isSaving,
  } = useCreateRecipeVersion(itemId);
  const [failure, setFailure] = useState<Error | null>(null);
  const [start, setStart] = useState<Start>({ version: null, lines: [] });
  const schema = v.object({ lines: v.array(lineSchema(intl)) });
  const form = useForm({
    defaultValues: { lines: start.lines },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmitInvalid: ({ formApi }) =>
      focusFirstInvalidField(findFormElement(), formApi),
  });
  const isDirty = useStore(form.store, (state) => !state.isDefaultValue);
  const lines = useStore(form.store, (state) => state.values.lines);

  const takeNewest = useEffectEvent(() => {
    if (newest.data === undefined || !ingredients.data) return;
    // A newer version never takes the place of what somebody has typed.
    if (form.state.isDefaultValue) startFrom(newest.data);
  });
  // Before the browser paints a card without its lines.
  useLayoutEffect(() => takeNewest(), [newest.data, ingredients.data]);

  function startFrom(version: RecipeVersion | null) {
    const stored = sortLines(version?.lines ?? [], ingredients.data ?? []);
    const startLines = toFormLines(intl, stored);
    setStart({ version, lines: startLines });
    form.reset({ lines: startLines });
  }

  /** The one of the product, around the card. */
  function findFormElement() {
    return titleRef.current?.closest("form") ?? null;
  }

  /** Shows which lines are wrong. */
  async function check(): Promise<void> {
    setFailure(null);
    await form.handleSubmit();
  }

  /**
   * Stores the lines as the next version when they make another recipe. False
   * when that failed, and the card says why.
   */
  async function save(): Promise<boolean> {
    const { lines: typed } = v.parse(schema, form.state.values);
    const isSame =
      form.state.isDefaultValue ||
      hasSameLines(typed, start.version?.lines ?? []);
    // What got no answer can be stored, also when it was taken back since.
    if (isSame && !hasOpenTry()) {
      form.reset();
      return true;
    }
    try {
      startFrom(await createVersion(typed));
      return true;
    } catch (error) {
      const isOnField = showRefusal(findFormElement(), form, error, (detail) =>
        toRefusedLine(intl, detail),
      );
      if (!isOnField) setFailure(error as Error);
      return false;
    }
  }

  return {
    form,
    itemId,
    /** The one that the lines started from. */
    version: start.version,
    /** Counts from the newest, which somebody else can have made meanwhile. */
    nextVersionNumber: (newest.data?.versionNumber ?? 0) + 1,
    lines,
    /** By name, the archived ones included. */
    ingredients: ingredients.data ?? [],
    isLoading: isLoading(newest) || isLoading(ingredients),
    hasFailed: hasFailed(newest) || hasFailed(ingredients),
    isRetrying: newest.isFetching || ingredients.isFetching,
    retry,
    titleRef,
    isDirty,
    isSaving,
    failure,
    canManage,
    lacksOutlets,
    isLocked: readOnlyReason(intl, session) !== undefined,
    check,
    save,
  };
}
