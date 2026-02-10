"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.showcaseRequestSchema = void 0;
const zod_1 = require("zod");
exports.showcaseRequestSchema = zod_1.z.object({
    body: zod_1.z
        .object({
        itemIds: zod_1.z.array(zod_1.z.string()),
    })
        .strict(),
});
//# sourceMappingURL=showcase.schema.js.map