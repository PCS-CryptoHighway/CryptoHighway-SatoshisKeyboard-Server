"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.triggerPortfolioSnapshotHandler = exports.getUnifiedPnlStatsHandler = exports.getPnlStatsHandler = void 0;
const pnl_service_1 = require("./pnl.service");
const wallet_job_1 = require("../../jobs/wallet.job");
const getPnlStatsHandler = async (req, res, next) => {
    try {
        const userId = req.user.uid;
        const stats = await (0, pnl_service_1.getPnlStats)(userId);
        res.json({ data: stats });
    }
    catch (error) {
        next(error);
    }
};
exports.getPnlStatsHandler = getPnlStatsHandler;
const getUnifiedPnlStatsHandler = async (req, res, next) => {
    try {
        const userId = req.user.uid; // Firebase UID
        const period = req.query.period || '7d';
        // Validate period parameter
        const validPeriods = ['24h', '7d', '30d', 'all'];
        const finalPeriod = validPeriods.includes(period) ? period : '7d';
        const stats = await (0, pnl_service_1.getUnifiedPnlStats)(userId, finalPeriod);
        res.json({ data: stats });
    }
    catch (error) {
        next(error);
    }
};
exports.getUnifiedPnlStatsHandler = getUnifiedPnlStatsHandler;
const triggerPortfolioSnapshotHandler = async (req, res, next) => {
    try {
        const userId = req.user.uid;
        console.log(`Manual Portfolio Snapshot triggered by Admin (${userId})`);
        // Trigger the job logic
        // Running in background to avoid timeout if many users
        (0, wallet_job_1.processDailyWalletSnapshots)().catch(err => {
            console.error('Manual Snapshot Job Failed:', err);
        });
        res.json({
            message: 'Portfolio snapshot job triggered successfully. It will run in the background.',
            initiatedBy: userId,
        });
    }
    catch (error) {
        next(error);
    }
};
exports.triggerPortfolioSnapshotHandler = triggerPortfolioSnapshotHandler;
//# sourceMappingURL=pnl.controller.js.map