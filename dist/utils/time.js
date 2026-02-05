"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isValidTimeZone = exports.localeSchema = exports.timezoneSchema = exports.tomorrowUtc00 = exports.todayUtc00 = exports.toUtcMidnight = void 0;
exports.nowPlusMinutes = nowPlusMinutes;
exports.getStartsOfAllTime = getStartsOfAllTime;
exports.resolveCurrentPeriod = resolveCurrentPeriod;
exports.getPeriodStartsForDate = getPeriodStartsForDate;
exports.resolvePeriodDates = resolvePeriodDates;
const zod_1 = __importDefault(require("zod"));
function nowPlusMinutes(m) {
    const d = new Date();
    d.setMinutes(d.getMinutes() + m);
    return d;
}
function getStartsOfAllTime() {
    return new Date('1970-01-01T00:00:00Z');
}
const DAY_MS = 24 * 60 * 60 * 1000;
const toUtcMidnight = (d) => {
    const date = typeof d === 'string' || d instanceof Date ? new Date(d) : new Date(NaN);
    if (isNaN(date.getTime()))
        return date;
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0));
};
exports.toUtcMidnight = toUtcMidnight;
const todayUtc00 = () => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
};
exports.todayUtc00 = todayUtc00;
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
        return true;
    try {
        Intl.DateTimeFormat(undefined, { timeZone: tz });
        return true;
    }
    catch (e) {
        return false;
    }
};
exports.isValidTimeZone = isValidTimeZone;
function resolveCurrentPeriod(periodTypeParam) {
    const today = (0, exports.todayUtc00)();
    const periodType = normalizePeriodType(periodTypeParam);
    switch (periodType) {
        case 'DAILY':
            return {
                periodType: 'DAILY',
                periodStart: today,
            };
        case 'WEEKLY':
            return {
                periodType: 'WEEKLY',
                periodStart: getUtcWeekStart(today),
            };
        case 'MONTHLY':
            return {
                periodType: 'MONTHLY',
                periodStart: getUtcMonthStart(today),
            };
        case 'ALL_TIME':
        default:
            return {
                periodType: 'ALL_TIME',
                periodStart: getStartsOfAllTime(),
            };
    }
}
function normalizePeriodType(periodTypeParam) {
    const upper = (periodTypeParam || '').toUpperCase();
    if (upper === 'DAILY')
        return 'DAILY';
    if (upper === 'WEEKLY')
        return 'WEEKLY';
    if (upper === 'MONTHLY')
        return 'MONTHLY';
    return 'ALL_TIME';
}
function getUtcWeekStart(d) {
    const day = d.getUTCDay();
    const diffToMonday = (day + 6) % 7;
    const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diffToMonday, 0, 0, 0, 0));
    return monday;
}
function getUtcMonthStart(d) {
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1, 0, 0, 0, 0));
}
function getPeriodStartsForDate(date) {
    // 1) Günün UTC 00:00'ına çek
    const dayUtc = (0, exports.toUtcMidnight)(date);
    // 2) Haftanın Pazartesi UTC 00:00'ı
    const weekStart = getUtcWeekStart(dayUtc);
    // 3) Ayın 1'i UTC 00:00
    const monthStart = getUtcMonthStart(dayUtc);
    // 4) All-time sabit
    const allTimeStart = getStartsOfAllTime();
    return [
        { periodType: 'DAILY', periodStart: dayUtc },
        { periodType: 'WEEKLY', periodStart: weekStart },
        { periodType: 'MONTHLY', periodStart: monthStart },
        { periodType: 'ALL_TIME', periodStart: allTimeStart },
    ];
}
function resolvePeriodDates(periodTypeParam, date) {
    const utcDate = (0, exports.toUtcMidnight)(date);
    const periodType = normalizePeriodType(periodTypeParam);
    switch (periodType) {
        case 'DAILY':
            return {
                periodType: 'DAILY',
                periodStart: utcDate,
            };
        case 'WEEKLY':
            return {
                periodType: 'WEEKLY',
                periodStart: getUtcWeekStart(utcDate),
            };
        case 'MONTHLY':
            return {
                periodType: 'MONTHLY',
                periodStart: getUtcMonthStart(utcDate),
            };
        case 'ALL_TIME':
        default:
            return {
                periodType: 'ALL_TIME',
                periodStart: getStartsOfAllTime(),
            };
    }
}
//# sourceMappingURL=time.js.map