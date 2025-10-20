import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

export async function friendSeed() {
  const users = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'user.seed.json'), 'utf-8'));
  const friends = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'friend.seed.json'), 'utf-8'));
  const friendRequests = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'friend-request.seed.json'), 'utf-8'),
  );
  const userRoles = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'user-role.seed.json'), 'utf-8'),
  );

  for (const user of users) {
    await prisma.user.upsert({
      where: { id: user.id },
      update: {},
      create: {
        ...user,
      },
    });
  }

  for (const ur of userRoles) {
    await prisma.userRole.upsert({
      where: {
        userId_roleId: {
          userId: ur.userId,
          roleId: ur.roleId,
        },
      },
      update: {},
      create: {
        userId: ur.userId,
        roleId: ur.roleId,
      },
    });
  }

  for (const friend of friends) {
    await prisma.friend.upsert({
      where: {
        ownerId_friendId: {
          ownerId: friend.ownerId,
          friendId: friend.friendId,
        },
      },
      update: {},
      create: {
        ...friend,
      },
    });
  }

  for (const friendRequest of friendRequests) {
    await prisma.friendRequest.upsert({
      where: { id: friendRequest.id },
      update: {},
      create: {
        ...friendRequest,
      },
    });
  }
}
