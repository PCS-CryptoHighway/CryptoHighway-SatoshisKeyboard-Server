// utils/filter-parser.ts
import { Prisma } from '@prisma/client';
import { setDeepCond, escapeRegex, coerceToType } from './keyset-helpers';

const OPERATORS = [
  { op: '==', prisma: 'equals' as const },
  // FIX (audit MEDIUM): skalar alanlarda Prisma 'not' kullanır; 'isNot' yalnız RELATION
  // filtreleri içindir → skalar '!=' sorgusu Prisma'da geçersizdi (hata fırlatırdı).
  { op: '!=', prisma: 'not' as const },
  { op: '=cont=', prisma: 'contains' as const },
  { op: '>=', prisma: 'gte' as const },
  { op: '<=', prisma: 'lte' as const },
  { op: '>', prisma: 'gt' as const },
  { op: '<', prisma: 'lt' as const },
];

function parseLoose(val: string) {
  if (val.toLowerCase() === 'null') return null;
  // 'true'/'false' → boolean; sayısal → number; aksi halde string
  if (val === 'true') return true;
  if (val === 'false') return false;
  const n = Number(val);
  return Number.isFinite(n) ? n : val;
}

type BuildWhereOptions = {
  search?: string;
  query?: string | string[];
  searchFields?: string[];
};

export function buildWhere({ search, query, searchFields = [] }: BuildWhereOptions) {
  const where: any = {};

  // 1) search (OR contains) – dot path
  if (search && searchFields.length) {
    const orArr = searchFields.map(fieldPath => {
      const node: any = {};
      setDeepCond(node, fieldPath, { contains: search, mode: 'insensitive' as Prisma.QueryMode });
      return node;
    });
    where.OR = where.OR ? [...where.OR, ...orArr] : orArr;
  }

  // 2) operator bazlı query(ler)
  const queries = Array.isArray(query) ? query : query ? [query] : [];
  for (const q of queries) {
    let matched = false;
    for (const { op, prisma } of OPERATORS) {
      const re = new RegExp(`^([a-zA-Z0-9_.]+)\\${escapeRegex(op)}(.+)$`);
      const m = q.match(re);
      if (m) {
        const [, fieldPath, raw] = m;
        const v = parseLoose(raw);
        const cond =
          prisma === 'contains'
            ? { [prisma]: v, mode: 'insensitive' as Prisma.QueryMode }
            : { [prisma]: v };
        setDeepCond(where, fieldPath, cond);
        matched = true;
        break;
      }
    }
    if (!matched) {
      // default equals
      const m = q.match(/^([a-zA-Z0-9_.]+)==(.+)$/);
      if (m) {
        const [, fieldPath, raw] = m;
        setDeepCond(where, fieldPath, { equals: parseLoose(raw) });
      }
    }
  }
  return where;
}
