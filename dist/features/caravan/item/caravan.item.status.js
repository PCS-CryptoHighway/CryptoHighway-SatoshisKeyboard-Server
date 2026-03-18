"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCaravanItemStatus = void 0;
const client_1 = require("@prisma/client");
const resolveCaravanItemStatus = ({ startsAt, endsAt, now = new Date(), forcedStatus, }) => {
    if (forcedStatus === client_1.CaravanItemStatus.CANCELED) {
        return client_1.CaravanItemStatus.CANCELED;
    }
    if (endsAt.getTime() <= now.getTime()) {
        return client_1.CaravanItemStatus.ENDED;
    }
    if (startsAt.getTime() <= now.getTime() && endsAt.getTime() > now.getTime()) {
        return client_1.CaravanItemStatus.ACTIVE;
    }
    return client_1.CaravanItemStatus.SCHEDULED;
};
exports.resolveCaravanItemStatus = resolveCaravanItemStatus;
//# sourceMappingURL=caravan.item.status.js.map