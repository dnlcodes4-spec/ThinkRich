import { describe, it, expect } from "vitest";
import { csvCell, toCsv } from "./csv";

describe("csvCell", () => {
  it("quotes every value", () => {
    expect(csvCell("Ada")).toBe('"Ada"');
    expect(csvCell("")).toBe('""');
    expect(csvCell(null)).toBe('""');
    expect(csvCell(undefined)).toBe('""');
  });
  it("escapes internal quotes, and contains commas/newlines safely", () => {
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell("line1\nline2")).toBe('"line1\nline2"');
  });
  it("neutralises spreadsheet formula triggers with a leading apostrophe", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe(`"'=HYPERLINK(1)"`);
    expect(csvCell("+1+cmd")).toBe(`"'+1+cmd"`); // has non-digits, not a phone
    expect(csvCell("-2")).toBe(`"'-2"`);
    expect(csvCell("@x")).toBe(`"'@x"`);
    expect(csvCell("\ty")).toBe(`"'\ty"`);
  });
  it("leaves a plain international phone number untouched", () => {
    expect(csvCell("+2348012345678")).toBe('"+2348012345678"');
  });
});

describe("toCsv", () => {
  it("builds a BOM-prefixed, CRLF document with a header", () => {
    const out = toCsv(["Name", "Number"], [["Ada Obi", "TWM-1"], ["Ng, Eze", null]]);
    expect(out.startsWith("\uFEFF")).toBe(true);
    const body = out.slice(1);
    expect(body).toBe('"Name","Number"\r\n"Ada Obi","TWM-1"\r\n"Ng, Eze",""\r\n');
  });
});
