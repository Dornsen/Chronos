/**
 * Runs fn(item) for each item one after another (the next starts when the previous
 * finished) and resolves to the results. For work that must not run in parallel:
 * e.g. letters through one SMTP account, or stopping at the first failure.
 */
export function inSeries(items, fn) {
  return items.reduce(
    (previous, item) => previous.then(async (results) => [...results, await fn(item)]),
    Promise.resolve([]),
  );
}
