"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isValidTimeZone = exports.localeSchema = exports.timezoneSchema = exports.tomorrowUtc00 = exports.todayUtc00 = exports.toUtcMidnight = void 0;
exports.nowPlusMinutes = nowPlusMinutes;
exports.getStartsOfDay = getStartsOfDay;
exports.getStartsOfWeek = getStartsOfWeek;
exports.getStartsOfMonth = getStartsOfMonth;
exports.getStartsOfAllTime = getStartsOfAllTime;
const zod_1 = __importDefault(require("zod"));
function nowPlusMinutes(m) {
    const d = new Date();
    d.setMinutes(d.getMinutes() + m);
    return d;
}
function getStartsOfDay(date) {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d;
}
function getStartsOfWeek(date) {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    d.setDate(diff);
    d.setHours(0, 0, 0, 0);
    return d;
}
function getStartsOfMonth(date) {
    const d = new Date(date);
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d;
}
function getStartsOfAllTime() {
    return new Date('1970-01-01T00:00:00Z');
}
const DAY_MS = 24 * 60 * 60 * 1000;
// Verilen tarihi (string|Date) UTC 00:00'a çeker
const toUtcMidnight = (d) => {
    const date = typeof d === 'string' || d instanceof Date ? new Date(d) : new Date(NaN);
    if (isNaN(date.getTime()))
        return date;
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0));
};
exports.toUtcMidnight = toUtcMidnight;
// Bugünün UTC 00:00'ı
const todayUtc00 = () => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
};
exports.todayUtc00 = todayUtc00;
// Yarın UTC 00:00
const tomorrowUtc00 = () => new Date((0, exports.todayUtc00)().getTime() + DAY_MS);
exports.tomorrowUtc00 = tomorrowUtc00;
exports.timezoneSchema = zod_1.default
    .string()
    .regex(/^[A-Za-z_]+\/[A-Za-z_]+(?:\/[A-Za-z_]+)?$/, 'Invalid timezone format (use IANA TZ, e.g. Europe/Istanbul)');
exports.localeSchema = zod_1.default
    .string()
    .regex(/^[a-z]{2,3}(-[A-Z]{2})?$/, 'Invalid locale format (use BCP-47, e.g. tr-TR, en-US)');
const isValidTimeZone = (tz) => {
    if (!tz)
        return true; // Alan opsiyonel olduğu için 'undefined' geçerlidir.
    try {
        // Intl API'ını kullanarak TZ'nin geçerli olup olmadığını kontrol et
        Intl.DateTimeFormat(undefined, { timeZone: tz });
        return true;
    }
    catch (e) {
        return false;
    }
};
exports.isValidTimeZone = isValidTimeZone;
//# sourceMappingURL=time.js.map