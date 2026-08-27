/**
 * ODA ÖDÜLÜ SUNUCU-OTORİTER (M5 ön koşulu, 2026-08-27)
 *
 * ═══ ÖLÇÜLEN KUSUR ══════════════════════════════════════════════════════
 * `mine` ödülü `base[tier] × aktifOyuncu × usdMultiplier × dimension` ile
 * hesaplıyordu ve DÖRT ÇARPANIN ÜÇÜNÜ İSTEMCİ GÖNDERİYORDU. Yalnız oyuncu
 * sayısı sunucudandı.
 *
 * ⇒ Rasyonel her istemci en yükseğini gönderir (TIER_3 · 10 · 2), yani
 * `max(10)` bir SINIR değil herkesin kullandığı VARSAYILANDI ve "kademe"
 * bir mekanik değil istemcinin seçtiği bir sayıydı.
 *
 * ⚠ VE `Participant.lastMinedAt` şemada VARDI, HİÇ OKUNMUYORDU (0 isabet):
 * `mine` istendiği kadar hızlı çağrılabiliyor, her çağrı TÜM oyunculara
 * para basıyordu. Alan tam bu iş için konmuş, hiç bağlanmamış.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { mine } from '../../src/features/photon/room/room.service';
import { MINE_COOLDOWN_MS } from '../../src/features/photon/room/room.config';

let a = '';
let gameId = '';
const ODA = 'test-oda-otoriter';

async function odaKur(tier: string, dimension: number) {
  await prisma.participant.deleteMany({ where: { photonRoomId: ODA } });
  await prisma.room.deleteMany({ where: { photonRoomId: ODA } });
  await prisma.room.create({
    data: {
      hostId: a,
      gameId,
      photonRoomId: ODA,
      status: 'RUNNING',
      tier,
      dimension,
    } as never,
  });
  await prisma.participant.create({
    data: { photonRoomId: ODA, userId: a, actorNumber: 1, status: 'ACTIVE' } as never,
  });
}

/// ⚠ Bakiye HAVUZDAN okunur (`MemoryCorePoolBalance.MAIN`) — `MemoryCore`in
/// kendi `p1xBalance` alanı ayrı bir şeydir ve `depositFunds` havuza yazar.
/// İlk yazımda yanlış alanı okudum: sayı sabit kalırdı ve test "ödül
/// verilmedi" derdi — doğru olmayan bir sebeple.
async function bakiye(): Promise<number> {
  const mc = await prisma.memoryCore.findFirstOrThrow({
    where: { userId: a },
    select: { id: true },
  });
  const pb = await prisma.memoryCorePoolBalance.findUnique({
    where: { memoryCoreId_pool: { memoryCoreId: mc.id, pool: 'MAIN' } },
    select: { p1xBalance: true },
  });
  return Number(pb?.p1xBalance ?? 0);
}

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const u = await prisma.user.findFirstOrThrow({ select: { id: true } });
  a = u.id;
  // ⚠ Oyun satırı FIXTURE'DA doğar: seed `Game` kurmuyor (ölçüldü) ve
  // `findFirstOrThrow` boş tabloda patlıyordu. Var olduğunu VARSAYMAK
  // yerine kurmak, testi kendi ön koşulunun sahibi yapar.
  const g = await prisma.game.upsert({
    where: { gameCode: 'TEST_MINERIFT' },
    update: {},
    create: {
      name: 'Test MineRift',
      slug: 'test-minerift',
      description: 'M5 fixture',
      status: 'ACTIVE',
      icon: 'https://example.invalid/g.png',
      gameCode: 'TEST_MINERIFT',
    } as never,
  });
  gameId = g.id;
  // ⚠ Cüzdan da FIXTURE'DA: `depositFunds` `MemoryCore` satırı olmadan
  // 404 veriyor. Ön koşulu varsaymak yerine kurmak.
  const mc = await prisma.memoryCore.upsert({
    where: { userId: a },
    update: {},
    create: { userId: a } as never,
  });
  // ⚠ Ve MAIN havuzu: `depositFunds` havuz satırı olmadan 404 veriyor.
  // Üç fixture da ölçümle bulundu (Game → MemoryCore → PoolBalance);
  // her biri "var sanmıştım" ile başlayıp bir hatayla düzeldi.
  await prisma.memoryCorePoolBalance.upsert({
    where: { memoryCoreId_pool: { memoryCoreId: mc.id, pool: 'MAIN' } },
    update: {},
    create: { memoryCoreId: mc.id, pool: 'MAIN', p1xBalance: 0 } as never,
  });
}, 120000);

describe('oda ödülü — sunucu otoriter', () => {
  it('🔴 VAKUM: oda kurulabiliyor ve bakiye okunabiliyor', async () => {
    await odaKur('TIER_1', 1);
    expect(await prisma.room.findUnique({ where: { photonRoomId: ODA } })).not.toBeNull();
    expect(typeof (await bakiye())).toBe('number');
  });

  /**
   * 🔴 BAŞLIK BİR KEZ YANLIŞ MEKANİZMAYI ANLATTI — düzeltildi.
   *
   * Önce *"şema onları REDDEDER"* yazmıştım. Mutasyon (şemaya `tier`
   * geri eklendi) süiti YEŞİL bıraktı ve sebebi doğruydu: şemanın
   * fazladan alanı kabul etmesi ZARARSIZDIR, çünkü servis `room.tier`
   * okuyor — `parsed.tier` değil. Kapı şemada değil SERVİSTE.
   *
   * ⇒ İddia, ölçtüğü şeye göre yeniden yazıldı: fazladan alan ÖDÜLÜ
   * DEĞİŞTİRMEZ. Yanlış adlandırılmış bir çivi, bir gün yanlış yeri
   * korurken korunuyor sanılır ([[feedback_mutasyon_yesil_kalirsa]]).
   */
  it('🔴 İSTEMCİNİN GÖNDERDİĞİ ÇARPAN ÖDÜLÜ DEĞİŞTİRMEZ — kapı SERVİSTE', async () => {
    await odaKur('TIER_1', 1);
    const once = await bakiye();
    // Eski istemci sözleşmesi: tier/usdMultiplier/dimension gönderiyordu.
    // Bunlar artık şemada YOK — fazladan alan ödülü DEĞİŞTİREMEZ.
    await mine({
      photonRoomId: ODA,
      userId: a,
      tier: 'TIER_3',
      usdMultiplier: 10,
      dimension: 2,
    } as never);
    const sonra = await bakiye();
    // TIER_1 × 1 oyuncu × dim1 = 1 — istemcinin istediği 5×10×2=100 DEĞİL.
    expect(sonra - once).toBe(1);
  });

  it('🔴 ÇARPANLAR ODADAN OKUNUR — oda TIER_3/dim2 ise ödül ODAYA göre', async () => {
    await odaKur('TIER_3', 2);
    const once = await bakiye();
    await mine({ photonRoomId: ODA, userId: a });
    // 5 (TIER_3) × 1 oyuncu × 2 (dim2) = 10
    expect((await bakiye()) - once).toBe(10);
  });

  it('🔴 BEKLEME SÜRESİ — ikinci çağrı REDDEDİLİR ve para BASILMAZ', async () => {
    await odaKur('TIER_1', 1);
    await mine({ photonRoomId: ODA, userId: a });
    const once = await bakiye();
    await expect(mine({ photonRoomId: ODA, userId: a })).rejects.toThrow(/MINE_COOLDOWN/i);
    // 🔴 ASIL İDDİA: reddedilen çağrı ödül ÜRETMEDİ.
    expect(await bakiye()).toBe(once);
  });

  it('🔴 BEKLEME DOLUNCA YENİDEN MADENCİLİK — ceza kalıcı değil', async () => {
    await odaKur('TIER_1', 1);
    await mine({ photonRoomId: ODA, userId: a });
    // Süreyi geriye al — zamanı beklemek testi yavaş ve KARARSIZ yapardı.
    await prisma.participant.updateMany({
      where: { photonRoomId: ODA, userId: a },
      data: { lastMinedAt: new Date(Date.now() - MINE_COOLDOWN_MS - 50) },
    });
    const once = await bakiye();
    await mine({ photonRoomId: ODA, userId: a });
    expect((await bakiye()) - once).toBe(1);
  });

  it('🔴 `lastMinedAt` ve `comboCount` GERÇEKTEN YAZILIYOR — alan artık ölü değil', async () => {
    await odaKur('TIER_1', 1);
    const oncekiP = await prisma.participant.findFirstOrThrow({
      where: { photonRoomId: ODA, userId: a },
      select: { lastMinedAt: true, comboCount: true },
    });
    expect(oncekiP.lastMinedAt).toBeNull();
    expect(oncekiP.comboCount).toBe(0);

    await mine({ photonRoomId: ODA, userId: a });
    const sonraP = await prisma.participant.findFirstOrThrow({
      where: { photonRoomId: ODA, userId: a },
      select: { lastMinedAt: true, comboCount: true },
    });
    expect(sonraP.lastMinedAt).not.toBeNull();
    expect(sonraP.comboCount).toBe(1);
  });
});
