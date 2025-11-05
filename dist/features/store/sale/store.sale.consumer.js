"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.withBackoff = withBackoff;
exports.initStoreSalesConsumer = initStoreSalesConsumer;
const logger_1 = __importDefault(require("../../../core/config/logger"));
const store_item_event_1 = require("../item/store.item.event");
const store_sale_service_1 = require("./store.sale.service");
const sleep = (ms) => new Promise(res => setTimeout(res, ms));
function isPrismaUniqueErr(e) {
    return e?.code === 'P2002';
}
async function withBackoff(run, attempts = 7, base = 2000) {
    for (let i = 1; i <= attempts; i++) {
        try {
            await run();
            return; // success
        }
        catch (err) {
            if (isPrismaUniqueErr(err)) {
                logger_1.default.warn('storeSale.create.duplicate'); // idempotent: başarı say
                return;
            }
            logger_1.default.warn('storeSale.create.retry', { attempt: i, err });
            if (i === attempts) {
                logger_1.default.error('storeSale.create.giveup', { err });
                return;
            }
            const wait = base * 2 ** (i - 1) + Math.floor(Math.random() * base);
            await sleep(wait);
        }
    }
}
function initStoreSalesConsumer() {
    if (globalThis.__salesConsumerInited)
        return;
    globalThis.__salesConsumerInited = true;
    (0, store_item_event_1.onPurchaseCompleted)(payload => {
        void withBackoff(async () => {
            await (0, store_sale_service_1.createStoreSale)(payload); // return değeri yok sayılıyor
        });
    });
}
//# sourceMappingURL=store.sale.consumer.js.map