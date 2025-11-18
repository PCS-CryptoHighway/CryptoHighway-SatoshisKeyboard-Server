import { FriendRequestStatus } from '@prisma/client';
export interface FriendListView {
  id: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  createdAt: string;
}
