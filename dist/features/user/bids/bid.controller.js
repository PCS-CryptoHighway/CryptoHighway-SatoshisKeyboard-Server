"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listBidHandler = void 0;
const responseModel_1 = require("../../../core/rest/responseModel");
const schema_1 = require("../../../core/types/schema");
const bid_service_1 = require("./bid.service");
const builder = new responseModel_1.ResponseModelBuilder();
const listBidHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const { id: userId } = req.params;
        const result = await (0, bid_service_1.listBid)(userId, query);
        const model = await builder.toCollectionModel(result, query);
        res.status(200).json(model);
    }
    catch (error) {
        next(error);
    }
};
exports.listBidHandler = listBidHandler;
//# sourceMappingURL=bid.controller.js.map