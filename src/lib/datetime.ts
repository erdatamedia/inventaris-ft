// Semua timestamp di DB disimpan UTC (SQLite CURRENT_TIMESTAMP menghasilkan
// "YYYY-MM-DD HH:MM:SS" tanpa penanda zona waktu). Browser men-parse string tanpa
// "Z"/offset itu sebagai waktu lokal perangkat, bukan UTC — bikin jam yang tampil
// meleset (mengikuti jam sistem VPS/perangkat, bukan WIB). Fungsi di sini menormalkan
// parsing sebagai UTC lalu selalu menampilkan dalam zona waktu Indonesia (WIB),
// supaya konsisten untuk siapa pun yang melihat, dari perangkat mana pun.
function parseUtcDate(value: string | Date): Date {
  if (value instanceof Date) return value;
  const hasTimezone = /[zZ]|[+-]\d{2}:?\d{2}$/.test(value);
  const normalized = hasTimezone ? value : `${value.replace(" ", "T")}Z`;
  return new Date(normalized);
}

const JAKARTA_TZ = "Asia/Jakarta";

export function formatDateTimeID(
  value?: string | Date | null,
  opts?: Intl.DateTimeFormatOptions
): string {
  if (!value) return "-";
  return parseUtcDate(value).toLocaleString("id-ID", { timeZone: JAKARTA_TZ, ...opts });
}

export function formatDateID(
  value?: string | Date | null,
  opts?: Intl.DateTimeFormatOptions
): string {
  if (!value) return "-";
  return parseUtcDate(value).toLocaleDateString("id-ID", { timeZone: JAKARTA_TZ, ...opts });
}
