import * as v from "valibot";

// Looser than the server on purpose. Valibot's email() and rfcEmail() refuse
// addresses the server takes, or let through a domain without a dot.
const emailShape = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Texts = { empty: string; malformed: string };

/** The rules of the server for an email. Each form brings its own texts. */
export function emailAddress({ empty, malformed }: Texts) {
  return v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty(empty),
    // One check, because Valibot goes on after a failed one, and the expression
    // takes minutes for a very long text.
    v.check(
      (email) => email.length <= 254 && emailShape.test(email),
      malformed,
    ),
  );
}
