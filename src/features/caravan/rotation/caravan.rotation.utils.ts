export function dateOnlyToUtcAtHour(dateYYYYMMDD: string, hour: number): string {
  const [y, m, d] = dateYYYYMMDD.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, hour, 0, 0, 0));
  return dt.toISOString();
}

export function addExactDaysUtc(iso: string, days: 1 | 7): string {
  const start = new Date(iso);
  const end = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
  return end.toISOString();
}
