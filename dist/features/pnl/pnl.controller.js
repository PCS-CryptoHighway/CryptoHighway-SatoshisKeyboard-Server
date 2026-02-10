"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.triggerPortfolioSnapshotHandler = exports.getPnlStatsHandler = void 0;
const pnl_service_1 = require("./pnl.service");
const wallet_job_1 = require("../../jobs/wallet.job");
const getPnlStatsHandler = async (req, res) => {
    try {
        const userId = req.user.id; // Authenticated user
        const stats = await (0, pnl_service_1.getPnlStats)(userId);
        res.json({ data: stats });
    }
    catch (error) {
        console.error('PnL Stats Error:', error);
        res.status(500).json({ error: 'Failed to fetch PnL stats' });
    }
};
exports.getPnlStatsHandler = getPnlStatsHandler;
const triggerPortfolioSnapshotHandler = async (req, res) => {
    try {
        const userId = req.user.id;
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
        console.error('Trigger Snapshot Error:', error);
        res.status(500).json({ error: 'Failed to trigger snapshot' });
    }
};
exports.triggerPortfolioSnapshotHandler = triggerPortfolioSnapshotHandler;
//# sourceMappingURL=pnl.controller.js.map