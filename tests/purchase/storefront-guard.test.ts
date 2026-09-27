import { readFileSync } from 'fs';
import { resolve } from 'path';
import prisma from '../../src/core/config/db';
import { SEZON_PREMIUM_PACK_SONEKI } from '../../src/features/season/season.service';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { seedGames, seedCategories, seedItems, seedMasterItems } from '../../src/seed/start';
import {
  runStorefrontAudit,
  __setStorefrontAuditForTest,
  isProductBlocked,
  isPackBlocked,
  KERVAN_RAFI_URUN_ONEKI,
} from '../../src/features/purchase/storefront-guard';
// C1.1e — önek paritesi: asıl sabit seed betiğinde, kalkandaki ikizi onunla
// karşılaştırılır (kalkandaki nota bakınız: taşımak var olan bir mutasyon
// kanıtını bozardı).
import { ITEM_URUN_ONEKI } from '../../scripts/seed-caravan-rafi';

/**
 * PARA YOLU KALKANI (T0-4) — C1/C2 denetimi + D1 kümeleri.
 *
 * Kilitlenen invariantlar:
 *  1. YANLIŞ SATIŞ: abonelik ürününe bağlı görünür caravanItem yakalanır.
 *  2. TESLİM EDİLEMEZ: aktif paketin içinde üretimde olmayan itemCode →
 *     paket + ürünü D1 kümesine girer ("tam ödeme, sıfır teslimat" sınıfı).
 *  3. RET DÜZELTMESİ: SKU'suz offer şablonu NAVİGASYON karosudur — asla
 *     ihlal sayılmaz (kalkanın yanlış alarmı, kalkanı öldürür).
 *  4. SKU'lu ölü şablon yakalanır (satılamayan ürüne işaret eden kart).
 *  5. LIFETIME plan (verilen, satılmayan) denetim DIŞI — kasıtlı tasarım.
 *  6. Temiz vitrinde ihlal sıfır (mevcut kanonik seed'e karşı).
 */

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();
}, 120000);

afterEach(() => {
  __setStorefrontAuditForTest(null);
});

describe('runStorefrontAudit — C1/C2', () => {
  it('temiz vitrin: kanonik seed ihlalsiz', async () => {
    const res = await runStorefrontAudit();
    expect(res.violations.map(v => `${v.surface}/${v.id}: ${v.detail}`)).toEqual([]);
  }, 30000);

  it('RET DÜZELTMESİ: SKU\'suz şablon = navigasyon karosu, İHLAL DEĞİL', async () => {
    await prisma.offerTemplate.create({
      data: {
        code: 'nav_tile_test',
        kind: 'GOLD',
        title: 'Best Gold Rates',
        active: true,
        // payloadJson'da SKU YOK — yalnız sekme yönlendirmesi.
        payloadJson: { purchaseTab: 'gold' },
      },
    });
    const res = await runStorefrontAudit();
    expect(res.violations.filter(v => v.surface === 'offerTemplate')).toEqual([]);
  }, 30000);

  it('SKU\'lu ÖLÜ şablon yakalanır: satılamayan ürüne işaret eden kart', async () => {
    await prisma.offerTemplate.create({
      data: {
        code: 'dead_sku_test',
        kind: 'PACK',
        title: 'Ghost Pack',
        active: true,
        payloadJson: { appleProductId: 'com.cryptohighway.pack.ghost_test' },
      },
    });
    const res = await runStorefrontAudit();
    const hit = res.violations.find(v => v.surface === 'offerTemplate' && v.id === 'dead_sku_test');
    expect(hit).toBeTruthy();
    expect(res.blockedProductIds.has('com.cryptohighway.pack.ghost_test')).toBe(true);
    await prisma.offerTemplate.delete({ where: { code: 'dead_sku_test' } });
  }, 30000);

  it('TESLİM EDİLEMEZ paket: yok-item içeren aktif paket D1 kümesine girer', async () => {
    // Paketin ürünü GERÇEK (test yaratır — kanonik seed StoreProduct
    // içermiyor) ama içeriğinde üretimde olmayan itemCode var → ödeme
    // sonrası grant tx patlardı.
    const APPLE_ID = 'com.cryptohighway.pack.ghost_content_test';
    await prisma.storeProduct.create({
      data: {
        appleProductId: APPLE_ID,
        googleProductId: 'ghost.content.google.test',
        priceTier: 'tier1',
        // Paket ürünü NON_CONSUMABLE'dır (tip kapısı ayrı testte sınanır);
        // burada sınanan şey İÇERİK, tip değil.
        productType: 'NON_CONSUMABLE',
        status: 'ACTIVE',
      },
    });
    await prisma.packDefinition.create({
      data: {
        key: 'ghost_content_pack_test',
        appleProductId: APPLE_ID,
        googleProductId: 'ghost.google.test',
        name: 'Ghost Content Pack',
        gold: 0,
        active: true,
        itemsJson: [{ itemCode: 'NO_SUCH_ITEM_CODE_TEST', quantity: 1 }],
      },
    });
    const res = await runStorefrontAudit();
    const hit = res.violations.find(
      v => v.kind === 'TESLİM_EDİLEMEZ' && v.id === 'ghost_content_pack_test',
    );
    expect(hit).toBeTruthy();
    expect(res.blockedPackKeys.has('ghost_content_pack_test')).toBe(true);
    expect(res.blockedProductIds.has(APPLE_ID)).toBe(true);
    await prisma.packDefinition.delete({ where: { key: 'ghost_content_pack_test' } });
    await prisma.storeProduct.delete({ where: { appleProductId: APPLE_ID } });
  }, 30000);

  /**
   * ASC'de bu hata bir kez FİİLEN yapıldı: sezon premium pass'i Consumable
   * yaratıldı. Paket grant'ı idempotent olduğu için tek-seferliği yalnız
   * App Store'un Non-Consumable kilidi taşıyor — tip yanlışsa mağaza aynı
   * paketi ikinci kez satar, oyuncu öder, hiçbir şey almaz.
   */
  it('YANLIŞ SATIŞ: paket ürünü NON_CONSUMABLE değilse satış susturulur', async () => {
    const APPLE_ID = 'com.cryptohighway.pack.wrongtype_test';
    await prisma.storeProduct.create({
      data: {
        appleProductId: APPLE_ID,
        googleProductId: 'wrongtype.google.test',
        priceTier: 'tier1',
        productType: 'CONSUMABLE', // ← hata bu
        status: 'ACTIVE',
      },
    });
    await prisma.packDefinition.create({
      data: {
        key: 'wrongtype_pack_test',
        appleProductId: APPLE_ID,
        googleProductId: 'wrongtype.google.test',
        name: 'Wrong Type Pack',
        gold: 100,
        active: true,
        itemsJson: [],
      },
    });

    const res = await runStorefrontAudit();
    const hit = res.violations.find(
      v => v.kind === 'YANLIŞ_SATIŞ' && v.id === 'wrongtype_pack_test',
    );
    expect(hit).toBeTruthy();
    expect(hit!.detail).toContain('NON_CONSUMABLE');
    expect(res.blockedPackKeys.has('wrongtype_pack_test')).toBe(true);
    expect(res.blockedProductIds.has(APPLE_ID)).toBe(true);

    await prisma.packDefinition.delete({ where: { key: 'wrongtype_pack_test' } });
    await prisma.storeProduct.delete({ where: { appleProductId: APPLE_ID } });
  }, 30000);

  it('DOĞRU TİP: NON_CONSUMABLE paket susturulmaz (yanlış alarm yok)', async () => {
    const APPLE_ID = 'com.cryptohighway.pack.righttype_test';
    await prisma.storeProduct.create({
      data: {
        appleProductId: APPLE_ID,
        googleProductId: 'righttype.google.test',
        priceTier: 'tier1',
        productType: 'NON_CONSUMABLE',
        status: 'ACTIVE',
        // ⚠ FİYAT BİLEREK VERİLİYOR (2026-08-28). Alan boş bırakılınca
        // `defaultPrice` 0 doğuyor ve kalkanın BAŞKA bir kuralı ("AKTİF ürün
        // fiyatı 0") ateşliyordu: ürün gerçekten engelli hâle geliyordu.
        // Yani fixture, başlığının ölçtüğünü söylediği şeyi (ÜRÜN TİPİ)
        // değil, kazara fiyat ihlalini modelliyordu — ve bu, iki kümenin
        // uzlaştırılmasıyla birlikte görünür oldu.
        //
        // 🔴 KALKAN GEVŞETİLMEDİ: ürün hâlâ engelleniyor, paket de. Düzelen
        // şey testin ZEMİNİ — "yanlış alarm yok" iddiası ancak GERÇEKTEN
        // temiz bir üründe anlam taşır.
        defaultPrice: 4.99,
        defaultPriceCurrency: 'USD',
      },
    });
    await prisma.packDefinition.create({
      data: {
        key: 'righttype_pack_test',
        appleProductId: APPLE_ID,
        googleProductId: 'righttype.google.test',
        name: 'Right Type Pack',
        gold: 100,
        active: true,
        itemsJson: [],
      },
    });

    const res = await runStorefrontAudit();
    expect(res.violations.find(v => v.id === 'righttype_pack_test')).toBeUndefined();
    expect(res.blockedPackKeys.has('righttype_pack_test')).toBe(false);

    await prisma.packDefinition.delete({ where: { key: 'righttype_pack_test' } });
    await prisma.storeProduct.delete({ where: { appleProductId: APPLE_ID } });
  }, 30000);

  it('YANLIŞ SATIŞ: abonelik ürününe bağlı görünür caravanItem yakalanır', async () => {
    const subProduct = await prisma.storeProduct.create({
      data: {
        appleProductId: 'com.cryptohighway.sub.ghost_test',
        googleProductId: 'ghost.sub.google.test',
        priceTier: 'tier1',
        productType: 'SUBSCRIPTION',
        status: 'ACTIVE',
      },
      select: { id: true, appleProductId: true },
    });
    const anyItem = await prisma.item.findFirst({
      where: { status: 'ACTIVE' },
      select: { id: true },
    });
    const ci = await prisma.caravanItem.create({
      data: {
        itemId: anyItem!.id,
        storeProductId: subProduct.id,
        status: 'ACTIVE',
        startsAt: new Date(Date.now() - 1000),
        endsAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    const res = await runStorefrontAudit();
    const hit = res.violations.find(v => v.kind === 'YANLIŞ_SATIŞ' && v.id === ci.id);
    expect(hit).toBeTruthy();
    expect(res.blockedCaravanItemIds.has(ci.id)).toBe(true);
    await prisma.caravanItem.delete({ where: { id: ci.id } });
    await prisma.storeProduct.delete({ where: { id: subProduct.id } });
  }, 30000);

  /**
   * C1.1b KÖR NOKTASI (2026-09-11, kervan rafı seed ölçümünde bulundu):
   * raf yalnız ENGELLİ satırlardan oluşuyorsa oyuncu HİÇBİR ŞEY görmez
   * (`caravan.item.service` süzgeci onları göstermez) ama eski yasa takvime
   * bakıp "canlı 2" sayıyor, BOŞ_VİTRİN susuyordu. Canlıdaki hâl tam buydu:
   * iki satır, ikisi abonelik ürününe bağlı, raf fiilen boş, kalkan sessiz.
   */
  it('C1.1b: yalnız ENGELLİ satırlardan oluşan raf BOŞ_VİTRİN sayılır (engelli = canlı DEĞİL)', async () => {
    // Kanonik seed'in kendi caravan satırları varsa test boyunca iptal edilir,
    // sonunda birebir geri konur — yasa "raf vardı ve boşaldı" hâlini sınar.
    const digerleri = await prisma.caravanItem.findMany({
      where: { status: { not: 'CANCELED' } },
      select: { id: true, status: true },
    });
    const subProduct = await prisma.storeProduct.create({
      data: {
        appleProductId: 'com.cryptohighway.sub.ghost_bos_vitrin',
        googleProductId: 'ghost.sub.google.bos_vitrin',
        priceTier: 'tier1',
        productType: 'SUBSCRIPTION',
        status: 'ACTIVE',
      },
      select: { id: true },
    });
    const anyItem = await prisma.item.findFirst({ where: { status: 'ACTIVE' }, select: { id: true } });
    // 🔴 2026-09-17 (21.283): yasa artık ULAŞILABİLİRLİĞE bakıyor — raf ancak
    // DOLDURULABİLİRKEN boş kalırsa ihlaldir. Bu testin dersi (engelli satır
    // canlı değildir) değişmedi; fikstür rafı doldurulabilir kılmak için önekli
    // bir ürün kurar, yoksa yasa haklı olarak susardı.
    const rafUrunu = await prisma.storeProduct.create({
      data: {
        appleProductId: `${KERVAN_RAFI_URUN_ONEKI}ghost_dolabilir`,
        googleProductId: 'ghost.item.google.dolabilir',
        priceTier: 'tier1',
        productType: 'NON_CONSUMABLE',
        status: 'ACTIVE',
      },
      select: { id: true },
    });
    const yeni: string[] = [];
    try {
      for (const d of digerleri) {
        await prisma.caravanItem.update({ where: { id: d.id }, data: { status: 'CANCELED' } });
      }
      for (let i = 0; i < 2; i++) {
        // (itemId, startsAt, endsAt) benzersizdir — iki satır pencereyi 1 sn kaydırır.
        const ci = await prisma.caravanItem.create({
          data: {
            itemId: anyItem!.id,
            storeProductId: subProduct.id,
            status: 'ACTIVE',
            startsAt: new Date(Date.now() - 1000 * (i + 1)),
            endsAt: new Date(Date.now() + 60 * 60 * 1000 + 1000 * i),
          },
          select: { id: true },
        });
        yeni.push(ci.id);
      }
      const res = await runStorefrontAudit();
      // İki satır da YANLIŞ_SATIŞ ile engelli…
      expect(yeni.every(id => res.blockedCaravanItemIds.has(id))).toBe(true);
      // …ve raf bu yüzden BOŞTUR — kalkan bunu SÖYLEMELİ.
      const bos = res.violations.find(v => v.kind === 'BOŞ_VİTRİN' && v.surface === 'caravanItem');
      expect(bos).toBeTruthy();
    } finally {
      for (const id of yeni) await prisma.caravanItem.delete({ where: { id } });
      for (const d of digerleri) {
        await prisma.caravanItem.update({ where: { id: d.id }, data: { status: d.status } });
      }
      await prisma.storeProduct.delete({ where: { id: subProduct.id } });
      await prisma.storeProduct.delete({ where: { id: rafUrunu.id } });
    }
  }, 30000);

  /**
   * C1.1c/d — ULAŞILABİLİRLİK AYRIMI (2026-09-17, hüküm 21.283).
   *
   * Kalkanın KENDİ doktrini (aynı dosya, `AYRICALIK_YÜKSELTME`): ulaşılamayan
   * bir yapılandırmayı ihlal kovasına koymak `/health`i süresiz kırmızıda
   * tutar ve *bir sonraki GERÇEK ihlal onun içinde kaybolur.* BOŞ_VİTRİN tam o
   * sınıfa düşmüştü ve kimse fark etmemişti: rafa yalnız
   * `com.cryptohighway.item.*` önekli bir ürün girebilir, canlı katalogda o
   * önekten HİÇ yok — yani raf hiçbir veri yazımıyla dolmuyordu.
   *
   * İki yasa, tek fark: rafa girebilecek ürün var mı.
   */
  const bosRafKur = async (rafUrunuDurumu: 'ACTIVE' | 'INACTIVE' | null) => {
    const digerleri = await prisma.caravanItem.findMany({
      where: { status: { not: 'CANCELED' } },
      select: { id: true, status: true },
    });
    for (const d of digerleri) {
      await prisma.caravanItem.update({ where: { id: d.id }, data: { status: 'CANCELED' } });
    }
    const anyItem = await prisma.item.findFirst({ where: { status: 'ACTIVE' }, select: { id: true } });
    const gecmisUrun = await prisma.storeProduct.create({
      data: {
        appleProductId: 'com.cryptohighway.ghost_gecmis_raf',
        googleProductId: 'ghost.gecmis.raf.google',
        priceTier: 'tier1',
        productType: 'NON_CONSUMABLE',
        status: 'ACTIVE',
      },
      select: { id: true },
    });
    // RAF VARDI VE BOŞALDI: penceresi geçmiş tek satır. (Hiç kayıt olmaması
    // başka bir hâldir — "bu yüzey hiç kurulmadı" — ve yasa onu sınamaz.)
    const bitmis = await prisma.caravanItem.create({
      data: {
        itemId: anyItem!.id,
        storeProductId: gecmisUrun.id,
        status: 'ENDED',
        startsAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
        endsAt: new Date(Date.now() - 60 * 60 * 1000),
      },
      select: { id: true },
    });
    const rafUrunu = rafUrunuDurumu
      ? await prisma.storeProduct.create({
          data: {
            appleProductId: `${KERVAN_RAFI_URUN_ONEKI}ghost_ulasilabilir`,
            googleProductId: 'ghost.item.google.ulasilabilir',
            priceTier: 'tier1',
            productType: 'NON_CONSUMABLE',
            status: rafUrunuDurumu,
          },
          select: { id: true },
        })
      : null;
    return { digerleri, gecmisUrun, bitmis, rafUrunu };
  };

  const bosRafSok = async (k: Awaited<ReturnType<typeof bosRafKur>>) => {
    await prisma.caravanItem.delete({ where: { id: k.bitmis.id } });
    if (k.rafUrunu) await prisma.storeProduct.delete({ where: { id: k.rafUrunu.id } });
    await prisma.storeProduct.delete({ where: { id: k.gecmisUrun.id } });
    for (const d of k.digerleri) {
      await prisma.caravanItem.update({ where: { id: d.id }, data: { status: d.status } });
    }
  };

  it('C1.1c: raf DOLDURULABİLİRKEN boşsa BOŞ_VİTRİN doğar (bir veri yazımı kapatır)', async () => {
    const k = await bosRafKur('ACTIVE');
    try {
      const res = await runStorefrontAudit();
      const bos = res.violations.find(v => v.kind === 'BOŞ_VİTRİN' && v.surface === 'caravanItem');
      expect(bos).toBeTruthy();
      // İhlal NE YAPILACAĞINI söylemeli; sayı iddia değil ölçümdür.
      expect(bos!.detail).toContain('Rafa girebilecek 1 ürün VAR');
    } finally {
      await bosRafSok(k);
    }
  }, 30000);

  it('C1.1d: raf DOLDURULAMAZKEN boşsa BOŞ_VİTRİN SUSAR (ulaşılamaz ≠ ihlal)', async () => {
    const k = await bosRafKur(null);
    try {
      const res = await runStorefrontAudit();
      const bos = res.violations.find(v => v.kind === 'BOŞ_VİTRİN' && v.surface === 'caravanItem');
      // Gizlenmiyor — KIRMIZIYA SAYILMIYOR. Görünürlüğü WARN logu ve raf tablosu taşır.
      expect(bos).toBeUndefined();
    } finally {
      await bosRafSok(k);
    }
  }, 30000);

  /**
   * C1.1f — M4 MUTASYONU YEŞİL KALDI (2026-09-17, hüküm 21.283).
   *
   * Yasa "rafı yalnız SATILABİLİR (ACTIVE) bir ürün doldurabilir" diyordu ama
   * hiçbir fikstürde emekliye ayrılmış önekli ürün yoktu: `p.status === 'ACTIVE'`
   * koşulunu sökmek TEK BİR testi bile kırmıyordu. Yazılı ama SINANMAYAN yasa
   * süstür ([[feedback_mutasyon_yesil_kalirsa]] — üçüncü sebep). C0'ın dersi
   * burada da geçerli: *"satır var" ≠ "satılabilir".*
   */
  it('C1.1f: PASİF önekli ürün rafı DOLDURMAZ — BOŞ_VİTRİN yine susar', async () => {
    const k = await bosRafKur('INACTIVE');
    try {
      const res = await runStorefrontAudit();
      const bos = res.violations.find(v => v.kind === 'BOŞ_VİTRİN' && v.surface === 'caravanItem');
      expect(bos).toBeUndefined();
    } finally {
      await bosRafSok(k);
    }
  }, 30000);

  it('C1.1e: önek PARİTESİ — kalkanın sabiti ile seed betiğininki ayrışamaz', () => {
    expect(KERVAN_RAFI_URUN_ONEKI).toBe(ITEM_URUN_ONEKI);
  });
});

describe('D1 bellek kümeleri', () => {
  it('küme yokken kapılar AÇIK (kalkan arızası satışı durduramaz)', () => {
    __setStorefrontAuditForTest(null);
    expect(isProductBlocked('com.cryptohighway.anything')).toBe(false);
    expect(isPackBlocked('any_pack')).toBe(false);
  });

  it('kümedeki ürün/paket kapıda bloklu görünür', () => {
    __setStorefrontAuditForTest({
      violations: [
        { kind: 'ÖLÜ_BUTON', surface: 'packDefinition', id: 'p1', detail: 'test' },
      ],
      ranAt: new Date(),
      blockedPackKeys: new Set(['p1']),
      blockedProductIds: new Set(['com.cryptohighway.pack.p1']),
      blockedCaravanItemIds: new Set(),
      blockedTopupIds: new Set(),
    });
    expect(isPackBlocked('p1')).toBe(true);
    expect(isProductBlocked('com.cryptohighway.pack.p1')).toBe(true);
    expect(isProductBlocked('com.cryptohighway.other')).toBe(false);
  });

  /**
   * N-27 (2026-08-11) — SKU HİJYENİ: kalkanın kör noktası.
   *
   * F0-B prod sorgusu iki ayrı `StoreProduct` gösterdi: ikisi de ACTIVE,
   * ikisi de NON_CONSUMABLE, ikisinin adı da "Starter Pack" — ama birinin
   * `defaultPrice` 0. Kalkan bunu YAKALAMIYORDU çünkü tüm mevcut kurallar
   * bir YÜZEYDEN ürüne bakıyor ("bu karo satılabilir bir ürüne mi bağlı?");
   * ürün kataloğunun KENDİ tutarlılığına bakan kural yoktu.
   */
  it('N-27: AYNI AD taşıyan iki AKTİF SKU yakalanır', async () => {
    for (const [i, price] of [4.99, 0.99].entries()) {
      await prisma.storeProduct.create({
        data: {
          appleProductId: `com.test.dupe.name.${i}`,
          googleProductId: `com.test.dupe.name.g${i}`,
          productType: 'NON_CONSUMABLE',
          status: 'ACTIVE',
          priceTier: 'T1',
          defaultPrice: price,
          managementName: 'Duplicate Pack',
        },
      });
    }
    const res = await runStorefrontAudit();
    const v = res.violations.find(
      x => x.surface === 'storeProduct' && x.id === 'duplicate pack',
    );
    expect(v).toBeDefined();
    expect(v?.kind).toBe('YANLIŞ_SATIŞ');
    expect(v?.detail).toMatch(/2 AKTİF SKU/);

    await prisma.storeProduct.deleteMany({
      where: { appleProductId: { startsWith: 'com.test.dupe.name.' } },
    });
  });

  it('N-27: AKTİF ürünün fiyatı 0 ise ihlal + ürün D1 kümesine girer', async () => {
    await prisma.storeProduct.create({
      data: {
        appleProductId: 'com.test.zeroprice',
        googleProductId: 'com.test.zeroprice.g',
        productType: 'NON_CONSUMABLE',
        status: 'ACTIVE',
        priceTier: 'T0',
        defaultPrice: 0,
        managementName: 'Zero Price Pack',
      },
    });
    const res = await runStorefrontAudit();
    const v = res.violations.find(
      x => x.surface === 'storeProduct' && x.id === 'com.test.zeroprice',
    );
    expect(v).toBeDefined();
    // Ödeme kapısı da kapanır: parası belirsiz bir ürün satılamaz.
    expect(res.blockedProductIds.has('com.test.zeroprice')).toBe(true);

    await prisma.storeProduct.deleteMany({ where: { appleProductId: 'com.test.zeroprice' } });
  });

  it('N-27: PASİF ürünler hijyen kuralına girmez (kasıtlı arşiv)', async () => {
    await prisma.storeProduct.create({
      data: {
        appleProductId: 'com.test.retired',
        googleProductId: 'com.test.retired.g',
        productType: 'NON_CONSUMABLE',
        status: 'INACTIVE',
        priceTier: 'T0',
        defaultPrice: 0,
        managementName: 'Retired Pack',
      },
    });
    const res = await runStorefrontAudit();
    expect(
      res.violations.find(x => x.surface === 'storeProduct' && x.id === 'com.test.retired'),
    ).toBeUndefined();

    await prisma.storeProduct.deleteMany({ where: { appleProductId: 'com.test.retired' } });
  });
  // ── C1.7 seasonWindow — SEZON DEVRİ (2026-08-16) ──────────────────────────
  //
  // Sezon 1 gerçeği: 61 ilerleme, 0 premium satış. Sebebi kod değildi —
  // sezon kapandı, yerine görünür bir sezon GELMEDİ ve kimse fark etmedi.
  // Bu blok o sessizliği kilitler: kalkan devirden GÜNLER ÖNCE bağırmalı.
  const GUN = 24 * 60 * 60 * 1000;
  const sezonSil = () =>
    prisma.seasonDefinition.deleteMany({ where: { code: { startsWith: 'gtest_' } } });

  async function sezonYarat(o: {
    code: string; status: string; active: boolean; basMs: number; bitMs: number;
  }) {
    const simdi = Date.now();
    return prisma.seasonDefinition.create({
      data: {
        code: o.code,
        title: o.code,
        status: o.status,
        active: o.active,
        startsAt: new Date(simdi + o.basMs),
        endsAt: new Date(simdi + o.bitMs),
      },
    });
  }

  // Hem ÖNCE hem SONRA: kalıntı bir sezon 'görünür sezon' seçimini kaydırıp
  // testi kararsız yapıyordu (aynı koşuda farklı test düşüyordu).
  beforeEach(async () => {
    await sezonSil();
  });
  afterEach(async () => {
    await sezonSil();
  });

  it('C1.7-A: ardıl sezon active=false iken devir YAKLAŞIRKEN ihlal yanar', async () => {
    // Prod'un 2026-08-16 tablosu: görünür sezon 3,8 gün sonra bitiyor,
    // ardılı seed'li ve zincirli ama KARANLIK.
    await sezonYarat({ code: 'gtest_s1', status: 'ACTIVE', active: true, basMs: -20 * GUN, bitMs: 3 * GUN });
    await sezonYarat({ code: 'gtest_s2', status: 'SCHEDULED', active: false, basMs: 3 * GUN, bitMs: 33 * GUN });

    const res = await runStorefrontAudit();
    const v = res.violations.find(x => x.surface === 'seasonWindow' && x.id === 'gtest_s2');
    expect(v).toBeDefined();
    // Kural düzeltmeyi de SÖYLER — "bir şey bozuk" yetmez.
    expect(v!.detail).toContain('active=true');
  }, 30000);

  it('C1.7-A: ardıl active=true ise ihlal YOK (tek boolean ihlali söndürür)', async () => {
    await sezonYarat({ code: 'gtest_s1', status: 'ACTIVE', active: true, basMs: -20 * GUN, bitMs: 3 * GUN });
    await sezonYarat({ code: 'gtest_s2', status: 'SCHEDULED', active: true, basMs: 3 * GUN, bitMs: 33 * GUN });

    const res = await runStorefrontAudit();
    expect(res.violations.filter(x => x.surface === 'seasonWindow')).toEqual([]);
  }, 30000);

  it('C1.7-A: ardıl HİÇ YOKSA da ihlal yanar (seed eksikliği sınıfı)', async () => {
    await sezonYarat({ code: 'gtest_s1', status: 'ACTIVE', active: true, basMs: -20 * GUN, bitMs: 3 * GUN });

    const res = await runStorefrontAudit();
    const v = res.violations.find(x => x.surface === 'seasonWindow' && x.id === 'gtest_s1');
    expect(v).toBeDefined();
    expect(v!.detail).toContain('ARDIL SEZON YOK');
  }, 30000);

  it('C1.7-A: devir UZAKSA (7 günden fazla) kural SUSAR — yanlış alarm yok', async () => {
    await sezonYarat({ code: 'gtest_s1', status: 'ACTIVE', active: true, basMs: -2 * GUN, bitMs: 28 * GUN });

    const res = await runStorefrontAudit();
    expect(res.violations.filter(x => x.surface === 'seasonWindow')).toEqual([]);
  }, 30000);

  it('C1.7-B: karanlık BAŞLAMIŞSA yakalanır (ACTIVE + pencere açık + active=false)', async () => {
    // Devir gecesi rollover status'ü çevirdi, `active` çevrilmedi.
    await sezonYarat({ code: 'gtest_s2', status: 'ACTIVE', active: false, basMs: -1 * GUN, bitMs: 29 * GUN });

    const res = await runStorefrontAudit();
    const v = res.violations.find(x => x.surface === 'seasonWindow' && x.id === 'gtest_s2');
    expect(v).toBeDefined();
    expect(v!.detail).toContain('GÖRÜNMÜYOR');
  }, 30000);

  it('C1.7: HİÇ sezon yoksa kural susar (sistem kullanımda değil)', async () => {
    await sezonSil();
    const res = await runStorefrontAudit();
    expect(res.violations.filter(x => x.surface === 'seasonWindow')).toEqual([]);
  }, 30000);
  it('C1.7-A: ardıl zincirli ama BOŞLUK varsa boşluk yakalanır', async () => {
    await sezonYarat({ code: 'gtest_s1', status: 'ACTIVE', active: true, basMs: -20 * GUN, bitMs: 3 * GUN });
    // 6 saatlik boşluk: ardıl var, aktif, ama devirde kimse görünmüyor.
    await sezonYarat({ code: 'gtest_s2', status: 'SCHEDULED', active: true, basMs: 3 * GUN + 6 * 60 * 60 * 1000, bitMs: 33 * GUN });

    const res = await runStorefrontAudit();
    const v = res.violations.find(x => x.surface === 'seasonWindow' && x.id === 'gtest_s2');
    expect(v).toBeDefined();
    expect(v!.detail).toContain('BOŞLUK');
  }, 30000);

  it('C1.7-A: milisaniyelik zamanlama gürültüsü BOŞLUK sayılmaz (yanlış alarm yok)', async () => {
    // Seed iki sezonu ayrı Date.now() ile yazarsa ardıl birkaç ms geç başlar.
    // Kalkanın ilk yazımı tam burada yanlış alarm veriyordu.
    await sezonYarat({ code: 'gtest_s1', status: 'ACTIVE', active: true, basMs: -20 * GUN, bitMs: 3 * GUN });
    await sezonYarat({ code: 'gtest_s2', status: 'SCHEDULED', active: true, basMs: 3 * GUN + 5, bitMs: 33 * GUN });

    const res = await runStorefrontAudit();
    expect(res.violations.filter(x => x.surface === 'seasonWindow')).toEqual([]);
  }, 30000);

  // ── C1.8 ARDILIN PREMIUM ZİNCİRİ (2026-08-17) ──────────────────────────────
  //
  // C1.7 ardılın GÖRÜNÜRLÜĞÜNÜ kilitledi. Ama premium ŞERİDİ ayrı bir zincir:
  // premiumPackKey → PackDefinition(active) → StoreProduct(ACTIVE). C1.5 o
  // zinciri denetliyor ama YALNIZ status:'ACTIVE' sezon için → ardılın kırık
  // zinciri İKİ KURALIN ARASINDAN geçiyordu ve ancak DEVİR GECESİ görünürdü.
  //
  // Kural REGRESYON-TABANLI: "premium yok" değil "premium KAYBOLUYOR" yakalar.
  // Bu yüzden aşağıdaki her senaryoda görünür sezonun premium'u KURULUDUR;
  // aksi hâlde (yukarıdaki C1.7 testlerinde olduğu gibi) kural susmalıdır.
  const packSil = () =>
    prisma.packDefinition.deleteMany({ where: { key: { startsWith: 'gtest_' } } });
  const urunSil = () =>
    prisma.storeProduct.deleteMany({ where: { appleProductId: { startsWith: 'com.test.gtest' } } });

  async function paketYarat(o: { key: string; apple: string; active: boolean; urunAktif?: boolean }) {
    if (o.urunAktif !== undefined) {
      await prisma.storeProduct.create({
        data: {
          appleProductId: o.apple,
          googleProductId: o.apple + '.g',
          productType: 'NON_CONSUMABLE',
          status: o.urunAktif ? 'ACTIVE' : 'INACTIVE',
          priceTier: 'T2',
          defaultPrice: 4.99,
          managementName: o.key,
        },
      });
    }
    return prisma.packDefinition.create({
      data: {
        key: o.key,
        appleProductId: o.apple,
        googleProductId: o.apple + '.g',
        name: o.key,
        priceUsd: 4.99,
        active: o.active,
      },
    });
  }

  /// Görünür sezon + KURULU premium (regresyon tabanının "önce" hâli).
  async function gorunurPremiumluSezon() {
    await paketYarat({ key: 'gtest_s1__premium_pass', apple: 'com.test.gtest.s1', active: true, urunAktif: true });
    return prisma.seasonDefinition.create({
      data: {
        code: 'gtest_s1', title: 'gtest_s1', status: 'ACTIVE', active: true,
        startsAt: new Date(Date.now() - 20 * GUN),
        endsAt: new Date(Date.now() + 3 * GUN),
        premiumPackKey: 'gtest_s1__premium_pass',
      },
    });
  }

  afterEach(async () => {
    await sezonSil();
    await packSil();
    await urunSil();
  });

  // ⚠ Test adında tek tırnak İÇİNDE kesme işareti dosyayı 0 teste düşürür
  // (arşiv notu, LFA testinde bir kez yaşandı) → "premiumPackKey YOKSA".
  it('C1.8: ardılda premiumPackKey YOKSA gelir hattı KAYBI yanar', async () => {
    await gorunurPremiumluSezon();
    await sezonYarat({ code: 'gtest_s2', status: 'SCHEDULED', active: true, basMs: 3 * GUN, bitMs: 33 * GUN });

    const res = await runStorefrontAudit();
    const v = res.violations.find(x => x.surface === 'seasonWindow' && x.id === 'gtest_s2');
    expect(v).toBeDefined();
    expect(v!.detail).toContain('KAYBOLUR');
    // Kural düzeltmeyi de SÖYLER (bu dosyanın sözleşmesi).
    expect(v!.detail).toContain('premiumPackKey');
  }, 30000);

  it('C1.8: ardılın PAKETİ PASİFSE yanar (ölü buton, devir gecesi)', async () => {
    await gorunurPremiumluSezon();
    await paketYarat({ key: 'gtest_s2__premium_pass', apple: 'com.test.gtest.s2', active: false, urunAktif: true });
    await prisma.seasonDefinition.create({
      data: {
        code: 'gtest_s2', title: 'gtest_s2', status: 'SCHEDULED', active: true,
        startsAt: new Date(Date.now() + 3 * GUN),
        endsAt: new Date(Date.now() + 33 * GUN),
        premiumPackKey: 'gtest_s2__premium_pass',
      },
    });

    const res = await runStorefrontAudit();
    const v = res.violations.find(x => x.surface === 'seasonWindow' && x.id === 'gtest_s2');
    expect(v).toBeDefined();
    expect(v!.detail).toContain('PASİF');
  }, 30000);

  it('C1.8: ardılın paketi aktif ama SATILABİLİR ÜRÜNÜ yoksa yanar', async () => {
    await gorunurPremiumluSezon();
    // Paket aktif; StoreProduct HİÇ yaratılmadı (urunAktif verilmedi).
    await paketYarat({ key: 'gtest_s2__premium_pass', apple: 'com.test.gtest.s2', active: true });
    await prisma.seasonDefinition.create({
      data: {
        code: 'gtest_s2', title: 'gtest_s2', status: 'SCHEDULED', active: true,
        startsAt: new Date(Date.now() + 3 * GUN),
        endsAt: new Date(Date.now() + 33 * GUN),
        premiumPackKey: 'gtest_s2__premium_pass',
      },
    });

    const res = await runStorefrontAudit();
    const v = res.violations.find(x => x.surface === 'seasonWindow' && x.id === 'gtest_s2');
    expect(v).toBeDefined();
    expect(v!.detail).toContain('SATILABİLİR ÜRÜNÜ YOK');

    // 🔴 İŞ BÖLÜMÜ — bu satır ilk yazımda YANLIŞ iddia taşıyordu ve test onu
    // ÇÜRÜTTÜ (beklenen false, gelen true). Gerçek şu: paket GERÇEKTEN
    // bloklanıyor ama C1.8 değil **C1.4** blokluyor — aktif bir PackDefinition
    // satılabilir ürünü yoksa BUGÜN de ölü butondur (paketi gösteren her
    // yüzeyde), sezondan bağımsız. C1.8'in işi başka: devir gecesine dair
    // ÖNGÖRÜLÜ uyarı. İkisi ayrı kural, ayrı yüzey, ayrı gerekçe — ve test
    // bunu çiviliyor ki gelecekte biri "mükerrer" diye birini silmesin.
    const packIhlali = res.violations.find(
      x => x.surface === 'packDefinition' && x.id.includes('gtest_s2'),
    );
    expect(packIhlali).toBeDefined();
    expect(res.blockedPackKeys.has('gtest_s2__premium_pass')).toBe(true);
  }, 30000);

  it('C1.8: ardılın zinciri TAM ise ihlal YOK (prod 2026-08-17 tablosu)', async () => {
    // Bugünkü prod gerçeği: season_2 SCHEDULED + active, paket active,
    // Apple ürünü ACTIVE NON_CONSUMABLE $4.99 → kalkan SUSMALI.
    await gorunurPremiumluSezon();
    await paketYarat({ key: 'gtest_s2__premium_pass', apple: 'com.test.gtest.s2', active: true, urunAktif: true });
    await prisma.seasonDefinition.create({
      data: {
        code: 'gtest_s2', title: 'gtest_s2', status: 'SCHEDULED', active: true,
        startsAt: new Date(Date.now() + 3 * GUN),
        endsAt: new Date(Date.now() + 33 * GUN),
        premiumPackKey: 'gtest_s2__premium_pass',
      },
    });

    const res = await runStorefrontAudit();
    expect(res.violations.filter(x => x.surface === 'seasonWindow')).toEqual([]);
  }, 30000);

  it('C1.8: bugün premium YOKSA ardılda da yoksa kural SUSAR (özellik yokluğu ≠ kayıp)', async () => {
    // Serbest-şeritli sezon meşrudur (season.service.ts:260). İki sezon da
    // premium'suz → REGRESYON yok → yanlış alarm YOK.
    await sezonYarat({ code: 'gtest_s1', status: 'ACTIVE', active: true, basMs: -20 * GUN, bitMs: 3 * GUN });
    await sezonYarat({ code: 'gtest_s2', status: 'SCHEDULED', active: true, basMs: 3 * GUN, bitMs: 33 * GUN });

    const res = await runStorefrontAudit();
    expect(res.violations.filter(x => x.surface === 'seasonWindow')).toEqual([]);
  }, 30000);

  it('C1.8: devir UZAKSA ardıl zinciri kırık olsa bile kural SUSAR', async () => {
    // 28 gün sonra bitiyor: ardılın SKU'su henüz yaratılmamış olabilir ve bu
    // MEŞRUDUR ("her sezon YENİ SKU" ritmi). 7 günden önce bağırmak kalıcı
    // gürültü üretir ve kalkan susturulur.
    await paketYarat({ key: 'gtest_s1__premium_pass', apple: 'com.test.gtest.s1', active: true, urunAktif: true });
    await prisma.seasonDefinition.create({
      data: {
        code: 'gtest_s1', title: 'gtest_s1', status: 'ACTIVE', active: true,
        startsAt: new Date(Date.now() - 2 * GUN),
        endsAt: new Date(Date.now() + 28 * GUN),
        premiumPackKey: 'gtest_s1__premium_pass',
      },
    });
    await sezonYarat({ code: 'gtest_s2', status: 'SCHEDULED', active: true, basMs: 28 * GUN, bitMs: 58 * GUN });

    const res = await runStorefrontAudit();
    expect(res.violations.filter(x => x.surface === 'seasonWindow')).toEqual([]);
  }, 30000);
  // ── C1.5 seasonPremium — ÜRETİCİ tarafı (2026-08-19) ─────────────────────
  //
  // `tests/faz3/season.test.ts` invaryantı yazıyor: *"kalkan bir pack'i
  // ÖLÜ_BUTON işaretlediyse o pack'in satış CTA'sı sunucu tarafından
  // KAPATILIR."* Ama o test kümeyi ELLE enjekte ederek yalnız TÜKETİCİYİ
  // (`season.service`) ölçüyordu. Kümeyi kimin DOLDURDUĞU kapsanmamıştı — ve
  // C1.5'in iki dalından biri sözleşmeyi tutmuyordu:
  //   · `!productByAppleId.has(...)` dalı  → blockedPackKeys.add VAR
  //   · `!pack || !pack.active` dalı       → blockedPackKeys.add YOKTU
  // Sonuç: kalkan "ÖLÜ BUTON" der, `premiumPurchasable` yine de **true**
  // döner. Tam da Sezon 1'i sessizce sıfırlayan sınıf.
  it('🔴 C1.5: premium pack PASİF ise ihlal yazmakla kalmaz, D1 kümesine de GİRER', async () => {
    await paketYarat({ key: 'gtest_s2__premium_pass', apple: 'com.test.gtest.s2', active: false, urunAktif: true });
    await prisma.seasonDefinition.create({
      data: {
        code: 'gtest_s2', title: 'gtest_s2', status: 'ACTIVE', active: true,
        startsAt: new Date(Date.now() - 2 * GUN),
        endsAt: new Date(Date.now() + 28 * GUN),
        premiumPackKey: 'gtest_s2__premium_pass',
      },
    });

    const res = await runStorefrontAudit();

    const v = res.violations.find(x => x.surface === 'seasonPremium' && x.id === 'gtest_s2');
    expect(v).toBeDefined();
    expect(v!.kind).toBe('ÖLÜ_BUTON');
    // 🔴 ASIL ÇİVİ: görmek yetmez, KAPATMAK gerekir.
    expect(res.blockedPackKeys.has('gtest_s2__premium_pass')).toBe(true);
  }, 30000);

  it('C1.5: premium pack AKTİF ve ürünü varsa engellenmez — yanlış alarm yok', async () => {
    // Yanlış alarm veren kalkan susturulur; bu satır onu engelliyor.
    await paketYarat({ key: 'gtest_s2__premium_pass', apple: 'com.test.gtest.s2', active: true, urunAktif: true });
    await prisma.seasonDefinition.create({
      data: {
        code: 'gtest_s2', title: 'gtest_s2', status: 'ACTIVE', active: true,
        startsAt: new Date(Date.now() - 2 * GUN),
        endsAt: new Date(Date.now() + 28 * GUN),
        premiumPackKey: 'gtest_s2__premium_pass',
      },
    });

    const res = await runStorefrontAudit();

    expect(res.violations.filter(x => x.surface === 'seasonPremium')).toEqual([]);
    expect(res.blockedPackKeys.has('gtest_s2__premium_pass')).toBe(false);
  }, 30000);
  // ── C1.12 · YETİM PREMIUM PACK — pack→sezon yönü (2026-09-27) ──────────
  //
  // Kapı-doğrulama (2026-08-25) GEREK-1378 için "KAPISIZ KALAN DİLİM" diyordu:
  // kalkanın sezon kuralları hep sezon→pack yönünde; anahtarı `__premium_pass`
  // ile biten AKTİF bir paketi hiçbir sezon göstermiyorsa hiçbir kural yanmıyor,
  // paket satılıyor, `grantSeasonPremiumByPackKey` yetim dalına düşüyordu
  // (ödeme SONRASI borç defteri — `season-orphan-incident.test.ts`). Bu üçlü
  // ödeme ÖNCESİ kapıyı çiviler: yetim paket YANLIŞ_SATIŞ + D1 kümesi (410).
  it('🔴 C1.12: `__premium_pass` paketi AKTİF ama hiçbir sezon göstermiyor → YANLIŞ_SATIŞ + D1 kümesi', async () => {
    await packSil(); await urunSil();
    await paketYarat({ key: 'gtest_yetim__premium_pass', apple: 'com.test.gtest.yetim', active: true, urunAktif: true });

    const res = await runStorefrontAudit();

    const v = res.violations.find(
      x => x.surface === 'packDefinition' && x.id === 'gtest_yetim__premium_pass' && x.kind === 'YANLIŞ_SATIŞ',
    );
    expect(v).toBeDefined();
    // 🔴 ASIL ÇİVİ: görmek yetmez, ÖDEME ÖNCESİ kapatmak gerekir.
    expect(res.blockedPackKeys.has('gtest_yetim__premium_pass')).toBe(true);
    expect(res.blockedProductIds.has('com.test.gtest.yetim')).toBe(true);
    __setStorefrontAuditForTest(res);
    expect(isPackBlocked('gtest_yetim__premium_pass')).toBe(true);
    expect(isProductBlocked('com.test.gtest.yetim')).toBe(true);
  }, 30000);

  it('C1.12: bir sezon paketi gösteriyorsa (statüsü ne olursa olsun) yetim DEĞİL — yanlış alarm yok', async () => {
    await packSil(); await urunSil();
    await paketYarat({ key: 'gtest_s2__premium_pass', apple: 'com.test.gtest.s2', active: true, urunAktif: true });
    await prisma.seasonDefinition.create({
      data: {
        code: 'gtest_s2', title: 'gtest_s2', status: 'SCHEDULED', active: false,
        startsAt: new Date(Date.now() + 10 * GUN),
        endsAt: new Date(Date.now() + 40 * GUN),
        premiumPackKey: 'gtest_s2__premium_pass',
      },
    });

    const res = await runStorefrontAudit();

    expect(
      res.violations.filter(
        x => x.surface === 'packDefinition' && x.id === 'gtest_s2__premium_pass' && x.kind === 'YANLIŞ_SATIŞ',
      ),
    ).toEqual([]);
  }, 30000);

  it('C1.12: PASİF yetim paket kuralı tetiklemez — satışta değil (sorgu active:true)', async () => {
    await packSil(); await urunSil();
    await paketYarat({ key: 'gtest_yetim_pasif__premium_pass', apple: 'com.test.gtest.yetimpasif', active: false, urunAktif: true });

    const res = await runStorefrontAudit();

    expect(
      res.violations.filter(x => x.surface === 'packDefinition' && x.id === 'gtest_yetim_pasif__premium_pass'),
    ).toEqual([]);
    expect(res.blockedPackKeys.has('gtest_yetim_pasif__premium_pass')).toBe(false);
  }, 30000);

  // ── "SATIR VAR" ≠ "SATILABİLİR" (2026-08-19) ─────────────────────────────
  //
  // Kalkanın üç kuralı `productByAppleId.has(...)` ile soruyordu — yani
  // "StoreProduct satırı var mı". Ürettikleri ihlal metni ise "satılabilir
  // ürünü yok" diyordu. Emekliye ayrılmış (INACTIVE) bir SKU haritada durur,
  // `.has()` true döner, kalkan SUSAR ve kart satılamayan ürüne işaret etmeye
  // devam eder. Kuralın kendi iddiasını doğrulamadığı yer burasıydı.
  //
  // Asimetrinin kanıtı dosyanın kendi içindeydi: `offerTemplate` kuralı
  // `status !== 'ACTIVE'`i ZATEN denetliyordu.
  it('🔴 paketin ürünü INACTIVE ise ÖLÜ_BUTON — "satır var" yetmez', async () => {
    await paketYarat({ key: 'gtest_inactive_pack', apple: 'com.test.gtest.inactive', active: true, urunAktif: false });

    const res = await runStorefrontAudit();

    const v = res.violations.find(
      x => x.surface === 'packDefinition' && x.id === 'gtest_inactive_pack',
    );
    expect(v).toBeDefined();
    expect(v!.kind).toBe('ÖLÜ_BUTON');
    expect(res.blockedPackKeys.has('gtest_inactive_pack')).toBe(true);
    expect(res.blockedProductIds.has('com.test.gtest.inactive')).toBe(true);
  }, 30000);

  it('🔴 sezon premium ürünü INACTIVE ise seasonPremium ÖLÜ_BUTON yanar', async () => {
    await paketYarat({ key: 'gtest_s2__premium_pass', apple: 'com.test.gtest.s2', active: true, urunAktif: false });
    await prisma.seasonDefinition.create({
      data: {
        code: 'gtest_s2', title: 'gtest_s2', status: 'ACTIVE', active: true,
        startsAt: new Date(Date.now() - 2 * GUN),
        endsAt: new Date(Date.now() + 28 * GUN),
        premiumPackKey: 'gtest_s2__premium_pass',
      },
    });

    const res = await runStorefrontAudit();

    const v = res.violations.find(x => x.surface === 'seasonPremium' && x.id === 'gtest_s2');
    expect(v).toBeDefined();
    expect(res.blockedPackKeys.has('gtest_s2__premium_pass')).toBe(true);
  }, 30000);
  // ── C1.6b · BİTMİŞ SEZONUN PASS'İ (2026-08-19) ──────────────────────────
  it('🔴 sezon ENDED ama premium paketi hâlâ active → YANLIŞ_SATIŞ + blok', async () => {
    // "Tam ödeme, sıfır teslimat": bitmiş sezonun pass'ini alan oyuncu o
    // sezonda artık HXP kazanamaz (`getActiveSeason` null), tier 0'da donar,
    // claim edebileceği premium ödül SIFIRDIR.
    await paketYarat({ key: 'gtest_s1__premium_pass', apple: 'com.test.gtest.s1', active: true, urunAktif: true });
    await prisma.seasonDefinition.create({
      data: {
        code: 'gtest_s1', title: 'gtest_s1', status: 'ENDED', active: true,
        startsAt: new Date(Date.now() - 40 * GUN),
        endsAt: new Date(Date.now() - 1 * GUN),
        premiumPackKey: 'gtest_s1__premium_pass',
      },
    });

    const res = await runStorefrontAudit();

    const v = res.violations.find(x => x.surface === 'seasonPremium' && x.id === 'gtest_s1');
    expect(v).toBeDefined();
    expect(v!.kind).toBe('YANLIŞ_SATIŞ');
    // Blok ŞART: `isProductBlocked` kapısı Apple doğrulamasından ÖNCE duruyor,
    // yani bu ücretin hiç oluşmamasını sağlıyor.
    expect(res.blockedPackKeys.has('gtest_s1__premium_pass')).toBe(true);
    expect(res.blockedProductIds.has('com.test.gtest.s1')).toBe(true);
  }, 30000);

  it('sezon ENDED ve paketi ZATEN pasifse ihlal YOK — doğru hâl alarm üretmez', async () => {
    await paketYarat({ key: 'gtest_s1__premium_pass', apple: 'com.test.gtest.s1', active: false, urunAktif: true });
    await prisma.seasonDefinition.create({
      data: {
        code: 'gtest_s1', title: 'gtest_s1', status: 'ENDED', active: true,
        startsAt: new Date(Date.now() - 40 * GUN),
        endsAt: new Date(Date.now() - 1 * GUN),
        premiumPackKey: 'gtest_s1__premium_pass',
      },
    });

    const res = await runStorefrontAudit();
    expect(res.violations.filter(x => x.surface === 'seasonPremium' && x.id === 'gtest_s1')).toEqual([]);
  }, 30000);

  it('AKTİF sezonun paketi bu kuraldan ETKİLENMEZ (yanlış alarm sınırı)', async () => {
    await paketYarat({ key: 'gtest_s2__premium_pass', apple: 'com.test.gtest.s2', active: true, urunAktif: true });
    await prisma.seasonDefinition.create({
      data: {
        code: 'gtest_s2', title: 'gtest_s2', status: 'ACTIVE', active: true,
        startsAt: new Date(Date.now() - 2 * GUN),
        endsAt: new Date(Date.now() + 28 * GUN),
        premiumPackKey: 'gtest_s2__premium_pass',
      },
    });

    const res = await runStorefrontAudit();
    expect(res.violations.filter(x => x.surface === 'seasonPremium')).toEqual([]);
    expect(res.blockedPackKeys.has('gtest_s2__premium_pass')).toBe(false);
  }, 30000);
});

/**
 * 🔴 20.10 (2026-09-06) — YETİM DEDEKTÖRÜ KÖR KALMASIN.
 *
 * `grantSeasonPremiumByPackKey` bir anahtarın sezon paketi olup olmadığını
 * YALNIZ `SEZON_PREMIUM_PACK_SONEKI`nden anlar. Eşleşen sezon YOKSA:
 *   sonek VAR → `PurchaseIncident` (borç deftere düşer)
 *   sonek YOK → SESSİZ `return`
 * Yani soneksiz bir `premiumPackKey`, o sezonun paketini "normal paket"
 * sınıfına düşürür: seed/ASC uyuşmazlığında oyuncu öder, premium açılmaz ve
 * HİÇBİR KAYIT oluşmaz — 20.10'un kapatmak için var olduğu sessiz kayıp.
 *
 * Dedektörün 20.10'da inen yarısı `tests/purchase/season-orphan-incident.test.ts`te
 * çivili; BURADA çivilenen, dedektörün YASLANDIĞI sözleşmenin kendisidir.
 */
describe('20.10 — sezon premiumPackKey sözleşmesi (yetim dedektörünün ön koşulu)', () => {
  const SEZON = 'kor_dedektor_test_sezonu';

  afterEach(async () => {
    await prisma.seasonDefinition.deleteMany({ where: { code: SEZON } });
  });

  const sezonYaz = async (premiumPackKey: string | null) => {
    const simdi = Date.now();
    await prisma.seasonDefinition.create({
      data: {
        code: SEZON,
        title: 'Kör dedektör testi',
        status: 'SCHEDULED',
        active: false,
        startsAt: new Date(simdi + 30 * 86_400_000),
        endsAt: new Date(simdi + 60 * 86_400_000),
        premiumPackKey,
      },
    });
  };

  it('🔴 VAKUM: sözleşmeye UYAN sezon ihlal ÜRETMEZ (yanlış alarm yok)', async () => {
    await sezonYaz(`${SEZON}${SEZON_PREMIUM_PACK_SONEKI}`);
    const res = await runStorefrontAudit();
    expect(res.violations.filter(v => v.id === SEZON)).toEqual([]);
  }, 30000);

  it('premiumPackKey NULL bir ihlal DEĞİLDİR (premium henüz kurulmamış olabilir)', async () => {
    await sezonYaz(null);
    const res = await runStorefrontAudit();
    expect(res.violations.filter(v => v.id === SEZON)).toEqual([]);
  }, 30000);

  it('🔴 SONEKSİZ premiumPackKey YAKALANIR — dedektör o sezona kör kalırdı', async () => {
    await sezonYaz('kor_dedektor_test_sezonu_pass'); // sonek YOK
    const res = await runStorefrontAudit();
    const bizim = res.violations.filter(v => v.id === SEZON);
    expect(bizim).toHaveLength(1);
    expect(bizim[0].kind).toBe('SEED_SAPMASI');
    // Sebep OKUNABİLİR olmalı: neyin kör kaldığını söylemeli.
    expect(bizim[0].detail).toContain('KÖRDÜR');
    expect(bizim[0].detail).toContain('PurchaseIncident DOĞMAZ');
  }, 30000);

  it('sonek SABİTTEN okunur — dedektörle kalkan AYNI kaynağa bakar', () => {
    // İki yerde iki literal olsaydı biri değişince diğeri sessizce ayrışırdı.
    const kaynak = readFileSync(
      resolve(__dirname, '../../src/features/season/season.service.ts'),
      'utf8',
    )
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .filter(l => !l.trim().startsWith('//'))
      .join('\n');
    expect(kaynak).toContain('packKey.endsWith(SEZON_PREMIUM_PACK_SONEKI)');
    // Dedektörde ÇIPLAK literal KALMAMALI.
    expect(kaynak).not.toContain("packKey.endsWith('__premium_pass')");
  });
});
