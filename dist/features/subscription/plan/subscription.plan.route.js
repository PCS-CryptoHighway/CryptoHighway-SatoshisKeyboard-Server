"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const subscription_plan_controller_1 = require("./subscription.plan.controller");
const validator_1 = require("../../../core/middlewares/validator");
const subscription_plan_schema_1 = require("./subscription.plan.schema");
const permission_1 = require("../../../core/middlewares/permission");
const router = (0, express_1.Router)();
/**
 * @openapi
 * /subscriptions/plans:
 *   post:
 *     summary: Abonelik planı oluştur (Admin)
 *     tags: [SubscriptionPlan]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, price, interval]
 *             properties:
 *               name:
 *                 type: string
 *               price:
 *                 type: number
 *               interval:
 *                 type: string
 *                 enum: [monthly, yearly]
 *               features:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       201:
 *         description: Plan oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   get:
 *     summary: Abonelik planlarını listele
 *     tags: [SubscriptionPlan]
 *     responses:
 *       200:
 *         description: Plan listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.post('/', (0, permission_1.requirePermission)('subscriptionPlan/CREATE', ['ADMIN']), (0, validator_1.validator)(subscription_plan_schema_1.createSubscriptionPlanRequestSchema), subscription_plan_controller_1.createSubscriptionPlanHandler);
router.get('/', subscription_plan_controller_1.getSubscriptionPlansHandler);
exports.default = router;
//# sourceMappingURL=subscription.plan.route.js.map