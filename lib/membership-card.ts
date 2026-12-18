import { readFile } from "node:fs/promises";
import path from "node:path";

// Membership card composition (T-048, CR-0009 §3.5).
//
// The client supplied the artwork; we only fill it in. The blank PNG is embedded
// as a data URI inside an SVG and the six fields are drawn on top, so the output
// is a single self-contained file with no runtime image dependency and no native
// image library to install.
//
// It is rendered SERVER-SIDE and served through an authorized route. Doing it in
// the browser would mean shipping the blank template plus the member's data to
// the client, which makes forging a card trivial: anyone could redraw the same
// template with any name on it and it would be pixel-identical to a real one.

/** Natural size of the supplied artwork, in px. */
export const CARD_WIDTH = 1841;
export const CARD_HEIGHT = 1161;

export type CardData = {
  fullName: string;
  gender: string | null;
  stateName: string;
  lgaName: string;
  /** The ward's name as the member chose it (CR-0027). Not `wards.ward_number`. */
  wardName: string;
  membershipNumber: string;
};

let blankCache: string | null = null;

async function blankTemplateDataUri(): Promise<string> {
  if (blankCache) return blankCache;
  const file = path.join(process.cwd(), "public", "cards", "membership-card-blank.png");
  const bytes = await readFile(file);
  blankCache = `data:image/png;base64,${bytes.toString("base64")}`;
  return blankCache;
}

// SVG is XML: an unescaped & or < in a member's name would produce a corrupt
// document rather than a wrong-looking card, so this is correctness, not polish.
function xml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Field geometry, MEASURED off the blank PNG (glyph bands scanned per row and
// per column) rather than eyeballed. Re-measure if the client supplies new
// artwork; the numbers below are the only thing tying text to the image.
//
// Label right edges are recorded per row; values start on one shared column
// clear of the widest (see VALUE_X below for why).
//
//   label            baseline   right edge
//   NAME:            243        1010
//   GENDER:          371        1105
//   STATE:           504        1017
//   L.G:             637         898
//   WARD:            770        1022
const LABEL_END_X = [1010, 1105, 1017, 898, 1022];
const ROWS_Y = [243, 371, 504, 637, 770];
const ROW_FONT = 62;
// Every value starts on ONE shared column, just clear of the widest label
// (GENDER:). CR-0027 design review, 2026-12-18: values starting after their own
// labels (as the client's filled sample did) left the left edges ragged, which
// read as misaligned once values were set at one size. The cost, accepted: a
// wider gap after short labels such as "L.G:".
export const VALUE_X = Math.max(...LABEL_END_X) + 60;

// Right-hand limit: the card edge, kept clear of the watermark.
const VALUE_LIMIT_X = CARD_WIDTH - 70;

// Code strip, measured off the client's FILLED sample rather than guessed, so the
// number is set the way they set it: TWO lines at full size, not one shrunken
// line. Their sample renders "TWM-OG-" above "01-000001" at baselines 1009 and
// 1064 (cap height ~43px, so ~58px type).
//
// The x was found by DIFFERENCING the filled sample against the blank, keeping
// only pixels white in one and not the other. Scanning the filled sample alone
// gave x=180, which is the vertical white "Code" label that exists in both, and
// positioning the number there put it straight through that label.
// The number itself spans x=253 to x=588.
//
// The strip carries a vertical divider at x=643. Fitting the whole number on one
// line inside that box forced it down to 35px, which is legible but noticeably
// smaller than the artwork intends. Splitting on the membership number's own
// structure keeps it large AND inside the box.
const CODE_X = 253;
const CODE_LINE_Y = [1009, 1064];
const CODE_SINGLE_Y = 1040;
const CODE_FONT = 58;
const CODE_DIVIDER_X = 643;
const CODE_MAX_W = CODE_DIVIDER_X - CODE_X - 20;

/**
 * Split a membership number across the two lines the artwork expects.
 *
 * The format is TWM-<STATE>-<LGA>-<seq> (0007), and the client's sample breaks it
 * after the state segment. Partner numbers (0047) carry one more segment,
 * TWM-<PARTNER>-<STATE>-<LGA>-<seq>, and break at the same place: before the
 * last two segments (review F7 item 3; they used to fall back to one shrunken
 * line). Anything else falls back to a single fitted line rather than being
 * split at an arbitrary point.
 */
export function splitMembershipNumber(value: string): [string, string] | null {
  const parts = value.split("-");
  if (parts.length !== 4 && parts.length !== 5) return null;
  if (parts[0] !== "TWM" || !/^\d+$/.test(parts[parts.length - 1])) return null;
  const head = parts.slice(0, -2).join("-");
  const tail = parts.slice(-2).join("-");
  return [`${head}-`, tail];
}

// Width per character as a fraction of font size (CR-0027 / T-113).
//
// This used to be one flat 0.5 for every character. That holds for mixed-case
// text but not for capitals, which are ~0.7: a 53-character ward name in
// capitals was judged to fit and ran off the card. These are the Helvetica Bold
// advance widths (Adobe AFM, per 1000 em). Arial and Liberation Sans are metric-
// compatible with Helvetica, so the same table holds on Windows and Linux. A
// browser render of all 8,797 real ward names confirmed the estimate never
// undershoots by more than SANS_SAFETY.
const HELVETICA_BOLD: Record<string, number> = {
  " ": 278, "!": 333, '"': 474, "#": 556, $: 556, "%": 889, "&": 722, "'": 238,
  "(": 333, ")": 333, "*": 389, "+": 584, ",": 278, "-": 333, ".": 278, "/": 278,
  "0": 556, "1": 556, "2": 556, "3": 556, "4": 556, "5": 556, "6": 556, "7": 556,
  "8": 556, "9": 556, ":": 333, ";": 333, "<": 584, "=": 584, ">": 584, "?": 611,
  "@": 975, A: 722, B: 722, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278,
  J: 556, K: 722, L: 611, M: 833, N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667,
  T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611, "[": 333, "\\": 278,
  "]": 333, _: 556, "`": 333, a: 556, b: 611, c: 556, d: 611, e: 556, f: 333,
  g: 611, h: 611, i: 278, j: 278, k: 556, l: 278, m: 889, n: 611, o: 611, p: 611,
  q: 611, r: 389, s: 556, t: 333, u: 611, v: 556, w: 778, x: 556, y: 556, z: 500,
};
// Anything outside the table (accented letters, other scripts) is measured as a
// wide capital, so an unknown character can only make us shrink more, never less.
const UNKNOWN_WIDTH = 778;
// Renderers differ by a few percent (Helvetica Neue vs Arial, hinting). Chrome on
// macOS measured up to 2.7% wider than the table (capital I, M), so 7% covers it.
const SANS_SAFETY = 1.07;

/** Width of `value` in em for the card's bold sans, with a safety margin. */
export function sansEm(value: string): number {
  let units = 0;
  for (const ch of value) units += HELVETICA_BOLD[ch] ?? UNKNOWN_WIDTH;
  return (units / 1000) * SANS_SAFETY;
}

const MONO_RATIO = 0.62;

/** Smallest the membership number shrinks before it is truncated instead. */
const MIN_CODE_FONT = 30;

type Fitted = { fontSize: number; text: string; textLength?: number };

/** Em width of a string: a flat per-character ratio, or a measuring function. */
type Measure = number | ((value: string) => number);
const emOf = (measure: Measure, value: string) =>
  typeof measure === "number" ? value.length * measure : measure(value);

/**
 * Fit a value into `maxWidth` (CR-0009 follow-up: long names must not overflow
 * the card or run over the watermark).
 *
 * Three stages, in order of how well they preserve the value:
 *   1. Use the full size if it already fits.
 *   2. Shrink the font until it fits, down to a floor that is still legible in
 *      print. This handles every realistic Nigerian name.
 *   3. Only past that floor, truncate with an ellipsis.
 *
 * TRUNCATION IS THE GUARANTEE, not `textLength`. The first version of this relied
 * on `textLength` + `lengthAdjust` to compress overlong text, which is valid SVG
 * and which browsers honour, but the macOS renderer ignored it outright and the
 * name ran off the card. Members download this file and open it in whatever they
 * have, so correctness cannot depend on optional renderer features. `textLength`
 * is still emitted when we truncate, so renderers that do honour it land exactly
 * on the boundary, but the output is already within budget without it.
 */
export function fitText(
  value: string,
  maxWidth: number,
  baseFont: number,
  minFont: number,
  measure: Measure,
): Fitted {
  const em = emOf(measure, value);
  if (em * baseFont <= maxWidth) return { fontSize: baseFont, text: value };

  const scaled = Math.floor(maxWidth / em);
  if (scaled >= minFont) return { fontSize: scaled, text: value };

  return { fontSize: minFont, text: truncateToWidth(value, maxWidth, minFont, measure), textLength: maxWidth };
}

// Longest prefix that fits with an ellipsis, cut at a word boundary when one
// keeps most of the line (so "…Ogugu Igbos…" becomes "…Ogugu…").
function truncateToWidth(value: string, maxWidth: number, font: number, measure: Measure): string {
  const chars = [...value];
  let n = chars.length;
  while (n > 1 && emOf(measure, chars.slice(0, n).join("").trimEnd() + "\u2026") * font > maxWidth) n--;
  const hard = chars.slice(0, Math.max(1, n)).join("").trimEnd();
  const boundary = Math.max(hard.lastIndexOf(" "), hard.lastIndexOf("/"), hard.lastIndexOf("-"));
  const cut = boundary >= hard.length * 0.6 ? hard.slice(0, boundary).trimEnd() : hard;
  return (cut || hard) + "\u2026";
}

// ---------------------------------------------------------------------------
// Value layout (CR-0027 design review, 2026-12-18).
//
// Three rules, so the card reads as one set rather than five separately sized
// lines:
//   1. Every value on a card is set at ONE size, VALUE_FONT unless the card
//      can't hold it. Rows do not shrink on their own; a value that doesn't fit
//      WRAPS onto balanced lines instead (see layoutCard).
//   2. Every value is centred on its label's cap height, not hung from the
//      label's baseline, so a wrapped value straddles the label evenly.
//   3. A row may only use the vertical space its neighbours leave free, so a
//      wrapped row can never run into the row above or below it.
// Only when a value cannot fit even on MAX_LINES lines does the card's one size
// come down, for every row together, to MIN_VALUE_FONT at most; past that the
// value is truncated at a word.
// ---------------------------------------------------------------------------

/** The one size every value is set at. */
export const VALUE_FONT = 50;
const MIN_VALUE_FONT = 34;
const MAX_LINES = 3;
const LINE_GAP = 1.22; // baseline to baseline, in font sizes
const CAP = 0.72; // cap height, in font sizes
const DESCENDER = 0.22;
const ROW_PAD = 18; // clear space kept between neighbouring rows

// The middle of each label's capitals: the line every value is centred on.
const LABEL_CAP = CAP * ROW_FONT;
const LABEL_MID = ROWS_Y.map((y) => y - LABEL_CAP / 2);
// Outer limits of the value area: the top of the gold panel above NAME, and the
// faded "THINK-WINNERS" watermark text below WARD (from ~y835), kept 10px clear.
const AREA_TOP = 150;
const AREA_BOTTOM = 825;

export type ValueLayout = { fontSize: number; lines: string[]; baselines: number[] };
/** @deprecated kept for the ward tests; same shape without baselines. */
export type WardLayout = { fontSize: number; lines: string[] };

// A token that must stay with the word before it: a roman numeral or number
// ("URBAN II", "Ward 12"), a single character, or "&".
const CLINGS = /^(?:[IVXLC]+|\d+[A-Za-z]?|.|&)[,)]*$/;

/**
 * Every index a value may break at, with a penalty steering toward the break a
 * person would choose. The value's own separators ("/", " - ", ",") are free; a
 * bare space costs a little; "URBAN II" or "Phase I & II" never split.
 */
function breakPoints(value: string): { at: number; penalty: number }[] {
  const out: { at: number; penalty: number }[] = [];
  for (let i = 1; i < value.length; i++) {
    const prev = value[i - 1];
    if (prev !== " " && prev !== "/") continue;
    if (prev === " " && value[i] === "-") continue; // break after " -", not before it
    const first = value.slice(0, i).trimEnd();
    const rest = value.slice(i).trimStart();
    if (!first || !rest) continue;
    const nextToken = rest.split(/[\s/]/)[0];
    const lastToken = first.split(/[\s/]/).pop() ?? "";
    if (CLINGS.test(nextToken) || lastToken === "&") continue;
    const atSeparator = prev === "/" || /[/,-]$/.test(first);
    out.push({ at: i, penalty: atSeparator ? 0 : 0.12 });
  }
  return out;
}

function splitAt(value: string, cuts: number[]): string[] {
  const bounds = [0, ...cuts, value.length];
  return bounds.slice(1).map((end, i) => value.slice(bounds[i], end).trim());
}

/** Baselines for `n` lines at `font`, centred on `mid`. One line at full size sits on the label's own baseline. */
function centredBaselines(n: number, font: number, mid: number): number[] {
  const gap = font * LINE_GAP;
  const first = mid + (CAP * font) / 2 - ((n - 1) * gap) / 2;
  return Array.from({ length: n }, (_, i) => Math.round(first + i * gap));
}

/** Largest font at which `n` centred lines fit between `top` and `bottom`. */
function verticalCap(n: number, mid: number, top: number, bottom: number): number {
  const half = ((n - 1) * LINE_GAP) / 2;
  return Math.floor(Math.min((mid - top) / (CAP / 2 + half), (bottom - mid) / (CAP / 2 + DESCENDER + half)));
}

/** The best way to set `value` on exactly `n` lines: balanced, at natural breaks. */
function bestSplit(value: string, n: number): { lines: string[]; widest: number; penalty: number } | null {
  if (n === 1) return { lines: [value], widest: sansEm(value), penalty: 0 };
  const points = breakPoints(value);
  let best: { lines: string[]; widest: number; penalty: number; score: number } | null = null;
  const consider = (cuts: { at: number; penalty: number }[]) => {
    const lines = splitAt(value, cuts.map((c) => c.at));
    const widest = Math.max(...lines.map(sansEm));
    // Lines should be of a piece: one far shorter than the widest ("OSSAH/" or
    // "NORTH" alone) reads as a stray fragment, wherever it falls.
    const stray = lines.filter((l) => sansEm(l) < widest * 0.55).length * 0.15;
    const penalty = cuts.reduce((sum, c) => sum + c.penalty, 0) + stray;
    const score = widest * (1 + penalty);
    if (!best || score < best.score) best = { lines, widest, penalty, score };
  };
  for (let i = 0; i < points.length; i++) {
    if (n === 2) consider([points[i]]);
    else for (let j = i + 1; j < points.length; j++) consider([points[i], points[j]]);
  }
  return best;
}

/**
 * Lay one value out in its row: at VALUE_FONT on as few lines as it needs, or,
 * if even MAX_LINES won't hold it, at the largest smaller size that does.
 */
export function layoutValue(
  value: string,
  maxWidth: number,
  mid: number,
  top: number,
  bottom: number,
  font = VALUE_FONT,
): ValueLayout {
  type Option = { lines: string[]; size: number; penalty: number };
  const options: Option[] = [];
  for (let n = 1; n <= MAX_LINES; n++) {
    const split = bestSplit(value, n);
    if (!split) continue;
    const size = Math.min(font, Math.floor(maxWidth / split.widest), verticalCap(n, mid, top, bottom));
    options.push({ lines: split.lines, size, penalty: split.penalty });
  }
  // Fewest lines that reach the full size; otherwise the largest size, then fewest lines.
  const full = options.find((o) => o.size >= font);
  const chosen =
    full ??
    options.reduce<Option | null>((b, o) => (!b || o.size * (1 - o.penalty / 2) > b.size * (1 - b.penalty / 2) ? o : b), null);

  if (chosen && chosen.size >= MIN_VALUE_FONT) {
    const size = Math.min(font, chosen.size);
    return { fontSize: size, lines: chosen.lines, baselines: centredBaselines(chosen.lines.length, size, mid) };
  }

  // Longer than anything on record: fill lines at the floor, truncate the last.
  const size = MIN_VALUE_FONT;
  const maxN = Math.max(1, [3, 2, 1].find((n) => verticalCap(n, mid, top, bottom) >= size) ?? 1);
  const lines: string[] = [];
  let rest = value;
  while (lines.length < maxN - 1 && sansEm(rest) * size > maxWidth) {
    const fits = breakPoints(rest).filter((p) => sansEm(rest.slice(0, p.at).trim()) * size <= maxWidth);
    if (!fits.length) break;
    const at = fits[fits.length - 1].at;
    lines.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  lines.push(sansEm(rest) * size <= maxWidth ? rest : truncateToWidth(rest, maxWidth, size, sansEm));
  return { fontSize: size, lines, baselines: centredBaselines(lines.length, size, mid) };
}

/** Extent of a laid-out value: top of its first line's capitals to its last line's descenders. */
function extent(l: ValueLayout): [number, number] {
  return [l.baselines[0] - CAP * l.fontSize, l.baselines[l.baselines.length - 1] + DESCENDER * l.fontSize];
}

/**
 * Lay out all five rows. Pass 1 gives each row the space down to its
 * neighbours' LABELS. If two neighbours then both wrap into the gap between
 * them, pass 2 splits that gap at its midpoint and lays both out again.
 */
export function layoutRows(values: string[], font = VALUE_FONT): (ValueLayout | null)[] {
  const n = values.length;
  const maxW = VALUE_LIMIT_X - VALUE_X;
  const labelTop = (i: number) => ROWS_Y[i] - LABEL_CAP;
  const labelBottom = (i: number) => ROWS_Y[i] + DESCENDER * ROW_FONT;
  const tops = values.map((_, i) => (i === 0 ? AREA_TOP : labelBottom(i - 1) + ROW_PAD));
  const bottoms = values.map((_, i) => (i === n - 1 ? AREA_BOTTOM : labelTop(i + 1) - ROW_PAD));
  const run = () =>
    values.map((v, i) => (v ? layoutValue(v, maxW, LABEL_MID[i], tops[i], bottoms[i], font) : null));

  let rows = run();
  for (let pass = 0; pass < 3; pass++) {
    let clash = false;
    for (let i = 0; i < n - 1; i++) {
      const a = rows[i], b = rows[i + 1];
      if (!a || !b) continue;
      if (extent(a)[1] + ROW_PAD > extent(b)[0]) {
        const split = (LABEL_MID[i] + LABEL_MID[i + 1]) / 2;
        bottoms[i] = Math.min(bottoms[i], split - ROW_PAD / 2);
        tops[i + 1] = Math.max(tops[i + 1], split + ROW_PAD / 2);
        clash = true;
      }
    }
    if (!clash) break;
    rows = run();
  }
  return rows;
}

/**
 * The card's layout: every row at ONE size. Start at VALUE_FONT; if any row
 * can't fit at the current size even wrapped, drop the whole card to the size
 * that row managed and lay out again. Ordinary long names wrap and stay full
 * size; only a card with an extreme value gets smaller, and then all of it.
 */
export function layoutCard(values: string[]): (ValueLayout | null)[] {
  let size = VALUE_FONT;
  for (;;) {
    const rows = layoutRows(values, size);
    const smallest = Math.min(...rows.map((r) => (r ? r.fontSize : size)));
    if (smallest >= size || size <= MIN_VALUE_FONT) return rows;
    size = Math.max(MIN_VALUE_FONT, smallest);
  }
}

/** The WARD row on its own, as the card lays it out (kept for tests and callers). */
export function wardLines(value: string, maxWidth: number, baseFont = VALUE_FONT): WardLayout {
  const i = 4;
  const top = ROWS_Y[3] + DESCENDER * ROW_FONT + ROW_PAD;
  const l = layoutValue(value, maxWidth, LABEL_MID[i], top, AREA_BOTTOM, baseFont);
  return { fontSize: l.fontSize, lines: l.lines };
}

function cardValues(data: CardData): string[] {
  return [
    data.fullName,
    data.gender ? data.gender[0].toUpperCase() + data.gender.slice(1) : "",
    data.stateName,
    data.lgaName,
    data.wardName,
  ];
}

function textEl(x: number, y: number, cls: string, fit: Fitted): string {
  const length = fit.textLength
    ? ` textLength="${fit.textLength}" lengthAdjust="spacingAndGlyphs"`
    : "";
  return `<text x="${x}" y="${y}" class="${cls}" font-size="${fit.fontSize}"${length}>${xml(fit.text)}</text>`;
}

export function renderCardSvg(data: CardData, blankDataUri: string): string {
  const values = cardValues(data);
  const rows = layoutCard(values).flatMap((l) =>
    l ? l.lines.map((line, j) => textEl(VALUE_X, l.baselines[j], "v", { fontSize: l.fontSize, text: line })) : [],
  );
  const rowsSvg = rows.join("\n    ");

  const split = splitMembershipNumber(data.membershipNumber);
  const code = split
    ? split
        .map((line, i) =>
          textEl(CODE_X, CODE_LINE_Y[i], "code", fitText(line, CODE_MAX_W, CODE_FONT, MIN_CODE_FONT, MONO_RATIO)),
        )
        .join("\n  ")
    : textEl(
        CODE_X,
        CODE_SINGLE_Y,
        "code",
        fitText(data.membershipNumber, CODE_MAX_W, CODE_FONT, MIN_CODE_FONT, MONO_RATIO),
      );

  // The membership number sits in the dark footer strip, beside the "Code" label.
  // Font sizes are per-element (set by fitText) rather than in the stylesheet, so
  // one long field shrinks alone instead of dragging the others down with it.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}">
  <style>
    .v { font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; font-weight: 700; fill: #3f3f46; }
    .code { font-family: "Courier New", Courier, monospace; font-weight: 700; fill: #ffffff; letter-spacing: 1px; }
  </style>
  <image href="${blankDataUri}" x="0" y="0" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" />
  <g>
    ${rowsSvg}
  </g>
  ${code}
</svg>`;
}

export async function buildMembershipCard(data: CardData): Promise<string> {
  return renderCardSvg(data, await blankTemplateDataUri());
}

/** Filename a member gets when they download. Safe for any filesystem. */
export function cardFileName(membershipNumber: string): string {
  return `${membershipNumber.replace(/[^A-Za-z0-9-]/g, "")}-membership-card.svg`;
}
