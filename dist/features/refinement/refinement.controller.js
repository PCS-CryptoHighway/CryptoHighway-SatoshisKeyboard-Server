"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.refineMasterCheckHandler = exports.getScrollInventoryHandler = exports.getSacrificeCandidatesHandler = exports.getRefinableInventoryHandler = exports.getBlueprintsHandler = exports.getPreviewHandler = exports.refineItemHandler = void 0;
const refinement_service_1 = require("./refinement.service");
const error_1 = require("../../core/types/error");
/** Attempt to refine an item. */
const refineItemHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId)
            throw new error_1.HttpError(401, 'Unauthorized');
        const payload = req.body;
        const result = await (0, refinement_service_1.refineItem)(userId, payload);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.refineItemHandler = refineItemHandler;
/**
 * Get preview for next refinement level.
 *
 * Optional query params (Plan §35 — Apple gambling defense):
 *   ?boostCount=0..5         — number of Boost Scrolls the player intends to use
 *   ?equalSacrifice=true|false — whether they will commit an equal-level sacrifice
 *
 * Without these params the response still returns the legal scenario
 * fields (equalBonus=0, boostBonus=0, effectiveChance=baseChance), so
 * old clients see no behavior change.
 */
const getPreviewHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        const { userItemId } = req.params;
        if (!userId)
            throw new error_1.HttpError(401, 'Unauthorized');
        const boostCountRaw = req.query.boostCount;
        const equalSacrificeRaw = req.query.equalSacrifice;
        const boostCount = boostCountRaw !== undefined && !Number.isNaN(Number(boostCountRaw))
            ? Number(boostCountRaw)
            : undefined;
        const equalSacrifice = equalSacrificeRaw === 'true' || equalSacrificeRaw === '1'
            ? true
            : equalSacrificeRaw === 'false' || equalSacrificeRaw === '0'
                ? false
                : undefined;
        const result = await (0, refinement_service_1.getRefinementPreview)(userId, userItemId, { boostCount, equalSacrifice });
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getPreviewHandler = getPreviewHandler;
/** Get all blueprints for items */
const getBlueprintsHandler = async (req, res, next) => {
    try {
        const result = (0, refinement_service_1.getRefinementBlueprints)();
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getBlueprintsHandler = getBlueprintsHandler;
/**
 * GET /refinement/refinable-items
 * User'ın itemCode'u ITEM_BLUEPRINTS'te olan ve quantity > 0 olan
 * UserItem'ları döner. iOS Reforge page item picker source-of-truth.
 */
const getRefinableInventoryHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId)
            throw new error_1.HttpError(401, 'Unauthorized');
        const result = await (0, refinement_service_1.getRefinableInventory)(userId);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getRefinableInventoryHandler = getRefinableInventoryHandler;
/**
 * GET /refinement/sacrifice-candidates/:userItemId
 * Verilen target için backend kurallarına uyan sacrifice adayları.
 */
const getSacrificeCandidatesHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId)
            throw new error_1.HttpError(401, 'Unauthorized');
        const { userItemId } = req.params;
        const result = await (0, refinement_service_1.getSacrificeCandidates)(userId, userItemId);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getSacrificeCandidatesHandler = getSacrificeCandidatesHandler;
/**
 * GET /refinement/scrolls
 * { copyScrolls, boostScrolls } — clamp + display için.
 */
const getScrollInventoryHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId)
            throw new error_1.HttpError(401, 'Unauthorized');
        const result = await (0, refinement_service_1.getScrollInventory)(userId);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getScrollInventoryHandler = getScrollInventoryHandler;
/**
 * GET /refinement/refine-master-check/:userItemId
 * Pre-submit gate check — RefineMaster level >= target level mi?
 */
const refineMasterCheckHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId)
            throw new error_1.HttpError(401, 'Unauthorized');
        const { userItemId } = req.params;
        const result = await (0, refinement_service_1.checkRefineMaster)(userId, userItemId);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.refineMasterCheckHandler = refineMasterCheckHandler;
//# sourceMappingURL=refinement.controller.js.map