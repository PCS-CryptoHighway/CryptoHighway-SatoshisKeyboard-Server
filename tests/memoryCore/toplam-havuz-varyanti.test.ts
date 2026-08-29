/**
 * K-2 · AGGREGATE = HAVUZLARIN TOPLAMI (rapor 08 §K-2, 2026-08-29)
 *
 * ═══ KUSUR ═══════════════════════════════════════════════════════════════
 * `MemoryCore.p1xBalance/p1xReserved` havuz satırlarının TOPLAMIDIR, ama
 * bu iki yazım ELDE tutuluyordu ("dual-write"). `withdrawFromPool`,
 * `depositToPool` ve `forceWithDrawFunds` toplamı yazıyordu;
 * `reserveFromPool` ve `releaseToPool` (MAIN yedeği dahil, ÜÇ nokta)
 * YAZMIYORDU.
 *
 * Sonuç sessiz ve KALICI:
 *   · her rezervasyonda aggregate `p1xBalance` ŞİŞER,
 *   · rezerv `withDrawFunds(source:'RESERVED')` ile uzlaşınca hiç artmamış
 *     olan `p1xReserved` azaltılır ⇒ **NEGATİFE düşer**,
 *   · `p1xBalance` gerçeğin kalıcı olarak ÜZERİNDE kalır.
 *
 * Ve bu drift'i OKUYAN yerler var: `v3-exchange` bakiye KONTROLÜ ·
 * `daily-challenge` oyuncuya dönen `newBalance` · `lfa.controller` ·
 * `p1xelScore`. Yani oyuncuya YANLIŞ BAKİYE gösteriliyordu.
 *
 * 🪞 KUSUR İKİNCİ KEZ: `forceWithDrawFunds` yorumu *"audit HIGH: yalnızca
 * pool düşürüyordu → desync"* diyor. O tur kusuru kapattı ama çözümü bir
 * YORUM oldu ("aynı dual-write pattern'i") ve desen iki fonksiyonda
 * tekrarlanmadı ([[feedback_hatirlamak_mekanizma_degil]]).
 *
 * ═══ NÖBET ELLE LİSTE TUTMAZ — VARYANTI ÖLÇER ════════════════════════════
 * "Şu üç fonksiyon toplamı yazsın" diye bir liste, yarın eklenen dördüncü
 * fonksiyonu kaçırırdı — kusurun doğuş şekli tam buydu. Bunun yerine her
 * işlemden sonra **değişmezin kendisi** ölçülür:
 *     MemoryCore.p1xBalance  == Σ havuz.p1xBalance
 *     MemoryCore.p1xReserved == Σ havuz.p1xReserved   ve  >= 0
 * Bu iddia, hangi yol yazarsa yazsın geçerlidir.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { MemoryCoreTransactionType } from '@prisma/client';
import {
  createMemoryCore,
  depositFunds,
  reserveFunds,
  releaseFunds,
  withDrawFunds,
} from '../../src/features/memoryCore/memoryCore.service';

const EK = `mc${Date.now()}`.slice(0, 10);
const UID = `${EK}user`;

async function kullaniciKur(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
}

/** Değişmezin kendisi — hangi yol yazarsa yazsın geçerli. */
async function varyant(userId: string) {
  const mc = await prisma.memoryCore.findUnique({
    where: { userId },
    include: { poolBalances: true },
  });
  if (!mc) throw new Error('MemoryCore yok — fikstür kurulamadı');

  const havuzBakiye = mc.poolBalances.reduce((t, pb) => t + Number(pb.p1xBalance), 0);
  const havuzRezerv = mc.poolBalances.reduce((t, pb) => t + Number(pb.p1xReserved), 0);

  return {
    aggregateBakiye: Number(mc.p1xBalance),
    havuzBakiye,
    aggregateRezerv: Number(mc.p1xReserved),
    havuzRezerv,
    rezervNegatifMi: Number(mc.p1xReserved) < 0,
  };
}

beforeAll(async () => {
  await resetDatabase();
  await kullaniciKur(UID);
  await createMemoryCore(UID);
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('K-2 · aggregate havuz toplamından AYRIŞMAZ', () => {
  it('🔴 VAKUM KORUMASI: çekirdek gerçekten kuruldu ve para GERÇEKTEN var', async () => {
    const v = await varyant(UID);
    // Sıfır bakiyeli bir çekirdekte "toplam eşit" iddiası 0 == 0 ile
    // bedavaya doğrudur ve hiçbir şey ölçmez ([[feedback_vakum_basari]]).
    expect(v.havuzBakiye).toBeGreaterThan(0);
    expect(v).toMatchObject({ aggregateBakiye: v.havuzBakiye });
  }, 60000);

  it('deposit sonrası varyant korunur', async () => {
    await depositFunds(prisma, { userId: UID, amount: 500 }, {
      type: MemoryCoreTransactionType.DEPOSIT,
      referenceType: 'VARYANT_DEPOSIT',
      description: 'varyant nöbeti',
    });
    const v = await varyant(UID);
    expect(v).toMatchObject({
      aggregateBakiye: v.havuzBakiye,
      aggregateRezerv: v.havuzRezerv,
      rezervNegatifMi: false,
    });
  }, 60000);

  it('🔴 BRIEF KRİTERİ: REZERVASYON sonrası varyant korunur', async () => {
    // Kusurlu hâlde: havuz `p1xBalance -= 300`, `p1xReserved += 300` yazar
    // ama aggregate HİÇ DEĞİŞMEZ ⇒ aggregateBakiye 300 fazla, rezerv 300 eksik.
    await reserveFunds(prisma, { userId: UID, amount: 300 }, {
      type: MemoryCoreTransactionType.RESERVE,
      referenceType: 'VARYANT_RESERVE',
      description: 'varyant nöbeti',
    });
    const v = await varyant(UID);
    expect({
      ...v,
      neden:
        'Rezervasyon parayı YOK ETMEZ, bir kovadan diğerine taşır. Aggregate ' +
        'yazılmazsa oyuncuya gösterilen bakiye kalıcı olarak şişer.',
    }).toMatchObject({
      aggregateBakiye: v.havuzBakiye,
      aggregateRezerv: v.havuzRezerv,
      rezervNegatifMi: false,
    });
  }, 60000);

  it('🔴 BRIEF KRİTERİ: RELEASE sonrası varyant korunur', async () => {
    await releaseFunds(prisma, { userId: UID, amount: 100 }, {
      type: MemoryCoreTransactionType.RELEASE,
      referenceType: 'VARYANT_RELEASE',
      description: 'varyant nöbeti',
    });
    const v = await varyant(UID);
    expect(v).toMatchObject({
      aggregateBakiye: v.havuzBakiye,
      aggregateRezerv: v.havuzRezerv,
      rezervNegatifMi: false,
    });
  }, 60000);

  it('🔴 EN AĞIRI: rezerv UZLAŞINCA `p1xReserved` NEGATİFE düşmez', async () => {
    // Raporun tarif ettiği kalıcı hasar tam burada doğuyordu: rezerv hiç
    // artmamışken `withDrawFunds(source:'RESERVED')` onu azaltıyordu.
    await withDrawFunds(prisma, { userId: UID, amount: 200, source: 'RESERVED' }, {
      type: MemoryCoreTransactionType.WITHDRAW,
      referenceType: 'VARYANT_WITHDRAW',
      description: 'varyant nöbeti',
    });
    const v = await varyant(UID);
    expect({
      ...v,
      neden:
        'Negatif `p1xReserved` geri döndürülemez bir drift işaretidir — ' +
        'aggregate bir daha gerçeği göstermez.',
    }).toMatchObject({
      aggregateBakiye: v.havuzBakiye,
      aggregateRezerv: v.havuzRezerv,
      rezervNegatifMi: false,
    });
  }, 60000);

  it('KARIŞIK DİZİ: deposit→reserve→release→withdraw sonunda hâlâ eşit', async () => {
    await depositFunds(prisma, { userId: UID, amount: 400 }, {
      type: MemoryCoreTransactionType.DEPOSIT,
      referenceType: 'VARYANT_DEPOSIT',
      description: 'varyant nöbeti',
    });
    await reserveFunds(prisma, { userId: UID, amount: 250 }, {
      type: MemoryCoreTransactionType.RESERVE,
      referenceType: 'VARYANT_RESERVE',
      description: 'varyant nöbeti',
    });
    await releaseFunds(prisma, { userId: UID, amount: 150 }, {
      type: MemoryCoreTransactionType.RELEASE,
      referenceType: 'VARYANT_RELEASE',
      description: 'varyant nöbeti',
    });
    await withDrawFunds(prisma, { userId: UID, amount: 50 }, {
      type: MemoryCoreTransactionType.WITHDRAW,
      referenceType: 'VARYANT_WITHDRAW',
      description: 'varyant nöbeti',
    });
    const v = await varyant(UID);
    expect(v).toMatchObject({
      aggregateBakiye: v.havuzBakiye,
      aggregateRezerv: v.havuzRezerv,
      rezervNegatifMi: false,
    });
  }, 90000);
});
