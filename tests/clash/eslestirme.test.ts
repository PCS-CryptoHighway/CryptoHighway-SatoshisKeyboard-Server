/**
 * CLASH EŞLEŞTİRME — rekabetçi mod GİRİLEBİLİR olur (2026-08-27)
 *
 * ═══ 🔴 KAPATILAN AÇIK ═════════════════════════════════════════════════
 * Maç kurmanın TEK yolu `createClash({ challengerId, opponentId })` idi —
 * yani **rakibinin kimliğini bilmen gerekiyordu**. Prod ölçümü: 57 kullanıcı,
 * **0 maç**, **0 sıralama satırı**. Dışarıdan gelen bir oyuncunun meydan
 * okuyacağı kimse yok.
 *
 * ⇒ Rekabetçi bir mod GİRİLEMİYORSA bir mod değildir. Kart yeteneği ve alan
 * etkisi, kimsenin giremediği bir modu derinleştirirdi.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { CLASH_FLAG } from '../../src/features/clash/clash.service';
import { blockUser } from '../../src/features/chat/chat.service';
import {
  joinQueue,
  leaveQueue,
  getQueueState,
  matchmakeOnce,
  eslesmeAraligi,
  ESLESME_BASLANGIC_ARALIGI,
  ESLESME_GENISLEME_SN,
} from '../../src/features/clash/clash.matchmaking';
import { gercekSaatte } from '../utils/gercek-saat';

let a = '';
let b = '';
let c = '';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const users = await prisma.user.findMany({ take: 3, select: { id: true } });
  [a, b, c] = users.map(u => u.id);
  await prisma.featureFlag.upsert({
    where: { key: CLASH_FLAG },
    update: { enabled: true, rolloutPercent: 100 },
    create: { key: CLASH_FLAG, enabled: true, rolloutPercent: 100, description: 'test' },
  });
}, 120000);

beforeEach(async () => {
  await prisma.clashQueue.deleteMany({});
  await prisma.clashPlay.deleteMany({});
  await prisma.clash.deleteMany({});
  await prisma.clashRank.deleteMany({});
  await prisma.userBlock.deleteMany({});
});

describe('eşleşme aralığı — oyunun kendi ölçeğinden türer', () => {
  it('🔴 VAKUM: aralık pozitif ve bir maçlık puana eşit', () => {
    // Taban bahis 1, iki kez katlanır ⇒ tek maçın en büyük hareketi 4.
    expect(ESLESME_BASLANGIC_ARALIGI).toBe(4);
    expect(eslesmeAraligi(0)).toBe(ESLESME_BASLANGIC_ARALIGI);
  });

  it('🔴 PENCERE BEKLEMEYLE GENİŞLER — merdivenin tepesi sonsuza dek beklemez', () => {
    // Sabit bir aralık, tek başına en yüksek puanlıyı SESSİZCE kuyrukta
    // bırakırdı: hata yok, yalnız sonsuz bekleme.
    expect(eslesmeAraligi(ESLESME_GENISLEME_SN)).toBeGreaterThan(eslesmeAraligi(0));
    expect(eslesmeAraligi(ESLESME_GENISLEME_SN * 3)).toBeGreaterThan(
      eslesmeAraligi(ESLESME_GENISLEME_SN),
    );
  });
});

describe('kuyruk', () => {
  it('🔴 VAKUM: iki oyuncu sıraya girer ve MAÇ DOĞAR', async () => {
    await joinQueue(a);
    await joinQueue(b);
    const kurulan = await matchmakeOnce();
    expect(kurulan).toHaveLength(1);
    const mac = await prisma.clash.findFirstOrThrow({ select: { status: true } });
    // Kuyruk yolunda DAVET AŞAMASI YOK: iki taraf da sıraya girerek rıza gösterdi.
    expect(mac.status).toBe('ACTIVE');
    expect(await prisma.clashQueue.count()).toBe(0);
  });

  it('🔴 KATILIM İDEMPOTENT — ikinci `join` ikinci sıra üretmez', async () => {
    await joinQueue(a);
    await joinQueue(a);
    expect(await prisma.clashQueue.count()).toBe(1);
    // Ve tek kişi kendisiyle eşleşemez.
    expect(await matchmakeOnce()).toEqual([]);
  });

  it('🔴 SÜREN MAÇI OLAN SIRAYA GİREMEZ', async () => {
    await joinQueue(a);
    await joinQueue(b);
    await matchmakeOnce();
    // a artık ACTIVE bir maçta.
    await expect(joinQueue(a)).rejects.toThrow(/already in a clash/i);
  });

  it('🔴 KUYRUKTAN ÇIKILIR — ve çıkan eşleşmez', async () => {
    await joinQueue(a);
    await joinQueue(b);
    expect((await leaveQueue(a)).removed).toBe(true);
    expect(await matchmakeOnce()).toEqual([]);
    expect(await prisma.clashQueue.count()).toBe(1);
  });

  it('🔴 YENİDEN `join` SIRADAKİ YERİ SIFIRLAMAZ', async () => {
    // Sıfırlasaydı, beklemeyi uzatan oyuncu penceresini de sıfırlar ve ASLA
    // eşleşemezdi.
    await joinQueue(a);
    const ilk = await prisma.clashQueue.findUniqueOrThrow({ where: { userId: a } });
    await new Promise(r => setTimeout(r, 15));
    await joinQueue(a);
    const sonra = await prisma.clashQueue.findUniqueOrThrow({ where: { userId: a } });
    expect(sonra.joinedAt.getTime()).toBe(ilk.joinedAt.getTime());
  });

  it('🔴 DURUM: bekleme ve pencere OKUNABİLİR — sessiz kuyruk olmaz', async () => {
    expect((await getQueueState(a)).inQueue).toBe(false);
    await joinQueue(a);
    const d = await getQueueState(a);
    expect(d.inQueue).toBe(true);
    if (d.inQueue) {
      expect(d.windowPoints).toBeGreaterThanOrEqual(ESLESME_BASLANGIC_ARALIGI);
    }
  });
});

describe('eşleştirme — puan ve engelleme', () => {
  it('🔴 PUANI UZAK OLAN EŞLEŞMEZ (pencere dar iken)', async () => {
    await prisma.clashRank.create({ data: { userId: a, points: 0 } as never });
    await prisma.clashRank.create({ data: { userId: b, points: 500 } as never });
    await joinQueue(a);
    await joinQueue(b);
    // Taze kuyruk ⇒ pencere 4 puan; fark 500.
    await gercekSaatte(async () => { // Postgres now() ↔ süreç saati: kaydırmada ölçülmez (Blok 136)
      expect(await matchmakeOnce()).toEqual([]);
    });
    expect(await prisma.clashQueue.count()).toBe(2);
  });

  it('🔴 PENCERE GENİŞLEYİNCE EŞLEŞİR — bekleyen unutulmaz', async () => {
    await prisma.clashRank.create({ data: { userId: a, points: 0 } as never });
    await prisma.clashRank.create({ data: { userId: b, points: 500 } as never });
    await joinQueue(a);
    await joinQueue(b);
    // Yeterince beklemiş gibi davran: `simdi`yi ileri al.
    const cokSonra = new Date(Date.now() + ESLESME_GENISLEME_SN * 1000 * 200);
    expect(await matchmakeOnce(cokSonra)).toHaveLength(1);
  });

  it('🔴 ENGELLİ ÇİFT EŞLEŞMEZ — ve KUYRUKTAN DÜŞMEZ', async () => {
    // Kural `createClash`ten MİRAS; burada tekrarlanmıyor. Ama reddedilen
    // çift sessizce kuyruktan düşerse oyuncu sonsuza dek bekler ve sebebini
    // hiç öğrenmez.
    await blockUser(a, b);
    await joinQueue(a);
    await joinQueue(b);
    expect(await matchmakeOnce()).toEqual([]);
    expect(await prisma.clashQueue.count()).toBe(2);
  });

  it('🔴 TEK OYUNCU EŞLEŞMEZ — kendisiyle maç olmaz', async () => {
    await joinQueue(a);
    expect(await matchmakeOnce()).toEqual([]);
    expect(await prisma.clashQueue.count()).toBe(1);
  });

  it('🔴 ÜÇ OYUNCUDAN İKİSİ EŞLEŞİR, BİRİ KUYRUKTA KALIR', async () => {
    await joinQueue(a);
    await joinQueue(b);
    await joinQueue(c);
    const kurulan = await matchmakeOnce();
    expect(kurulan).toHaveLength(1);
    expect(await prisma.clashQueue.count()).toBe(1);
  });

  it('🔴 TOHUM SUNUCUDAN — her maç KENDİ tohumunu alır', async () => {
    await joinQueue(a);
    await joinQueue(b);
    await matchmakeOnce();
    const m1 = await prisma.clash.findFirstOrThrow({ select: { seed: true } });
    expect(m1.seed).toBeTruthy();
    await prisma.clash.deleteMany({});
    await joinQueue(a);
    await joinQueue(c);
    await matchmakeOnce();
    const m2 = await prisma.clash.findFirstOrThrow({ select: { seed: true } });
    expect(m2.seed).not.toBe(m1.seed);
  });
});

/**
 * YARIŞ — iki eşzamanlı tur aynı çifti İKİ maça sokamaz.
 *
 * 🔴 Bu süit ilk yazımda TEK İŞ PARÇACIKLIYDI ve atomik sahiplenmeyi söken
 * mutasyon YEŞİL KALDI: yarış hiç oluşmuyordu
 * ([[feedback_mutasyon_yesil_kalirsa]] sebep-3).
 *
 * ⚠ VE `Promise.all` TEK BAŞINA YETMEYEBİLİR — bu deponun kayıtlı dersi:
 * *"`Promise.all` ile kurulan yarış testi mutasyonu KAÇIRDI (kilit sıraladı)"*
 * ([[feedback_koruma_zamanlamaya_birakilmaz]]). O yüzden iddia SONUÇ üzerinden
 * kurulur: kaç tur koşarsa koşsun, **aynı çiftten TEK maç** doğmalı.
 */
describe('eşleştirme — yarış', () => {
  it('🔴 EŞZAMANLI İKİ TUR TEK MAÇ ÜRETİR', async () => {
    await joinQueue(a);
    await joinQueue(b);
    const [t1, t2] = await Promise.all([matchmakeOnce(), matchmakeOnce()]);
    const toplam = t1.length + t2.length;
    expect(toplam).toBe(1);
    expect(await prisma.clash.count()).toBe(1);
    expect(await prisma.clashQueue.count()).toBe(0);
  });

  it('🔴 DÖRT OYUNCU · İKİ EŞZAMANLI TUR — EN FAZLA İKİ MAÇ, kimse İKİ maçta değil', async () => {
    const us = await prisma.user.findMany({ take: 4, select: { id: true } });
    for (const u of us) await joinQueue(u.id);
    await Promise.all([matchmakeOnce(), matchmakeOnce(), matchmakeOnce()]);
    const maclar = await prisma.clash.findMany({ select: { playerAId: true, playerBId: true } });
    const kimlikler = maclar.flatMap(m => [m.playerAId, m.playerBId]);
    // 🔴 EN AĞIR İDDİA: hiçbir oyuncu iki maçta olamaz — olsaydı iki
    // sıralama puanı akışına girerdi ve merdiven anlamsızlaşırdı.
    expect(new Set(kimlikler).size).toBe(kimlikler.length);
    expect(maclar.length).toBeLessThanOrEqual(2);
  });
});
