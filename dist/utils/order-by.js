"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildOrderBy = buildOrderBy;
exports.toCursorOrderSpec = toCursorOrderSpec;
exports.dotOrder = dotOrder;
// utils/order-by.ts
const logger_1 = __importDefault(require("../core/config/logger"));
/**
 * "field:asc,other:desc" → dot-path destekli OrderByInput[]
 * Yalnızca config’te tanımlı alanları kabul eder; diğerlerini uyarı verip atar.
 */
function buildOrderBy(sort, cfg, defaults) {
    if (!sort || !sort.trim()) {
        if (defaults?.length)
            return defaults.map(d => ({ [d.key]: d.dir }));
        // hiçbir şey yoksa config’ten ilk defaultDir atanmış alanı kullan
        const first = cfg.find(c => c.defaultDir);
        return first ? [{ [first.key]: first.defaultDir }] : [];
    }
    const parts = sort.split(',');
    const res = [];
    for (const p of parts) {
        const [rawField, rawDir] = p.trim().split(':');
        const dir = (rawDir || '').toLowerCase();
        const c = cfg.find(x => x.key === rawField);
        if (!c) {
            logger_1.default.warn('Unknown sort field ignored.', { rawField });
            continue;
        }
        if (dir !== 'asc' && dir !== 'desc') {
            logger_1.default.warn('Invalid sort dir; using defaultDir or desc.', { rawField, rawDir });
            res.push({ [c.key]: c.defaultDir || 'desc' });
        }
        else {
            res.push({ [c.key]: dir });
        }
    }
    if (!res.length && defaults?.length)
        return defaults.map(d => ({ [d.key]: d.dir }));
    return res;
}
/**
 * buildOrderBy → cursor için desteklenen OrderSpec[]
 * - Sadece allowCursor=true olan alanlar
 * - forceTieBreaker alan (örn. id) her zaman eklenir
 * - defaults ile doldurulur
 */
function toCursorOrderSpec(orderByRaw, cfg, defaults) {
    const supported = [];
    for (const ob of orderByRaw) {
        const [key, dir] = Object.entries(ob)[0];
        const c = cfg.find(x => x.key === key);
        if (!c)
            continue;
        if (!c.allowCursor) {
            logger_1.default.warn('Cursor mode: field not allowed for keyset, ignored.', { key });
            continue;
        }
        supported.push({ key, dir });
    }
    // defaults ile doldur
    for (const d of defaults) {
        if (!supported.some(s => s.key === d.key)) {
            supported.push(d);
        }
    }
    // forceTieBreaker alanlar
    for (const c of cfg.filter(x => x.forceTieBreaker)) {
        if (!supported.some(s => s.key === c.key)) {
            supported.push({ key: c.key, dir: c.defaultDir || 'desc' });
        }
    }
    // iki-üç kademe olabilir (örn. price -> createdAt -> id)
    // en az 1 kademe zorunlu
    if (!supported.length) {
        const first = cfg.find(x => x.allowCursor);
        if (first)
            supported.push({ key: first.key, dir: first.defaultDir || 'desc' });
    }
    return supported;
}
function dotOrder(key, dir) {
    return key
        .split('.')
        .reverse()
        .reduce((acc, k, i) => {
        return i === 0 ? { [k]: dir } : { [k]: acc };
    }, {});
}
//# sourceMappingURL=order-by.js.map