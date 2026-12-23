import * as v from "valibot";

// For the `validateSearch` of a page. What does not fit counts as not there, and
// the router takes it off the address.
function param<Schema extends v.GenericSchema>(schema: Schema) {
  return v.fallback(v.optional(schema), undefined);
}

/** The ids of the API are in lowercase, and the pages compare them as texts. */
export const idParam = param(v.pipe(v.string(), v.uuid(), v.toLowerCase()));

/** The page of a list, from the second on. The first one is the list itself. */
export const pageParam = param(
  v.pipe(v.number(), v.safeInteger(), v.minValue(2)),
);

/**
 * What a list is searched for. The router reads the digits of a barcode in
 * `?search=8991234` as a number.
 */
export const textParam = param(
  v.pipe(
    v.union([v.string(), v.number()]),
    // The API takes no more than 120 characters.
    v.transform((text) => [...String(text)].slice(0, 120).join("").trim()),
    v.minLength(1),
  ),
);

/** One of a few words, such as the status that a list is filtered by. */
export function choiceParam<const Choice extends string>(...choices: Choice[]) {
  return param(v.picklist(choices));
}
