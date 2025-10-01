export function extractSingleOwnerFilter(query?: string | string[]) {
  const q = Array.isArray(query) ? query[0] : query;
  if (!q) return null;

  const m = /^(buyerId|sellerId)==(.+)$/.exec(q.trim());
  if (!m) return null;

  return { key: m[1] as 'buyerId' | 'sellerId', id: m[2].trim() };
}
