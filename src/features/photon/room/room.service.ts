import prisma, { Tx } from '../../../core/config/db';
import { HttpError } from '../../../core/types/error';
import { validate } from '../../../utils/validate';
import { prismaProblems } from '../../../utils/problems';
import {
  createRoomCommandSchema,
  joinRoomCommandSchema,
  leaveRoomCommandSchema,
  cancelRoomCommandSchema,
  changeHostCommandSchema,
  submitScoreCommandSchema,
  startGameCommandSchema,
  mineCommandSchema,
  inviteToRoomCommandSchema,
  declineRoomInviteCommandSchema,
} from './room.schema';
import {
  ParticipantStatus,
  Prisma,
  RoomInviteStatus,
  RoomStatus,
  RoomVisibility, MemoryCoreTransactionType } from '@prisma/client';
// ⚠ ARKADAŞLIK VE ENGEL KURALI BURADA TEKRARLANMAZ, MİRAS ALINIR.
// `arkadasMi` hediye ve takasın da kullandığı TEK tanımdır; üçüncü kez
// yazmak bir gün ayrışacak üçüncü bir kopya demektir
// ([[feedback_muhur_kapsami_tiptir]]).
import { arkadasMi } from '../../gift/gift.service';
import {
  derinlikHesapla,
  kademeAcilabilirMi,
  yeniAnahtarlar,
} from '../rift/rift.engine';
import { ANAHTAR_DERINLIKLERI, direnc } from '../rift/rift.config';
import { isBlockedEitherWay } from '../../chat/chat.service';
import { ListItemRequest } from '../../../core/types/schema';
import logger from '../../../core/config/logger';
import { buildWhere } from '../../../utils/filter-parser';
import { buildOrderBy } from '../../../utils/deployment-by';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { RoomListView } from './room.types';
import {
  MINE_COOLDOWN_MS,
  ROOM_CURSOR_DEFAULTS,
  ROOM_SORT_CFG,
  TIER_BASE_REWARD_USD,
} from './room.config';
import { getUserItemById } from '../../user/item/user.item.service';
import { Decimal } from '@prisma/client/runtime/library';
import { depositFunds } from '../../memoryCore/memoryCore.service';
import { leaderboardQueue } from '../../leaderboard/leaderboard.queue';

/**
 * ⚠ RIFT ALANLARI BURADA — YOKSA ÖZELLİK VAR AMA GÖRÜNMEZ (2026-08-27).
 *
 * `depth`/`tier`/`visibility` sunucuda yazılıyordu ve bu `select` onları
 * DÖNDÜRMÜYORDU: oyuncu kaçıncı derinlikte olduğunu, odanın hangi kademede
 * olduğunu, kapının açık mı kapalı mı olduğunu göremezdi. Bu deponun en sık
 * kusuru — alan doğuyor, kimse okumuyor.
 */
const getRoomSelect = {
  id: true,
  hostId: true,
  gameId: true,
  photonRoomId: true,
  maxPlayers: true,
  status: true,
  visibility: true,
  tier: true,
  dimension: true,
  depth: true,
};

export const createRoom = async (cmd: unknown) => {
  try {
    const data = validate(createRoomCommandSchema, cmd);
    const newRoom = await prisma.$transaction(async tx => {
      const existingRoom = await tx.room.findFirst({
        where: {
          hostId: data.hostId,
          status: { notIn: [RoomStatus.CANCELLED, RoomStatus.FINISHED] },
        },
      });
      if (existingRoom) {
        throw new HttpError(409, 'Host already has an active room.');
      }
      // Slug ARTIK PARAMETRE (bkz. `createRoomCommandSchema.gameSlug`).
      // ⚠ Bilinmeyen slug 404 verir ve bu KASITLI: sessizce varsayılan bir
      // oyuna düşmek, oyuncunun MineRift sandığı odayı FightArena'da açardı.
      const game = await tx.game.findUnique({
        where: { slug: data.gameSlug },
        select: { id: true },
      });
      if (!game) {
        throw new HttpError(404, `Game with slug: ${data.gameSlug} is not found`);
      }

      // ═══ 🔴 KADEME KAPISI — KADEME KAZANILIR, SEÇİLMEZ (2026-08-27) ════
      //
      // `Room.tier` ödülü çarpıyor (TIER_1=1 · TIER_2=2 · TIER_3=5). Bir
      // tur önce o çarpanı İSTEMCİ gönderiyordu; odaya taşındı. Ama oda da
      // onu hiçbir yerden ALMIYORDU (ölçüldü: `tier`e yazan kod 0) — yani
      // merdiven tanımlıydı ve iki basamağı ULAŞILAMAZDI.
      //
      // Şimdi kademe istenebilir, ama ANAHTARA karşı ölçülür. Anahtar
      // rift derinliğinden düşer ve SATIN ALINAMAZ — aksi hâlde ödül
      // çarpanı doğrudan satılabilir olurdu.
      const istenenKademe = data.tier ?? 'TIER_1';
      const anahtarlar = await tx.riftKey.findMany({
        where: { userId: data.hostId },
        select: { tier: true },
      });
      if (!kademeAcilabilirMi(istenenKademe, anahtarlar.map(a => a.tier))) {
        throw new HttpError(
          403,
          `Tier ${istenenKademe} is not unlocked`,
          undefined,
          'RIFT_TIER_LOCKED',
        );
      }
      const room = await tx.room.create({
        data: {
          hostId: data.hostId,
          gameId: game.id,
          photonRoomId: data.photonRoomId,
          // ⚠ Varsayılan PRIVATE ve bu bir KARAR: açık kapı bir SEÇİM
          // olmalı, bir unutma değil (deponun `LFA_ONLY_LAUNCH` ilkesi).
          visibility: data.visibility ?? RoomVisibility.PRIVATE,
          // 🔴 KADEME KAZANILIR — kapı yukarıda, anahtara karşı ölçüldü.
          tier: istenenKademe,
        },
        select: getRoomSelect,
      });
      await joinRoom(
        {
          photonRoomId: room.photonRoomId,
          userId: data.hostId,
          items: data.items,
          actorNumber: data.actorNumber,
        },
        tx,
      );
      return room;
    });
    return newRoom;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};

export const joinRoom = async (cmd: unknown, tx: Tx = prisma) => {
  try {
    const { photonRoomId, userId, items, actorNumber } = validate(joinRoomCommandSchema, cmd);
    const room = await tx.room.findUnique({
      where: { photonRoomId, status: RoomStatus.ACTIVE },
      select: {
        id: true,
        gameId: true,
        photonRoomId: true,
        maxPlayers: true,
        hostId: true,
        visibility: true,
        _count: { select: { players: true } },
      },
    });
    if (!room) {
      throw new HttpError(404, 'Room not found.');
    }
    // ═══ 🔴 ODANIN KAPISI (2026-08-27) ═══════════════════════════════════
    //
    // ⚠ SIRA: bu kapı DOLULUK denetiminden ÖNCE gelir ve bu ölçümle seçildi.
    // Sonra gelseydi, davet edilmemiş bir yabancı "Room is full" cevabını
    // alırdı — yani odanın KAÇ KİŞİ olduğunu öğrenirdi. Girmesine izin
    // verilmeyen birine oda hakkında hiçbir şey söylenmez; aynı ilke
    // `inviteToRoom`un 404'ünde de var.
    //
    // Buraya kadar katılımın tek şartı `photonRoomId`yi BİLMEKTİ — ve o
    // id'yi İSTEMCİ seçiyor (`createRoomCommandSchema.photonRoomId`). Yani
    // bir dizeyi bilen herkes herhangi bir ACTIVE odaya giriyordu: davet
    // yok, gizlilik yok, sahiplik denetimi yok.
    //
    // ⚠ KAPI KATILIMIN NOKTASINDA, ilanın noktasında değil — §4h'nin
    // dersi birebir bu ([[feedback_muhur_kapsami_tiptir]]): kuralı
    // "oda kurma" tarafına koysaydım, ikinci bir katılım yolu doğduğu gün
    // sessizce atlanırdı ve hiçbir test kırılmazdı.
    //
    // ⚠ VE AYRI BİR "daveti kabul et" UCU YOK: kabul etmek KATILMAKTIR.
    // İkinci bir yol, buradaki her kapının (oda dolu mu · ACTIVE mi ·
    // ekipman geçerli mi) ikinci bir kopyasını doğururdu.
    const evSahibiMi = room.hostId === userId;
    if (!evSahibiMi && room.visibility === RoomVisibility.PRIVATE) {
      const davet = await tx.roomInvite.findUnique({
        where: { photonRoomId_toUserId: { photonRoomId: room.photonRoomId, toUserId: userId } },
        select: { id: true, status: true },
      });
      if (!davet || davet.status !== RoomInviteStatus.PENDING) {
        // ⚠ 404 DEĞİL 403: oda VAR ve oyuncu onu adıyla çağırdı. 404 burada
        // bir yalan olurdu. Ama ters yön de yanlış olur — bkz. `inviteToRoom`,
        // orada 404 KASITLI.
        throw new HttpError(403, 'Room is private.', undefined, 'ROOM_NOT_INVITED');
      }
      // Davet TÜKETİLİR — ikinci kez kullanılamaz.
      await tx.roomInvite.update({
        where: { id: davet.id },
        data: { status: RoomInviteStatus.ACCEPTED, respondedAt: new Date() },
      });
    }

    if (room._count.players >= room.maxPlayers) {
      throw new HttpError(400, 'Room is full.');
    }
    const userItems = await validateAndGetEquipmentItems(
      { userId, gameId: room.gameId, itemIds: items },
      tx,
    );
    const participant = await tx.participant.create({
      data: {
        photonRoomId: room.photonRoomId,
        userId,
        actorNumber,
        equipmentItems: {
          create: userItems.map(ui => ({
            userItem: { connect: { id: ui.userItemId } },
          })),
        },
      },
      include: {
        equipmentItems: {
          include: { userItem: { select: { id: true, itemId: true, quantity: true } } },
        },
      },
    });

    return participant;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Participant');
  }
};

export const leaveRoom = async (cmd: unknown, tx: Tx = prisma) => {
  try {
    const { photonRoomId, userId } = validate(leaveRoomCommandSchema, cmd);
    const room = await tx.room.findFirst({
      where: {
        photonRoomId,
        status: { in: [RoomStatus.ACTIVE, RoomStatus.RUNNING, RoomStatus.SCORED] },
      },
      select: {
        id: true,
        hostId: true,
        photonRoomId: true,
        status: true,
      },
    });
    if (!room) {
      throw new HttpError(404, 'Active, running or scored room not found.');
    }
    const participant = await tx.participant.findUnique({
      where: {
        photonRoomId_userId: { photonRoomId: room.photonRoomId, userId },
      },
      select: { id: true, status: true },
    });
    if (!participant) {
      throw new HttpError(404, 'Participant not found in this room.');
    }
    if (participant.status !== ParticipantStatus.ACTIVE) {
      return;
    }
    const isHostLeaving = room.hostId === userId;
    if (room.status === RoomStatus.ACTIVE) {
      await tx.participant.delete({
        where: { id: participant.id },
      });
      const remainingActiveCount = await tx.participant.count({
        where: {
          photonRoomId: room.photonRoomId,
          status: ParticipantStatus.ACTIVE,
        },
      });
      if (remainingActiveCount === 0) {
        await tx.room.update({
          where: { id: room.id },
          data: {
            status: RoomStatus.CANCELLED,
            cancelledAt: new Date(),
          },
        });

        return;
      }
      if (isHostLeaving) {
        const nextHost = await tx.participant.findFirst({
          where: {
            photonRoomId: room.photonRoomId,
            status: ParticipantStatus.ACTIVE,
          },
          orderBy: { actorNumber: 'asc' },
          select: { userId: true },
        });
        if (nextHost) {
          await tx.room.update({
            where: { id: room.id },
            data: { hostId: nextHost.userId },
          });
        }
      }
      return;
    }
    let newParticipantStatus: ParticipantStatus;
    if (room.status === RoomStatus.SCORED) {
      newParticipantStatus = ParticipantStatus.FINISHED;
    } else {
      newParticipantStatus = ParticipantStatus.LEFT;
    }
    const data: Prisma.ParticipantUpdateInput = {
      status: newParticipantStatus,
      updatedAt: new Date(),
    };
    if (newParticipantStatus === ParticipantStatus.LEFT) {
      data.leftAt = new Date();
    }
    if (newParticipantStatus === ParticipantStatus.FINISHED) {
      data.finishedAt = new Date();
    }
    await tx.participant.update({ where: { id: participant.id }, data });
    const remainingActiveCount = await tx.participant.count({
      where: {
        photonRoomId: room.photonRoomId,
        status: ParticipantStatus.ACTIVE,
      },
    });
    if (remainingActiveCount === 0) {
      const newRoomStatus =
        room.status === RoomStatus.SCORED ? RoomStatus.FINISHED : RoomStatus.CANCELLED;

      const timestampField = newRoomStatus === RoomStatus.FINISHED ? 'finishedAt' : 'cancelledAt';

      await tx.room.update({
        where: { id: room.id },
        data: {
          status: newRoomStatus,
          [timestampField]: new Date(),
        },
      });

      return;
    }
    if (isHostLeaving) {
      const nextHost = await tx.participant.findFirst({
        where: {
          photonRoomId: room.photonRoomId,
          status: ParticipantStatus.ACTIVE,
        },
        orderBy: { actorNumber: 'asc' },
        select: { userId: true },
      });

      if (nextHost) {
        await tx.room.update({
          where: { id: room.id },
          data: { hostId: nextHost.userId },
        });
      }
    }
    return;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Participant');
  }
};

export const cancelRoom = async (cmd: unknown, tx: Tx = prisma) => {
  try {
    const { photonRoomId, userId } = validate(cancelRoomCommandSchema, cmd);

    const room = await tx.room.findUnique({
      where: { photonRoomId, status: RoomStatus.ACTIVE },
      select: { id: true, hostId: true },
    });
    if (!room) {
      throw new HttpError(404, 'Room not found.');
    }

    if (room.hostId !== userId) {
      throw new HttpError(403, 'Forbidden: Only the host can cancel the room.');
    }
    await tx.room.update({
      where: { id: room.id },
      data: { status: RoomStatus.CANCELLED, cancelledAt: new Date() },
    });
    return;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};

export const changeHost = async (cmd: unknown, tx: Tx = prisma) => {
  try {
    const { photonRoomId, newHostUserId } = validate(changeHostCommandSchema, cmd);

    const room = await tx.room.findFirst({
      where: {
        photonRoomId,
        status: { in: [RoomStatus.ACTIVE, RoomStatus.RUNNING] },
      },
      select: { id: true, hostId: true, photonRoomId: true },
    });

    if (!room) {
      throw new HttpError(404, 'Active or running room not found.');
    }

    if (room.hostId === newHostUserId) {
      throw new HttpError(400, 'New host is already the host.');
    }

    const newHostIsParticipant = await tx.participant.findUnique({
      where: { photonRoomId_userId: { photonRoomId: room.photonRoomId, userId: newHostUserId } },
      select: { userId: true },
    });

    if (!newHostIsParticipant) {
      throw new HttpError(404, 'New host is not a participant in this room.');
    }

    const updatedRoom = await tx.room.update({
      where: { id: room.id },
      data: {
        hostId: newHostIsParticipant.userId,
      },
      select: getRoomSelect,
    });

    return updatedRoom;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};

export const getRoomByPhotonId = async (photonRoomId: string, tx: Tx = prisma) => {
  const room = await tx.room.findFirst({
    where: {
      photonRoomId,
      status: { not: RoomStatus.CANCELLED },
    },
    select: {
      ...getRoomSelect,
      _count: { select: { players: true } },
      status: true,
      players: true,
    },
  });
  if (!room) {
    throw new HttpError(404, 'Active room with this Photon ID not found.');
  }
  // ⚠ ELLE ALAN SAYMAK KURALI İKİYE BÖLER (2026-08-27).
  //
  // Burası `getRoomSelect`i yayıyordu ama return ALANLARI ELLE sayıyordu —
  // yani şekil İKİ YERDE karar veriliyordu. `depth`/`tier`/`visibility`
  // select'e eklendi, return'e eklenmedi ve istemciye HİÇ ULAŞMADI: özellik
  // vardı, görünmezdi. Test tam bunu yakaladı.
  //
  // Artık tek karar noktası `getRoomSelect`; buradan yalnız istemciye ait
  // olmayan `_count` ayıklanır.
  const { _count, ...gorunum } = room;
  void _count;
  return gorunum;
};

export const getRoomParticipantByPhotonRoomIdAndUserId = async (
  photonRoomId: string,
  userId: string,
  tx: Tx = prisma,
) => {
  try {
    const participant = await tx.participant.findUnique({
      where: { photonRoomId_userId: { photonRoomId, userId } },
      select: {
        id: true,
        photonRoomId: true,
        userId: true,
      },
    });
    if (!participant) {
      throw new HttpError(404, 'Participant not found.');
    }
    return participant;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Participant');
  }
};

type GetEquipmentItemsParams = {
  userId: string;
  gameId: string;
  itemIds: string[];
};

const validateAndGetEquipmentItems = async (
  { userId, gameId, itemIds }: GetEquipmentItemsParams,
  tx: Tx = prisma,
) => {
  if (!itemIds || itemIds.length === 0) return [];

  const userItems = await Promise.all(
    itemIds.map(async itemId => {
      const item = await getUserItemById(tx, itemId);
      return {
        userItemId: item.id,
        categoryId: item.categoryId!,
        gameId: item.gameId!,
        userId: item.userId,
        availableQuantity: item.availableQuantity,
      };
    }),
  );

  for (const ui of userItems) {
    if (ui.userId !== userId) {
      throw new HttpError(400, 'One or more items do not belong to the user.');
    }
    if (ui.gameId !== gameId) {
      throw new HttpError(400, 'One or more items do not belong to the game.');
    }
    if (ui.availableQuantity <= 0) {
      throw new HttpError(400, 'One or more items have no available quantity.');
    }
  }

  const catSet = new Set<string>();
  for (const ui of userItems) {
    const cat = ui.categoryId;
    if (catSet.has(cat)) {
      throw new HttpError(400, 'Multiple items from the same category are not allowed.');
    }
    catSet.add(cat);
  }

  return userItems;
};

export async function listRoom(req: ListItemRequest) {
  try {
    const { search, query, cursor, limit, sort } = req.query;
    logger.debug('photon.rooms.list.start', { query, cursor, limit, sort, search });

    const baseWhere = buildWhere({
      search,
      query,
      searchFields: [],
    });

    const where: Prisma.RoomWhereInput = {
      ...baseWhere,
    };

    const orderByRaw = buildOrderBy(sort, ROOM_SORT_CFG, ROOM_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const page = await listWithCursorKeyset<
      Prisma.RoomWhereInput,
      Prisma.RoomGetPayload<{
        include: { host: true; players: { include: { equipmentItems: true } } };
      }>,
      RoomListView
    >({
      prismaFindMany: args =>
        prisma.room.findMany({
          ...(args as Prisma.RoomFindManyArgs),
          include: { host: true, players: { include: { equipmentItems: true } } },
        }),
      sortCfg: ROOM_SORT_CFG,
      cursorDefaults: ROOM_CURSOR_DEFAULTS,
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: room => ({
        id: room.id,
        hostId: room.hostId,
        gameId: room.gameId,
        photonRoomId: room.photonRoomId,
        maxPlayers: room.maxPlayers,
        players: room.players,
        createdAt: room.createdAt,
        status: room.status,
      }),
    });

    logger.info('photon.rooms.list.success.cursor', { count: page.data.length });
    return page;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
}

export const startGame = async (cmd: unknown, tx: Tx = prisma) => {
  try {
    const { photonRoomId, userId } = validate(startGameCommandSchema, cmd);

    const room = await tx.room.findUnique({
      where: { photonRoomId, status: RoomStatus.ACTIVE },
      select: { id: true, hostId: true, status: true },
    });

    if (!room) {
      throw new HttpError(404, 'Room not found.');
    }

    if (room.hostId !== userId || room.status !== RoomStatus.ACTIVE) {
      throw new HttpError(403, 'Forbidden: Only the host can start the game.');
    }

    const updatedRoom = await tx.room.update({
      where: { id: room.id },
      data: {
        status: RoomStatus.RUNNING,
        runningAt: new Date(),
      },
      select: getRoomSelect,
    });

    return updatedRoom;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};

/**
 * Koşuyu SONUÇLANDIR — skoru SUNUCU hesaplar.
 *
 * ═══ 🔴 KAPATILAN KUSUR ═════════════════════════════════════════════════
 * Eskiden host istemcisi `score` VE her oyuncunun `personalScore`unu
 * gönderiyordu — kendi skoru dahil — ve o değer doğrudan LEADERBOARD
 * kuyruğuna gidiyordu. Kötü niyetli bir host kendini zirveye yazabiliyordu.
 *
 * Ve bu, oyunun kendi kanonuyla doğrudan çelişiyordu: LFA'da sıralama ÇİĞ
 * dokunuş sayısıdır (`lfa.redis.ts` `scoreBN += 1n`), item çarpanı bile
 * yoktur. Burada ise sıralama, host'un yazdığı bir sayıydı.
 *
 * ⚠ Kusur SESSİZDİ: sıralama yalnız bir sayı gösterir, nereden geldiğini
 * söylemez.
 *
 * ═══ SUNUCUNUN ZATEN SAHİP OLDUĞU GERÇEK ════════════════════════════════
 * Her `mine` çağrısı sunucuda DOĞRULANIYOR (oda üyeliği · ACTIVE durumu ·
 * bekleme süresi) ve `comboCount`u ATOMİK olarak artırıyor. Yani sunucu
 * kimin kaç kez madencilik yaptığını ZATEN BİLİYOR.
 *
 * ⇒ `personalScore` = `comboCount` (sunucunun kendi saydığı)
 * ⇒ `score`         = `runningAt` → şimdi (sunucunun kendi ölçtüğü süre, ms)
 *
 * ⚠ EŞİTLİK KURALI YAZILI: aynı sayıda madencilik yapan iki oyuncu, ÖNCE
 * bitiren (`lastMinedAt` daha erken) üstte olur; o da eşitse `id`. Rastgele
 * bir sıra, aynı koşuyu iki kez okuyunca farklı sonuç verirdi.
 */
export const submitScore = async (cmd: unknown, tx: Tx = prisma) => {
  try {
    const { photonRoomId, userId } = validate(submitScoreCommandSchema, cmd);

    const room = await tx.room.findUnique({
      where: { photonRoomId, status: RoomStatus.RUNNING },
      select: { id: true, hostId: true, status: true, photonRoomId: true, runningAt: true },
    });

    if (!room) {
      throw new HttpError(404, 'Room not found.');
    }

    if (room.hostId !== userId || room.status !== RoomStatus.RUNNING) {
      throw new HttpError(403, 'Forbidden: Only the host can submit the score.');
    }

    // 🔴 SKOR KAYNAĞI: sunucunun KENDİ saydığı madencilik.
    const participants = await tx.participant.findMany({
      where: {
        photonRoomId: room.photonRoomId,
        status: ParticipantStatus.ACTIVE,
      },
      select: { id: true, userId: true, comboCount: true, lastMinedAt: true },
    });

    if (participants.length === 0) {
      throw new HttpError(400, 'NO_ACTIVE_PLAYERS');
    }

    // Sıralama DETERMİNİSTİK: madencilik ÇOK olan üstte; eşitse ÖNCE bitiren;
    // o da eşitse `id`. Rastgele sıra, aynı koşuyu iki kez okuyunca farklı
    // sonuç verirdi.
    const rankedPlayers = participants
      .slice()
      .sort((a, b) => {
        if (b.comboCount !== a.comboCount) return b.comboCount - a.comboCount;
        const at = a.lastMinedAt?.getTime() ?? Number.POSITIVE_INFINITY;
        const bt = b.lastMinedAt?.getTime() ?? Number.POSITIVE_INFINITY;
        if (at !== bt) return at - bt;
        return a.id.localeCompare(b.id);
      })
      .map((p, index) => ({
        userId: p.userId,
        participantId: p.id,
        personalScore: p.comboCount,
        rankInRoom: index + 1,
      }));

    const scoredAt = new Date();
    // 🔴 SÜRE DE SUNUCUDAN: `runningAt` sunucu tarafından yazılıyor
    // (`startGame`). İstemcinin bildirdiği bir süre, sıfır da olabilirdi.
    // ⚠ `runningAt` yoksa 0: uydurmak yerine "ölçemedim" demek.
    const scoreMs = room.runningAt
      ? Math.max(0, scoredAt.getTime() - room.runningAt.getTime())
      : 0;

    await Promise.all(
      rankedPlayers.map(rp =>
        tx.participant.update({
          where: { id: rp.participantId },
          data: {
            personalScore: rp.personalScore,
            rankInRoom: rp.rankInRoom,
          },
        }),
      ),
    );

    const updatedRoom = await tx.room.update({
      where: { id: room.id },
      data: {
        scoredAt,
        status: RoomStatus.SCORED,
        score: scoreMs,
      },
      select: getRoomSelect,
    });

    const jobs = rankedPlayers.map(rp => ({
      kind: 'MINERIFT' as const,
      userId: rp.userId,
      roomId: room.id,
      scoreMs,
      scoredAt: scoredAt.toISOString(),
      rankInRoom: rp.rankInRoom,
      personalScore: rp.personalScore,
    }));

    await Promise.all(jobs.map(job => leaderboardQueue.add('entry', job)));

    return updatedRoom;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};

/**
 * Processes a mine request from a participant.
 *
 * Formula: `finalUSD = BASE_USD[tier] × activePlayerCount × usdMultiplier × dimensionMultiplier`
 *
 * - `usdMultiplier`: Client-driven multiplier from Speed Master CPS boost and combo.
 * - `dimension`: 1 = normal, 2 = Dimension 2 (×2.0 bonus).
 *
 * Combo tracking is fully client-side; backend only validates participation and distributes rewards.
 */
export const mine = async (cmd: unknown) => {
  try {
    const parsed = validate(mineCommandSchema, cmd);

    await prisma.$transaction(async tx => {
      const room = await tx.room.findFirst({
        where: {
          photonRoomId: parsed.photonRoomId,
          status: { in: [RoomStatus.RUNNING, RoomStatus.SCORED] },
          players: {
            some: {
              userId: parsed.userId,
              status: ParticipantStatus.ACTIVE,
            },
          },
        },
        select: {
          id: true,
          hostId: true,
          status: true,
          // 🔴 ÖDÜL ÇARPANLARI ODADAN. İstemci artık bunları göndermiyor.
          tier: true,
          dimension: true,
          depth: true,
          players: {
            where: { status: ParticipantStatus.ACTIVE },
            select: { userId: true },
          },
        },
      });

      if (!room) {
        throw new HttpError(404, 'Room not found.');
      }

      // ⚠ Bu artık bir ÖDEME girdisi DEĞİL, bir tutarlılık kontrolü:
      // yukarıdaki `where` zaten çağıranın ACTIVE katılımcı olmasını
      // şart koşuyor, yani sayı 1'in altına düşemez. Düşerse veri
      // tutarsızdır ve sessizce ödeme yapmaktansa patlamak doğrudur.
      const activePlayerCount = room.players.length;
      if (activePlayerCount === 0) {
        throw new HttpError(400, 'NO_ACTIVE_PLAYERS');
      }

      const participant = await tx.participant.findUnique({
        where: {
          photonRoomId_userId: {
            photonRoomId: parsed.photonRoomId,
            userId: parsed.userId,
          },
        },
        select: {
          id: true,
          status: true,
          lastMinedAt: true,
        },
      });

      if (!participant || participant.status !== ParticipantStatus.ACTIVE) {
        throw new HttpError(400, 'PLAYER_NOT_ACTIVE_IN_ROOM');
      }

      // 🔴 BEKLEME SÜRESİ — `lastMinedAt` şemada VARDI ve hiç okunmuyordu
      // (ölçüldü: 0 isabet). Alan tam bu iş için konmuş, hiç bağlanmamış:
      // `mine` istendiği kadar hızlı çağrılabiliyor ve HER çağrı TÜM
      // oyunculara para basıyordu.
      //
      // ⚠ Kontrol ATOMİK yazımla birlikte yapılır (aşağıdaki `updateMany`):
      // burada yalnız erken ve ANLAŞILIR bir hata veriliyor. Yarışı kesen
      // şey koşullu yazımdır ([[feedback_koruma_zamanlamaya_birakilmaz]]).
      const simdi = new Date();
      if (
        participant.lastMinedAt &&
        simdi.getTime() - participant.lastMinedAt.getTime() < MINE_COOLDOWN_MS
      ) {
        throw new HttpError(429, 'MINE_COOLDOWN', undefined, 'MINE_COOLDOWN');
      }

      // 🔴 ATOMİK SAHİPLENME: `lastMinedAt`i koşullu yaz. İki eşzamanlı
      // istek de yukarıdaki `if`i geçebilir; kapıyı tutan şey bu yazımdır.
      const esik = new Date(simdi.getTime() - MINE_COOLDOWN_MS);
      const sahiplen = await tx.participant.updateMany({
        where: {
          id: participant.id,
          OR: [{ lastMinedAt: null }, { lastMinedAt: { lte: esik } }],
        },
        data: { lastMinedAt: simdi, comboCount: { increment: 1 } },
      });
      if (sahiplen.count === 0) {
        throw new HttpError(429, 'MINE_COOLDOWN', undefined, 'MINE_COOLDOWN');
      }

      // 🔴 ÇARPANLAR ODADAN — istemci hiçbirini bildirmiyor.
      const odaTier = (room.tier as 'TIER_1' | 'TIER_2' | 'TIER_3') ?? 'TIER_1';
      const baseReward = TIER_BASE_REWARD_USD[odaTier] ?? TIER_BASE_REWARD_USD.TIER_1;
      const dimensionMultiplier = room.dimension === 2 ? new Decimal(2) : new Decimal(1);

      // ═══ 🔴 PARTİ BÜYÜKLÜĞÜ PARA ÇARPMAZ (2026-08-27) ══════════════════
      //
      // Buradaki iki satır birlikte bir MUSLUKTU ve ölçüldü:
      //
      //     rewardPerPlayer = base × N × dim          ← N ile çarpılıyordu
      //     room.players.map(p => depositFunds(p, …)) ← ve N oyuncuya
      //
      // ⇒ çağrı başına `base × N²`. Bekleme süresi OYUNCU başına olduğu için
      // aynı saniyede N oyuncunun N'i de çağırabiliyor ⇒ saniyede
      // **`base × N³`**. Testle ölçüldü: N=3'te toplam **27×** solo.
      //
      // ⚠ Ve musluğun anahtarı BEDAVA: misafir girişi %100 canlı,
      // `photonRoomId`yi İSTEMCİ seçiyor, `joinRoom` davet/gizlilik denetimi
      // taşımıyor. "Dört oyuncu" bulmak sosyal bir iş değil, dört hesap.
      //
      // 🔬 VE BU BİR TASARIM KARARI DEĞİLDİ: çarpanın hiçbir yorumu, hiçbir
      // testi, hiçbir commit gerekçesi yoktu — `f4a7a05`in taşıdığı, kimsenin
      // sorgulamadığı bir satırdı. Sessizdi: bakiye artışı "co-op bonusu"
      // gibi görünür ([[feedback_olcek_sessiz_yuvarlar]] kardeşi — para
      // YARATILIYOR ve bunu kimse söylemiyor).
      //
      // ═══ KURAL: GELİR EYLEMİ İZLER, KADROYU DEĞİL ═════════════════════
      // Bir madencilik = bir birim; onu YAPAN alır. Bu, oyunun kendi
      // kanonunun aynısı: LFA'da sıralama çiğ dokunuştur (`scoreBN += 1n`,
      // item çarpanı yok) ve Clash'te deste iki oyuncuda da aynıdır.
      // Sahip olunan şey (item · hesap · arkadaş) geliri çarpmaz.
      //
      // ⚠ CO-OP'UN SEBEBİ SİLİNMİYOR, YERİ DEĞİŞİYOR: birlikte oynamanın
      // karşılığı rift'in KENDİ içeriğinden gelir (paylaşık derinlik ·
      // anahtar · ölçekli direnç) — bir ödeme çarpanından değil. O içerik
      // M5'in işi ve bunun ÜSTÜNE kurulacak.
      //
      // ⚠ Bölerek dağıtmak (`base / N`) REDDEDİLDİ: asimetrik yuvarlama
      // para yaratır/yok eder. Bölme yok.
      const odul = baseReward.mul(dimensionMultiplier);

      await depositFunds(
        tx,
        { userId: parsed.userId, amount: odul },
        {
          type: MemoryCoreTransactionType.REWARD,
          referenceType: 'ROOM_MINE',
          description: 'Mining reward (base × dimension multiplier)',
        },
      );

      // ═══ RIFT ÇEKİRDEĞİ (2026-08-27) ══════════════════════════════════
      //
      // Derinlik HAVUZLANMIŞ madencilikten TÜRETİLİR — odadaki herkesin
      // `comboCount` toplamından, her seferinde yeniden. Artımlı bir sayaç
      // olsaydı bir kayıp yazım derinliği KALICI olarak yanlış bırakırdı
      // ve kimse fark etmezdi.
      //
      // 🔴 VE DERİNLİK ÖDÜLÜ ÇARPMAZ — yukarıdaki `odul` ondan bağımsız.
      // Derinliğin karşılığı bir ANAHTARDIR: üst kademede oda açma hakkı.
      // Bunu bir çarpana bağlamak, bu turda kapatılan `N³` musluğunu
      // "ilerleme" adıyla yeniden açardı.
      //
      // ⚠ CO-OP'UN TEK KARŞILIĞI BU: dört kişi derinliğe dört kat hızlı
      // iner, ama her oyuncunun geliri kendi eylemine eşit kalır.
      const havuz = await tx.participant.aggregate({
        where: { photonRoomId: parsed.photonRoomId, status: ParticipantStatus.ACTIVE },
        _sum: { comboCount: true },
      });
      const rift = derinlikHesapla(havuz._sum.comboCount ?? 0);

      if (rift.derinlik !== room.depth) {
        await tx.room.update({
          where: { id: room.id },
          data: { depth: rift.derinlik },
        });
      }

      // ANAHTAR — odadaki HERKESE, çünkü derinliğe BİRLİKTE inildi.
      //
      // 🔴 AMA YALNIZ BU EYLEMLE GEÇİLENLER (`yeniAnahtarlar`). Yolun
      // TAMAMINI dağıtmak, derin bir odaya SONRADAN davet edilen oyuncuya
      // ilk tick'te **emeksiz anahtar** verirdi — üst kademeye erişim bir
      // davetle satın alınabilir olurdu. Anahtar, derinliğin GEÇİLDİĞİ
      // anda odada olanların hakkıdır.
      //
      // ⚠ `createMany` + `skipDuplicates`: unique kısıt `(userId, tier)`;
      // ikinci anahtar hiçbir şey açmaz. Sessizce atlamak DOĞRU davranış —
      // hata atmak odayı kilitlerdi.
      const dusenler = yeniAnahtarlar(room.depth, rift.derinlik);
      if (dusenler.length > 0) {
        await tx.riftKey.createMany({
          data: dusenler.flatMap(tier =>
            room.players.map(pl => ({
              userId: pl.userId,
              tier,
              earnedIn: parsed.photonRoomId,
            })),
          ),
          skipDuplicates: true,
        });
      }
    });

    logger.info('photon.rooms.mine.success', {
      photonRoomId: parsed.photonRoomId,
      userId: parsed.userId,
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Room');
  }
};

/**
 * ODAYA DAVET — "party kurma"nın sunucu tarafı (2026-08-27).
 *
 * The Reader'ın kendi kelimesi: *"arkadaş ekleme hediye göderme takas yapma
 * party kurma gibi"*. Arkadaşlık · hediye · takas indi; bu, dördüncüsü.
 *
 * 🔴 SUNUCU OTORİTER: istemciden gelen tek şey NİYET (kimi çağırdığın).
 * Davet edilebilir mi, oda uygun mu, kadro dolu mu — hepsi burada ölçülür.
 */
export const inviteToRoom = async (cmd: unknown) => {
  const { photonRoomId, fromUserId, toUserId } = validate(inviteToRoomCommandSchema, cmd);

  if (fromUserId === toUserId) {
    throw new HttpError(400, 'Cannot invite yourself', undefined, 'INVITE_SELF');
  }

  return prisma.$transaction(async tx => {
    // ⚠ 404 BURADA KASITLI ve `joinRoom`daki 403'ün TERSİ değil, TAMAMLAYICISI:
    // orada oyuncu odanın adını zaten biliyordu (birinden almıştı); burada
    // ise 403 dönmek, davet etmeye çalışan birine "bu id'de bir oda VAR"
    // derdi — yani rastgele id deneyen birine oda VARLIĞINI ifşa ederdi.
    const oda = await tx.room.findFirst({
      where: { photonRoomId, status: RoomStatus.ACTIVE },
      select: {
        photonRoomId: true,
        maxPlayers: true,
        _count: { select: { players: true } },
        players: { where: { status: ParticipantStatus.ACTIVE }, select: { userId: true } },
      },
    });
    if (!oda) throw new HttpError(404, 'Room not found.');

    // 🔴 DAVET EDEN ODANIN İÇİNDE OLMALI. Aksi hâlde odaya hiç girmemiş
    // biri, bilmediği bir odaya insan doldurabilirdi.
    if (!oda.players.some(pl => pl.userId === fromUserId)) {
      throw new HttpError(403, 'Only room members can invite', undefined, 'INVITE_NOT_MEMBER');
    }
    if (oda.players.some(pl => pl.userId === toUserId)) {
      throw new HttpError(409, 'Already in the room', undefined, 'INVITE_ALREADY_IN');
    }
    if (oda._count.players >= oda.maxPlayers) {
      throw new HttpError(400, 'Room is full.');
    }

    // ⚠ MİRAS ALINAN KURAL — burada yeniden yazılmıyor.
    if (!(await arkadasMi(fromUserId, toUserId))) {
      throw new HttpError(403, 'Can only invite friends', undefined, 'INVITE_NOT_FRIEND');
    }
    if (await isBlockedEitherWay(fromUserId, toUserId)) {
      throw new HttpError(403, 'Blocked', undefined, 'INVITE_BLOCKED');
    }

    // ⚠ `upsert`: aynı oyuncuya ikinci davet SPAM olurdu (unique kısıt bunu
    // zaten reddederdi) — ama REDDEDİLEN bir daveti yeniden açabilmek
    // meşru: oyuncu fikrini değiştirebilir. Kabul edilmiş davet ise
    // dokunulmaz; o oyuncu zaten odada ve yukarıdaki kapı onu keser.
    return tx.roomInvite.upsert({
      where: { photonRoomId_toUserId: { photonRoomId, toUserId } },
      create: { photonRoomId, fromUserId, toUserId },
      update: { status: RoomInviteStatus.PENDING, fromUserId, respondedAt: null },
      select: { id: true, photonRoomId: true, fromUserId: true, toUserId: true, status: true },
    });
  });
};

/** Daveti reddet — bekleyen daveti kapatır. */
export const declineRoomInvite = async (cmd: unknown) => {
  const { inviteId, userId } = validate(declineRoomInviteCommandSchema, cmd);
  // 🔴 ATOMİK: sahiplik VE durum koşulu yazımın İÇİNDE. Önce oku-sonra-yaz
  // olsaydı iki eşzamanlı istek (reddet + katıl) ikisi de geçerdi.
  const sonuc = await prisma.roomInvite.updateMany({
    where: { id: inviteId, toUserId: userId, status: RoomInviteStatus.PENDING },
    data: { status: RoomInviteStatus.DECLINED, respondedAt: new Date() },
  });
  if (sonuc.count === 0) {
    throw new HttpError(404, 'Invite not found.', undefined, 'INVITE_NOT_FOUND');
  }
  return { id: inviteId, status: RoomInviteStatus.DECLINED };
};

/** Bana gelen BEKLEYEN davetler — oyuncunun "party" kutusu. */
export const listMyRoomInvites = async (userId: string) => {
  return prisma.roomInvite.findMany({
    where: {
      toUserId: userId,
      status: RoomInviteStatus.PENDING,
      // ⚠ Kapanmış odanın daveti listelenmez: oyuncuya girilemeyecek bir
      // kapı göstermek bir yalandır. Süzgeç SORGUDA — okuma anında
      // filtrelemek, "davet var" diyen bir sayıyla tutarsızlığa düşürürdü.
      room: { status: RoomStatus.ACTIVE },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: {
      id: true,
      photonRoomId: true,
      createdAt: true,
      from: { select: { id: true, username: true } },
      room: { select: { visibility: true, maxPlayers: true, game: { select: { slug: true, name: true } } } },
    },
  });
};

/**
 * OYUNCUNUN RIFT ANAHTARLARI — hangi kademeleri açabiliyor.
 *
 * ⚠ Bu uç olmadan kapı SESSİZ olurdu: oyuncu TIER_2 isteyip 403 yer ve
 * neden olduğunu hiçbir yerden öğrenemezdi. Bir kapı, arkasında ne
 * olduğunu söylemiyorsa bir duvardır.
 */
/**
 * ÇAĞIRANIN AKTİF ODASI — **çıkmazı kapatan uç.**
 *
 * 🔴 NEDEN VAR, ÖLÇÜLDÜ (2026-08-28, bayrak açıldıktan sonra): oyuncu bir rift
 * açıp ekrandan çıkıyor, geri döndüğünde ekran yine *"RIFT AÇ"* diyordu —
 * çünkü istemcinin kendi odasını BULMA YOLU YOKTU. Basınca sunucu haklı
 * olarak **409 "Host already has an active room"** dönüyordu ve oyuncu ne
 * olduğunu anlamadan bir duvara çarpıyordu. Kural doğruydu, ÇIKIŞ yoktu
 * (alert sözleşmesinin ta kendisi: her kapı ilerleten bir yol taşımalı).
 *
 * ⚠ `GET /rooms` bu işi GÖREMEZ: `room/READ` izni istiyor ve o izin sıradan
 * oyuncuda yok — yani "kendi odamı gör" bir yönetim ucunun arkasındaydı.
 *
 * ⚠ YOKSA `null`, 404 DEĞİL: "odan yok" bir HATA değil, geçerli bir durum.
 * 404 döndürseydi istemci her açılışta bir hata yolu koşardı.
 *
 * ⚠ EV SAHİBİ **VE** KATILIMCI: rift co-op; davetle giren oyuncu da o odaya
 * dönebilmeli. Yalnız `hostId` sorsaydım davetliler yine çıkmazda kalırdı.
 */
/**
 * "Aktif oda" tanımı — **TEK YERDE.**
 *
 * 🔴 `createRoom`ın 409 kapısı bu kümeyi kullanıyor. Burada ayrı bir liste
 * yazsaydım (`WAITING` gibi olmayan bir durumla) iki kural ayrışırdı: kapı
 * "aktif odan var" der, kurtarma ucu "yok" derdi — ve oyuncu çıkmazda kalırdı,
 * tam da bu ucun kapatmak için var olduğu çıkmazda
 * ([[feedback_muhur_kapsami_tiptir]]).
 */
const AKTIF_ODA_DURUMLARI = { notIn: [RoomStatus.CANCELLED, RoomStatus.FINISHED] };

export const getMyActiveRoom = async (userId: string) => {
  const evSahibi = await prisma.room.findFirst({
    where: { hostId: userId, status: AKTIF_ODA_DURUMLARI },
    select: getRoomSelect,
  });
  if (evSahibi) {
    const { _count, ...gorunum } = evSahibi as typeof evSahibi & { _count?: unknown };
    void _count;
    return gorunum;
  }

  const katilim = await prisma.participant.findFirst({
    where: { userId, status: ParticipantStatus.ACTIVE },
    select: { photonRoomId: true },
  });
  if (!katilim) return null;

  const oda = await prisma.room.findFirst({
    where: {
      photonRoomId: katilim.photonRoomId,
      status: AKTIF_ODA_DURUMLARI,
    },
    select: getRoomSelect,
  });
  if (!oda) return null;
  const { _count, ...gorunum } = oda as typeof oda & { _count?: unknown };
  void _count;
  return gorunum;
};

/**
 * BİR ODANIN RIFT DURUMU — **istemci hesaplamaz, OKUR.**
 *
 * 🔴 NEDEN VAR: oda görünümü yalnız `depth` taşıyordu. Ekranın *"bu derinlikte
 * direnç kaç"* ve *"sonraki anahtar hangi derinlikte"* diyebilmesi için
 * `direnc()` ve `ANAHTAR_DERINLIKLERI` istemcide TEKRAR yazılırdı — kural iki
 * yere bölünür ve denge ayarlandığı gün ekran bir sayı gösterip sunucu başka
 * bir sayıyla hüküm verirdi ([[feedback_muhur_kapsami_tiptir]]).
 *
 * ⚠ Havuz TÜM aktif katılımcıların madenciliğidir — rift CO-OP: derinlik
 * kadronun ORTAK ilerlemesidir, kişisel değil.
 */
export const getRiftState = async (photonRoomId: string, userId: string) => {
  const room = await prisma.room.findUnique({
    where: { photonRoomId },
    select: { id: true, photonRoomId: true, status: true, depth: true, tier: true, dimension: true },
  });
  if (!room) throw new HttpError(404, 'Room not found.');

  const [havuz, ben, katilimciSayisi] = await Promise.all([
    prisma.participant.aggregate({
      where: { photonRoomId, status: ParticipantStatus.ACTIVE },
      _sum: { comboCount: true },
    }),
    prisma.participant.findFirst({
      where: { photonRoomId, userId, status: ParticipantStatus.ACTIVE },
      select: { comboCount: true, lastMinedAt: true },
    }),
    prisma.participant.count({
      where: { photonRoomId, status: ParticipantStatus.ACTIVE },
    }),
  ]);

  const havuzToplam = havuz._sum.comboCount ?? 0;
  const rift = derinlikHesapla(havuzToplam);

  // Sonraki anahtarın derinliği — motorun kendi tablosundan, elle değil.
  const sonrakiAnahtarDerinligi =
    Object.keys(ANAHTAR_DERINLIKLERI)
      .map(Number)
      .sort((x, y) => x - y)
      .find(d => d > rift.derinlik) ?? null;

  return {
    photonRoomId: room.photonRoomId,
    status: room.status,
    tier: room.tier,
    dimension: room.dimension,
    /** Kadronun ORTAK derinliği. */
    depth: rift.derinlik,
    /** Bu derinliği geçmek için gereken toplam madencilik. */
    resistance: direnc(rift.derinlik),
    /** Bir sonraki derinliğe kalan. */
    remaining: rift.sonrakineKalan,
    /** Havuzun toplam madenciliği (kadro). */
    pooled: havuzToplam,
    /** Bu oyuncunun kendi katkısı — *"ne kadarı benden"*. */
    yourMined: ben?.comboCount ?? 0,
    activePlayers: katilimciSayisi,
    /** Sonraki anahtar hangi derinlikte — yoksa `null` (uydurma yok). */
    nextKeyDepth: sonrakiAnahtarDerinligi,
    /** Madencilik bekleme süresi — istemci kendi sabitini TUTMAZ. */
    mineCooldownMs: MINE_COOLDOWN_MS,
  };
};

export const listMyRiftKeys = async (userId: string) => {
  const anahtarlar = await prisma.riftKey.findMany({
    where: { userId },
    orderBy: { earnedAt: 'asc' },
    select: { tier: true, earnedIn: true, earnedAt: true },
  });
  const tutulan = anahtarlar.map(a => a.tier);
  return {
    keys: anahtarlar,
    // ⚠ AÇILABİLİR KADEMELER MOTORDAN TÜRETİLİR, elle listelenmez: kapı ve
    // bu cevap AYNI hükümden okur, yoksa bir gün ayrışır
    // ([[feedback_muhur_kapsami_tiptir]]).
    unlockedTiers: (['TIER_1', 'TIER_2', 'TIER_3'] as const).filter(t =>
      kademeAcilabilirMi(t, tutulan),
    ),
  };
};
