// The week that contains this day, from Sunday to Saturday, as { start, end } in the form 2026-12-24.
export function weekOf(day) {
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate() - day.getDay());
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  return { start: isoDate(start), end: isoDate(end) };
}

// The local date. toISOString() would give the UTC date, which is a day off for part of the day.
function isoDate(day) {
  const month = String(day.getMonth() + 1).padStart(2, '0');
  const date = String(day.getDate()).padStart(2, '0');
  return `${day.getFullYear()}-${month}-${date}`;
}
