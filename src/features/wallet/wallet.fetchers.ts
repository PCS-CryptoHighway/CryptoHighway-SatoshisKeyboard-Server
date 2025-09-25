import { User, Wallet } from '@prisma/client';
import { getUser } from '../user/user.service';

export interface WalletIncludeMap {
  user: User;
}

export const walletIncludeFetchers = {
  user: async (wallet: Wallet): Promise<User> => {
    return (await getUser(wallet.userId)).data;
  },
};
