// Calendar dates in the collection's time zone, as YYYY-MM-DD keys. The
// server and the client use the same keys, so a day means the same thing.
// A formatter is slow to create, and reports format one key per review.
const formatters = new Map<string, Intl.DateTimeFormat>();
export function dateKey(time: number, timeZone: string): string {
  let format = formatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    formatters.set(timeZone, format);
  }
  return format.format(time);
}
export function addDays(key: string, days: number): string {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + days))
    .toISOString()
    .slice(0, 10);
}
// Noon UTC on that date. It formats to the same calendar day in every zone.
export function keyTime(key: string): number {
  return Date.parse(`${key}T12:00:00Z`);
}
// Weeks start on Monday.
export function weekStart(key: string): string {
  const weekday = new Date(keyTime(key)).getUTCDay();
  return addDays(key, -((weekday + 6) % 7));
}
