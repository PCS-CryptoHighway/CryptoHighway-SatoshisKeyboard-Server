// utils/order-by.ts
import logger from '../core/config/logger';
import { Dir, OrderSpec, SortFieldConfig } from './keyset-helpers';

export type OrderByInput = { [dotPath: string]: Dir };

/**
 * "field:asc,other:desc" → dot-path destekli OrderByInput[]
 * Yalnızca config’te tanımlı alanları kabul eder; diğerlerini uyarı verip atar.
 */
export function buildOrderBy(
  sort: string | undefined,
  cfg: SortFieldConfig[],
  defaults?: OrderSpec[], // ör: [{key:'createdAt',dir:'desc'},{key:'id',dir:'desc'}]
): OrderByInput[] {
  if (!sort || !sort.trim()) {
    if (defaults?.length) return defaults.map(d => ({ [d.key]: d.dir }));
    // hiçbir şey yoksa config’ten ilk defaultDir atanmış alanı kullan
    const first = cfg.find(c => c.defaultDir);
    return first ? [{ [first.key]: first.defaultDir! }] : [];
  }
  const parts = sort.split(',');
  const res: OrderByInput[] = [];
  for (const p of parts) {
    const [rawField, rawDir] = p.trim().split(':');
    const dir = (rawDir || '').toLowerCase() as Dir;
    const c = cfg.find(x => x.key === rawField);
    if (!c) {
      logger.warn('Unknown sort field ignored.', { rawField });
      continue;
    }
    if (dir !== 'asc' && dir !== 'desc') {
      logger.warn('Invalid sort dir; using defaultDir or desc.', { rawField, rawDir });
      res.push({ [c.key]: c.defaultDir || 'desc' });
    } else {
      res.push({ [c.key]: dir });
    }
  }
  if (!res.length && defaults?.length) return defaults.map(d => ({ [d.key]: d.dir }));
  return res;
}

/**
 * buildOrderBy → cursor için desteklenen OrderSpec[]
 * - Sadece allowCursor=true olan alanlar
 * - forceTieBreaker alan (örn. id) her zaman eklenir
 * - defaults ile doldurulur
 */
export function toCursorOrderSpec(
  orderByRaw: OrderByInput[],
  cfg: SortFieldConfig[],
  defaults: OrderSpec[], // en azından bir primary + (opsiyonel) id tie-breaker
): OrderSpec[] {
  const supported: OrderSpec[] = [];

  for (const ob of orderByRaw) {
    const [key, dir] = Object.entries(ob)[0] as [string, Dir];
    const c = cfg.find(x => x.key === key);
    if (!c) continue;
    if (!c.allowCursor) {
      logger.warn('Cursor mode: field not allowed for keyset, ignored.', { key });
      continue;
    }
    supported.push({ key, dir });
  }

  // defaults ile doldur
  for (const d of defaults) {
    if (!supported.some(s => s.key === d.key)) {
      supported.push(d);
    }
  }

  // forceTieBreaker alanlar
  for (const c of cfg.filter(x => x.forceTieBreaker)) {
    if (!supported.some(s => s.key === c.key)) {
      supported.push({ key: c.key, dir: c.defaultDir || 'desc' });
    }
  }

  // iki-üç kademe olabilir (örn. price -> createdAt -> id)
  // en az 1 kademe zorunlu
  if (!supported.length) {
    const first = cfg.find(x => x.allowCursor);
    if (first) supported.push({ key: first.key, dir: first.defaultDir || 'desc' });
  }

  return supported;
}

export function dotOrder(key: string, dir: 'asc' | 'desc') {
  // "StoreProduct.fiatAmount" -> { StoreProduct: { fiatAmount: 'desc' } }
  return key
    .split('.')
    .reverse()
    .reduce<any>((acc, k, i) => {
      return i === 0 ? { [k]: dir } : { [k]: acc };
    }, {});
}
