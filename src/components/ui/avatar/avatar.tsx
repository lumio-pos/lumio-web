import styles from "./avatar.module.css";

type AvatarProps = {
  /** An email stands in for a name that nobody knows. */
  name: string;
  /** 32 in a row, 40 in the head of a record. */
  size: 32 | 40;
};

/** Only for the eyes: the name stands beside it. */
export function Avatar({ name, size }: AvatarProps) {
  return (
    <span
      aria-hidden
      className={`${size === 40 ? "lumio-text-label" : "lumio-text-caption"} ${styles.avatar}`}
      style={{ width: size, height: size }}
    >
      {initials(name)}
    </span>
  );
}

/** Of the first and the last word. An email is one word and gives one letter. */
function initials(name: string): string {
  const words = name.split(" ");
  const ends = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return ends
    .map((word) => [...word][0])
    .join("")
    .toUpperCase();
}
