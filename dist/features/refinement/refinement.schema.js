"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RefineItemRequestSchema = exports.RefineItemBodySchema = void 0;
const zod_1 = require("zod");
exports.RefineItemBodySchema = zod_1.z
    .object({
    userItemId: zod_1.z.string().uuid(),
    /** ID of the sacrifice item (same item, same level required) */
    sacrificeUserItemId: zod_1.z.string().uuid().optional(),
    /** Use Copy Scroll instead of sacrifice item (+0 to +9 only, NOT +10 or Paragon) */
    useCopyScroll: zod_1.z.boolean().optional().default(false),
    /** Number of Boost Scrolls (0-5, +5% chance each) */
    boostItemCount: zod_1.z.number().int().min(0).max(5).optional().default(0),
})
    .refine(data => data.sacrificeUserItemId || data.useCopyScroll, { message: 'Either sacrificeUserItemId or useCopyScroll must be provided', path: ['sacrificeUserItemId'] });
exports.RefineItemRequestSchema = zod_1.z.object({
    body: exports.RefineItemBodySchema,
});
//# sourceMappingURL=refinement.schema.js.map