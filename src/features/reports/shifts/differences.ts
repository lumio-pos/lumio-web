/** What the list can be filtered by. A shift without a count is in neither. */
export const differences = ["some", "none"] as const;
export type Difference = (typeof differences)[number];
