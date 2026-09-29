/**
 * KERVAN RAFI SEED NÖBETİ — `scripts/seed-caravan-rafi.ts`
 * (motor:caravan-icerik-girisi · PARK-PROD · 2026-09-10)
 *
 * ═══ YASALAR ═══════════════════════════════════════════════════════════
 *  Y1 VAKUM     0 kabul → betik 3 döner (kırmızı). Boş raf başarı değildir.
 *  Y2 KURALLAR  Her ret kuralı GERÇEKTEN ısırır: gold rayı (K3), paket/abonelik
 *               yolu (K4), sözleşme dışı kimlik (K5), TR paritesi (K6),
 *               aciliyet dili (K7), ASC dışı (K1), teslim edilemez (K2).
 *  Y3 KURU      Kuru koşu satır sayısını DEĞİŞTİRMEZ.
 *  Y4 YAZ       `--yaz` yazar; ikinci koşu idempotent (aynı sayı, aynı id);
 *               başka gün üçüncü koşu da yeni satır ÜRETMEZ (K9 MEVCUT).
 *  Y5 KALKAN    Yazılan her satır `storefront-guard`tan geçer (blocked
 *               kümesinde değil, ihlal yok) ve liste sorgusuyla GÖRÜNÜR.
 *               Rafta ZATEN duran prod-benzeri ölü satır (abonelik ürününe
 *               bağlı — seed'in caravan-seed-1 şekli) çıktıda kalkanın kendi
 *               hükmüyle ENGELLİ (YANLIŞ_SATIŞ) olarak görünür.
 *  Y6 DİL       Aciliyet/kıtlık kalıbı ne betiğin kendi çıktısında ne
 *               yazılan item metninde: 0.
 *  Y7 BUGÜN 0   Gerçek ASC kataloğunda (`CryptoHighway.storekit`)
 *               `com.cryptohighway.item.` kimliği YOKTUR; her kimlik
 *               gold_tier_x / pack.x / sub.x sınıfındadır ⇒ bugün dürüst sayı 0.
 *               Bu bir ölçümdür; dosya yoksa test DÜŞER (skip = vakum).
 *
 * Mutasyon kanıtı: tools/plan/kanit/mutasyon_kervan_rafi.py
 * Koşum: npm run test:izole -- tests/caravan/kervan-rafi-seed.test.ts
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { runStorefrontAudit, TESLIM_EDILEBILIR_URUN } from '../../src/features/purchase/storefront-guard';
import {
  ACILIYET_KALIPLARI,
  CIKIS,
  ITEM_URUN_ONEKI,
  aciliyetVarMi,
  main,
  planla,
  storekitKimlikleri,
  storekitYolu,
} from '../../scripts/seed-caravan-rafi';

const SIMDI = new Date('2026-09-10T12:00:00.000Z');
const ASC_LISTESI = [
  'com.cryptohighway.item.kervan_test_a',
  'com.cryptohighway.item.kervan_test_b',
  'com.cryptohighway.item.kervan_test_c',
  'com.cryptohighway.item.kervan_test_d',
  'com.cryptohighway.item.kervan_test_e',
  'com.cryptohighway.gold_tier_1',
  'com.cryptohighway.pack.starter',
  'com.cryptohighway.sub.basic',
  // kervan_test_f BİLEREK yok → K1
];

let ascDosya: string;
let bosAscDosya: string;
/** Rafta baştan duran ÖLÜ satır — abonelik ürününe bağlı (prod'daki 2 kaydın şekli). */
let oluId: string;
/** Testin başındaki CaravanItem sayısı (= 1, ölü satır). */
let taban: number;
let yazilanId: string;

const item = async (kod: string, ad: string, aciklama: string, tr: string | null, status = 'ACTIVE') => {
  const it = await prisma.item.create({
    data: { itemCode: kod, name: ad, description: aciklama, imageUrl: `https://placehold.co/200x200?text=${kod}`, status },
  });
  if (tr) {
    await prisma.contentTranslation.create({
      data: { entityType: 'ITEM', entityId: it.id, locale: 'tr', field: 'description', value: tr },
    });
  }
  return it;
};

const urun = async (apple: string, tip: 'CONSUMABLE' | 'NON_CONSUMABLE' | 'SUBSCRIPTION', status: 'ACTIVE' | 'INACTIVE' = 'ACTIVE') =>
  prisma.storeProduct.create({
    data: {
      appleProductId: apple,
      googleProductId: apple,
      productType: tip,
      status,
      priceTier: 'tier_1',
      defaultPrice: 4.99,
      defaultPriceCurrency: 'USD',
    },
  });

const kosum = async (argv: string[]) => {
  const satirlar: string[] = [];
  const kod = await main(argv, m => satirlar.push(m));
  return { kod, cikti: satirlar.join('\n') };
};

beforeAll(async () => {
  await resetDatabase();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kervan-rafi-'));
  ascDosya = path.join(tmp, 'asc.json');
  bosAscDosya = path.join(tmp, 'bos.json');
  fs.writeFileSync(ascDosya, JSON.stringify(ASC_LISTESI));
  fs.writeFileSync(bosAscDosya, '[]');

  // Katalog: A dürüst · B TR'siz · C aciliyet dili · E item var ama ürün pasif ·
  // F TR'li ama ASC dışı · GOLD (topup) — D için item BİLEREK yok (K5).
  await item('KERVAN_TEST_A', 'Kervan Test A', 'A plain blade for a plain test.', 'Sade bir test için sade bir kılıç.');
  await item('KERVAN_TEST_B', 'Kervan Test B', 'No Turkish line for this one.', null);
  await item('KERVAN_TEST_C', 'Kervan Test C — LAST CHANCE', 'Only 3 left.', 'Son şans.');
  await item('KERVAN_TEST_E', 'Kervan Test E', 'Product inactive.', 'Ürün pasif.');
  await item('KERVAN_TEST_F', 'Kervan Test F', 'Not in ASC.', 'ASC dışında.');
  const gold = await item('GOLD', 'Gold', 'In-game currency.', 'Oyun içi para birimi.');

  await urun('com.cryptohighway.item.kervan_test_a', 'NON_CONSUMABLE');
  await urun('com.cryptohighway.item.kervan_test_b', 'NON_CONSUMABLE');
  await urun('com.cryptohighway.item.kervan_test_c', 'NON_CONSUMABLE');
  await urun('com.cryptohighway.item.kervan_test_d', 'NON_CONSUMABLE');
  await urun('com.cryptohighway.item.kervan_test_e', 'NON_CONSUMABLE', 'INACTIVE');
  await urun('com.cryptohighway.item.kervan_test_f', 'NON_CONSUMABLE');
  const goldUrun = await urun('com.cryptohighway.gold_tier_1', 'CONSUMABLE');
  await prisma.topUp.create({ data: { storeProductId: goldUrun.id, currency: 'GOLD', amount: 1000 } });
  await urun('com.cryptohighway.pack.starter', 'NON_CONSUMABLE');
  await prisma.packDefinition.create({
    data: {
      key: 'starter_499',
      appleProductId: 'com.cryptohighway.pack.starter',
      googleProductId: 'com.cryptohighway.pack.starter.google',
      name: 'Starter Pack',
      priceUsd: 4.99,
      active: true,
      itemsJson: [{ itemCode: 'KERVAN_TEST_A', quantity: 1, level: 0 }],
    },
  });
  const sub = await urun('com.cryptohighway.sub.basic', 'SUBSCRIPTION');
  const itemE = await prisma.item.findUniqueOrThrow({ where: { itemCode: 'KERVAN_TEST_E' } });
  const olu = await prisma.caravanItem.create({
    data: {
      storeProductId: sub.id,
      itemId: itemE.id,
      startsAt: new Date('2026-01-01T00:00:00.000Z'),
      endsAt: new Date('2026-12-31T23:59:59.000Z'),
      status: 'ACTIVE',
    },
  });
  oluId = olu.id;
  taban = await prisma.caravanItem.count();
  expect(taban).toBe(1);
  void gold;
}, 60000);

describe('Y1 · VAKUM — 0 kabul kırmızıdır', () => {
  it('🔴 boş ASC listesi → her ürün K1 ile düşer, betik 3 döner ve VAKUM basar', async () => {
    const { kod, cikti } = await kosum(['--asc-liste', bosAscDosya, '--simdi', SIMDI.toISOString()]);
    // Sabit LİTERAL sınanır: kural iki yerde yaşarsa (sabit + dönüş) mutasyon saklanır.
    expect(CIKIS.VAKUM).toBe(3);
    expect(kod).toBe(3);
    expect(cikti).toContain('🔴 VAKUM');
    expect(await prisma.caravanItem.count()).toBe(taban);
  });

  it('🔴 --yaz bile VAKUMDA yazmaz', async () => {
    const { kod } = await kosum(['--yaz', '--asc-liste', bosAscDosya, '--simdi', SIMDI.toISOString()]);
    expect(kod).toBe(CIKIS.VAKUM);
    expect(await prisma.caravanItem.count()).toBe(taban);
  });
});

describe('Y2 · KURALLAR — her ret gerçekten ısırır', () => {
  it('🔴 karar tablosu: yalnız A KABUL; diğerleri adlı kuralla RET', async () => {
    const plan = await planla({ simdi: SIMDI, ascListesi: ASC_LISTESI, ascKaynak: 'test' });
    const k = (apple: string) => {
      const r = plan.kararlar.find(x => x.appleProductId === apple);
      if (!r) throw new Error(`karar yok: ${apple}`);
      return r;
    };
    expect(plan.kabul.map(x => x.appleProductId)).toEqual(['com.cryptohighway.item.kervan_test_a']);
    expect(k('com.cryptohighway.item.kervan_test_a').sebep).toEqual([]);
    expect(k('com.cryptohighway.item.kervan_test_a').aciklamaTR).toBe('Sade bir test için sade bir kılıç.');

    expect(k('com.cryptohighway.item.kervan_test_b').sebep.join()).toMatch(/K6 TR_PARITESI_YOK/);
    expect(k('com.cryptohighway.item.kervan_test_c').sebep.join()).toMatch(/K7 ACILIYET_DILI/);
    expect(k('com.cryptohighway.item.kervan_test_d').sebep.join()).toMatch(/K5 TESLIM_ITEMI_BILINMIYOR/);
    expect(k('com.cryptohighway.item.kervan_test_e').sebep.join()).toMatch(/K2 TESLIM_EDILEMEZ/);
    expect(k('com.cryptohighway.item.kervan_test_f').sebep.join()).toMatch(/K1 ASC_DISI/);
    // Gold: kalkandan GEÇER (ACTIVE · CONSUMABLE) ama K3 ile düşer — tam da
    // kalkanın görmediği sınıf.
    const gold = k('com.cryptohighway.gold_tier_1');
    expect(gold.sebep.join()).not.toMatch(/K2/);
    expect(gold.sebep.join()).toMatch(/K3 GOLD_RAYI/);
    const pack = k('com.cryptohighway.pack.starter');
    expect(pack.sebep.join()).toMatch(/K4 PAKET_YOLU/);
    expect(pack.sebep.join()).toMatch(/K4 YOL_DISI_ONEK/);
    const sub = k('com.cryptohighway.sub.basic');
    expect(sub.sebep.join()).toMatch(/K2 TESLIM_EDILEMEZ/);
    expect(sub.sebep.join()).toMatch(/K4 YOL_DISI_ONEK/);
    // Her RET en az bir K-kodu taşır; sebepsiz RET yok.
    for (const r of plan.kararlar.filter(x => x.karar === 'RET')) {
      expect(r.sebep.length).toBeGreaterThan(0);
      expect(r.sebep.every(s => /^K[1-9] /.test(s))).toBe(true);
    }
  });

  it('🔴 aciliyet sözlüğü canlı: EN ve TR kalıpları yakalar, sade metni yakalamaz', () => {
    expect(ACILIYET_KALIPLARI.length).toBeGreaterThanOrEqual(15);
    expect(aciliyetVarMi('LAST CHANCE')).not.toBeNull();
    expect(aciliyetVarMi('Only 3 left.')).not.toBeNull();
    expect(aciliyetVarMi('Son şans')).not.toBeNull();
    expect(aciliyetVarMi('Sınırlı süre')).not.toBeNull();
    expect(aciliyetVarMi('20% off')).not.toBeNull();
    expect(aciliyetVarMi('A plain blade for a plain test.')).toBeNull();
    expect(aciliyetVarMi('Sade bir test için sade bir kılıç.')).toBeNull();
    expect(aciliyetVarMi(null)).toBeNull();
  });
});

describe('Y3–Y5 · KURU yazmaz · --yaz idempotent · kalkandan geçer', () => {
  it('🔴 KURU koşu satır sayısını değiştirmez, 0 döner ve ölü satırı kalkanın hükmüyle basar', async () => {
    const once = await prisma.caravanItem.count();
    const { kod, cikti } = await kosum(['--asc-liste', ascDosya, '--simdi', SIMDI.toISOString()]);
    expect(kod).toBe(CIKIS.TAMAM);
    expect(cikti).toContain('KABUL 1');
    expect(cikti).toContain('YAZILMADI (kuru koşu)');
    expect(cikti).toContain('Mevcut raf: 1 satır');
    expect(cikti).toContain('KERVAN_TEST_E ← com.cryptohighway.sub.basic (SUBSCRIPTION) · ACTIVE');
    expect(cikti).toContain('kalkan: ENGELLİ (YANLIŞ_SATIŞ)');
    expect(await prisma.caravanItem.count()).toBe(once);
  });

  it('🔴 --yaz tam 1 satır yazar; ikinci koşu aynı sayı, aynı id', async () => {
    const r1 = await kosum(['--yaz', '--asc-liste', ascDosya, '--simdi', SIMDI.toISOString()]);
    expect(r1.kod).toBe(CIKIS.TAMAM);
    expect(await prisma.caravanItem.count()).toBe(taban + 1);
    const satir = await prisma.caravanItem.findFirstOrThrow({
      where: { storeProduct: { appleProductId: 'com.cryptohighway.item.kervan_test_a' } },
      include: { item: true, storeProduct: true },
    });
    yazilanId = satir.id;
    expect(satir.item.itemCode).toBe('KERVAN_TEST_A');
    expect(satir.storeProduct.appleProductId).toBe('com.cryptohighway.item.kervan_test_a');
    expect(satir.status).toBe('ACTIVE');
    expect(satir.startsAt.toISOString()).toBe('2026-09-10T00:00:00.000Z');
    expect(satir.endsAt.toISOString()).toBe('2027-09-10T00:00:00.000Z');

    const r2 = await kosum(['--yaz', '--asc-liste', ascDosya, '--simdi', SIMDI.toISOString()]);
    expect(r2.kod).toBe(CIKIS.TAMAM);
    expect(await prisma.caravanItem.count()).toBe(taban + 1);
    const yine = await prisma.caravanItem.findFirstOrThrow({
      where: { storeProduct: { appleProductId: 'com.cryptohighway.item.kervan_test_a' } },
    });
    expect(yine.id).toBe(yazilanId);
  });

  it('🔴 başka gün üçüncü koşu yeni satır üretmez (K9 MEVCUT)', async () => {
    const sonra = new Date('2026-09-12T09:00:00.000Z');
    const plan = await planla({ simdi: sonra, ascListesi: ASC_LISTESI, ascKaynak: 'test' });
    expect(plan.kabul).toEqual([]);
    expect(plan.mevcut.map(m => m.mevcutId)).toEqual([yazilanId]);
    const { kod } = await kosum(['--yaz', '--asc-liste', ascDosya, '--simdi', sonra.toISOString()]);
    expect(kod).toBe(CIKIS.TAMAM); // MEVCUT vakum değildir
    expect(await prisma.caravanItem.count()).toBe(taban + 1);
  });

  it('🔴 yazılan satır storefront-guard süzgecinden GEÇER ve listede GÖRÜNÜR', async () => {
    const denetim = await runStorefrontAudit(SIMDI);
    expect(denetim.blockedCaravanItemIds.has(yazilanId)).toBe(false);
    expect(denetim.violations.filter(v => v.surface === 'caravanItem' && v.id === yazilanId)).toEqual([]);
    // Ölü satır ise kalkanda ENGELLİ — ve plan bunu kalkanın KENDİ hükmüyle taşır.
    expect(denetim.blockedCaravanItemIds.has(oluId)).toBe(true);
    const plan = await planla({ simdi: SIMDI, ascListesi: ASC_LISTESI, ascKaynak: 'test' });
    expect(plan.raf.map(r => [r.id, r.kalkan])).toEqual([
      [oluId, 'ENGELLİ (YANLIŞ_SATIŞ)'],
      [yazilanId, 'GEÇER'],
    ]);
    // caravan.item.service `buildVisibleWhere` ile aynı üç koşul:
    const gorunur = await prisma.caravanItem.findFirst({
      where: {
        id: yazilanId,
        status: 'ACTIVE',
        startsAt: { lte: SIMDI },
        endsAt: { gt: SIMDI },
        storeProduct: { is: TESLIM_EDILEBILIR_URUN },
        item: { is: { status: 'ACTIVE' } },
      },
    });
    expect(gorunur).not.toBeNull();
  });
});

describe('Y6 · DİL — betik çıktısı ve yazılan metin aciliyet taşımaz', () => {
  it('🔴 kuru koşu çıktısındaki KABUL satırlarında ve yazılan item metninde 0 kalıp', async () => {
    const plan = await planla({ simdi: SIMDI, ascListesi: ASC_LISTESI, ascKaynak: 'test' });
    for (const k of plan.kabul) {
      for (const m of [k.adEN, k.aciklamaEN, k.aciklamaTR]) expect(aciliyetVarMi(m)).toBeNull();
    }
    const satir = await prisma.caravanItem.findFirstOrThrow({ where: { id: yazilanId }, include: { item: true } });
    expect(aciliyetVarMi(satir.item.name)).toBeNull();
    expect(aciliyetVarMi(satir.item.description)).toBeNull();
    // Betiğin kendi kaynak metni (yorumsuz) de kalıp taşımaz — sözlük hariç.
    const kaynak = fs
      .readFileSync(path.resolve(__dirname, '../../scripts/seed-caravan-rafi.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .filter(l => !l.trim().startsWith('//') && !l.trim().startsWith('*'))
      .filter(l => !/^\s*\/.*\/i,\s*$/.test(l)) // ACILIYET_KALIPLARI satırları
      .join('\n');
    expect(aciliyetVarMi(kaynak)).toBeNull();
  });
});

describe('Y7 · BUGÜN 0 — gerçek ASC kataloğu ölçülür', () => {
  it('🔴 storekit dosyasında `com.cryptohighway.item.` kimliği YOK; her kimlik gold/pack/sub sınıfında', () => {
    const yol = storekitYolu();
    // Skip DEĞİL, düşüş: dosya yoksa "bugün 0" iddiası ÖLÇÜLEMEZ ve yeşil yalan olur.
    expect(yol).not.toBeNull();
    const kimlikler = storekitKimlikleri(yol as string);
    expect(kimlikler.length).toBeGreaterThanOrEqual(9);
    expect(kimlikler.filter(k => k.startsWith(ITEM_URUN_ONEKI))).toEqual([]);
    // h2o (2026-09-29): M2 S2-e H2O TOPUP, `DERSLER.md` KARAR 20 — para birimi kademesi,
    // eşya değil (sunucu fiyatı `catalog-prices.config.ts`). Desen DAR: yalnız üç kademe;
    // `item.` yasağı yukarıda aynen durur.
    const sinif = (k: string) =>
      k.startsWith('com.cryptohighway.gold_tier') ? 'gold' :
      k.startsWith('com.cryptohighway.pack.') ? 'pack' :
      k.startsWith('com.cryptohighway.sub.') ? 'sub' :
      /^com\.cryptohighway\.h2o_tier_[1-3]$/.test(k) ? 'h2o' : 'BILINMEYEN';
    const bilinmeyen = kimlikler.filter(k => sinif(k) === 'BILINMEYEN');
    expect(bilinmeyen).toEqual([]);
  });
});
