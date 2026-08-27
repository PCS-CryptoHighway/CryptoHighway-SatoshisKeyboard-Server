/**
 * KOŞU SKORU SUNUCU-OTORİTER (M5 ön koşulu, 2026-08-27)
 *
 * ═══ 🔴 KAPATILAN KUSUR ═════════════════════════════════════════════════
 * `submitScore` host istemcisinden `score` VE her oyuncunun
 * `personalScore`unu alıyordu — HOST'UN KENDİ SKORU DAHİL — ve o değer
 * doğrudan LEADERBOARD kuyruğuna gidiyordu. Kötü niyetli bir host kendini
 * zirveye yazabilirdi.
 *
 * Ve bu, oyunun kendi kanonuyla çelişiyordu: LFA'da sıralama ÇİĞ dokunuş
 * sayısıdır (`scoreBN += 1n`), item çarpanı bile yok. Burada sıralama
 * host'un yazdığı bir sayıydı.
 *
 * ⚠ Kusur SESSİZDİ: sıralama yalnız bir sayı gösterir, nereden geldiğini
 * söylemez. Hiçbir test kırılmaz, hiçbir log kırmızı yanmaz.
 *
 * ═══ ÇİVİLENEN ═════════════════════════════════════════════════════════
 * Skor artık sunucunun KENDİ saydığı madencilikten (`comboCount`) ve KENDİ
 * ölçtüğü süreden (`runningAt` → şimdi) türüyor.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { submitScore } from '../../src/features/photon/room/room.service';

let host = '';
let oyuncu = '';
let gameId = '';
const ODA = 'test-oda-skor';

async function odaKur(opts: { hostCombo: number; oyuncuCombo: number; runningMsOnce: number }) {
  await prisma.participant.deleteMany({ where: { photonRoomId: ODA } });
  await prisma.room.deleteMany({ where: { photonRoomId: ODA } });
  await prisma.room.create({
    data: {
      hostId: host,
      gameId,
      photonRoomId: ODA,
      status: 'RUNNING',
      runningAt: new Date(Date.now() - opts.runningMsOnce),
    } as never,
  });
  await prisma.participant.create({
    data: {
      photonRoomId: ODA, userId: host, actorNumber: 1, status: 'ACTIVE',
      comboCount: opts.hostCombo, lastMinedAt: new Date(),
    } as never,
  });
  await prisma.participant.create({
    data: {
      photonRoomId: ODA, userId: oyuncu, actorNumber: 2, status: 'ACTIVE',
      comboCount: opts.oyuncuCombo, lastMinedAt: new Date(),
    } as never,
  });
}

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const users = await prisma.user.findMany({ take: 2, select: { id: true } });
  host = users[0].id;
  oyuncu = users[1].id;
  const g = await prisma.game.upsert({
    where: { gameCode: 'TEST_SKOR' },
    update: {},
    create: {
      name: 'Test Skor', slug: 'test-skor', description: 'M5 fixture',
      status: 'ACTIVE', icon: 'https://example.invalid/g.png', gameCode: 'TEST_SKOR',
    } as never,
  });
  gameId = g.id;
}, 120000);

describe('koşu skoru — sunucu otoriter', () => {
  it('🔴 VAKUM: iki oyuncu, farklı madencilik sayısı', async () => {
    await odaKur({ hostCombo: 3, oyuncuCombo: 7, runningMsOnce: 5000 });
    const ps = await prisma.participant.findMany({
      where: { photonRoomId: ODA }, select: { comboCount: true },
    });
    expect(ps.map(p => p.comboCount).sort()).toEqual([3, 7]);
  });

  it('🔴 HOST KENDİ SKORUNU YAZAMAZ — sıralama SUNUCUNUN SAYIMINDAN', async () => {
    // Host 3 kez madencilik yaptı, diğeri 7. Host kendini 1. yapmak isterdi.
    await odaKur({ hostCombo: 3, oyuncuCombo: 7, runningMsOnce: 5000 });
    // Eski sözleşme: host `players` gönderiyordu. Artık şemada YOK.
    await submitScore({
      photonRoomId: ODA,
      userId: host,
      score: 999999,
      players: [
        { userId: host, personalScore: 9999 },
        { userId: oyuncu, personalScore: 0 },
      ],
    } as never);

    const hostP = await prisma.participant.findFirstOrThrow({
      where: { photonRoomId: ODA, userId: host },
      select: { personalScore: true, rankInRoom: true },
    });
    const digerP = await prisma.participant.findFirstOrThrow({
      where: { photonRoomId: ODA, userId: oyuncu },
      select: { personalScore: true, rankInRoom: true },
    });

    // 🔴 Host'un istediği 9999 DEĞİL, sunucunun saydığı 3.
    expect(hostP.personalScore).toBe(3);
    expect(digerP.personalScore).toBe(7);
    // Ve sıralama sayıma göre: 7 > 3 ⇒ diğer oyuncu 1.
    expect(digerP.rankInRoom).toBe(1);
    expect(hostP.rankInRoom).toBe(2);
  });

  it('🔴 KOŞU SÜRESİ SUNUCUDAN — istemcinin bildirdiği 999999 DEĞİL', async () => {
    await odaKur({ hostCombo: 1, oyuncuCombo: 1, runningMsOnce: 5000 });
    await submitScore({ photonRoomId: ODA, userId: host, score: 999999 } as never);
    const oda = await prisma.room.findUniqueOrThrow({
      where: { photonRoomId: ODA }, select: { score: true, status: true },
    });
    expect(oda.status).toBe('SCORED');
    expect(oda.score).not.toBe(999999);
    // `runningAt` 5 sn önceydi — ölçülen süre o civarda olmalı.
    expect(oda.score).toBeGreaterThanOrEqual(4500);
    expect(oda.score).toBeLessThan(20000);
  });

  /**
   * 🔴 BU TEST BİR KEZ YANLIŞ SEBEPLE GEÇTİ — düzeltildi.
   *
   * İlk yazımda host'a daha erken `lastMinedAt` veriyordum ve host zaten
   * DB'de İLK satırdı. Tiebreak'i sökme mutasyonu (`return 0`) süiti YEŞİL
   * bıraktı: V8'in `sort`u KARARLIDIR, yani `return 0` DB sırasını korur ve
   * o sıra tesadüfen host'u öne alıyordu. Test tiebreak'i değil, satır
   * sırasını ölçüyordu ([[feedback_mutasyon_yesil_kalirsa]] sebep-3).
   *
   * ⇒ Beklenti TERSİNE çevrildi: DB'de İKİNCİ olan oyuncu daha ERKEN
   * bitiriyor. Doğru kod onu 1. yapar; `return 0` mutasyonu host'u 1.
   * bırakır ve test KIRILIR.
   */
  it('🔴 EŞİTLİK DETERMİNİSTİK — ÖNCE bitiren üstte, satır sırası DEĞİL', async () => {
    await odaKur({ hostCombo: 5, oyuncuCombo: 5, runningMsOnce: 3000 });
    // DB'de İKİNCİ olan (`oyuncu`) daha ERKEN bitirdi.
    await prisma.participant.updateMany({
      where: { photonRoomId: ODA, userId: oyuncu },
      data: { lastMinedAt: new Date(Date.now() - 10_000) },
    });
    await submitScore({ photonRoomId: ODA, userId: host } as never);
    const digerP = await prisma.participant.findFirstOrThrow({
      where: { photonRoomId: ODA, userId: oyuncu }, select: { rankInRoom: true },
    });
    const hostP = await prisma.participant.findFirstOrThrow({
      where: { photonRoomId: ODA, userId: host }, select: { rankInRoom: true },
    });
    // 🔴 Satır sırası host'u önde tutardı; tiebreak onu 2.'ye düşürür.
    expect(digerP.rankInRoom).toBe(1);
    expect(hostP.rankInRoom).toBe(2);
  });

  it('🔴 YALNIZ HOST SONUÇLANDIRIR · BİTMİŞ ODA TEKRAR SONUÇLANMAZ', async () => {
    await odaKur({ hostCombo: 2, oyuncuCombo: 1, runningMsOnce: 1000 });
    await expect(
      submitScore({ photonRoomId: ODA, userId: oyuncu } as never),
    ).rejects.toThrow(/Only the host/i);
    await submitScore({ photonRoomId: ODA, userId: host } as never);
    // İkinci kez: oda artık RUNNING değil ⇒ bulunamaz.
    await expect(
      submitScore({ photonRoomId: ODA, userId: host } as never),
    ).rejects.toThrow(/not found/i);
  });
});
