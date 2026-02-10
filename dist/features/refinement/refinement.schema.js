"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RefineItemRequestSchema = exports.RefineItemBodySchema = void 0;
const zod_1 = require("zod");
exports.RefineItemBodySchema = zod_1.z
    .object({
    userItemId: zod_1.z.string().uuid(),
    useCopyItem: zod_1.z.boolean().optional().default(false),
    copyItemUserItemId: zod_1.z.string().uuid().optional(),
    /** Number of Refinement Boost Scrolls to use (0-5, adds +5% chance each) */
    boostItemCount: zod_1.z.number().int().min(0).max(5).optional().default(0),
})
    .refine(data => {
    if (data.useCopyItem && !data.copyItemUserItemId) {
        return false;
    }
    return true;
}, {
    message: 'copyItemUserItemId is required when useCopyItem is true',
    path: ['copyItemUserItemId'],
});
exports.RefineItemRequestSchema = zod_1.z.object({
    body: exports.RefineItemBodySchema,
});
//# sourceMappingURL=refinement.schema.js.map