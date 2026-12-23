// Minimal, correct CSV building (RFC 4180). Shared so every export escapes the
// same way. Values are always quoted, so commas, quotes and newlines inside a
// field never break the row.

/** Quote a single cell and double any internal quotes. */
export function csvCell(value: string | null | undefined): string {
  return `"${(value ?? "").replace(/"/g, '""')}"`;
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
