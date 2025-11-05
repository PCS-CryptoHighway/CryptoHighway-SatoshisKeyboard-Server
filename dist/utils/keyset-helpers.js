"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.escapeRegex = escapeRegex;
exports.setDeepCond = setDeepCond;
exports.getDeepValue = getDeepValue;
exports.coerceToType = coerceToType;
exports.encodeCursor = encodeCursor;
exports.decodeCursor = decodeCursor;
const logger_1 = __importDefault(require("../core/config/logger"));
function escapeRegex(lit) {
    return lit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function setDeepCond(target, path, cond) {
    const keys = path.split('.');
    let cur = target;
    for (let i = 0; i < keys.length - 1; i++) {
        const k = keys[i];
        if (cur[k] == null)
            cur[k] = {};
        cur = cur[k];
    }
    const leaf = keys[keys.length - 1];
    cur[leaf] = cur[leaf] ? { ...cur[leaf], ...cond } : cond;
}
function getDeepValue(obj, path) {
    return path.split('.').reduce((acc, k) => (acc == null ? undefined : acc[k]), obj);
}
/** String → type coercion (tekil value için) */
function coerceToType(val, type) {
    switch (type) {
        case 'boolean':
            if (val === 'true')
                return true;
            if (val === 'false')
                return false;
            return Boolean(val);
        case 'number': {
            const n = Number(val);
            return Number.isFinite(n) ? n : undefined;
        }
        case 'date': {
            const d = new Date(val);
            return isNaN(+d) ? undefined : d;
        }
        case 'uuid':
            return String(val); // biçim kontrolünü upstream yapabilirsiniz
        case 'string':
        default:
            return val;
    }
}
function encodeCursor(payload) {
    if (!payload || !Object.keys(payload).length)
        return undefined;
    return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}
function decodeCursor(s) {
    if (!s)
        return undefined;
    try {
        return JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
    }
    catch {
        logger_1.default.warn('Invalid cursor; ignoring.', { s });
        return undefined;
    }
}
//# sourceMappingURL=keyset-helpers.js.map