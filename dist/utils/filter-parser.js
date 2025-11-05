"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildWhere = buildWhere;
const keyset_helpers_1 = require("./keyset-helpers");
const OPERATORS = [
    { op: '==', prisma: 'equals' },
    { op: '!=', prisma: 'isNot' },
    { op: '=cont=', prisma: 'contains' },
    { op: '>=', prisma: 'gte' },
    { op: '<=', prisma: 'lte' },
    { op: '>', prisma: 'gt' },
    { op: '<', prisma: 'lt' },
];
function parseLoose(val) {
    if (val.toLowerCase() === 'null')
        return null;
    // 'true'/'false' → boolean; sayısal → number; aksi halde string
    if (val === 'true')
        return true;
    if (val === 'false')
        return false;
    const n = Number(val);
    return Number.isFinite(n) ? n : val;
}
function buildWhere({ search, query, searchFields = [] }) {
    const where = {};
    // 1) search (OR contains) – dot path
    if (search && searchFields.length) {
        const orArr = searchFields.map(fieldPath => {
            const node = {};
            (0, keyset_helpers_1.setDeepCond)(node, fieldPath, { contains: search, mode: 'insensitive' });
            return node;
        });
        where.OR = where.OR ? [...where.OR, ...orArr] : orArr;
    }
    // 2) operator bazlı query(ler)
    const queries = Array.isArray(query) ? query : query ? [query] : [];
    for (const q of queries) {
        let matched = false;
        for (const { op, prisma } of OPERATORS) {
            const re = new RegExp(`^([a-zA-Z0-9_.]+)\\${(0, keyset_helpers_1.escapeRegex)(op)}(.+)$`);
            const m = q.match(re);
            if (m) {
                const [, fieldPath, raw] = m;
                const v = parseLoose(raw);
                const cond = prisma === 'contains'
                    ? { [prisma]: v, mode: 'insensitive' }
                    : { [prisma]: v };
                (0, keyset_helpers_1.setDeepCond)(where, fieldPath, cond);
                matched = true;
                break;
            }
        }
        if (!matched) {
            // default equals
            const m = q.match(/^([a-zA-Z0-9_.]+)==(.+)$/);
            if (m) {
                const [, fieldPath, raw] = m;
                (0, keyset_helpers_1.setDeepCond)(where, fieldPath, { equals: parseLoose(raw) });
            }
        }
    }
    return where;
}
//# sourceMappingURL=filter-parser.js.map