import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  runStorefrontAudit,
  __setStorefrontAuditForTest,
  packYuzeyiCizilebilir,
  isPackBlocked,
  isProductBlocked,
} from '../../src/features/purchase/storefront-guard';
import { getFounderOffer } from '../../src/features/store-offer/store-offer.service';
import { getEventDetail } from '../../src/features/events/events.service';
import { gercekSaatte } from '../utils/gercek-saat';

/**
 * ÖLÜ BUTON YÜZEYLERİ — D1 kapısının OKUNMADIĞI yerler (2026-08-28).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Kalkan ihlalleri BULUYOR; kapıyı OKUMAK yüzeylerin işi. Ölçüm üç yerde
 * okunmadığını gösterdi — ve üçü de aynı kayıtlı sınıf: **tek yerde
 * kapatılan kural, ikizinde yaşıyor** ([[feedback_muhur_kapsami_tiptir]]).
 *
 *   1. `events.getEventDetail` — `caravan.item.service`in `buildVisibleWhere`i
 *      ile AYNI tabloya bakıyor, süzgeci HİÇ taşımıyordu. Kervan yüzeyinden
 *      gizlenen kalem etkinlik detayında görünüyordu.
 *   2. `store-offer.getFounderOffer` — başlığı BEŞ guardrail sayıyor ve
 *      teslim edilebilirlik o listede YOKTU. Kardeş rota `/rail`
 *      (offer-engine) iki kapıyı da okuyor; `/founder` hiçbirini.
 *   3. 🔴 **KALKANIN KENDİ ASİMETRİSİ:** fiyatı 0 olan AKTİF ürün
 *      `blockedProductIds`e giriyor ama `blockedPackKeys`e GİRMİYORDU.
 *      Yalnız anahtara bakan yüzeyler (`purchase.controller` ·
 *      `season.premiumPurchasable`) o paketi ÇİZİYORDU.
 *
 * ⚠ ÜÇÜ DE PARA ALMIYOR — ödeme kapısı (`purchase.service`) iki kapıyı da
 * okuyor. Kayıp ölü butondadır: oyuncuya basılamayacak bir düğme çizilir.
 * Ve tam bu yüzden hayatta kaldı: **kusurun şekli başarının şekliyle aynı**
 * ([[feedback_vakum_basari]]) — hiçbir test kırılmıyordu.
 *
 * ═══ NEDEN ÇAĞRI YERİNDE DEĞİL, KAYNAKTA ═════════════════════════════════
 * İki eksik yeri elle yamamak, elle yazılmış kapı sayısını 4'ten 6'ya
 * çıkarırdı. Asimetri KAYNAĞINDA kapandı (uzlaştırma) ve kural TEK sembolde
 * yaşıyor: `TESLIM_EDILEBILIR_URUN` (sorgu şekli) ·
 * `packYuzeyiCizilebilir` (bellek kümesi şekli).
 *
 * ═══ MUTASYON KANITI ═════════════════════════════════════════════════════
 *   MA uzlaştırma döngüsü sökülür        ⇒ "anahtar da engellenir" kırılır
 *   MB founder kapısı sökülür            ⇒ "founder çizilmez" kırılır
 *   MC events süzgeci sökülür            ⇒ "etkinlik listelemez" kırılır
 */

const KOK = path.resolve(__dirname, '..', '..');

function kodu_ayikla(src: string): string {
  const bloksuz = src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  return bloksuz
    .split('\n')
    .map(satir => {
      const i = satir.indexOf('//');
      if (i < 0) return satir;
      const once = satir.slice(0, i);
      return (once.match(/'/g) || []).length % 2 === 1 ? satir : once;
    })
    .join('\n');
}
const oku = (rel: string) => kodu_ayikla(fs.readFileSync(path.join(KOK, rel), 'utf-8'));

async function bayrak(key: string) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled: true, rolloutPercent: 100 },
    create: { key, description: 'test', enabled: true, rolloutPercent: 100 },
  });
}

async function kullanici(id: string) {
  return prisma.user.create({
    data: {
      id,
      username: id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20),
      email: `${id}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
    },
  });
}

/** Fiyatı verilen AKTİF bir StoreProduct. `usd: 0` kalkanın ihlal ürettiği hâl. */
async function urun(appleId: string, usd: number, productType: 'NON_CONSUMABLE' | 'SUBSCRIPTION' = 'NON_CONSUMABLE', status: 'ACTIVE' | 'INACTIVE' = 'ACTIVE') {
  return prisma.storeProduct.create({
    data: {
      appleProductId: appleId,
      googleProductId: appleId,
      priceTier: 'tier1',
      managementName: appleId,
      productType,
      status,
      defaultPrice: usd,
      defaultPriceCurrency: 'USD',
    },
  });
}

/**
 * ═══ Y5 · DB'SİZ İDDİA DB'YE BAĞLANMAZ (2026-09-09) ══════════════════════
 * Bu dosyada 7 iddianın 4'ü veritabanına HİÇ dokunmuyor: "VAKUM" saf bellek,
 * iki "KAYNAK ÇİVİSİ" ve "ADMIN" saf kaynak-metin taraması. Buna rağmen dosya
 * düzeyindeki KOŞULSUZ `beforeEach(resetDatabase)` dördünü de DB'ye bağlıyordu.
 *
 * Bedeli ölçüldü: kuşakta 6 ajan aynı `chw-test-tmp`e koşarken TRUNCATE
 * çekişmeye giriyor (bir kardeşin TRUNCATE'i `state=active` hâlde 50 sn
 * ölçüldü) ve veritabanıyla İLGİSİ OLMAYAN iddialar veritabanı çekişmesi
 * yüzünden düşüyor. Kalkanın en ucuz ve en dayanıklı 4 nöbeti, gereksiz yere
 * en kırılgan nöbetleriydi.
 *
 * ⚠ İDDİALARIN KENDİSİNE DOKUNULMADI — hepsi doğru ve sessiz DB'de yeşil.
 * Değişen tek şey: sıfırlama artık bir DOSYA kuralı değil, DB'ye gerçekten
 * ihtiyaç duyan `describe`ın kuralı. Bir testi yeşile BOYAMAK değil, yanlış
 * yere bağlanmış bir bağımlılığı SÖKMEK.
 *
 * Yapısal (hatırlamaya değil): DB isteyen test, sıfırlayan `describe`ın
 * İÇİNDE doğar. Dışarıda doğan bir testin DB'si yoktur; unutulamaz.
 */
afterEach(() => {
  __setStorefrontAuditForTest(null);
});

describe("ÖLÜ BUTON — saf iddialar (DB'ye DOKUNMAZ)", () => {
  beforeEach(() => {
    __setStorefrontAuditForTest(null);
  });

  it('VAKUM: saf soru üç cevabı da veriyor (boş küme hüküm veremez)', () => {
    __setStorefrontAuditForTest({
      violations: [],
      ranAt: new Date(),
      blockedPackKeys: new Set(['bloklu_pack']),
      blockedProductIds: new Set(['com.test.bloklu']),
      blockedCaravanItemIds: new Set(),
      blockedTopupIds: new Set(),
    });
    expect(packYuzeyiCizilebilir({ key: 'temiz', appleProductId: 'com.test.temiz' })).toBe(true);
    expect(packYuzeyiCizilebilir({ key: 'bloklu_pack', appleProductId: 'com.test.temiz' })).toBe(false);
    // İkinci kapı: anahtar temiz ama ÜRÜN bloklu — asimetrinin ta kendisi.
    expect(packYuzeyiCizilebilir({ key: 'temiz', appleProductId: 'com.test.bloklu' })).toBe(false);
    expect(packYuzeyiCizilebilir(null)).toBe(false);
  });
});

/**
 * ═══ Y6 · AĞIR KANCA KENDİ TAVANINI SÖYLER ══════════════════════════════
 * `jest.config.js` → `testTimeout: 15000` bilinçli olarak DÜŞÜKTÜR ve gerekçesi
 * kendi başlığında yazılı: "en yavaş tek test 431 ms" — yani tavan TESTLER için
 * ölçülmüş. Aynı başlık istisnayı da yazıyor: *"Ağır seed yapan hook'lar kendi
 * `}, 60000)` değerini zaten AYRICA verir."* DB sıfırlama tam olarak öyle bir
 * kancadır ve bunu söylemiyordu.
 *
 * ÖLÇÜLDÜ (kuşak canlıyken): 144 tabloyu TRUNCATE etmek çekişme altında
 * saniyeler sürer — bir kardeş ajanın TRUNCATE'i `state=active` hâlde **50 sn**
 * koştu. `lock_timeout` TEK bir kilit beklemesini sınırlar, ifadenin TAMAMINI
 * değil. 15 sn'lik bir tavandan türeyen 12 sn'lik bütçe bu işi KAZANAMAZ:
 * sıfırlama doğru davranıp bütçesinde duruyor, ama iş bitmiyor.
 *
 * Bu yüzden tavan BURADA, ihtiyacı olan kancada yükseltilir — genelde değil.
 * `TEST_HOOK_TIMEOUT_MS` sıfırlayıcının bütçesini bu tavandan türetmesini
 * sağlar (bkz. `databaseReset.kancaTavaniMs`); eski değer `afterAll`da geri
 * konur ki bu dosya aynı jest işçisindeki SONRAKİ dosyalara bulaşmasın.
 */
const RESET_KANCA_TAVANI_MS = 60_000;

describe('ÖLÜ BUTON — D1 kapısı yüzeylerde okunuyor mu (DB gerekir)', () => {
  let oncekiTavan: string | undefined;

  beforeAll(() => {
    oncekiTavan = process.env.TEST_HOOK_TIMEOUT_MS;
    process.env.TEST_HOOK_TIMEOUT_MS = String(RESET_KANCA_TAVANI_MS);
  });

  afterAll(() => {
    if (oncekiTavan === undefined) delete process.env.TEST_HOOK_TIMEOUT_MS;
    else process.env.TEST_HOOK_TIMEOUT_MS = oncekiTavan;
  });

  beforeEach(async () => {
    await resetDatabase();
    __setStorefrontAuditForTest(null);
  }, RESET_KANCA_TAVANI_MS);

  it('🔴 MA — ÜRÜNÜ engelli paketin ANAHTARI da engellenir (uzlaştırma)', async () => {
    // Fiyatı 0 olan AKTİF ürün: kalkanın YANLIŞ_SATIŞ ihlali. Bu ihlal ürün
    // düzeyinde doğar ve pack anahtarını görmez — uzlaştırma olmadan
    // `isPackBlocked` FALSE kalırdı.
    const p = await urun('com.test.sifir', 0);
    await prisma.packDefinition.create({
      data: {
        key: 'sifir_fiyatli_pack',
        appleProductId: p.appleProductId,
        googleProductId: p.appleProductId,
        name: 'Sıfır',
        gold: 100,
        priceUsd: 4.99,
        active: true,
      },
    });

    const res = await runStorefrontAudit();
    __setStorefrontAuditForTest(res);

    expect(isProductBlocked('com.test.sifir')).toBe(true);
    // Uzlaştırma olmadan bu satır FALSE olurdu ve yalnız anahtara bakan
    // yüzeyler paketi çizerdi.
    expect(isPackBlocked('sifir_fiyatli_pack')).toBe(true);
    expect(packYuzeyiCizilebilir({ key: 'sifir_fiyatli_pack', appleProductId: 'com.test.sifir' })).toBe(false);
  }, 60000);

  it('🔴 MB — getFounderOffer engelli paketi ÇİZMEZ (pack.active bunu kapatmaz)', async () => {
    await bayrak('OFFERS_ENABLED');
    const u = await kullanici('u-olu-founder');
    const p = await urun('com.test.founder', 4.99);
    await prisma.packDefinition.create({
      data: {
        key: 'genesis_founder',
        appleProductId: p.appleProductId,
        googleProductId: p.appleProductId,
        name: 'Genesis',
        gold: 3000,
        priceUsd: 4.99,
        active: true,
        founderWindowHours: 72,
      },
    });

    // ÖNCE: temiz kalkan → teklif AÇIK (vakum koruması: aksi hâlde aşağıdaki
    // "kapalı" iddiası bir şey kanıtlamaz — zaten kapalı olabilirdi).
    __setStorefrontAuditForTest({
      violations: [], ranAt: new Date(),
      blockedPackKeys: new Set(), blockedProductIds: new Set(),
      blockedCaravanItemIds: new Set(), blockedTopupIds: new Set(),
    });
    await gercekSaatte(async () => { // Postgres now() ↔ süreç saati: kaydırmada ölçülmez (Blok 136)
      expect((await getFounderOffer(u.id)).available).toBe(true);
    });

    // SONRA: paket AKTİF ama ürünü engelli → pencere açık olsa bile ÇİZİLMEZ.
    __setStorefrontAuditForTest({
      violations: [], ranAt: new Date(),
      blockedPackKeys: new Set(), blockedProductIds: new Set(['com.test.founder']),
      blockedCaravanItemIds: new Set(), blockedTopupIds: new Set(),
    });
    const sonra = await getFounderOffer(u.id);
    expect(sonra.available).toBe(false);
    expect(sonra.pack).toBeUndefined();
  }, 60000);

  it('🔴 MC — etkinlik detayı teslim edilemez paketi LİSTELEMEZ', async () => {
    await bayrak('EVENTS_ENABLED');
    const u = await kullanici('u-olu-event');
    const now = new Date();
    const ev = await prisma.liveEvent.create({
      data: {
        code: 'olu_buton_test',
        title: 'Ölü Buton Testi',
        type: 'CHALLENGE',
        status: 'ACTIVE',
        active: true,
        startsAt: new Date(now.getTime() - 3600_000),
        endsAt: new Date(now.getTime() + 3600_000),
      },
    });
    // ⚠ İKİ AYRI item: şema `(itemId, startsAt, endsAt)` tekilliği dayatıyor —
    // aynı item aynı pencerede iki kez satılamaz.
    const itemYap = (kod: string) =>
      prisma.item.create({
        data: {
          itemCode: kod,
          name: kod,
          description: 'test',
          imageUrl: 'https://example.test/x.png',
          status: 'ACTIVE',
        },
      });
    const saglam = await urun('com.test.ev.saglam', 4.99);
    const pasif = await urun('com.test.ev.pasif', 4.99, 'NON_CONSUMABLE', 'INACTIVE');
    for (const [sp, kod] of [
      [saglam, 'OLU_TEST_SAGLAM'],
      [pasif, 'OLU_TEST_PASIF'],
    ] as const) {
      const it = await itemYap(kod);
      await prisma.caravanItem.create({
        data: {
          liveEventId: ev.id,
          itemId: it.id,
          storeProductId: sp.id,
          status: 'ACTIVE',
          startsAt: new Date(now.getTime() - 3600_000),
          endsAt: new Date(now.getTime() + 3600_000),
        },
      });
    }

    const detay = await getEventDetail(u.id, 'olu_buton_test', now);
    const idler = detay.packs.map((p: { appleProductId: string }) => p.appleProductId);

    // VAKUM: sağlam olan GERÇEKTEN listeleniyor — yoksa "pasif listelenmedi"
    // iddiası boş kümeden çıkmış olurdu.
    expect(idler).toContain('com.test.ev.saglam');
    // Ve pasif ürüne bağlı olan çizilmiyor (kervan yüzeyiyle AYNI kural).
    expect(idler).not.toContain('com.test.ev.pasif');
  }, 60000);
});

describe("ÖLÜ BUTON — kaynak çivileri (DB'ye DOKUNMAZ)", () => {
  it('KAYNAK ÇİVİSİ: CaravanItem şekilli ÜÇ yüzey de paylaşık parçayı kullanır', () => {
    // Üçü aynı tabloya bakar; biri elle yazarsa bir gün ayrışır.
    for (const rel of [
      'src/features/caravan/item/caravan.item.service.ts',
      'src/features/caravan/topup/caravan.topup.service.ts',
      'src/features/events/events.service.ts',
    ]) {
      const k = oku(rel);
      expect(k).toContain('TESLIM_EDILEBILIR_URUN');
      // Ve kural ELLE yeniden yazılmamış olmalı.
      expect(k).not.toMatch(/productType:\s*\{\s*not:\s*'SUBSCRIPTION'/);
    }
  });

  it('KAYNAK ÇİVİSİ: PACK şekilli yüzeyler kapıyı okur', () => {
    expect(oku('src/features/store-offer/store-offer.service.ts')).toContain('packYuzeyiCizilebilir(');
    expect(oku('src/features/offer-engine/offer-engine.service.ts')).toMatch(/isPackBlocked\(|isProductBlocked\(/);
    expect(oku('src/features/purchase/purchase.controller.ts')).toContain('isPackBlocked(');
    expect(oku('src/features/season/season.service.ts')).toContain('isPackBlocked(');
  });

  it('ADMIN körleştirilmez — topup süzgeci yalnız oyuncu tarafında', () => {
    // Operasyonun bozuk kalemi GÖREBİLMESİ gerekir; bu bilinçli bir karardı
    // ve paylaşık parçaya geçerken korunmalı.
    expect(oku('src/features/caravan/topup/caravan.topup.service.ts')).toContain("hasRole('ADMIN')");
  });
});
