/**
 * Browser file-download helpers shared by every export button in the app.
 * Keeping the blob/anchor dance in one place means each screen only has to
 * describe *what* it exports, never *how* the download happens.
 */

export function downloadFile(
  filename: string,
  content: string,
  mime = "text/plain;charset=utf-8",
) {
  if (typeof document === "undefined") return;
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const escapeCsv = (value: unknown) => {
  const s = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(headers: string[], rows: unknown[][]): string {
  return [
    headers.join(","),
    ...rows.map((r) => r.map(escapeCsv).join(",")),
  ].join("\n");
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: unknown[][],
) {
  downloadFile(filename, toCsv(headers, rows), "text/csv;charset=utf-8");
}

export function downloadJson(filename: string, payload: unknown) {
  downloadFile(filename, JSON.stringify(payload, null, 2), "application/json");
}

/** Stable, filesystem-safe date stamp for export filenames. */
export const stamp = () => new Date().toISOString().slice(0, 10);
