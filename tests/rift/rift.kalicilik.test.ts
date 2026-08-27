/**
 * RIFT ÇEKİRDEĞİ — KALICILIK (2026-08-27)
 *
 * Motor SAF ve kendi süitinde çivili. Bu süit onun DB'ye BAĞLANDIĞINI
 * ölçer: derinlik havuzdan türüyor mu, anahtar düşüyor mu, ve kademe
 * kapısı gerçekten kilitli mi.
 *
 * ═══ EN AĞIR İDDİA ═════════════════════════════════════════════════════
 * **DERİNLİK GELİRİ ÇARPMAZ.** Bir tur önce `mine` saniyede `base × N³`
 * üretiyordu. Derinliği bir çarpana bağlamak aynı musluğu "ilerleme"
 * adıyla yeniden açardı. Bu süit onu davranışla engeller.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import {
  mine,
  createRoom,
  getRoomByPhotonId,
  listMyRiftKeys,
} from '../../src/features/photon/room/room.service';
import { MINE_COOLDOWN_MS } from '../../src/features/photon/room/room.config';
import { DIRENC_TABANI } from '../../src/features/photon/rift/rift.config';

let oyuncular: string[] = [];
let gameId = '';
let gameSlug = '';
const ODA = 'test-oda-rift';

async function coreKur(userId: string) {
  let v = await prisma.memoryCore.findFirst({ where: { userId }, select: { id: true } });
  if (!v) v = await prisma.memoryCore.create({ data: { userId } as never, select: { id: true } });
  const h = await prisma.memoryCorePoolBalance.findUnique({
    where: { memoryCoreId_pool: { memoryCoreId: v.id, pool: 'MAIN' } },
    select: { id: true },
  });
  if (!h) {
    await prisma.memoryCorePoolBalance.create({
      data: { memoryCoreId: v.id, pool: 'MAIN', p1xBalance: 0 } as never,
    });
  }
}

async function bakiye(userId: string): Promise<number> {
  const mc = await prisma.memoryCore.findFirst({ where: { userId }, select: { id: true } });
  if (!mc) return 0;
  const pb = await prisma.memoryCorePoolBalance.findUnique({
    where: { memoryCoreId_pool: { memoryCoreId: mc.id, pool: 'MAIN' } },
    select: { p1xBalance: true },
  });
  return Number(pb?.p1xBalance ?? 0);
}

/** Kadroyu kurar; `birikim` HER katılımcının başlangıç `comboCount`u. */
async function odaKur(kadro: string[], birikim = 0, tier = 'TIER_1') {
  await prisma.participant.deleteMany({ where: { photonRoomId: ODA } });
  await prisma.room.deleteMany({ where: { photonRoomId: ODA } });
  await prisma.room.create({
    data: {
      hostId: kadro[0], gameId, photonRoomId: ODA,
      status: 'RUNNING', tier, dimension: 1, maxPlayers: 8, depth: 1,
    } as never,
  });
  for (let i = 0; i < kadro.length; i++) {
    await prisma.participant.create({
      data: {
        photonRoomId: ODA, userId: kadro[i], actorNumber: i + 1,
        status: 'ACTIVE', comboCount: birikim,
      } as never,
    });
  }
}

async function odaDerinligi(): Promise<number> {
  const r = await prisma.room.findUniqueOrThrow({
    where: { photonRoomId: ODA }, select: { depth: true },
  });
  return r.depth;
}

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const us = await prisma.user.findMany({ take: 3, select: { id: true } });
  oyuncular = us.map(u => u.id);
  for (const id of oyuncular) await coreKur(id);
  const g = await prisma.game.upsert({
    where: { gameCode: 'TEST_RIFT' },
    update: {},
    create: {
      name: 'Test Rift', slug: 'test-rift', description: 'M5',
      status: 'ACTIVE', icon: 'https://example.invalid/g.png', gameCode: 'TEST_RIFT',
    } as never,
  });
  gameId = g.id;
  gameSlug = g.slug ?? 'test-rift';
}, 120000);

beforeEach(async () => {
  await prisma.riftKey.deleteMany({});
  await prisma.room.deleteMany({ where: { hostId: { in: oyuncular } } });
});

describe('rift — derinlik kalıcılığı', () => {
  it('🔴 VAKUM: taze oda derinlik 1', async () => {
    await odaKur([oyuncular[0]]);
    expect(await odaDerinligi()).toBe(1);
  });

  it('🔴 DERİNLİK HAVUZDAN TÜRER — tek madencilik eşiği geçirir', async () => {
    // Eşiğin bir eksiğinde başla; tek madencilik tam sınırı geçsin.
    await odaKur([oyuncular[0]], DIRENC_TABANI - 1);
    expect(await odaDerinligi()).toBe(1);
    await mine({ photonRoomId: ODA, userId: oyuncular[0] });
    expect(await odaDerinligi()).toBe(2);
  });

  it('🔴 CO-OP DERİNLİĞE HIZLI İNDİRİR — aynı birikim, üç kat havuz', async () => {
    // ⚠ ARİTMETİK ÖNCE YAPILDI: ilk yazımda `TABAN-1` verdim ve üç kişilik
    // havuz 28 oldu — derinlik 3 için 30 gerekiyor, yani co-op AYRIŞMIYORDU
    // ve test kodu değil BENİ ölçüyordu. Şimdi solo 11 (d2), co-op 31 (d3).
    await odaKur([oyuncular[0]], DIRENC_TABANI);
    await mine({ photonRoomId: ODA, userId: oyuncular[0] });
    const solo = await odaDerinligi();

    await odaKur(oyuncular, DIRENC_TABANI);
    await mine({ photonRoomId: ODA, userId: oyuncular[0] });
    const coop = await odaDerinligi();

    expect(coop).toBeGreaterThan(solo);
  });

  it('🔴 DERİNLİK GELİRİ ÇARPMAZ — derin odada madencilik solo ile AYNI ödüyor', async () => {
    // 🔴 SÜİTİN EN AĞIR İDDİASI: `N³` musluğu "ilerleme" adıyla geri dönmesin.
    await odaKur([oyuncular[0]], 0);
    const o1 = await bakiye(oyuncular[0]);
    await mine({ photonRoomId: ODA, userId: oyuncular[0] });
    const sig = (await bakiye(oyuncular[0])) - o1;

    // Derin oda: 25. derinliğe yetecek birikim.
    //
    // 🔴 İKİ MADENCİLİK VE BU ZORUNLU — ilk yazımda TEK madencilik yaptım ve
    // "ödül derinlikle çarpılsın" mutasyonu YEŞİL KALDI. Sebep-3: test o
    // yola ULAŞMIYORDU. Oda `depth: 1` ile doğuyor ve derinlik ödül
    // HESAPLANDIKTAN SONRA yazılıyor ⇒ ilk madencilikte `room.depth` hâlâ 1,
    // yani çarpan 1 ve mutasyon görünmez ([[feedback_mutasyon_yesil_kalirsa]]).
    // İkinci madencilik gerçek derinlikte değerlendirilir.
    await odaKur([oyuncular[0]], (DIRENC_TABANI * 25 * 24) / 2);
    await mine({ photonRoomId: ODA, userId: oyuncular[0] }); // derinliği YAZAR
    expect(await odaDerinligi()).toBeGreaterThanOrEqual(25);

    await new Promise(r => setTimeout(r, MINE_COOLDOWN_MS + 50));
    const o2 = await bakiye(oyuncular[0]);
    await mine({ photonRoomId: ODA, userId: oyuncular[0] }); // ARTIK derin
    const derin = (await bakiye(oyuncular[0])) - o2;

    expect(derin).toBe(sig);
  });
});

describe('rift — anahtar', () => {
  it('🔴 ANAHTAR ODADAKİ HERKESE — derinliğe BİRLİKTE inildi', async () => {
    // Havuz 10. derinliğin BİR EKSİĞİNDE; tek madencilik onu geçirir.
    // ⚠ Bölme kalanı KADROYA dağıtılır — `/ n - 1` yazmak havuzu eksik
    // bırakıyordu ve anahtar hiç düşmüyordu (testin kendi hatasıydı).
    const hedef = (DIRENC_TABANI * 10 * 9) / 2 - 1;
    await odaKur(oyuncular, Math.floor(hedef / oyuncular.length));
    const eksik = hedef - Math.floor(hedef / oyuncular.length) * oyuncular.length;
    if (eksik > 0) {
      await prisma.participant.update({
        where: { photonRoomId_userId: { photonRoomId: ODA, userId: oyuncular[0] } },
        data: { comboCount: { increment: eksik } },
      });
    }
    await mine({ photonRoomId: ODA, userId: oyuncular[0] });
    const keys = await prisma.riftKey.findMany({ where: { tier: 'TIER_2' }, select: { userId: true } });
    expect(keys.map(k => k.userId).sort()).toEqual([...oyuncular].sort());
  });

  /**
   * 🔴 BU TEST BİR SIZINTININ ÜSTÜNE YAZILDI.
   *
   * İlk yazımda `derinlikHesapla`nın döndürdüğü YOLUN TAMAMINI
   * dağıtıyordum. Sonuç: derin bir odaya SONRADAN davet edilen oyuncu ilk
   * madencilik tick'inde **emeksiz anahtar** alırdı — yani üst kademeye
   * (ve ödül çarpanına) erişim, bir DAVETLE elde edilebilirdi. Oyunun
   * kendi kanonu bunu yasaklıyor: kademe KAZANILIR.
   */
  it('🔴 SONRADAN KATILAN GEÇMİŞ DERİNLİĞİN ANAHTARINI ALMAZ', async () => {
    // Derinlik 10 çoktan geçilmiş bir oda.
    await odaKur([oyuncular[0]], (DIRENC_TABANI * 12 * 11) / 2);
    await mine({ photonRoomId: ODA, userId: oyuncular[0] });
    await prisma.riftKey.deleteMany({});

    // Sonradan katılan.
    await prisma.participant.create({
      data: {
        photonRoomId: ODA, userId: oyuncular[1], actorNumber: 9,
        status: 'ACTIVE', comboCount: 0,
      } as never,
    });
    await new Promise(r => setTimeout(r, MINE_COOLDOWN_MS + 50));
    await mine({ photonRoomId: ODA, userId: oyuncular[0] });

    // Derinlik ilerlemedi ⇒ kimseye anahtar YOK — ne yeni gelene ne de eskiye.
    expect(await prisma.riftKey.count()).toBe(0);
  });

  it('🔴 İKİNCİ KEZ GEÇMEK İKİNCİ ANAHTAR ÜRETMEZ · ve oda KİLİTLENMEZ', async () => {
    await odaKur([oyuncular[0]], (DIRENC_TABANI * 10 * 9) / 2);
    await mine({ photonRoomId: ODA, userId: oyuncular[0] });
    await new Promise(r => setTimeout(r, MINE_COOLDOWN_MS + 50));
    await mine({ photonRoomId: ODA, userId: oyuncular[0] });
    expect(await prisma.riftKey.count({ where: { userId: oyuncular[0], tier: 'TIER_2' } })).toBe(1);
  });
});

describe('rift — kademe kapısı', () => {
  it('🔴 ANAHTARSIZ ÜST KADEME AÇILAMAZ', async () => {
    await expect(
      createRoom({
        photonRoomId: 'rift-kapi-1', hostId: oyuncular[0],
        gameSlug, items: [], actorNumber: 1, tier: 'TIER_2',
      }),
    ).rejects.toThrow(/not unlocked/i);
  });

  it('🔴 ANAHTARLA AÇILIR — ve oda GERÇEKTEN o kademede doğar', async () => {
    await prisma.riftKey.create({
      data: { userId: oyuncular[0], tier: 'TIER_2', earnedIn: 'x' } as never,
    });
    await createRoom({
      photonRoomId: 'rift-kapi-2', hostId: oyuncular[0],
      gameSlug, items: [], actorNumber: 1, tier: 'TIER_2',
    });
    const r = await prisma.room.findUniqueOrThrow({
      where: { photonRoomId: 'rift-kapi-2' }, select: { tier: true },
    });
    // ⚠ Sadece "hata atmadı" YETMEZ: alan gerçekten YAZILDI mı.
    expect(r.tier).toBe('TIER_2');
  });

  it('🔴 KADEMESİZ İSTEK TIER_1 DOĞURUR — sessiz üst kademe YOK', async () => {
    await createRoom({
      photonRoomId: 'rift-kapi-3', hostId: oyuncular[0],
      gameSlug, items: [], actorNumber: 1,
    });
    const r = await prisma.room.findUniqueOrThrow({
      where: { photonRoomId: 'rift-kapi-3' }, select: { tier: true },
    });
    expect(r.tier).toBe('TIER_1');
  });
});

/**
 * GÖRÜNÜRLÜK — bir özellik istemciye ULAŞMIYORSA yoktur.
 *
 * `depth`/`tier` sunucuda yazılıyordu ve oda görünümü onları DÖNDÜRMÜYORDU:
 * oyuncu kaçıncı derinlikte olduğunu göremezdi. Bu deponun en sık kusuru —
 * alan doğuyor, kimse okumuyor.
 */
describe('rift — görünürlük', () => {
  it('🔴 ODA GÖRÜNÜMÜ DERİNLİĞİ VE KADEMEYİ TAŞIR', async () => {
    await odaKur([oyuncular[0]], DIRENC_TABANI);
    await mine({ photonRoomId: ODA, userId: oyuncular[0] });
    const oda = (await getRoomByPhotonId(ODA)) as unknown as {
      depth: number;
      tier: string;
      visibility: string;
    };
    expect(oda.depth).toBeGreaterThanOrEqual(2);
    expect(oda.tier).toBe('TIER_1');
    expect(oda.visibility).toBeDefined();
  });

  it('🔴 ANAHTAR UCU AÇILABİLİR KADEMELERİ SÖYLER — kapı sessiz kalmaz', async () => {
    const bos = await listMyRiftKeys(oyuncular[0]);
    expect(bos.unlockedTiers).toEqual(['TIER_1']);

    await prisma.riftKey.create({
      data: { userId: oyuncular[0], tier: 'TIER_2', earnedIn: 'x' } as never,
    });
    const bir = await listMyRiftKeys(oyuncular[0]);
    expect(bir.unlockedTiers).toEqual(['TIER_1', 'TIER_2']);
    expect(bir.keys).toHaveLength(1);
  });
});
