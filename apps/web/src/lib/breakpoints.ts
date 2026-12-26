/** Below this width the holdings become cards: a table's money columns would sit off the screen. */
export const NARROW_SCREEN_QUERY = '(max-width: 699px)';

/** Below this width the transaction history is cards: its table would push the total and the row's buttons off screen. */
export const HISTORY_CARDS_QUERY = '(max-width: 999px)';

/**
 * Below this width a comparison of four homes has no room for a column of row names, nor for a currency beside every
 * amount. `profile.css` has its rules at the same width.
 */
export const COMPARISON_NARROW_QUERY = '(max-width: 767px)';

/** A mouse, and room for a boat to sail: where the sea behind the way in can be played. */
export const ROOM_TO_SAIL_QUERY = '(pointer: fine) and (min-width: 900px) and (min-height: 700px)';
