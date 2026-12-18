import { describe, it, expect } from "vitest";
import {
  renderCardSvg,
  cardFileName,
  fitText,
  sansEm,
  wardLines,
  VALUE_FONT,
  VALUE_X,
  splitMembershipNumber,
  CARD_WIDTH,
  CARD_HEIGHT,
} from "./membership-card";

const BLANK = "data:image/png;base64,AAAA";

const base = {
  fullName: "Okesooto Olanrewaju",
  gender: "male",
  stateName: "Oyo",
  lgaName: "Ibadan South-West",
  wardName: "Ake III",
  membershipNumber: "TWM-OG-01-000001",
};

describe("renderCardSvg", () => {
  it("draws all six fields onto the supplied artwork", () => {
    const svg = renderCardSvg(base, BLANK);
    expect(svg).toContain("Okesooto Olanrewaju");
    expect(svg).toContain("Male");
    expect(svg).toContain("Oyo");
    expect(svg).toContain("Ibadan South-West");
    expect(svg).toContain(">Ake III<");
    // The number is set across two lines (see "code strip layout"), so it is no
    // longer one contiguous string in the output.
    expect(svg).toContain(">TWM-OG-<");
    expect(svg).toContain(">01-000001<");
    expect(svg).toContain(BLANK);
  });

  it("keeps the artwork's natural size, so print scaling stays predictable", () => {
    const svg = renderCardSvg(base, BLANK);
    expect(svg).toContain(`width="${CARD_WIDTH}"`);
    expect(svg).toContain(`height="${CARD_HEIGHT}"`);
    expect(svg).toContain(`viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}"`);
  });

  it("escapes XML, so a name with & or < cannot corrupt the document", () => {
    const svg = renderCardSvg({ ...base, fullName: 'Ade & <b>"x"' }, BLANK);
    expect(svg).toContain("Ade &amp; &lt;b&gt;&quot;x&quot;");
    expect(svg).not.toContain("<b>");
  });

  it("title-cases the gender the enum stores lowercase", () => {
    expect(renderCardSvg({ ...base, gender: "female" }, BLANK)).toContain(">Female<");
  });

  it("leaves the GENDER line blank rather than printing 'null'", () => {
    const svg = renderCardSvg({ ...base, gender: null }, BLANK);
    expect(svg).not.toContain("null");
    expect(svg).toContain("Okesooto Olanrewaju");
  });
});

describe("cardFileName", () => {
  it("names the file after the membership number", () => {
    expect(cardFileName("TWM-OG-01-000001")).toBe("TWM-OG-01-000001-membership-card.svg");
  });

  it("strips anything that could escape a directory or break a filesystem", () => {
    expect(cardFileName("../../etc/passwd")).toBe("etcpasswd-membership-card.svg");
  });
});

describe("fitText", () => {
  const MAX = 600;
  const BASE = 62;
  const MIN = 34;
  const RATIO = 0.56;

  it("leaves a value that already fits completely alone", () => {
    expect(fitText("Oyo", MAX, BASE, MIN, RATIO)).toEqual({ fontSize: BASE, text: "Oyo" });
  });

  it("shrinks the font for a value that would overflow", () => {
    const fit = fitText("Oluwadamilare Chukwuemeka", MAX, BASE, MIN, RATIO);
    expect(fit.fontSize).toBeLessThan(BASE);
    expect(fit.fontSize).toBeGreaterThanOrEqual(MIN);
    expect(fit.textLength).toBeUndefined();
  });

  it("truncates rather than shrinking past the floor", () => {
    const absurd = "Oluwadamilareoluwa Chukwuemeka-Adeyemi Oluwaseunfunmi Babatunde";
    const fit = fitText(absurd, MAX, BASE, MIN, RATIO);
    expect(fit.fontSize).toBe(MIN);
    expect(fit.text.length).toBeLessThan(absurd.length);
    expect(fit.text.endsWith("\u2026")).toBe(true);
    // textLength is emitted too, but truncation is what actually guarantees fit:
    // the macOS renderer ignores textLength entirely.
    expect(fit.textLength).toBe(MAX);
  });

  it("the RETURNED text fits the budget even if textLength is ignored", () => {
    for (let n = 1; n <= 200; n++) {
      const fit = fitText("W".repeat(n), MAX, BASE, MIN, RATIO);
      expect(fit.text.length * fit.fontSize * RATIO).toBeLessThanOrEqual(MAX + 0.001);
    }
  });

  it("never returns an empty value, however tight the budget", () => {
    const fit = fitText("Oluwadamilare Chukwuemeka Adeyemi", 40, BASE, MIN, RATIO);
    expect(fit.text.length).toBeGreaterThan(0);
  });
});

describe("renderCardSvg overflow handling", () => {
  it("truncates, at a word, only a value no layout could hold", () => {
    const absurd = Array.from({ length: 30 }, (_, i) => `Name${i}`).join(" ");
    const svg = renderCardSvg({ ...base, fullName: absurd }, BLANK);
    expect(svg).toContain("\u2026");
  });

  it("wraps a long name instead of shrinking it", () => {
    const svg = renderCardSvg({ ...base, fullName: "Adebayo Oluwaseun Ogunleye" }, BLANK);
    expect(svg).not.toContain(">Adebayo Oluwaseun Ogunleye<");
    expect(valueSizes(svg).every((n) => n === VALUE_FONT)).toBe(true);
  });
});

describe("splitMembershipNumber", () => {
  it("breaks after the LGA segment, the way the client's sample does", () => {
    expect(splitMembershipNumber("TWM-OG-01-000001")).toEqual(["TWM-OG-", "01-000001"]);
  });

  it("breaks a partner number at the same place, before the LGA segment", () => {
    expect(splitMembershipNumber("TWM-ABC-OY-10-000003")).toEqual(["TWM-ABC-OY-", "10-000003"]);
    expect(splitMembershipNumber("TWM-ABC-OY-10-000003")!.join("")).toBe("TWM-ABC-OY-10-000003");
  });

  it("refuses to split anything that is not a membership number", () => {
    expect(splitMembershipNumber("TWM-OG-000001")).toBeNull();
    expect(splitMembershipNumber("SOMETHINGELSE")).toBeNull();
    expect(splitMembershipNumber("TWM-OG-01-000001-X")).toBeNull();
  });

  it("rejoins to the original, so no character is lost in the break", () => {
    const n = "TWM-FC-31-004821";
    expect(splitMembershipNumber(n)!.join("")).toBe(n);
  });
});

describe("code strip layout", () => {
  it("sets a well-formed number on two lines at full size", () => {
    const svg = renderCardSvg(base, BLANK);
    expect(svg).toContain('>TWM-OG-<');
    expect(svg).toContain('>01-000001<');
    // Both lines keep the artwork's size rather than shrinking to fit one line.
    expect(svg).toMatch(/font-size="58"[^>]*>TWM-OG-</);
  });

  it("clears the 'Code' label rather than printing over it", () => {
    const svg = renderCardSvg(base, BLANK);
    const xs = [...svg.matchAll(/<text x="(\d+)"[^>]*class="code"/g)].map((m) => Number(m[1]));
    expect(xs.length).toBe(2);
    // The number begins at x=253 in the client's sample; the white "Code" label
    // sits to the left of it and must not be overlapped.
    for (const x of xs) expect(x).toBeGreaterThanOrEqual(253);
  });

  it("falls back to a single fitted line for an unexpected format", () => {
    const svg = renderCardSvg({ ...base, membershipNumber: "LEGACY0001" }, BLANK);
    const xs = [...svg.matchAll(/class="code"/g)];
    expect(xs.length).toBe(1);
    expect(svg).toContain("LEGACY0001");
  });
});

// CR-0027 / T-113. Ward names replace a 1-3 digit number, and real ones run to 58
// characters, 457 of them in capitals. These are the longest names in the live
// data (2026-12-17), used as fixtures so the guarantee is about real input.
const LONGEST_MIXED = "Somorika / Ogbe / Sasaro / Onumu / Eshawa / Ogugu Igboshi-"; // 58
const LONGEST_CAPS = "OSSAH/PALM/OGUTA/JOS - URBAN II PRIMARY UMUAHIA NORTH"; // 53
const CAPS_SHORT = "FORMER SECONDARY SCHOOL"; // 23, capitals

describe("sansEm (per-character width)", () => {
  it("measures capitals wider than lowercase, unlike a flat ratio", () => {
    expect(sansEm("OSSAH")).toBeGreaterThan(sansEm("ossah"));
  });

  it("measures narrow characters narrow", () => {
    expect(sansEm("IIII")).toBeLessThan(sansEm("WWWW") / 2);
  });

  it("never measures an unknown character as zero width", () => {
    expect(sansEm("\u00c9")).toBeGreaterThan(0.5); // É
    expect(sansEm("\u4e2d")).toBeGreaterThan(0.5);
  });
});

describe("wardLines (CR-0027)", () => {
  const MAX = 1841 - 70 - VALUE_X; // the value column's real width

  it("keeps a short ward on one line at full size", () => {
    const w = wardLines("Ake III", MAX);
    expect(w.lines).toEqual(["Ake III"]);
    expect(w.fontSize).toBe(VALUE_FONT);
  });

  it("wraps a long ward rather than shrinking it to an unreadable size", () => {
    for (const name of [LONGEST_MIXED, LONGEST_CAPS]) {
      const w = wardLines(name, MAX);
      expect(w.lines.length).toBeGreaterThan(1);
      expect(w.lines.length).toBeLessThanOrEqual(3);
      expect(w.fontSize).toBeGreaterThanOrEqual(40);
    }
  });

  it("keeps wrapped lines balanced: no stray fragment on any line", () => {
    for (const name of [LONGEST_MIXED, LONGEST_CAPS, "HEALTH CENTRE, IDUMU OGBONO/IDUMU ANIOCHA - SOUTH"]) {
      const lines = wardLines(name, MAX).lines;
      const widest = Math.max(...lines.map(sansEm));
      for (const l of lines) expect(sansEm(l)).toBeGreaterThanOrEqual(widest * 0.55);
    }
  });

  it("never splits a numeral from its word", () => {
    for (const line of wardLines(LONGEST_CAPS, MAX).lines) expect(line.startsWith("II ")).toBe(false);
    for (const line of wardLines("Isheri-Olowo-Ira/Shangisha/Magodo Phase I & II", MAX).lines) {
      expect(/^(I|&|II)\b/.test(line)).toBe(false);
    }
  });

  it("loses no character of any real ward name: the longest wraps whole", () => {
    for (const name of [LONGEST_MIXED, LONGEST_CAPS, CAPS_SHORT]) {
      const w = wardLines(name, MAX);
      expect(w.lines.join(" ").replace(/\s+/g, "")).toBe(name.replace(/\s+/g, ""));
    }
  });

  it("keeps every line inside the budget, capitals included", () => {
    for (const name of [LONGEST_MIXED, LONGEST_CAPS, CAPS_SHORT, "W".repeat(40)]) {
      const w = wardLines(name, MAX);
      for (const line of w.lines) expect(sansEm(line) * w.fontSize).toBeLessThanOrEqual(MAX);
    }
  });

  it("breaks only at a separator or a space, never mid-word", () => {
    for (const name of [LONGEST_MIXED, LONGEST_CAPS]) {
      let at = 0;
      for (const line of wardLines(name, MAX).lines.slice(0, -1)) {
        at = name.indexOf(line, at) + line.length;
        expect(/[\s/]/.test(name[at] ?? " ") || /[/-]$/.test(line)).toBe(true);
      }
    }
  });

  it("truncates only past anything real, and then at a word with an ellipsis", () => {
    const absurd = "Alpha Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliet Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey Xray Yankee Zulu";
    const w = wardLines(absurd, MAX);
    expect(w.lines.length).toBe(3);
    expect(w.lines[2].endsWith("\u2026")).toBe(true);
    for (const line of w.lines) expect(sansEm(line) * w.fontSize).toBeLessThanOrEqual(MAX);
  });
});

describe("renderCardSvg ward line", () => {
  it("sets a long ward as stacked lines that clear the rows around it", () => {
    const svg = renderCardSvg({ ...base, wardName: LONGEST_CAPS }, BLANK);
    const ward = textsAt(svg, VALUE_X).slice(-3).filter((t) => t.y > 680);
    expect(ward.length).toBeGreaterThan(1);
    for (let i = 1; i < ward.length; i++) expect(ward[i].y).toBeGreaterThan(ward[i - 1].y);
  });

  it("fits a capitals NAME by its real width", () => {
    const svg = renderCardSvg({ ...base, fullName: "OLUWADAMILARE CHUKWUEMEKA" }, BLANK);
    for (const t of textsAt(svg, VALUE_X)) expect(sansEm(t.text) * t.size).toBeLessThanOrEqual(1841 - 70 - VALUE_X);
  });
});

// The three layout rules (CR-0027 design review), checked on the hardest real
// combinations: a long name, the longest state, a long LGA and the worst wards.
const HARD = [
  base,
  { ...base, fullName: "Adebayo Oluwaseun Ogunleye" },
  { ...base, fullName: "OLUWADAMILARE CHUKWUEMEKA ADEYEMI", stateName: "Federal Capital Territory", lgaName: "MUNICIPAL AREA COUNCIL", wardName: LONGEST_CAPS },
  { ...base, fullName: "Chukwuemeka Oluwaseun Adebayo-Ogunleye", stateName: "Akwa Ibom", lgaName: "IBADAN SOUTH-WEST", wardName: LONGEST_MIXED },
];
const LABEL_BASE = [243, 371, 504, 637, 770];

/** The value lines belonging to row `i`: those nearer its label than any other. */
function rowLines(svg: string, i: number) {
  return textsAt(svg, VALUE_X).filter((t) => {
    const mid = t.y - 0.36 * t.size;
    const nearest = LABEL_BASE.map((b) => Math.abs(mid - (b - 22.3)));
    return nearest.indexOf(Math.min(...nearest)) === i;
  });
}

describe("card layout rules", () => {
  it("sets every value at one size", () => {
    for (const d of HARD) expect(new Set(valueSizes(renderCardSvg(d, BLANK))).size).toBe(1);
  });

  it("centres every value on its label's capitals", () => {
    for (const d of HARD) {
      const svg = renderCardSvg(d, BLANK);
      LABEL_BASE.forEach((_, i) => {
        const lines = rowLines(svg, i);
        if (!lines.length) return;
        const first = lines[0], last = lines[lines.length - 1];
        const mid = (first.y - 0.72 * first.size + last.y) / 2;
        expect(Math.abs(mid - (LABEL_BASE[i] - 0.36 * 62))).toBeLessThanOrEqual(1.5);
      });
    }
  });

  it("starts every value on the one shared column", () => {
    for (const d of HARD) {
      const xs = [...renderCardSvg(d, BLANK).matchAll(/<text x="(\d+)"[^>]*class="v"/g)].map((m) => Number(m[1]));
      expect(new Set(xs)).toEqual(new Set([VALUE_X]));
    }
  });

  it("keeps a wrapped ward clear of the watermark text", () => {
    for (const d of HARD) {
      const lines = rowLines(renderCardSvg(d, BLANK), 4);
      const last = lines[lines.length - 1];
      expect(last.y + 0.22 * last.size).toBeLessThanOrEqual(825);
    }
  });

  it("never lets one row's value run into the next row", () => {
    for (const d of HARD) {
      const svg = renderCardSvg(d, BLANK);
      const spans = LABEL_BASE.map((_, i) => {
        const lines = rowLines(svg, i);
        const top = lines.length ? lines[0].y - 0.72 * lines[0].size : LABEL_BASE[i] - 45;
        const bottom = lines.length ? lines[lines.length - 1].y + 0.22 * lines[0].size : LABEL_BASE[i] + 14;
        return [Math.min(top, LABEL_BASE[i] - 45), Math.max(bottom, LABEL_BASE[i] + 14)];
      });
      for (let i = 0; i < spans.length - 1; i++) expect(spans[i][1]).toBeLessThan(spans[i + 1][0]);
    }
  });

  it("keeps every line inside the card's right edge", () => {
    for (const d of HARD) {
      const svg = renderCardSvg(d, BLANK);
      for (const t of textsAt(svg, VALUE_X)) expect(VALUE_X + sansEm(t.text) * t.size).toBeLessThanOrEqual(1841 - 70);
    }
  });
});

function valueSizes(svg: string): number[] {
  return [...svg.matchAll(/class="v" font-size="(\d+)"/g)].map((m) => Number(m[1]));
}

function textsAt(svg: string, x: number): { y: number; size: number; text: string }[] {
  const re = new RegExp(`<text x="${x}" y="(\\d+)" class="v" font-size="(\\d+)">([^<]*)<`, "g");
  return [...svg.matchAll(re)].map((m) => ({
    y: Number(m[1]),
    size: Number(m[2]),
    text: m[3].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"'),
  }));
}
