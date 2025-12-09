"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listUiLogsHandler = exports.createUiLogHandler = void 0;
const ui_log_service_1 = require("./ui-log.service");
const schema_1 = require("../../core/types/schema");
const createUiLogHandler = async (req, res, next) => {
    try {
        // user may be unauthenticated; uid optional
        const uid = req.user?.uid;
        const log = await (0, ui_log_service_1.createUiLog)(req.body, uid);
        res.status(201).json({ data: { id: log.id } });
    }
    catch (error) {
        next(error);
    }
};
exports.createUiLogHandler = createUiLogHandler;
const listUiLogsHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, ui_log_service_1.listUiLogs)(query);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listUiLogsHandler = listUiLogsHandler;
//# sourceMappingURL=ui-log.controller.js.map