import { Prisma } from '@prisma/client';

const OPERATORS = [
  { op: '==', prisma: 'equals' },
  { op: '=cont=', prisma: 'contains' },
  { op: '>=', prisma: 'gte' },
  { op: '<=', prisma: 'lte' },
  { op: '>', prisma: 'gt' },
  { op: '<', prisma: 'lt' },
];

function parseValue(val: string) {
  if (val === 'true') return true;
  if (val === 'false') return false;
  if (!isNaN(Number(val))) return Number(val);
  return val;
}

type BuildWhereOptions = {
  search?: string;
  query?: string | string[];
  searchFields?: string[];
};

export function buildWhere({ search, query, searchFields = [] }: BuildWhereOptions) {
  const where: any = {};

  if (search && searchFields.length) {
    where.OR = searchFields.map(field => ({
      [field]: { contains: search, mode: 'insensitive' },
    }));
  }

  const queries = Array.isArray(query) ? query : query ? [query] : [];
  for (const q of queries) {
    let matched = false;
    for (const { op, prisma } of OPERATORS) {
      const re = new RegExp(`^([a-zA-Z0-9_]+)\\${op}(.+)$`);
      const match = q.match(re);
      if (match) {
        const [, field, value] = match;
        if (prisma === 'contains') {
          where[field] = { [prisma]: parseValue(value), mode: 'insensitive' };
        } else {
          where[field] = { [prisma]: parseValue(value) };
        }
        matched = true;
        break;
      }
    }
    if (!matched) {
      const m = q.match(/^([a-zA-Z0-9_]+)==(.+)$/);
      if (m) {
        const [, field, value] = m;
        where[field] = { equals: parseValue(value) };
      }
    }
  }

  return where;
}

export function buildOrderBy(sort?: string): Prisma.ItemOrderByWithRelationInput[] {
  if (!sort) return [{ createdAt: 'desc' }];
  const sortParts = sort
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  const orderBy: Prisma.ItemOrderByWithRelationInput[] = [];
  for (const s of sortParts) {
    const m = s.match(/^\(?(\w+)\)?\s*(asc|desc)$/i);
    if (m) {
      const [, field, direction] = m;
      // direction as 'asc' | 'desc'
      orderBy.push({ [field]: direction.toLowerCase() as Prisma.SortOrder });
    } else if (['asc', 'desc'].includes(s.toLowerCase())) {
      orderBy.push({ createdAt: s.toLowerCase() as Prisma.SortOrder });
    }
  }
  return orderBy.length ? orderBy : [{ createdAt: 'desc' }];
}
