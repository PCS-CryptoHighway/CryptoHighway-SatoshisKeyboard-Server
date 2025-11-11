"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getNotificationCampaignRunsHandler = exports.executeNotificationCampaignHandler = exports.updateNotificationCampaignHandler = exports.getNotificationCampaignsHandler = exports.getNotificationCampaignByIdHandler = exports.createNotificationCampaignHandler = void 0;
const campaign_service_1 = require("./campaign.service");
const schema_1 = require("../../../core/types/schema");
const logger_1 = __importDefault(require("../../../core/config/logger"));
//TODO: Testler yazılacak
const createNotificationCampaignHandler = async (req, res, next) => {
    try {
        const result = await (0, campaign_service_1.createNotificationCampaign)({ ...req.body, createdById: req.user?.uid });
        res.status(201).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.createNotificationCampaignHandler = createNotificationCampaignHandler;
const getNotificationCampaignByIdHandler = async (req, res, next) => {
    try {
        const result = await (0, campaign_service_1.getNotificationCampaignById)(req.params.id);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getNotificationCampaignByIdHandler = getNotificationCampaignByIdHandler;
const getNotificationCampaignsHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, campaign_service_1.getNotificationCampaigns)(query);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.getNotificationCampaignsHandler = getNotificationCampaignsHandler;
const updateNotificationCampaignHandler = async (req, res, next) => {
    try {
        const result = await (0, campaign_service_1.updateNotificationCampaign)({ ...req.body, id: req.params.id });
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.updateNotificationCampaignHandler = updateNotificationCampaignHandler;
const executeNotificationCampaignHandler = async (req, res, next) => {
    try {
        (0, campaign_service_1.executeNotificationCampaign)(req.params.id).catch(error => {
            logger_1.default.error('CRITICAL: Failed to execute notification campaign', { error });
        });
        res.status(202).json({
            message: 'Notification campaign execution started with id: ' + req.params.id,
        });
    }
    catch (error) {
        next(error);
    }
};
exports.executeNotificationCampaignHandler = executeNotificationCampaignHandler;
const getNotificationCampaignRunsHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, campaign_service_1.getNotificationCampaignRuns)(query);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getNotificationCampaignRunsHandler = getNotificationCampaignRunsHandler;
//# sourceMappingURL=campaign.controller.js.map