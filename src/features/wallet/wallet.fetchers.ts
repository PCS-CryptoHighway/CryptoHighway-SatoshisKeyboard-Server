import { User, Wallet } from '@prisma/client';
import { getAuthUser } from '../user/user.service';

export interface WalletIncludeMap {
  user: User;
}

export const walletIncludeFetchers = {
  user: async (wallet: Wallet): Promise<User> => {
    return await getAuthUser(wallet.userId);
  },
};
