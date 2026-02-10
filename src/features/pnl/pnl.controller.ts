import { Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { getPnlStats } from './pnl.service';
import { processDailyWalletSnapshots } from '../../jobs/wallet.job';

export const getPnlStatsHandler = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id; // Authenticated user
    const stats = await getPnlStats(userId);
    res.json({ data: stats });
  } catch (error) {
    console.error('PnL Stats Error:', error);
    res.status(500).json({ error: 'Failed to fetch PnL stats' });
  }
};

export const triggerPortfolioSnapshotHandler = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;

    console.log(`Manual Portfolio Snapshot triggered by Admin (${userId})`);

    // Trigger the job logic
    // Running in background to avoid timeout if many users
    processDailyWalletSnapshots().catch(err => {
      console.error('Manual Snapshot Job Failed:', err);
    });

    res.json({
      message: 'Portfolio snapshot job triggered successfully. It will run in the background.',
      initiatedBy: userId,
    });
  } catch (error) {
    console.error('Trigger Snapshot Error:', error);
    res.status(500).json({ error: 'Failed to trigger snapshot' });
  }
};
