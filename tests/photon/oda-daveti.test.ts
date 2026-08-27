/**
 * ODA DAVETİ — "PARTY KURMA" (2026-08-27)
 *
 * The Reader'ın kendi kelimesi: *"arkadaş ekleme hediye göderme takas yapma
 * party kurma gibi"*. Üçü indi; bu dördüncüsü.
 *
 * ═══ 🔴 KAPATILAN KUSUR ═════════════════════════════════════════════════
 * `joinRoom` katılım için YALNIZ `photonRoomId` istiyordu — ve o id'yi
 * İSTEMCİ seçiyor. Yani odaya girmenin tek şartı bir DİZEYİ BİLMEKTİ:
 * davet yok, gizlilik yok, sahiplik denetimi yok.
 *
 * ⚠ Kusur SESSİZDİ: yabancı bir oyuncu odaya girdiğinde hiçbir şey hata
 * vermez — koşu "dört kişilik" görünür ve kimse nereden geldiklerini
 * sormaz.
 *
 * ═══ ÇİVİLENEN ═════════════════════════════════════════════════════════
 * Varsayılan REDDEDER (`PRIVATE`). Açık kapı bir SEÇİM olmalı, bir unutma
 * değil — deponun kendi ilkesi (`LFA_ONLY_LAUNCH`: "güvenli default").
 *
 * ⚠ VE ARKADAŞLIK/ENGEL KURALI TEKRARLANMAZ: `arkadasMi` +
 * `isBlockedEitherWay` hediye ve takasın da kullandığı TEK tanım. Üçüncü
 * kopya bir gün ayrışır ([[feedback_muhur_kapsami_tiptir]]).
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import {
  joinRoom,
  inviteToRoom,
  declineRoomInvite,
  listMyRoomInvites,
} from '../../src/features/photon/room/room.service';

let host = '';
let arkadas = '';
let yabanci = '';
let gameId = '';
const ODA = 'test-oda-davet';

async function odaKur(visibility: 'PRIVATE' | 'PUBLIC' = 'PRIVATE') {
  await prisma.roomInvite.deleteMany({ where: { photonRoomId: ODA } });
  await prisma.participant.deleteMany({ where: { photonRoomId: ODA } });
  await prisma.room.deleteMany({ where: { photonRoomId: ODA } });
  await prisma.room.create({
    data: {
      hostId: host, gameId, photonRoomId: ODA,
      status: 'ACTIVE', visibility, maxPlayers: 8,
    } as never,
  });
  await prisma.participant.create({
    data: { photonRoomId: ODA, userId: host, actorNumber: 1, status: 'ACTIVE' } as never,
  });
}

async function arkadasYap(a: string, b: string) {
  await prisma.friend.createMany({
    data: [{ ownerId: a, friendId: b }, { ownerId: b, friendId: a }],
    skipDuplicates: true,
  });
}

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const us = await prisma.user.findMany({ take: 3, select: { id: true } });
  [host, arkadas, yabanci] = us.map(u => u.id);
  await arkadasYap(host, arkadas);
  const g = await prisma.game.upsert({
    where: { gameCode: 'TEST_DAVET' },
    update: {},
    create: {
      name: 'Test Davet', slug: 'test-davet', description: 'M1 fixture',
      status: 'ACTIVE', icon: 'https://example.invalid/g.png', gameCode: 'TEST_DAVET',
    } as never,
  });
  gameId = g.id;
}, 120000);

beforeEach(async () => {
  await prisma.userBlock.deleteMany({});
});

describe('oda daveti — id bilmek YETMEZ', () => {
  it('🔴 VAKUM: ev sahibi kendi odasında ve oda ACTIVE', async () => {
    await odaKur();
    const p = await prisma.participant.count({ where: { photonRoomId: ODA } });
    expect(p).toBe(1);
  });

  it('🔴 DAVETSİZ GİRİLEMEZ — odanın adını bilen yabancı 403 alır', async () => {
    await odaKur('PRIVATE');
    await expect(
      joinRoom({ photonRoomId: ODA, userId: yabanci, items: [], actorNumber: 2 }),
    ).rejects.toThrow(/private/i);
    expect(await prisma.participant.count({ where: { photonRoomId: ODA } })).toBe(1);
  });

  it('🔴 DAVETLİ GİRER — ve davet TÜKETİLİR (ikinci kez kullanılamaz)', async () => {
    await odaKur('PRIVATE');
    await inviteToRoom({ photonRoomId: ODA, fromUserId: host, toUserId: arkadas });
    await joinRoom({ photonRoomId: ODA, userId: arkadas, items: [], actorNumber: 2 });
    const inv = await prisma.roomInvite.findFirstOrThrow({
      where: { photonRoomId: ODA, toUserId: arkadas }, select: { status: true },
    });
    expect(inv.status).toBe('ACCEPTED');
    // Davet tüketildi: aynı davetle ikinci kez girilemez.
    await prisma.participant.deleteMany({ where: { photonRoomId: ODA, userId: arkadas } });
    await expect(
      joinRoom({ photonRoomId: ODA, userId: arkadas, items: [], actorNumber: 3 }),
    ).rejects.toThrow(/private/i);
  });

  it('🔴 YALNIZ ARKADAŞ DAVET EDİLİR — kural MİRAS, tekrar değil', async () => {
    await odaKur('PRIVATE');
    await expect(
      inviteToRoom({ photonRoomId: ODA, fromUserId: host, toUserId: yabanci }),
    ).rejects.toThrow(/friend/i);
  });

  it('🔴 ENGELLİYSE DAVET EDİLEMEZ — çift yönlü', async () => {
    await odaKur('PRIVATE');
    await prisma.userBlock.create({ data: { blockerId: arkadas, blockedId: host } as never });
    await expect(
      inviteToRoom({ photonRoomId: ODA, fromUserId: host, toUserId: arkadas }),
    ).rejects.toThrow(/blocked/i);
  });

  it('🔴 ODANIN İÇİNDE OLMAYAN DAVET EDEMEZ', async () => {
    await odaKur('PRIVATE');
    await arkadasYap(yabanci, arkadas);
    await expect(
      inviteToRoom({ photonRoomId: ODA, fromUserId: yabanci, toUserId: arkadas }),
    ).rejects.toThrow(/member/i);
    await prisma.friend.deleteMany({
      where: { OR: [{ ownerId: yabanci, friendId: arkadas }, { ownerId: arkadas, friendId: yabanci }] },
    });
  });

  it('🔴 PUBLIC ODA DAVET İSTEMEZ — kapı bir SEÇİM', async () => {
    await odaKur('PUBLIC');
    await joinRoom({ photonRoomId: ODA, userId: yabanci, items: [], actorNumber: 2 });
    expect(await prisma.participant.count({ where: { photonRoomId: ODA } })).toBe(2);
  });

  it('🔴 REDDEDİLEN DAVETLE GİRİLEMEZ · ve liste onu göstermez', async () => {
    await odaKur('PRIVATE');
    const d = await inviteToRoom({ photonRoomId: ODA, fromUserId: host, toUserId: arkadas });
    expect((await listMyRoomInvites(arkadas)).length).toBe(1);
    await declineRoomInvite({ inviteId: d.id, userId: arkadas });
    expect(await listMyRoomInvites(arkadas)).toEqual([]);
    await expect(
      joinRoom({ photonRoomId: ODA, userId: arkadas, items: [], actorNumber: 2 }),
    ).rejects.toThrow(/private/i);
  });

  it('🔴 BAŞKASININ DAVETİ REDDEDİLEMEZ', async () => {
    await odaKur('PRIVATE');
    const d = await inviteToRoom({ photonRoomId: ODA, fromUserId: host, toUserId: arkadas });
    await expect(declineRoomInvite({ inviteId: d.id, userId: yabanci })).rejects.toThrow(/not found/i);
  });

  it('🔴 KAPANMIŞ ODANIN DAVETİ LİSTELENMEZ — girilemeyecek kapı gösterilmez', async () => {
    await odaKur('PRIVATE');
    await inviteToRoom({ photonRoomId: ODA, fromUserId: host, toUserId: arkadas });
    expect((await listMyRoomInvites(arkadas)).length).toBe(1);
    await prisma.room.update({ where: { photonRoomId: ODA }, data: { status: 'CANCELLED' } });
    expect(await listMyRoomInvites(arkadas)).toEqual([]);
  });
});

/**
 * KAPI SIRASI — davetsiz birine odanın DOLULUĞU söylenmez.
 *
 * 🔴 Gizlilik kapısı doluluk denetiminden ÖNCE gelir. Sonra gelseydi,
 * davet edilmemiş bir yabancı "Room is full" cevabını alır ve odanın kaç
 * kişi olduğunu ÖĞRENİRDİ. Girmesine izin verilmeyen birine oda hakkında
 * hiçbir şey söylenmez — `inviteToRoom`un 404'üyle aynı ilke.
 */
describe('oda daveti — kapı sırası', () => {
  it('🔴 DOLU VE GİZLİ ODA "dolu" DEMEZ, "davetli değilsin" der', async () => {
    await odaKur('PRIVATE');
    await prisma.room.update({ where: { photonRoomId: ODA }, data: { maxPlayers: 1 } });
    // Oda hem GİZLİ hem DOLU. Yabancı hangi cevabı alır?
    await expect(
      joinRoom({ photonRoomId: ODA, userId: yabanci, items: [], actorNumber: 2 }),
    ).rejects.toThrow(/private/i);
  });
});
