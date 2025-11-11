"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const campaign_route_1 = __importDefault(require("./campaign/campaign.route"));
const template_route_1 = __importDefault(require("./template/template.route"));
const preference_route_1 = __importDefault(require("./preference/preference.route"));
const device_route_1 = __importDefault(require("./device/device.route"));
const delivery_route_1 = __importDefault(require("./delivery/delivery.route"));
const router = (0, express_1.Router)();
router.use('/campaigns', campaign_route_1.default);
router.use('/templates', template_route_1.default);
router.use('/preferences', preference_route_1.default);
router.use('/devices', device_route_1.default);
router.use('/deliveries', delivery_route_1.default);
exports.default = router;
//# sourceMappingURL=notification.route.js.map