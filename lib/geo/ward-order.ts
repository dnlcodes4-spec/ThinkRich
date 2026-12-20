// The order wards are listed in. The database sorts by spelling, which puts
// "Ward 10" before "Ward 2" and "IX" before "V". Here numbers sort by value,
// whether written as digits, Roman numerals or "Eight (8)"; everything else
// stays alphabetical.

// Whole words only, so "Ikeja" and "Vom" are left alone. Not in quotes either:
// Ikire 'A' to 'K' are letters, and 'I' belongs between 'H' and 'J'.
const ROMAN_WORD = /(?<![\p{L}\p{N}'"‘“])[ivx]+(?![\p{L}\p{N}'"’”])/giu;
const VALID_ROMAN = /^x{0,3}(?:ix|iv|v?i{0,3})$/i;
const DIGIT: Record<string, number> = { i: 1, v: 5, x: 10 };

function romanValue(numeral: string): number {
  const values = [...numeral.toLowerCase()].map((c) => DIGIT[c]);
  return values.reduce((sum, v, n) => (v < (values[n + 1] ?? 0) ? sum - v : sum + v), 0);
}

const WORDS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
// "Eight (8)", and "Rumuwoji (Two)".
const WORD_THEN_DIGITS = new RegExp(`^(?:${WORDS.join("|")})\\s*\\((\\d+)\\)$`, "i");
const WORD_IN_BRACKETS = new RegExp(`\\((${WORDS.join("|")})\\)`, "gi");

function sortKey(name: string): string {
  return name
    .trim()
    .replace(WORD_THEN_DIGITS, "$1")
    .replace(WORD_IN_BRACKETS, (_, word: string) => `(${WORDS.indexOf(word.toLowerCase()) + 1})`)
    .replace(ROMAN_WORD, (m) => (VALID_ROMAN.test(m) ? String(romanValue(m)) : m));
}

const collator = new Intl.Collator("en", { numeric: true });

/** A sorted copy. Names that compare equal keep a fixed order by spelling. */
export function sortWards<T extends { name: string }>(wards: readonly T[]): T[] {
  return wards
    .map((ward) => ({ ward, key: sortKey(ward.name) }))
    .sort((a, b) => collator.compare(a.key, b.key) || collator.compare(a.ward.name, b.ward.name))
    .map(({ ward }) => ward);
}
