import * as v from "valibot";

type LengthTexts = { tooShort: string; tooLong: string };

/** What the API takes as a new password. Blanks count, also at the ends. */
export function newPassword({ tooShort, tooLong }: LengthTexts) {
  return v.pipe(
    v.string(),
    v.minCodePoints(8, tooShort),
    v.maxCodePoints(128, tooLong),
  );
}

/** Goes in a pipe after the object with the fields `password` and `repeat`. */
export function samePassword(different: string) {
  return v.forward(
    v.check(
      ({ password, repeat }: { password: string; repeat: string }) =>
        repeat !== "" && repeat === password,
      different,
    ),
    ["repeat"],
  );
}
