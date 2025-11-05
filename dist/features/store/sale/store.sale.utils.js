"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractSingleOwnerFilter = extractSingleOwnerFilter;
function extractSingleOwnerFilter(query) {
    const q = Array.isArray(query) ? query[0] : query;
    if (!q)
        return null;
    const m = /^(buyerId|sellerId)==(.+)$/.exec(q.trim());
    if (!m)
        return null;
    return { key: m[1], id: m[2].trim() };
}
//# sourceMappingURL=store.sale.utils.js.map