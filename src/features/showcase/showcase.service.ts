import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';

export async function getShowcase(userId: string) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { showcase: true },
    });

    if (!user) throw new HttpError(404, 'User not found');
    if (!user.showcase.length) return { data: [] };

    // Fetch item details (UserItem + Item)
    const userItems = await prisma.userItem.findMany({
      where: {
        id: { in: user.showcase },
        userId: userId, // Ensure ownership
      },
      include: {
        item: true,
      },
    });

    // Maintain order
    const itemMap = new Map(userItems.map(i => [i.id, i]));
    const orderedItems = user.showcase.map(id => itemMap.get(id)).filter(Boolean);
    const result = orderedItems.map(entry => {
      if (!entry) return null;
      return {
        id: entry.id,
        itemId: entry.itemId,
        quantity: entry.quantity,
        level: entry.level,
        name: entry.item.name,
        imageUrl: entry.item.imageUrl,
      };
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Showcase.get');
  }
}

export async function updateShowcase(userId: string, itemIds: string[]) {
  try {
    if (!Array.isArray(itemIds)) throw new HttpError(400, 'items must be an array');
    if (itemIds.length > 3) throw new HttpError(400, 'Max 3 items allowed in showcase');

    if (itemIds.length > 0) {
      const count = await prisma.userItem.count({
        where: {
          id: { in: itemIds },
          userId: userId,
        },
      });
      if (count !== itemIds.length) {
        throw new HttpError(400, 'One or more items do not verify ownership');
      }
    }

    await prisma.user.update({
      where: { id: userId },
      data: { showcase: itemIds },
    });

    return getShowcase(userId);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Showcase.update');
  }
}
