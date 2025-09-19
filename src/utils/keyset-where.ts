// utils/keyset-where.ts
import { Prisma } from '@prisma/client';
import {
  Dir,
  OrderSpec,
  SortFieldConfig,
  coerceToType,
  getDeepValue,
  setDeepCond,
} from './keyset-helpers';

/**
 * Cursor payload’ını (JSON) config’e göre uygun tiplere çevir.
 * payload ör: { "price":"100.5", "createdAt":"2025-09-19T10:00:00.000Z", "id":"..." }
 */
export function normalizeCursorPayload(
  payload: Record<string, unknown> | undefined,
  cfg: SortFieldConfig[],
): Record<string, unknown> {
  if (!payload) return {};
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(payload)) {
    const c = cfg.find(x => x.key === k);
    const raw = payload[k];
    if (!c) {
      out[k] = raw;
      continue;
    }
    if (typeof raw === 'string') {
      out[k] = coerceToType(raw, c.type);
    } else {
      // zaten doğru tipte olabilir
      out[k] = raw;
    }
  }
  return out;
}

/**
 * N alanlı lexicographic WHERE üretir:
 * (k1 op v1) OR (k1 == v1 AND k2 op v2) OR (k1==v1 AND k2==v2 AND k3 op v3) ...
 */
export function buildKeysetWhereGeneric(
  afterPayload: Record<string, unknown> | undefined,
  order: OrderSpec[], // sırayla k1,k2,... (ör: price desc, createdAt desc, id desc)
): Record<string, any> {
  if (!afterPayload || !Object.keys(afterPayload).length) return {};

  // op yönünü belirle
  const mkOp = (dir: Dir) => (dir === 'desc' ? 'lt' : 'gt');

  // kademeli OR bloklarını kur
  const orClauses: any[] = [];

  for (let i = 0; i < order.length; i++) {
    const andNode: any = {};
    // önceki alanlar eşit olmalı
    for (let j = 0; j < i; j++) {
      const eqKey = order[j].key;
      const eqVal = afterPayload[eqKey];
      if (eqVal === undefined) {
        // payload eksikse, bu kademeyi kuramayız
        continue;
      }
      setDeepCond(andNode, eqKey, { equals: eqVal });
    }
    // i. alan strict kıyas
    const cur = order[i];
    const val = afterPayload[cur.key];
    if (val === undefined) continue;
    const op = mkOp(cur.dir);
    setDeepCond(andNode, cur.key, { [op]: val });
    orClauses.push(andNode);
  }

  if (!orClauses.length) return {};
  return { OR: orClauses };
}

/**
 * Son sayfadaki satırdan cursor üretmek için:
 * order’daki her anahtarın değerini row’dan dot-path ile al ve encode’a ver.
 */
export function pickCursorFromRow(row: any, order: OrderSpec[]) {
  const payload: Record<string, unknown> = {};
  for (const o of order) {
    payload[o.key] = getDeepValue(row, o.key);
  }
  return payload;
}
