// utils/keyset-helpers.ts
import { Prisma } from '@prisma/client';
import logger from '../core/config/logger';

export type Dir = 'asc' | 'desc';
export type FieldType = 'string' | 'number' | 'boolean' | 'date' | 'uuid';

export type SortFieldConfig = {
  /** Dot path: "price" | "createdAt" | "Item.category.name" ... */
  key: string;
  /** Tip: cursor değerini encode/decode ve WHERE operatorü için gerekli */
  type: FieldType;
  /** Bu alan cursor’da bir kademe olarak kullanılabilir mi? (örn. "id" true, "name" false vs.) */
  allowCursor?: boolean;
  /** Varsayılan yön; sort parametre yoksa veya yetersizse */
  defaultDir?: Dir;
  /** Bu alanı tie-breaker olarak zorunlu ekle (örn. "id") */
  forceTieBreaker?: boolean;
};

export type OrderSpec = { key: string; dir: Dir }; // dot path

export function escapeRegex(lit: string) {
  return lit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function setDeepCond(target: any, path: string, cond: Record<string, any>) {
  const keys = path.split('.');
  let cur = target;
  for (let i = 0; i < keys.length - 1; i++) {
    const k = keys[i];
    if (cur[k] == null) cur[k] = {};
    cur = cur[k];
  }
  const leaf = keys[keys.length - 1];
  cur[leaf] = cur[leaf] ? { ...cur[leaf], ...cond } : cond;
}

export function getDeepValue(obj: any, path: string) {
  return path.split('.').reduce((acc, k) => (acc == null ? undefined : acc[k]), obj);
}

/** String → type coercion (tekil value için) */
export function coerceToType(val: string, type: FieldType) {
  switch (type) {
    case 'boolean':
      if (val === 'true') return true;
      if (val === 'false') return false;
      return Boolean(val);
    case 'number': {
      const n = Number(val);
      return Number.isFinite(n) ? n : undefined;
    }
    case 'date': {
      const d = new Date(val);
      return isNaN(+d) ? undefined : d;
    }
    case 'uuid':
      return String(val); // biçim kontrolünü upstream yapabilirsiniz
    case 'string':
    default:
      return val;
  }
}

export function encodeCursor(payload: Record<string, unknown>): string | undefined {
  if (!payload || !Object.keys(payload).length) return undefined;
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeCursor<T = Record<string, unknown>>(s?: string): T | undefined {
  if (!s) return undefined;
  try {
    return JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
  } catch {
    logger.warn('Invalid cursor; ignoring.', { s });
    return undefined;
  }
}
