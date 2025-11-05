"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeCursorPayload = normalizeCursorPayload;
exports.buildKeysetWhereGeneric = buildKeysetWhereGeneric;
exports.pickCursorFromRow = pickCursorFromRow;
const keyset_helpers_1 = require("./keyset-helpers");
/**
 * Cursor payload’ını (JSON) config’e göre uygun tiplere çevir.
 * payload ör: { "price":"100.5", "createdAt":"2025-09-19T10:00:00.000Z", "id":"..." }
 */
function normalizeCursorPayload(payload, cfg) {
    if (!payload)
        return {};
    const out = {};
    for (const k of Object.keys(payload)) {
        const c = cfg.find(x => x.key === k);
        const raw = payload[k];
        if (!c) {
            out[k] = raw;
            continue;
        }
        if (typeof raw === 'string') {
            out[k] = (0, keyset_helpers_1.coerceToType)(raw, c.type);
        }
        else {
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
function buildKeysetWhereGeneric(afterPayload, order) {
    if (!afterPayload || !Object.keys(afterPayload).length)
        return {};
    // op yönünü belirle
    const mkOp = (dir) => (dir === 'desc' ? 'lt' : 'gt');
    // kademeli OR bloklarını kur
    const orClauses = [];
    for (let i = 0; i < order.length; i++) {
        const andNode = {};
        // önceki alanlar eşit olmalı
        for (let j = 0; j < i; j++) {
            const eqKey = order[j].key;
            const eqVal = afterPayload[eqKey];
            if (eqVal === undefined) {
                // payload eksikse, bu kademeyi kuramayız
                continue;
            }
            (0, keyset_helpers_1.setDeepCond)(andNode, eqKey, { equals: eqVal });
        }
        // i. alan strict kıyas
        const cur = order[i];
        const val = afterPayload[cur.key];
        if (val === undefined)
            continue;
        const op = mkOp(cur.dir);
        (0, keyset_helpers_1.setDeepCond)(andNode, cur.key, { [op]: val });
        orClauses.push(andNode);
    }
    if (!orClauses.length)
        return {};
    return { OR: orClauses };
}
/**
 * Son sayfadaki satırdan cursor üretmek için:
 * order’daki her anahtarın değerini row’dan dot-path ile al ve encode’a ver.
 */
function pickCursorFromRow(row, order) {
    const payload = {};
    for (const o of order) {
        payload[o.key] = (0, keyset_helpers_1.getDeepValue)(row, o.key);
    }
    return payload;
}
//# sourceMappingURL=keyset-where.js.map