/**
 * §9a-1 · P2P TİCARET MİKTARI — KESİRLİ `qty` SESSİZ PARA KAYBI ÜRETİYORDU
 *
 * ═══ KUSUR ══════════════════════════════════════════════════════════════
 * `createP2PTrade` `qty`yi doğrulamıyordu ve tek bir ticaret ÜÇ FARKLI
 * miktar üretiyordu:
 *   ① ödeme        `unitPrice × qty`  — TAAHHÜT bacağı, yuvarlamaz
 *   ② teslimat     `round(qty)`       — UZLAŞMA bacağı HALF_UP yuvarlar
 *   ③ emir defteri `qty`              — kesirli düşülür
 *
 * `unitPrice=10, qty=0.5` ⇒ alıcı **5 öder**, `0.5 → 1` yuvarlanır ve
 * **1 birim (değeri 10) alır**. Satıcı sessizce **%50 kaybeder**, saldırı
 * teklifin rezervi bitene kadar TEKRARLANABİLİR.
 * `qty=0.4` ⇒ alıcı **4 öder**, `0.4 → 0` ⇒ **hiçbir şey almaz**.
 * Ve defter (−0.5) ile rezerv (−1) AYRIŞIR ⇒ teklif "açık" görünürken
 * rezervi tükenir, sahibi iptal edemez (`INVALID_RELEASE`) ⇒ ÇIKMAZ.
 *
 * ═══ NEDEN GİRİŞTE REDDEDİLİR ═══════════════════════════════════════════
 * `memoryCore.service.ts` para sözleşmesi: TAAHHÜT bacakları kesirliyi
 * REDDEDER, UZLAŞMA bacakları *yalnız kapı öncesi doğmuş* kayıtlar için
 * yuvarlar. P2P ticareti YENİ bir taahhüttür ama teslimatı uzlaşma
 * bacağından geçtiği için kapıyı atlıyordu. ⇒ Yeni kesirli miktar DOĞMAZ.
 *
 * ⚠ Uzlaşma bacaklarına DOKUNULMADI: kapı öncesi kesirli kayıtlar hâlâ
 *   kapanabilir (çıkmaz yasak).
 */
import { Prisma } from '@prisma/client';
import prisma from '../../src/core/config/db';
import { createP2POffer } from '../../src/features/p2p/offer/offer.service';
import { createP2PTrade } from '../../src/features/p2p/trade/trade.service';
import { createP2PTradeRequestSchema } from '../../src/features/p2p/trade/trade.schema';

const EK = Date.now().toString().slice(-8);
const SATICI = `p2psat${EK}`;
const ALICI = `p2pali${EK}`;
const BIRIM_FIYAT = '10';

async function kullaniciKur(id: string, bakiye: number) {
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
  const core = await prisma.memoryCore.create({
    data: { userId: id, p1xBalance: new Prisma.Decimal(bakiye) },
  });
  await prisma.memoryCorePoolBalance.create({
    data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: new Prisma.Decimal(bakiye) },
  });
  return core;
}

/** MAIN havuzunun (bakiye, rezerv) ikilisi — para hareketinin tek gerçeği. */
async function kese(userId: string) {
  const core = await prisma.memoryCore.findUniqueOrThrow({ where: { userId } });
  const pb = await prisma.memoryCorePoolBalance.findFirstOrThrow({
    where: { memoryCoreId: core.id, pool: 'MAIN' },
  });
  return { bakiye: pb.p1xBalance.toNumber(), rezerv: pb.p1xReserved.toNumber() };
}

async function teklifAc(toplam: string) {
  return createP2POffer({
    ownerId: SATICI,
    baseAsset: 'PCS',
    quoteAsset: 'USD', // PCS olmayan quote ⇒ flow OFFCHAIN
    unitPrice: BIRIM_FIYAT,
    totalQty: toplam,
  });
}

beforeAll(async () => {
  await kullaniciKur(SATICI, 1000);
  await kullaniciKur(ALICI, 1000);
}, 60000);

afterAll(async () => {
  await prisma.p2PTrade.deleteMany({ where: { buyerId: ALICI } });
  await prisma.p2POffer.deleteMany({ where: { ownerId: SATICI } });
  for (const u of [SATICI, ALICI]) {
    const core = await prisma.memoryCore.findUnique({ where: { userId: u } });
    if (core) {
      await prisma.memoryCoreTransaction.deleteMany({ where: { memoryCoreId: core.id } });
      await prisma.memoryCorePoolBalance.deleteMany({ where: { memoryCoreId: core.id } });
      await prisma.memoryCore.deleteMany({ where: { id: core.id } });
    }
  }
  await prisma.user.deleteMany({ where: { id: { in: [SATICI, ALICI] } } });
  await prisma.$disconnect();
});

describe('§9a-1 · P2P ticaret miktarı tam sayı ve pozitif olmalı', () => {
  it('🔴 VAKUM KORUMASI: TAM SAYI ticaret GERÇEKTEN yürüyor (yoksa "reddedildi" boşluğa bakar)', async () => {
    const teklif = await teklifAc('10');
    const saticiOnce = await kese(SATICI);
    const aliciOnce = await kese(ALICI);

    await createP2PTrade({ offerId: teklif.id, buyerId: ALICI, qty: '2' });

    const saticiSonra = await kese(SATICI);
    const aliciSonra = await kese(ALICI);

    // Alıcı 2 × 10 = 20 ödedi ve 2 birim aldı.
    expect(aliciOnce.bakiye - aliciSonra.bakiye).toBe(20 - 2);
    // Satıcı 20 aldı, rezervinden 2 birim çıktı.
    expect(saticiSonra.bakiye - saticiOnce.bakiye).toBe(20);
    expect(saticiOnce.rezerv - saticiSonra.rezerv).toBe(2);
  }, 60000);

  it('🔴 ASIL İDDİA: KESİRLİ `qty` REDDEDİLİR — %50 indirim sömürüsü doğmaz', async () => {
    // Eski hâlde: 0.5 için 5 ödenir, teslimat 1'e yuvarlanır ⇒ değeri 10 olan
    // bir birim 5'e alınırdı. Tekrarlanabilir ve satıcının aleyhineydi.
    const teklif = await teklifAc('10');
    const oncekiKese = await kese(ALICI);
    await expect(
      createP2PTrade({ offerId: teklif.id, buyerId: ALICI, qty: '0.5' }),
    ).rejects.toThrow(/whole number/i);
    // ⚠ Reddedilmek yetmez: HİÇBİR PARA KIPIRDAMAMIŞ olmalı.
    expect(await kese(ALICI)).toEqual(oncekiKese);
  }, 60000);

  it('🔴 AŞAĞI YUVARLANAN KESİR DE REDDEDİLİR — "öde, hiçbir şey alma" kapanır', async () => {
    // Eski hâlde: 0.4 için 4 ödenir, teslimat 0'a yuvarlanırdı.
    const teklif = await teklifAc('10');
    const oncekiKese = await kese(ALICI);
    await expect(
      createP2PTrade({ offerId: teklif.id, buyerId: ALICI, qty: '0.4' }),
    ).rejects.toThrow(/whole number/i);
    expect(await kese(ALICI)).toEqual(oncekiKese);
  }, 60000);

  it('🔴 SIFIR MİKTAR — ve mesaj PARAYI değil MİKTARI anlatır', async () => {
    // Eski hâlde `qty=0` para katmanında düşüyordu ("amount must be greater
    // than 0") — oyuncu neyi yanlış yaptığını yanlış yerden öğreniyordu.
    const teklif = await teklifAc('10');
    let hata: unknown;
    try {
      await createP2PTrade({ offerId: teklif.id, buyerId: ALICI, qty: '0' });
    } catch (e) {
      hata = e;
    }
    expect(hata).toBeTruthy();
    expect(JSON.stringify(hata)).toMatch(/[Qq]uantity/);
  }, 60000);

  it('🔴 HTTP KENARI DA KAPALI — istek şeması kesirliyi kabul etmez', () => {
    // ⚠ Yukarıdaki testler servisi DOĞRUDAN çağırıyor; o yol komut şemasını
    // ölçer, rota gövdesini DEĞİL. İki şema ayrı yerlerde yaşıyor ve bir gün
    // ayrışabilir ([[feedback_ikiz_ekran]]) — bu iddia ikizini de çiviler.
    const kesirli = createP2PTradeRequestSchema.safeParse({
      body: { qty: '0.5', offerId: 'x' },
    });
    expect(kesirli.success).toBe(false);

    const tamsayi = createP2PTradeRequestSchema.safeParse({
      body: { qty: '2', offerId: 'x' },
    });
    expect(tamsayi.success).toBe(true); // vakum koruması: şema hiç geçirmiyor değil
  });

  it('🔴 DEFTER İLE REZERV AYNI ADIMLA HAREKET EDER (çıkmazın kökü)', async () => {
    // Kesirli qty defteri −0.5, rezervi −1 düşürüyordu: teklif "açık" görünürken
    // rezervi tükeniyor ve sahibi iptal edemiyordu (`INVALID_RELEASE`).
    const teklif = await teklifAc('6');
    const once = await kese(SATICI);

    await createP2PTrade({ offerId: teklif.id, buyerId: ALICI, qty: '3' });

    const sonra = await kese(SATICI);
    const guncel = await prisma.p2POffer.findUniqueOrThrow({ where: { id: teklif.id } });

    const defterDustu = 6 - guncel.remainingQty.toNumber();
    const rezervDustu = once.rezerv - sonra.rezerv;
    expect(defterDustu).toBe(rezervDustu); // İKİSİ DE 3 — ayrışma YOK
  }, 60000);
});
