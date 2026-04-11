import { decodeCursor, OrderSpec, SortFieldConfig } from './keyset-helpers';
import { pickCursorFromRow } from './keyset-where';
import { encodeCursor } from './keyset-helpers';
import { buildKeysetWhereGeneric, normalizeCursorPayload } from './keyset-where';
import { toCursorOrderSpec } from './deployment-by';
import { Prisma } from '@prisma/client';

type Dir = 'asc' | 'desc';
type OrderByRaw = Array<{ [key: string]: Dir }>;

type FindManyArgs<TWhere> = {
  where: TWhere;
  orderBy: any;
  take: number;
  include?: any;
  select?: any;
};
type FindManyFn<TRow, TWhere> = (
  args: FindManyArgs<TWhere>,
) => Promise<TRow[]> | Prisma.PrismaPromise<TRow[]>;
/** Tek generic keyset list’leyici */
export async function listWithCursorKeyset<TWhere, TRow, TOut = TRow>({
  prismaFindMany, // örn: args => prisma.storeSales.findMany(args)
  where,
  orderByRaw, // buildOrderBy çıktısı
  cursor,
  limit,
  sortCfg,
  cursorDefaults,
  include,
  select,
  mapRow, // opsiyonel DTO map
}: {
  prismaFindMany: FindManyFn<TRow, TWhere>;
  where: TWhere;
  orderByRaw: OrderByRaw;
  cursor?: string;
  limit: number;
  sortCfg: SortFieldConfig[];
  cursorDefaults: OrderSpec[];
  include?: any;
  select?: any;
  mapRow?: (row: TRow) => TOut;
}) {
  // 1) Page-based sort → cursor spec
  const orderSpec = toCursorOrderSpec(orderByRaw, sortCfg, cursorDefaults);

  // 2) Cursor decode + normalize
  const raw = decodeCursor<Record<string, unknown>>(cursor);
  const after = normalizeCursorPayload(raw, sortCfg);

  // 3) Keyset WHERE
  const keysetWhere = buildKeysetWhereGeneric(after, orderSpec);

  // 4) Prisma orderBy
  const orderBy = orderSpec.map(o => ({ [o.key]: o.dir })) as any;

  // 5) Çek
  const rows = await prismaFindMany({
    where: { AND: [where as any, keysetWhere] },
    orderBy,
    take: limit,
    ...(include && { include }),
    ...(select && { select }),
  });

  // 6) Next cursor (senin helper)
  const last = rows[rows.length - 1];
  const nextCursor = last ? encodeCursor(pickCursorFromRow(last as any, orderSpec)) : undefined;

  // 7) DTO map (varsa)
  const data = mapRow ? rows.map(mapRow) : (rows as unknown as TOut[]);

  return { data, cursor: nextCursor, limit };
}
