/**
 * String capitalization utility.
 *
 * Capitalizes a specific character position (default: the first letter)
 * within each word of a string, without altering the remaining characters.
 */


/**
 * Capitalize the character at the given index in every space-separated word.
 * A negative `letter` is resolved from the end of EACH word independently (e.g. `-1`
 * targets every word's last character): the rebase reads through a per-word local, so
 * the parameter is never mutated across words (docs/issues/0011 P1 — it used to leak
 * the first word's resolved index into every later word). Empty words are unchanged.
 * @param value - The input string.
 * @param letter - Zero-based character index to capitalize. Defaults to `0`. Negative values count from the end.
 * @returns The string with the targeted character uppercased in each word.
 */
export const stringCapitalize = (value: string, letter = 0) => {
    const array = value.split(' ').map((entry) => {
        if (!entry) return entry;
        const length = entry.length;
        // Resolve the negative index per word through a local `pos`: `letter` stays pristine
        // so every word rebases from its own length (the old `letter += length` mutated the
        // parameter and only rebased the FIRST word — docs/issues/0011 P1).
        const pos = letter < 0 ? letter + length : letter;
        return entry.slice(0, pos) + entry.charAt(pos).toUpperCase() + entry.slice(pos + 1);
    });
    return array.join(' ');
};
