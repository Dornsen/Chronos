export function calendarTag(calendar) {
  if (calendar.isMain) return 'Main';
  if (calendar.isHolidays) return 'National';
  if (calendar.hidden) return 'Hidden';
  if (calendar.members?.length > 1) return `${calendar.members.length} people`;
  return '';
}

export function getInitials(name) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');
}
