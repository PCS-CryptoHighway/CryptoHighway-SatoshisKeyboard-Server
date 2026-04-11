"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listWithCursorKeyset = listWithCursorKeyset;
const keyset_helpers_1 = require("./keyset-helpers");
const keyset_where_1 = require("./keyset-where");
const keyset_helpers_2 = require("./keyset-helpers");
const keyset_where_2 = require("./keyset-where");
const deployment_by_1 = require("./deployment-by");
/** Tek generic keyset list’leyici */
async function listWithCursorKeyset({ prismaFindMany, // örn: args => prisma.storeSales.findMany(args)
where, orderByRaw, // buildOrderBy çıktısı
cursor, limit, sortCfg, cursorDefaults, include, select, mapRow, // opsiyonel DTO map
 }) {
    // 1) Page-based sort → cursor spec
    const orderSpec = (0, deployment_by_1.toCursorOrderSpec)(orderByRaw, sortCfg, cursorDefaults);
    // 2) Cursor decode + normalize
    const raw = (0, keyset_helpers_1.decodeCursor)(cursor);
    const after = (0, keyset_where_2.normalizeCursorPayload)(raw, sortCfg);
    // 3) Keyset WHERE
    const keysetWhere = (0, keyset_where_2.buildKeysetWhereGeneric)(after, orderSpec);
    // 4) Prisma orderBy
    const orderBy = orderSpec.map(o => ({ [o.key]: o.dir }));
    // 5) Çek
    const rows = await prismaFindMany({
        where: { AND: [where, keysetWhere] },
        orderBy,
        take: limit,
        ...(include && { include }),
        ...(select && { select }),
    });
    // 6) Next cursor (senin helper)
    const last = rows[rows.length - 1];
    const nextCursor = last ? (0, keyset_helpers_2.encodeCursor)((0, keyset_where_1.pickCursorFromRow)(last, orderSpec)) : undefined;
    // 7) DTO map (varsa)
    const data = mapRow ? rows.map(mapRow) : rows;
    return { data, cursor: nextCursor, limit };
}
//# sourceMappingURL=cursor-helper.js.map