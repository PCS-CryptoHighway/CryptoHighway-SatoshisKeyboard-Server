/**
 * VENDOR YENİDEN-STOK KAPISI — saf birim testi (DB yok).
 *
 * ═══ NEYİ ÖLÇÜYOR ════════════════════════════════════════════════════════
 * 1. Boş VE kısmen tükenmiş raf yeniden doluyor mu (mutasyonla sınandı).
 * 2. Hiç satış olmadıysa iş HİÇBİR ŞEY yapmıyor mu — çünkü yeniden-stok item
 *    GRANT'ı içerir; yanlış kurulmuş tekrar-güvenlik her turda item BASAR.
 * 3. 🔴 VAKUM: vendor yoksa / pair yoksa / hiçbir raf ölçülemediyse iş
 *    `ok:false` DÖNER. "0 ilan kondu" tek başına başarı DEĞİLDİR — sağlıklı
 *    turla birebir aynı şekle sahiptir.
 * 4. Ekonomi kilidi: yalnız SELL, P1X-kote pair sorgunun dışında.
 * 5. Paylaşılan config GERÇEKTEN paylaşılıyor mu — bu iddia ÇALIŞMA
 *    ZAMANINDA ölçülür: test `GOLD_PRICES` nesnesini değiştirir ve işin
 *    kurduğu defterin DEĞİŞMESİNİ bekler. İş kendi kopyasını tutsaydı
 *    (kalemin kapattığı sınıfın ta kendisi) bu iddia kırmızı olurdu.
 *    Tohum betiği aynı yolla ölçülemez — dosya import edilir edilmez `main()`
 *    çalışıp `process.exit` çağırır — bu yüzden onun için KAYNAK kapısı var.
 */
import fs from 'fs';
import path from 'path';

const mockUserFindUnique = jest.fn();
const mockPairFindMany = jest.fn();
const mockDeploymentFindMany = jest.fn();
const mockDeploymentFindFirst = jest.fn();
const mockDeploymentAggregate = jest.fn();
const mockUserItemFindFirst = jest.fn();
const mockReservationAggregate = jest.fn();
const mockCreateMarketDeployment = jest.fn();
const mockAddUserItemByCode = jest.fn();

jest.mock('../../src/core/config/db', () => ({
  __esModule: true,
  default: {
    user: { findUnique: (...a: unknown[]) => mockUserFindUnique(...a) },
    techNetwork: { findMany: (...a: unknown[]) => mockPairFindMany(...a) },
    marketDeployment: {
      findMany: (...a: unknown[]) => mockDeploymentFindMany(...a),
      findFirst: (...a: unknown[]) => mockDeploymentFindFirst(...a),
      aggregate: (...a: unknown[]) => mockDeploymentAggregate(...a),
    },
    userItem: { findFirst: (...a: unknown[]) => mockUserItemFindFirst(...a) },
    marketItemReservation: { aggregate: (...a: unknown[]) => mockReservationAggregate(...a) },
    $transaction: (cb: (tx: unknown) => unknown) => cb({}),
  },
}));

jest.mock('../../src/features/marketplace/deployment/market.deployment.service', () => ({
  createMarketDeployment: (...a: unknown[]) => mockCreateMarketDeployment(...a),
}));

jest.mock('../../src/features/user/item/user.item.service', () => ({
  addUserItemByCode: (...a: unknown[]) => mockAddUserItemByCode(...a),
}));

import { processVendorRestock } from '../../src/jobs/vendor-restock.job';
import {
  VENDOR_ID,
  GOLD_PRICES,
  DEPTH,
  hedefKademeler,
} from '../../src/features/marketplace/vendor/vendor-liquidity.config';

/** Prisma `Decimal` taklidi: primitive DEĞİL, `toString()` üzerinden sayıya döner. */
const desimal = (n: number) => ({ toString: () => String(n) });

const PAIR_FIRE = {
  id: 'pair-fire',
  baseItemId: 'item-fire',
  baseItem: { itemCode: 'FIRE_MASTER' },
};
/** Doktrin hattı: fiyatı `GOLD_PRICES`te YOK — geçmişten türetilir. */
const PAIR_ENSO = {
  id: 'pair-enso',
  baseItemId: 'item-enso',
  baseItem: { itemCode: 'BUSHIDO_ENSO_BRUSH' },
};

/** FIRE_MASTER merdiveni — config'ten TÜRETİLİR, elle yazılmaz. */
const fireRaf = () => hedefKademeler('FIRE_MASTER')!;

type Kurulum = {
  vendorVar?: boolean;
  pairler?: unknown[];
  acikEmirler?: Array<{ price: unknown; remainingQty: number }>;
  stok?: { quantity: number } | null;
  rezerve?: { quantity: number; consumedQuantity: number };
};

function kur(k: Kurulum = {}) {
  mockUserFindUnique.mockResolvedValue(k.vendorVar === false ? null : { id: VENDOR_ID });
  mockPairFindMany.mockResolvedValue(k.pairler ?? [PAIR_FIRE]);
  mockDeploymentFindMany.mockResolvedValue(k.acikEmirler ?? []);
  mockUserItemFindFirst.mockResolvedValue(k.stok === undefined ? null : k.stok);
  mockReservationAggregate.mockResolvedValue({
    _sum: k.rezerve ?? { quantity: 0, consumedQuantity: 0 },
  });
  mockCreateMarketDeployment.mockResolvedValue({ data: { id: 'yeni' } });
  mockAddUserItemByCode.mockResolvedValue({});
}

/** Konan ilanların (fiyat, adet) listesi — sıralı. */
const konanlar = () =>
  mockCreateMarketDeployment.mock.calls.map(([c]) => ({
    fiyat: (c as { price: string }).price,
    adet: (c as { quantity: number }).quantity,
    side: (c as { side: string }).side,
    pair: (c as { techNetworkId: string }).techNetworkId,
  }));

beforeEach(() => {
  for (const m of [
    mockUserFindUnique,
    mockPairFindMany,
    mockDeploymentFindMany,
    mockDeploymentFindFirst,
    mockDeploymentAggregate,
    mockUserItemFindFirst,
    mockReservationAggregate,
    mockCreateMarketDeployment,
    mockAddUserItemByCode,
  ]) {
    m.mockReset();
  }
});

describe('processVendorRestock', () => {
  it('🔴 VAKUM KORUMASI: config GERÇEKTEN dolu ve Decimal taklidi sayıya dönüyor', () => {
    // Bu olmadan aşağıdaki "12 adet kondu" iddiaları BOŞ bir haritayla da
    // yeşil kalabilirdi (silinmiş tablo ile temiz tablo aynı şekle sahiptir).
    expect(Object.keys(GOLD_PRICES).length).toBeGreaterThanOrEqual(12);
    expect(DEPTH.length).toBeGreaterThanOrEqual(3);
    expect(fireRaf()).toEqual([
      { adet: 3, fiyat: 35 },
      { adet: 4, fiyat: 38 },
      { adet: 5, fiyat: 41 },
    ]);
    // Fiyat eşleşmesi `Number(Decimal)` üzerinden yürüyor — o dönüşüm kör olamaz.
    expect(Number(desimal(38))).toBe(38);
  });

  it('🔴 VENDOR YOKSA ok:false — "0 ilan kondu" başarı DEĞİLDİR', async () => {
    kur({ vendorVar: false });

    const r = await processVendorRestock();

    expect(r.ok).toBe(false);
    expect(r.neden).toBe('vendor-yok');
    expect(mockCreateMarketDeployment).not.toHaveBeenCalled();
    expect(mockAddUserItemByCode).not.toHaveBeenCalled();
  });

  it('🔴 HİÇ PAIR YOKSA ok:false — taranacak raf yoktur', async () => {
    kur({ pairler: [] });

    const r = await processVendorRestock();

    expect(r.ok).toBe(false);
    expect(r.neden).toBe('pair-yok');
    expect(mockCreateMarketDeployment).not.toHaveBeenCalled();
  });

  it('TAMAMEN BOŞ RAF hedefe döner (3 kademe, 12 adet)', async () => {
    kur({ acikEmirler: [] });

    const r = await processVendorRestock();

    expect(r.ok).toBe(true);
    expect(r.eksikBulunan).toBe(1);
    expect(r.konanIlan).toBe(3);
    expect(konanlar()).toEqual([
      { fiyat: '35', adet: 3, side: 'SELL', pair: 'pair-fire' },
      { fiyat: '38', adet: 4, side: 'SELL', pair: 'pair-fire' },
      { fiyat: '41', adet: 5, side: 'SELL', pair: 'pair-fire' },
    ]);
    // Serbest stok yok → tam 12 adet basıldı (ne fazla ne eksik).
    expect(mockAddUserItemByCode).toHaveBeenCalledTimes(1);
    expect(mockAddUserItemByCode).toHaveBeenCalledWith(
      // KÖKEN + KAZANIM İZİ ARTIK ZORUNLU (2026-09-07): satıcı deposu
      // oyuncu değildir — rozet kavramı yok, `UNKNOWN` AÇIKÇA yazılır.
      {}, VENDOR_ID, 'FIRE_MASTER', 12, 0, 'EARNED', 'UNKNOWN',
    );
    expect(r.basilanAdet).toBe(12);
  });

  it('KISMEN TÜKENMİŞ RAF da doldurulur — yalnız SIFIRI beklemek rafı aylarca eksik bırakırdı', async () => {
    // 35'lik kademede 3'ten 1 kaldı, 38'lik TAM, 41'lik hiç yok.
    kur({
      acikEmirler: [
        { price: desimal(35), remainingQty: 1 },
        { price: desimal(38), remainingQty: 4 },
      ],
    });

    const r = await processVendorRestock();

    expect(r.ok).toBe(true);
    expect(konanlar()).toEqual([
      { fiyat: '35', adet: 2, side: 'SELL', pair: 'pair-fire' },
      { fiyat: '41', adet: 5, side: 'SELL', pair: 'pair-fire' },
    ]);
    // 38'lik kademeye DOKUNULMADI — dolu rafa ikinci emir yığmak defteri şişirir.
    expect(r.konanIlan).toBe(2);
    expect(mockAddUserItemByCode).toHaveBeenCalledWith(
      // KÖKEN + KAZANIM İZİ ARTIK ZORUNLU (2026-09-07): satıcı deposu
      // oyuncu değildir — rozet kavramı yok, `UNKNOWN` AÇIKÇA yazılır.
      {}, VENDOR_ID, 'FIRE_MASTER', 7, 0, 'EARNED', 'UNKNOWN',
    );
  });

  it('🔴 IDEMPOTENCY (PAIR başına): raf doluyken iş HİÇBİR ŞEY yapmaz, item BASMAZ', async () => {
    kur({
      acikEmirler: [
        { price: desimal(35), remainingQty: 3 },
        { price: desimal(38), remainingQty: 4 },
        { price: desimal(41), remainingQty: 5 },
      ],
    });

    const r = await processVendorRestock();

    expect(r).toMatchObject({
      ok: true,
      taranan: 1,
      eksikBulunan: 0,
      konanIlan: 0,
      basilanAdet: 0,
    });
    // KRİTİK: grant çağrılmadı. Çağrılsaydı iş her saat vendor'a 12 item basardı.
    expect(mockAddUserItemByCode).not.toHaveBeenCalled();
    expect(mockCreateMarketDeployment).not.toHaveBeenCalled();
  });

  it('SERBEST STOK ÖNCE KULLANILIR — iptal artığı mal varken yeni mal basılmaz', async () => {
    // Vendor'un 20 adedi var, 8'i başka emirlerde rezerve → 12 serbest.
    kur({
      acikEmirler: [],
      stok: { quantity: 20 },
      rezerve: { quantity: 8, consumedQuantity: 0 },
    });

    const r = await processVendorRestock();

    expect(r.konanIlan).toBe(3);
    expect(r.basilanAdet).toBe(0);
    expect(mockAddUserItemByCode).not.toHaveBeenCalled();
  });

  it('SERBEST STOK YETMEZSE yalnız EKSİĞİ basar', async () => {
    kur({ acikEmirler: [], stok: { quantity: 5 }, rezerve: { quantity: 0, consumedQuantity: 0 } });

    const r = await processVendorRestock();

    expect(r.basilanAdet).toBe(7); // 12 hedef − 5 serbest
    expect(mockAddUserItemByCode).toHaveBeenCalledWith(
      // KÖKEN + KAZANIM İZİ ARTIK ZORUNLU (2026-09-07): satıcı deposu
      // oyuncu değildir — rozet kavramı yok, `UNKNOWN` AÇIKÇA yazılır.
      {}, VENDOR_ID, 'FIRE_MASTER', 7, 0, 'EARNED', 'UNKNOWN',
    );
  });

  it("DOKTRİN HATTI (fiyat haritasında YOK) vendor'un KENDİ geçmişinden doldurulur", async () => {
    kur({ pairler: [PAIR_ENSO], acikEmirler: [] });
    // En yeni ilan: bu işin kendi koyduğu 1 adetlik eksik-tamamlama.
    mockDeploymentFindFirst.mockResolvedValue({ price: desimal(25000) });
    // Ama o fiyattaki EN BÜYÜK geçmiş adet 3 (seed'in kurduğu raf).
    mockDeploymentAggregate.mockResolvedValue({ _max: { quantity: 3 } });

    const r = await processVendorRestock();

    expect(r.ok).toBe(true);
    // 🔴 MANDAL YALNIZ YUKARI: "son ilanın adedi" alınsaydı raf 3 → 1 diye
    // sessizce erirdi. Kademe 3 adet olmalı.
    expect(konanlar()).toEqual([{ fiyat: '25000', adet: 3, side: 'SELL', pair: 'pair-enso' }]);
  });

  it('GEÇMİŞİ DE OLMAYAN pair ATLANIR — fiyat UYDURULMAZ', async () => {
    kur({ pairler: [PAIR_ENSO, PAIR_FIRE], acikEmirler: [] });
    mockDeploymentFindFirst.mockResolvedValue(null); // hiç geçmiş yok

    const r = await processVendorRestock();

    expect(r.atlanan).toEqual([{ pair: 'BUSHIDO_ENSO_BRUSH', neden: 'fiyat-kaynagi-yok' }]);
    // Atlanan pair için TEK bir emir bile konmadı; FIRE_MASTER normal işledi.
    expect(konanlar().every(k => k.pair === 'pair-fire')).toBe(true);
    expect(r.ok).toBe(true);
  });

  it('🔴 HEPSİ ATLANIRSA ok:false — o tur vitrini ÖLÇMEMİŞTİR', async () => {
    kur({ pairler: [PAIR_ENSO], acikEmirler: [] });
    mockDeploymentFindFirst.mockResolvedValue(null);

    const r = await processVendorRestock();

    expect(r).toMatchObject({ ok: false, neden: 'hepsi-atlandi', taranan: 1, konanIlan: 0 });
  });

  it('🔴 EKSİK BULUNUP TEK İLAN BİLE KONAMAZSA ok:false', async () => {
    kur({ acikEmirler: [] });
    mockCreateMarketDeployment.mockRejectedValue(new Error('db down'));

    const r = await processVendorRestock();

    expect(r).toMatchObject({ ok: false, neden: 'ilan-konamadi' });
    expect(r.eksikBulunan).toBe(1);
    expect(r.konanIlan).toBe(0);
  });

  it('bir pair patlarsa tur DEVAM eder (kalan raflar doldurulur)', async () => {
    kur({ pairler: [PAIR_ENSO, PAIR_FIRE], acikEmirler: [] });
    mockDeploymentFindFirst.mockRejectedValue(new Error('boom'));

    const r = await processVendorRestock();

    expect(r.ok).toBe(true);
    expect(r.atlanan).toEqual([{ pair: 'BUSHIDO_ENSO_BRUSH', neden: 'hata' }]);
    expect(r.konanIlan).toBe(3); // FIRE_MASTER rafı yine de kuruldu
  });

  describe('EKONOMİ KİLİDİ — dokunulmaz', () => {
    it('P1X-kote pair SORGUNUN DIŞINDA (IAP Gold paketleri baltalanmaz)', async () => {
      kur({ acikEmirler: [] });

      await processVendorRestock();

      expect(mockPairFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: 'ACTIVE',
            quoteAsset: { not: 'P1X' },
          }),
        }),
      );
    });

    it('YALNIZ SELL — tek bir BUY emri bile kurulmaz', async () => {
      kur({ acikEmirler: [{ price: desimal(35), remainingQty: 1 }] });

      await processVendorRestock();

      expect(konanlar().length).toBeGreaterThan(0); // vakum: gerçekten emir kondu
      expect(konanlar().every(k => k.side === 'SELL')).toBe(true);
    });

    it('vendor emirlerine SÜRE verilmez — raf yalnız satışla boşalır', async () => {
      kur({ acikEmirler: [] });

      await processVendorRestock();

      for (const [cmd] of mockCreateMarketDeployment.mock.calls) {
        expect(cmd).not.toHaveProperty('expiresAt');
      }
    });

    it("yalnız VENDOR'un kendi açık SELL emirleri sayılır", async () => {
      kur({ acikEmirler: [] });

      await processVendorRestock();

      expect(mockDeploymentFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId: VENDOR_ID,
            side: 'SELL',
            status: { in: ['OPEN', 'PARTIAL'] },
            remainingQty: { gt: 0 },
          }),
        }),
      );
    });
  });

  describe('PAYLAŞILAN YAPILANDIRMA — kopya kalırsa kızarır', () => {
    it('🔴 İŞ, config NESNESİNİ paylaşıyor (çalışma zamanı referans kanıtı)', async () => {
      const eski = GOLD_PRICES.FIRE_MASTER;
      try {
        // Aynı nesne paylaşılıyorsa işin kurduğu defter DEĞİŞİR.
        // İş kendi kopyasını tutsaydı fiyat 35'te donar ve bu iddia kırmızı olurdu.
        GOLD_PRICES.FIRE_MASTER = 1000;
        kur({ acikEmirler: [] });

        await processVendorRestock();

        expect(konanlar().map(k => k.fiyat)).toEqual(['1000', '1060', '1150']);
      } finally {
        GOLD_PRICES.FIRE_MASTER = eski;
      }
      expect(GOLD_PRICES.FIRE_MASTER).toBe(35); // geri alındı
    });

    it('TOHUM BETİĞİ kendi kopyasını TUTMUYOR (kaynak kapısı)', () => {
      // Betik import edilemez — dosya yüklenince `main()` koşup `process.exit`
      // çağırır. Bu yüzden iddia KAYNAK üzerinden ölçülür.
      const yol = path.join(process.cwd(), 'scripts/seed-vendor-liquidity.ts');
      const ham = fs.readFileSync(yol, 'utf-8');
      const kod = ham.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

      // 🔴 VAKUM: dosya gerçekten okundu ve sökücü kör değil.
      expect(kod.length).toBeGreaterThan(500);
      expect(/const\s+GOLD_PRICES/.test('const GOLD_PRICES: Record<string, number> = {')).toBe(
        true,
      );

      expect(kod).toContain('vendor-liquidity.config');
      expect(kod).not.toMatch(/const\s+GOLD_PRICES/);
      expect(kod).not.toMatch(/const\s+DEPTH/);
      expect(kod).not.toMatch(/const\s+VENDOR_ID\s*=/);
    });

    it('İŞ DOSYASI da kendi kopyasını tutmuyor (kaynak kapısı)', () => {
      const yol = path.join(process.cwd(), 'src/jobs/vendor-restock.job.ts');
      const kod = fs
        .readFileSync(yol, 'utf-8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');

      expect(kod.length).toBeGreaterThan(500); // vakum
      expect(kod).toContain('vendor-liquidity.config');
      expect(kod).not.toMatch(/const\s+GOLD_PRICES/);
      expect(kod).not.toMatch(/const\s+DEPTH\s*[:=]/);
      expect(kod).not.toMatch(/const\s+VENDOR_ID\s*=/);
    });
  });
});
