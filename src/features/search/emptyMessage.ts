/**
 * What the results list says when it has nothing to show. "Searching…" only
 * while an answer can still come: once the players' search or the opening
 * table has failed, it says which, rather than waiting for good or calling
 * a search it couldn't make empty.
 */
export const emptyMessage = ({
  query,
  searching,
  playersFailed,
  openingsFailed,
}: {
  query: string;
  /** The players' answer or the opening table is still on its way */
  searching: boolean;
  playersFailed: boolean;
  openingsFailed: boolean;
}): string => {
  if (searching) return "Searching…";
  if (playersFailed) return "Couldn't search players. Check your connection and try again.";
  if (openingsFailed) return "Couldn't search openings. Check your connection and try again.";
  return `Nothing found for “${query}”.`;
};
