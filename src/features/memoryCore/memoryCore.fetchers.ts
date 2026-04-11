import { User, MemoryCore } from '@prisma/client';
import { getUser } from '../user/user.service';

export interface MemoryCoreIncludeMap {
  user: User;
}

export const memoryCoreIncludeFetchers = {
  user: async (memoryCore: MemoryCore): Promise<User> => {
    return (await getUser(memoryCore.userId)).data;
  },
};
