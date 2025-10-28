export function nowPlusMinutes(m: number) {
  const d = new Date();
  d.setMinutes(d.getMinutes() + m);
  return d;
}

export function getStartsOfDay(date: Date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function getStartsOfWeek(date: Date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function getStartsOfMonth(date: Date) {
  const d = new Date(date);
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function getStartsOfAllTime() {
  return new Date('1970-01-01T00:00:00Z');
}
