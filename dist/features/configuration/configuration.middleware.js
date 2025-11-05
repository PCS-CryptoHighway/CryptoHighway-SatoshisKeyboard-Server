"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateConfigValue = validateConfigValue;
const configuration_schema_1 = require("./configuration.schema");
const error_1 = require("../../core/types/error");
const zod_1 = require("zod");
function validateConfigValue(req, _res, next) {
    try {
        const { key, data } = req.body;
        const schema = configuration_schema_1.configSchemas[key];
        if (!schema) {
            return next();
        }
        const { data: parsedData, error } = schema.safeParse(data);
        if (error) {
            const issues = error.errors.map(i => `${i.path.join('.')}: ${i.message}`).join('; ');
            return next(new error_1.HttpError(400, issues, { errors: error.errors }, error_1.ErrorCode.VALIDATION_ERROR));
        }
        req.body.value = parsedData;
        next();
    }
    catch (error) {
        if (error instanceof zod_1.ZodError) {
            const issues = error.errors.map(i => `${i.path.join('.')}: ${i.message}`).join('; ');
            return next(new error_1.HttpError(400, issues, { errors: error.errors }, error_1.ErrorCode.VALIDATION_ERROR));
        }
    }
}
//# sourceMappingURL=configuration.middleware.js.map