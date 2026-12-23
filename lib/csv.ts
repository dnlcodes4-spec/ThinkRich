// Minimal, correct CSV building (RFC 4180). Shared so every export escapes the
// same way. Values are always quoted, so commas, quotes and newlines inside a
// field never break the row.

/**
 * Quote a single cell and double any internal quotes, AND neutralise spreadsheet
 * formula injection: a value opening with =, +, -, @ or a control character is
 * treated as a formula by Excel/Sheets, so a voter name like `=HYPERLINK(...)`
 * could run on the admin's machine. We prefix such values with an apostrophe,
 * which the spreadsheet strips on display. A plain international phone number
 * (`+2348…`) is exempt so it is not mangled.
 */
export function csvCell(value: string | null | undefined): string {
  const s = value ?? "";
  const isPhone = /^\+\d+$/.test(s);
  const risky = /^[=+\-@\t\r\n]/.test(s);
  const safe = risky && !isPhone ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Build a CSV document from a header and rows. Uses CRLF line endings and a
 * leading UTF-8 BOM so Excel renders extended glyphs (Nigerian names) correctly.
 */
export function toCsv(header: readonly string[], rows: readonly (string | null | undefined)[][]): string {
  const lines = [header.map(csvCell).join(",")];
  for (const row of rows) lines.push(row.map(csvCell).join(","));
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}
