export function inSeries(items, fn) {
  return items.reduce(
    (previous, item) => previous.then(async (results) => [...results, await fn(item)]),
    Promise.resolve([]),
  );
}
