"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toEntity = void 0;
const library_1 = require("@prisma/client/runtime/library");
const toEntity = (command) => {
    return {
        ...command,
        fromAmount: new library_1.Decimal(command.fromAmount),
        toAmount: new library_1.Decimal(command.toAmount),
        status: 'OPEN',
    };
};
exports.toEntity = toEntity;
//# sourceMappingURL=offer.mapper.js.map