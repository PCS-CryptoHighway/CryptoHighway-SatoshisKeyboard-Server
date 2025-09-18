import { Prisma } from '@prisma/client';

const OPERATORS = [
  { op: '==', prisma: 'equals' as const },
  { op: '=cont=', prisma: 'contains' as const },
  { op: '>=', prisma: 'gte' as const },
  { op: '<=', prisma: 'lte' as const },
  { op: '>', prisma: 'gt' as const },
  { op: '<', prisma: 'lt' as const },
];

/** "Item.name" gibi dot path'leri nested objeye yazar; aynı leaf'e birden çok koşul gelirse merge eder. */
function setDeepCond(target: any, path: string, cond: Record<string, any>) {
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

/**
 * Basit string değerleri uygun JS türlerine dönüştürür.
 * 'true'/'false' => boolean, numerik => number, aksi halde string döner.
 */
function parseValue(val: string) {
  if (val === 'true') return true;
  if (val === 'false') return false;
  if (!isNaN(Number(val))) return Number(val);
  return val;
}

type BuildWhereOptions = {
  search?: string;
  query?: string | string[];
  /** Artık dot-notation destekli: ["Item.name","Item.description","Item.category.name"] */
  searchFields?: string[];
};

/**
 * Arama (OR contains) ve filtre (field==value vb.) ifadelerinden Prisma where nesnesi üretir.
 * Desteklenen operatörler: ==, =cont=, >=, <=, >, <
 * Artık dot-notation alanlar desteklenir: "Item.name", "Item.category.name" vb.
 */
export function buildWhere({ search, query, searchFields = [] }: BuildWhereOptions) {
  const where: any = {};

  // 1) full-text search (contains) — OR; dot path destekli
  if (search && searchFields.length) {
    const orArr = searchFields.map(fieldPath => {
      const node: any = {};
      setDeepCond(node, fieldPath, { contains: search, mode: 'insensitive' as Prisma.QueryMode });
      return node;
    });
    // mevcut OR varsa ekle
    where.OR = where.OR ? [...where.OR, ...orArr] : orArr;
  }

  // 2) operator bazlı query(ler) — dot path destekli
  const queries = Array.isArray(query) ? query : query ? [query] : [];
  for (const q of queries) {
    let matched = false;

    for (const { op, prisma } of OPERATORS) {
      // ⬇️ alan adı artık dot-notation kabul ediyor
      const re = new RegExp(`^([a-zA-Z0-9_.]+)\\${op}(.+)$`);
      const m = q.match(re);
      if (m) {
        const [, fieldPath, raw] = m;
        const v = parseValue(raw);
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
      // default equals (dot-notation)
      const m = q.match(/^([a-zA-Z0-9_.]+)==(.+)$/);
      if (m) {
        const [, fieldPath, raw] = m;
        setDeepCond(where, fieldPath, { equals: parseValue(raw) });
      }
    }
  }

  return where;
}

type OrderByInput = { [key: string]: 'asc' | 'desc' };

/**
 * "field:asc,other:desc" → Prisma orderBy[]
 */
export const buildOrderBy = (sort?: string, defaultField: string = 'createdAt'): OrderByInput[] => {
  if (!sort) return [{ [defaultField]: 'desc' }];

  const orderByClauses = sort
    .split(',')
    .map(part => {
      const [field, direction] = part.trim().split(':');
      const clean = direction?.toLowerCase();
      if (field && (clean === 'asc' || clean === 'desc')) {
        return { [field]: clean } as OrderByInput;
      }
      return null;
    })
    .filter((c): c is OrderByInput => c !== null);

  return orderByClauses.length ? orderByClauses : [{ [defaultField]: 'desc' }];
};
