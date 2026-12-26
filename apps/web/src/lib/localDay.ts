/** The calendar day an instant falls on where the person is, as `YYYY-MM-DD`: what a date field means by "today". */
export function localDay(instant: Date): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${instant.getFullYear()}-${two(instant.getMonth() + 1)}-${two(instant.getDate())}`;
}
