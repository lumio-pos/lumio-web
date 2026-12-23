import { defineMessages, FormattedMessage } from "react-intl";
import emptySearch from "../../../assets/empty-search.svg";
import { Button } from "../button/button.tsx";
import { EmptyState } from "./empty-state.tsx";

const messages = defineMessages({
  clear: { id: "ui.noResults.clear", defaultMessage: "Hapus filter" },
});

type NoResultsProps = {
  title: string;
  description: string;
  /**
   * Takes all filters off. The button goes away with them, so the page also
   * moves the focus to its title.
   */
  onClear: () => void;
};

/** Takes the place of the rows that the filters of a list leave out. */
export function NoResults({ title, description, onClear }: NoResultsProps) {
  return (
    <EmptyState
      illustration={emptySearch}
      title={title}
      headingLevel={2}
      description={description}
      action={
        <Button variant="secondary" onPress={onClear}>
          <FormattedMessage {...messages.clear} />
        </Button>
      }
    />
  );
}
