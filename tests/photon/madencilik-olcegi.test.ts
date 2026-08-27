/**
 * MADENCİLİK ÖDÜLÜNÜN ÖLÇEĞİ — PARTİ BÜYÜKLÜĞÜ PARA YARATAMAZ (2026-08-27)
 *
 * ═══ 🔴 ÖLÇÜLEN KUSUR ═══════════════════════════════════════════════════
 * `mine` şunu yapıyordu:
 *
 *     rewardPerPlayer = base × aktifOyuncuSayısı × dimension
 *     room.players.map(p => depositFunds(p, rewardPerPlayer))   ← N oyuncuya
 *
 * Yani bir çağrı `base × N²` yaratıyor. Ve bekleme süresi OYUNCU başına
 * olduğu için aynı saniyede N oyuncunun N'i de çağırabiliyor:
 *
 *     N=1 →  ×1        N=2 →  ×8        N=4 →  ×64
 *
 * ⚠ Kusur SESSİZ: hiçbir test kırılmıyordu (çarpanı yazan tek satırın
 * hiçbir iddiası yoktu) ve bakiye artışı "co-op bonusu" gibi görünüyor.
 * `feedback_olcek_sessiz_yuvarlar`ın kardeşi: para YARATILIYOR ve bunu
 * kimse söylemiyor.
 *
 * ⚠ Ve musluğun anahtarı BEDAVA: misafir girişi %100 canlı, `photonRoomId`yi
 * İSTEMCİ seçiyor, `joinRoom` davet/gizlilik denetimi taşımıyor. Yani "dört
 * oyuncu" bulmak bir sosyal iş değil, dört misafir hesabı.
 *
 * ═══ ÇİVİLENEN KURAL ════════════════════════════════════════════════════
 * **Gelir EYLEMİ İZLER, kadroyu değil.** Bir madencilik = bir birim; onu
 * yapan alır. Parti büyüklüğü ödülü ÇARPMAZ.
 *
 * Bu, oyunun kendi kanonunun aynısı: LFA'da sıralama çiğ dokunuştur
 * (`scoreBN += 1n`, item çarpanı yok) ve Clash'te deste iki oyuncuda da
 * aynıdır. Sahip olunan şey (item · hesap · arkadaş) geliri çarpmaz.
 *
 * ⚠ VE CO-OP'UN SEBEBİ SİLİNMİYOR, YERİ DEĞİŞİYOR: birlikte oynamanın
 * karşılığı rift'in KENDİ içeriğinden gelir (paylaşık derinlik · anahtar ·
 * direnç) — bir ödeme çarpanından değil. O içerik M5'in işi ve bunun
 * ÜSTÜNE kurulacak.
 *
 * ⚠ Bölerek dağıtmak (`base / N`) REDDEDİLDİ: asimetrik yuvarlama para
 * yaratır/yok eder ([[feedback_olcek_sessiz_yuvarlar]]). Bölme yok.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { mine } from '../../src/features/photon/room/room.service';
import { MINE_COOLDOWN_MS } from '../../src/features/photon/room/room.config';

let oyuncular: string[] = [];
let gameId = '';
const ODA = 'test-oda-olcek';

async function odaKur(kadro: string[], tier = 'TIER_1', dimension = 1) {
  await prisma.participant.deleteMany({ where: { photonRoomId: ODA } });
  await prisma.room.deleteMany({ where: { photonRoomId: ODA } });
  await prisma.room.create({
    data: {
      hostId: kadro[0], gameId, photonRoomId: ODA,
      status: 'RUNNING', tier, dimension, maxPlayers: 8,
    } as never,
  });
  for (let i = 0; i < kadro.length; i++) {
    await prisma.participant.create({
      data: {
        photonRoomId: ODA, userId: kadro[i], actorNumber: i + 1, status: 'ACTIVE',
      } as never,
    });
  }
}

/// ⚠ Bakiye HAVUZDAN okunur (`MemoryCorePoolBalance.MAIN`) — `MemoryCore`in
/// kendi `p1xBalance`ı AYRI bir alandır ve `depositFunds` havuza yazar.
async function bakiye(userId: string): Promise<number> {
  const mc = await prisma.memoryCore.findFirst({ where: { userId }, select: { id: true } });
  if (!mc) return 0;
  const pb = await prisma.memoryCorePoolBalance.findUnique({
    where: { memoryCoreId_pool: { memoryCoreId: mc.id, pool: 'MAIN' } },
    select: { p1xBalance: true },
  });
  return Number(pb?.p1xBalance ?? 0);
}

/**
 * ⚠ HAVUZ SATIRI DA KURULUR — `MemoryCore` tek başına YETMEZ.
 * İlk yazımda yalnız `MemoryCore` yaratmıştım; `depositFunds` içeride
 * `lockPoolBalance` çağırıyor ve satır yoksa **404 atıyor**. Sonuç: VAKUM
 * testi de kırmızıydı, yani "kusur kanıtlandı" diyemezdim — testin
 * kırmızısı kusurdan değil fikstürden geliyordu.
 */
async function coreKur(userId: string) {
  let v = await prisma.memoryCore.findFirst({ where: { userId }, select: { id: true } });
  if (!v) v = await prisma.memoryCore.create({ data: { userId } as never, select: { id: true } });
  const havuz = await prisma.memoryCorePoolBalance.findUnique({
    where: { memoryCoreId_pool: { memoryCoreId: v.id, pool: 'MAIN' } },
    select: { id: true },
  });
  if (!havuz) {
    await prisma.memoryCorePoolBalance.create({
      data: { memoryCoreId: v.id, pool: 'MAIN', p1xBalance: 0 } as never,
    });
  }
}

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const us = await prisma.user.findMany({ take: 4, select: { id: true } });
  oyuncular = us.map(u => u.id);
  for (const id of oyuncular) await coreKur(id);
  const g = await prisma.game.upsert({
    where: { gameCode: 'TEST_OLCEK' },
    update: {},
    create: {
      name: 'Test Ölçek', slug: 'test-olcek', description: 'M5 fixture',
      status: 'ACTIVE', icon: 'https://example.invalid/g.png', gameCode: 'TEST_OLCEK',
    } as never,
  });
  gameId = g.id;
}, 120000);

/** Tek madencilik yapar, HER oyuncunun bakiye deltasını döndürür. */
async function tekMadencilik(kadro: string[], madenci: string, tier = 'TIER_1', dim = 1) {
  await odaKur(kadro, tier, dim);
  const once = await Promise.all(kadro.map(bakiye));
  await mine({ photonRoomId: ODA, userId: madenci });
  const sonra = await Promise.all(kadro.map(bakiye));
  return sonra.map((s, i) => s - once[i]);
}

describe('madencilik ödülünün ölçeği', () => {
  it('🔴 VAKUM: solo madencilik SIFIRDAN BÜYÜK ödüyor', async () => {
    const [d] = await tekMadencilik([oyuncular[0]], oyuncular[0]);
    expect(d).toBeGreaterThan(0);
  });

  it('🔴 PARTİ BÜYÜKLÜĞÜ ÖDÜLÜ ÇARPMAZ — 4 kişilik odada madenci soloyla AYNI alır', async () => {
    const [solo] = await tekMadencilik([oyuncular[0]], oyuncular[0]);
    const dortlu = await tekMadencilik(oyuncular, oyuncular[0]);
    // 🔴 Eski kod: solo=1 · dörtlü madenci=4 (base × N). Musluğun yarısı buydu.
    expect(dortlu[0]).toBe(solo);
  });

  it('🔴 ÖDÜL EYLEMİ YAPANIN — oturan üç oyuncu HİÇBİR ŞEY almaz', async () => {
    const d = await tekMadencilik(oyuncular, oyuncular[0]);
    // 🔴 Eski kod: kadronun HEPSİ `base × N` alıyordu ⇒ çağrı başına base×N².
    // ⚠ Kadro boyutu SABİT YAZILMAZ: seed'in kullanıcı sayısı değişebilir ve
    // sabit bir `[0,0,0]` o gün testi yanlış sebeple kırardı.
    expect(d.slice(1)).toEqual(new Array(oyuncular.length - 1).fill(0));
  });

  it('🔴 TOPLAM GELİR KADROYLA DOĞRUSAL — 4 madencilik = 4 × solo', async () => {
    const [solo] = await tekMadencilik([oyuncular[0]], oyuncular[0]);
    await odaKur(oyuncular);
    const once = await Promise.all(oyuncular.map(bakiye));
    for (const u of oyuncular) await mine({ photonRoomId: ODA, userId: u });
    const sonra = await Promise.all(oyuncular.map(bakiye));
    const toplam = sonra.reduce((a, b) => a + b, 0) - once.reduce((a, b) => a + b, 0);
    // 🔴 Eski kod: 4 çağrı × 4 oyuncu × (base×4) = base×64. Şimdi base×4.
    expect(toplam).toBe(solo * oyuncular.length);
  });

  it('🔴 KADEME VE BOYUT HÂLÂ ÇARPAR — düzeltme onları söküyor olmasın', async () => {
    const [t1] = await tekMadencilik([oyuncular[0]], oyuncular[0], 'TIER_1', 1);
    const [t3] = await tekMadencilik([oyuncular[0]], oyuncular[0], 'TIER_3', 1);
    const [t1d2] = await tekMadencilik([oyuncular[0]], oyuncular[0], 'TIER_1', 2);
    expect(t3).toBe(t1 * 5);   // TIER_3 = 5 × TIER_1
    expect(t1d2).toBe(t1 * 2); // dimension 2 = ×2
  });
});
