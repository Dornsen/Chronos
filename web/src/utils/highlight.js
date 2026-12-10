function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function splitByQuery(text, query) {
  const q = query.trim();
  if (!q) return [{ text, match: false }];

  const parts = text.split(new RegExp(`(${escapeRegex(q)})`, 'i'));

  return parts
    .filter((part) => part !== '')
    .map((part) => ({ text: part, match: part.toLowerCase() === q.toLowerCase() }));
}
