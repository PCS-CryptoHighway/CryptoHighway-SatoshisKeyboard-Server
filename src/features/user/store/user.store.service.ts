import { ListItemRequest } from '../../../core/types/schema';
import { HttpError } from '../../../core/types/error';
import { ensurePermission } from '../../../core/services/permission.service';
import { prismaProblems } from '../../../utils/problems';
import { getStoreItem, listStoreItem } from '../../store/item/store.item.service';
import prisma from '../../../core/config/db';
import { UserStoreItemBidView } from './user.store.types';
import { StoreItemBidStatus } from '@prisma/client';

export const listUserStoreItemBidsById = async (storeItemId: string) => {
  try {
    const storeItem = await getStoreItem(storeItemId);
    const ownerId = storeItem.sellerId;
    ensurePermission('storeItemBid/OWN_READ', { allowRoles: ['USER'], ownerId: ownerId });
    const result = await prisma.storeItemBid.findMany({
      where: {
        storeItemId: storeItemId,
        status: StoreItemBidStatus.PLACED,
      },
      include: {
        storeItem: true,
        bidder: true,
      },
    });
    const userStoreItemBidViews: UserStoreItemBidView[] = result.map(bid => ({
      id: bid.id,
      storeItemId: bid.storeItemId,
      bidderId: bid.bidderId,
      bidderUsername: bid.bidder.username,
      bidderAvatarUrl: bid.bidder.avatarUrl ?? '',
      bid: bid.bid.toString(),
      currency: bid.currency,
      createdAt: bid.createdAt,
      storeItemName: bid.storeItem.name,
      storeItemDescription: bid.storeItem.description,
      storeItemImageUrl: bid.storeItem.imageUrl,
      storeItemPrice: bid.storeItem.price.toString(),
      storeItemCurrency: bid.storeItem.currency,
      status: bid.status,
    }));
    return { data: userStoreItemBidViews, cursor: undefined, limit: result.length };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User Store Item Bids');
  }
};

export const listUserStoreItemBids = async (userId: string) => {
  try {
    ensurePermission('storeItemBid/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
    const result = await prisma.storeItemBid.findMany({
      where: {
        status: StoreItemBidStatus.PLACED,
        storeItem: {
          sellerId: userId,
        },
      },
      include: {
        storeItem: true,
        bidder: true,
      },
    });
    const userStoreItemBidViews: UserStoreItemBidView[] = result.map(bid => ({
      id: bid.id,
      storeItemId: bid.storeItemId,
      bidderId: bid.bidderId,
      bidderUsername: bid.bidder.username,
      bidderAvatarUrl: bid.bidder.avatarUrl ?? '',
      bid: bid.bid.toString(),
      currency: bid.currency,
      createdAt: bid.createdAt,
      storeItemName: bid.storeItem.name,
      storeItemDescription: bid.storeItem.description,
      storeItemImageUrl: bid.storeItem.imageUrl,
      storeItemPrice: bid.storeItem.price.toString(),
      storeItemCurrency: bid.storeItem.currency,
      status: bid.status,
    }));
    return { data: userStoreItemBidViews, cursor: undefined, limit: result.length };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User Store Item Bids');
  }
};
