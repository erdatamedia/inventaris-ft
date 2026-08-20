// Types for sheet data
export type SheetCell = string | number | boolean | null | undefined;
export type SheetRow = SheetCell[];

// util kecil untuk memetakan rows -> array of objects berdasarkan header
export function rowsToObjects(rows: SheetRow[]) {
  if (!rows || rows.length === 0)
    return { headers: [], data: [] as Record<string, unknown>[] };

  const headers = (rows[0] || []).map((h) => String(h ?? "").trim());

  const data: Record<string, unknown>[] = rows.slice(1).map((r) => {
    const obj: Record<string, unknown> = {};
    headers.forEach((h, i) => {
      obj[h] = (r[i] ?? "") as SheetCell;
    });
    return obj;
  });

  return { headers, data };
}

// cari index kolom berdasarkan kata kunci (case-insensitive)
export function findColIndex(headers: string[], keyword: string) {
  const lower = headers.map((h) => h.toLowerCase().trim());
  return lower.findIndex((h) => h.includes(keyword.toLowerCase()));
}

// parse angka dari string berformat (misal "Rp 1.200.000")
export function toNumber(x: unknown) {
  if (x == null) return 0;
  const s = String(x);
  const n = Number(s.replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}
