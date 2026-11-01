/**
 * The CSV of "Xuất danh sách", built in the browser (plan/09 §3.7): the repo's
 * OpenAPI only describes JSON, so there is no `text/csv` endpoint to call.
 */

/** Excel reads a BOM-less UTF-8 CSV as the system code page and mangles Vietnamese. */
const UTF8_BOM = '﻿';

/** CRLF is what RFC 4180 specifies and what Excel writes itself. */
const LINE_BREAK = '\r\n';

const NUMBER = /^-?\d+(?:[.,]\d+)?$/;

/**
 * A cell a spreadsheet would read as a formula is neutralised with a leading
 * apostrophe (OWASP "CSV injection"): a certificate number or a shop name is
 * text typed by a shop, and `=HYPERLINK(...)` must stay text when an admin
 * opens the file. Plain negative numbers ("-2" days) are left alone.
 */
function neutralise(value: string): string {
  if (NUMBER.test(value)) return value;
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function escapeCell(value: string): string {
  const safe = neutralise(value);
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function toCsv(header: readonly string[], rows: readonly (readonly string[])[]): string {
  const lines = [header, ...rows].map((cells) => cells.map(escapeCell).join(','));
  return `${UTF8_BOM}${lines.join(LINE_BREAK)}${LINE_BREAK}`;
}

export function certificationExportFileName(yyyymmdd: string): string {
  return `chung-nhan-het-han-${yyyymmdd}.csv`;
}

/** Hands the text to the browser as a file; the object URL is released at once. */
export function downloadTextFile(fileName: string, content: string, mimeType: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
