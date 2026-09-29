/**
 * PARA YOLU KALKANI — C1/C2 boot invariantları + D1 bellek kümesi
 * (PARA_YOLU_KALKANI.md §3c/§3d; T0-4).
 *
 * TEK CÜMLE: iki tarafın hiç karşılaştırılmamasından doğan altı hatanın
 * sınıfını, ÜRETİM VERİSİNE bakarak, ilk kullanıcıdan önce yakalar.
 *
 * DAVRANIŞ SÖZLEŞMESİ (tasarımın üç gerekçesi):
 *  - SUNUCUYU DURDURMAZ (process.exit YOK): tek bozuk paket için tüm oyunu
 *    düşürmek orantısız zarardır. Satış susturulur, oyun yaşar.
 *  - VERİTABANINA YAZMAZ: otomatik active:false canlı veri yazımıdır ve o
 *    KULLANICININ kararıdır (script'in --apply'ı elde kalır; burası yalnız okur).
 *  - YALNIZ LOG DEĞİL: çıktı bellekteki İHLAL KÜMESİDİR — /health onu
 *    'degraded' olarak bildirir (HTTP 200 KALIR), D1 onu ödeme ÖNCESİ kapı
 *    olarak kullanır. Boot tespit eder, çalışma zamanı engeller.
 *
 * RET DÜZELTMESİ (denetçi, T0-4 kapısı): OfferTemplate denetimi yalnız
 * SKU TAŞIYAN şablonlara bakar. payloadJson'ında appleProductId/packKey
 * olmayan şablon (gold_best_rate / gold_loyalty gibi) SATIŞ değil
 * NAVİGASYON karosudur — kullanıcıyı bir sekmeye götürür, para istemez.
 * Onu "ölü buton" diye susturmak kalkanın kendi yanlış alarmı olurdu.
 */
import cron from 'node-cron';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { TIER_GRANTS } from '../subscription/grant/tier-grant.config';
import { SUBSCRIPTION_PLAN_SEEDS } from '../../seed/subscription-plans';
import { SEZON_PREMIUM_PACK_SONEKI } from '../season/season.service';

/**
 * TESLİM YOLUNUN KODA GÖMÜLÜ SABİT `itemCode`'LARI.
 *
 * Bunlar veriden GELMEZ; `purchase.service.ts` ve `subscription-grant.service.ts`
 * içinde string literal olarak yazılıdır. Biri prod'da kaybolursa satın alma
 * TAMAMLANIR ve teslim 500 ile patlar — yani kusur, paranın alındığı andan
 * SONRA görünür.
 *
 * ⚠ BU LİSTE ELLE YAZILIR AMA ELLE DENETLENMEZ:
 * `tests/purchase/teslim-sabitleri.test.ts` kaynak dosyaları tarar ve teslim
 * yolunda geçen her sabit kodun burada olduğunu doğrular. Yeni bir sabit
 * eklenip buraya yazılmazsa o nöbet kırılır.
 */
export const TESLIM_SABIT_ITEM_KODLARI = [
  // purchase.service.ts → `where: { itemCode: 'GOLD' }` ×2
  //                       bulamazsa HttpError(500, 'GOLD item not found')
  'GOLD',
  // purchase.service.ts → H2O TOPUP `items: [{ itemCode: 'H2O', … }]` (M2 · S2-e);
  // refund.service.ts de aynı kodu sabit arar. Item yoksa teslim 404 ile düşer.
  'H2O',
  // subscription-grant.service.ts → items.push({ itemCode: '…' })
  // TIER_GRANTS'ta bunlar SKALER (`boostScrolls: 3`), yani `collectItemCodes`
  // onları GÖREMEZ — kod adı yalnız servis gövdesinde geçer.
  'REFINEMENT_BOOST_SCROLL',
  'REFINEMENT_COPY_SCROLL',
] as const;

// ⚠ MASTER'LAR BU LİSTEDE DEĞİL VE BU DOĞRU — ilk yazımda 7 kod vardı, ölçüm
// 3'e indirdi ([[feedback-ham-sayi-yaniltir]]). `APS_MASTER` · `OMEGATSU_MASTER`
// · `FIRE_MASTER` · `ULTIMATE_MASTER` `TIER_GRANTS` içinde VERİ olarak duruyor
// (`masters: [{ itemCode: 'APS_MASTER', … }]`) ve C2 taraması onları ZATEN
// yakalıyor ("TIER_GRANTS item'ı üretimde YOK"). Çifte denetim zararsız olurdu
// ama liste, kapsamadığı şeyi kapsıyormuş gibi göstermemeli — kalkanın
// listesi, kapattığı boşluğun TAM ÖLÇÜSÜ olmalı.
// Bunu yakalayan şey `tests/purchase/teslim-sabitleri.test.ts`in "ölü kod yok"
// kapısıydı: liste kaynağın İLERİSİNDEYDİ.

/**
 * KERVAN RAFININ BAĞLAMA ÖNEKİ — rafa yalnız bu önekli bir Apple ürünü girebilir.
 *
 * ⚠ İKİNCİ TANIM BİLEREK: asıl sabit `scripts/seed-caravan-rafi.ts`
 * (`ITEM_URUN_ONEKI`) ve oradaki satır `tools/plan/kanit/mutasyon_kervan_rafi.py`
 * tarafından BİREBİR METİN olarak mutasyona uğratılıyor — taşımak var olan bir
 * kanıtı sessizce bozardı. Onun yerine iki tanım arasına PARİTE nöbeti kondu
 * (`tests/purchase/storefront-guard.test.ts` C1.1e): ayrıştıkları an kırmızı.
 * Kalkan `scripts/`ten import EDEMEZ (üretim derlemesinde yok + döngü).
 */
export const KERVAN_RAFI_URUN_ONEKI = 'com.cryptohighway.item.';

export interface StorefrontViolation {
  kind:
    | 'ÖLÜ_BUTON'
    | 'YANLIŞ_SATIŞ'
    | 'TESLİM_EDİLEMEZ'
    | 'AYRICALIK_YÜKSELTME'
    | 'SEED_SAPMASI'
    // C1.1b — yüzeyde HİÇ kalem yok ve yolda da yok. Öteki tipler "bu kart
    // bozuk" der; bu tip "ortada kart YOK" der. İkisi aynı şey değildir:
    // birincisi bir kaydın kusuru, ikincisi kayıt YOKLUĞUNUN kendisi.
    | 'BOŞ_VİTRİN';
  surface:
    | 'caravanItem'
    | 'packDefinition'
    | 'subscriptionPlan'
    | 'offerTemplate'
    | 'seasonPremium'
    // C1.10 (2026-08-21) — yüzey bir SATIŞ KARTI değil, TESLİM YOLUNUN kendisi:
    // koda gömülü sabit itemCode'lar. Diğer yüzeyler "bu buton neyi satıyor"
    // sorusunu sorar; bu yüzey "satılan şey teslim EDİLEBİLİR mi" sorusunu.
    | 'teslimSabiti'
    // C1.7 — sezonun KENDİ görünürlüğü (yüzey→ürün değil, TAKVİM→görünürlük).
    // C1.8 (2026-08-17) — AYNI yüzey, bir katman derin: ardılın premium
    // zincirinin devirden ÖNCE satılabilir olduğu. C1.5 yalnız ACTIVE sezona
    // bakar, C1.7 yalnız görünürlüğe; ikisinin arasındaki boşlukta gelir hattı
    // devir gecesi sessizce ölebiliyordu.
    | 'seasonWindow'
    | 'topUp'
    | 'tierGrant'
    // N-27 — ürün kataloğunun KENDİ tutarlılığı (yüzey→ürün değil, ürün→ürün).
    | 'storeProduct';
  id: string;
  detail: string;
}

export interface StorefrontAuditResult {
  violations: StorefrontViolation[];
  ranAt: Date;
  /** D1 kapılarının baktığı türetilmiş kümeler. */
  blockedPackKeys: Set<string>;
  blockedProductIds: Set<string>;
  blockedCaravanItemIds: Set<string>;
  blockedTopupIds: Set<string>;
}

/** Grant bundle'larından itemCode toplayıcı — şekil değişse de dayanır. */
function collectItemCodes(value: unknown, into: Set<string>): void {
  if (Array.isArray(value)) {
    for (const v of value) collectItemCodes(v, into);
    return;
  }
  if (value && typeof value === 'object') {
    const rec = value as Record<string, unknown>;
    if (typeof rec.itemCode === 'string') into.add(rec.itemCode);
    for (const v of Object.values(rec)) {
      if (v && typeof v === 'object') collectItemCodes(v, into);
    }
  }
}

/**
 * SAF DENETİM — okur, karşılaştırır, döner. YAZMAZ, DURDURMAZ.
 * scripts/audit-storefront-integrity.ts'in üç yüzeyi + tasarımın eklediği
 * üç yüzey (offer rayı / sezon premium / topup) + C2 teslim edilebilirlik.
 */
export async function runStorefrontAudit(now: Date = new Date()): Promise<StorefrontAuditResult> {
  const violations: StorefrontViolation[] = [];
  const blockedPackKeys = new Set<string>();
  const blockedProductIds = new Set<string>();
  const blockedCaravanItemIds = new Set<string>();
  const blockedTopupIds = new Set<string>();

  const products = await prisma.storeProduct.findMany({
    select: {
      id: true,
      appleProductId: true,
      productType: true,
      status: true,
      managementName: true,
      defaultPrice: true,
    },
  });
  const productByAppleId = new Map(products.map(p => [p.appleProductId, p]));

  /**
   * 🔴 "SATIR VAR" ≠ "SATILABİLİR" (2026-08-19).
   *
   * `productByAppleId` TÜM `StoreProduct`'lardan kuruluyor — `INACTIVE`
   * olanlar dahil. Üç kural bu haritaya `.has()` ile soruyordu ve ürettikleri
   * ihlal metni **"satılabilir ürünü yok"** diyordu. İkisi aynı soru DEĞİL:
   * emekliye ayrılmış (INACTIVE) bir SKU haritada durur, `.has()` `true`
   * döner, kalkan susar — ve kart satılamayan bir ürüne işaret etmeye
   * devam eder. Kalkanın kendi iddiasını doğrulamadığı yer tam burasıydı.
   *
   * Asimetrinin kanıtı dosyanın kendi içindeydi: `offerTemplate` kuralı
   * `product.status !== 'ACTIVE'`i ZATEN denetliyor. Yani doğru soru biliniyor,
   * üç yerde sorulmuyordu.
   *
   * ⚠ `productByAppleId` KORUNUR — `productType`/`defaultPrice`/`managementName`
   * okumaları statüsten bağımsızdır ve onları daraltmak başka kuralları
   * (tip kapısı, C0 hijyeni) sessizce kör ederdi.
   */
  const satilabilirUrunVar = (appleProductId: string): boolean =>
    productByAppleId.get(appleProductId)?.status === 'ACTIVE';

  // ── C0 · SKU HİJYENİ (N-27, 2026-08-11) ────────────────────────────────
  //
  // F0-B prod sorgusu kalkanın bir KÖR NOKTASINI gösterdi: iki ayrı
  // `StoreProduct` da ACTIVE, ikisi de NON_CONSUMABLE, ikisinin de adı
  // "Starter Pack" — ama biri `defaultPrice: 0`. Kalkan bunu yakalamıyordu
  // çünkü tüm mevcut kurallar bir yüzeyden ürüne DOĞRU bakıyor (bu karo
  // satılabilir bir ürüne bağlı mı?); ürün kataloğunun KENDİ tutarlılığına
  // bakan kural yoktu.
  //
  // İki bağımsız hata sınıfı:
  //  (a) AYNI AD, İKİ AKTİF SKU — ASC'de ve destek yazışmasında hangisinin
  //      satıldığı ayırt edilemez; iade/eşleştirme yanlış ürüne gider.
  //  (b) AKTİF SKU'da FİYAT 0 — ya eksik yapılandırma ya da bedava satılan
  //      bir ürün. İkisi de "para alındı/alınmadı" belirsizliğidir.
  //
  // Abonelikler (a)'dan MUAF DEĞİL ama pratikte planlar tek isim taşır;
  // muafiyet gerekirse ürün adı değil `internalId` ayrıştırıcı olmalıdır.
  const activeProducts = products.filter(p => p.status === 'ACTIVE');

  const byName = new Map<string, typeof activeProducts>();
  for (const p of activeProducts) {
    const name = (p.managementName ?? '').trim().toLowerCase();
    if (!name) continue;
    const list = byName.get(name) ?? [];
    list.push(p);
    byName.set(name, list);
  }
  for (const [name, list] of byName) {
    if (list.length < 2) continue;
    violations.push({
      kind: 'YANLIŞ_SATIŞ',
      surface: 'storeProduct',
      id: name,
      detail: `AYNI AD, ${list.length} AKTİF SKU: ${list
        .map(p => `${p.appleProductId}($${p.defaultPrice})`)
        .join(' · ')} — hangisinin satıldığı ayırt edilemez`,
    });
  }

  for (const p of activeProducts) {
    if (p.defaultPrice > 0) continue;
    violations.push({
      kind: 'YANLIŞ_SATIŞ',
      surface: 'storeProduct',
      id: p.appleProductId,
      detail: `AKTİF ürün fiyatı 0 (${p.managementName ?? '?'}) — eksik yapılandırma ya da bedava satış`,
    });
    blockedProductIds.add(p.appleProductId);
  }
  const itemCodes = new Set(
    (await prisma.item.findMany({ select: { itemCode: true } })).map(i => i.itemCode),
  );

  // ── C1.1 caravanItem — YANLIŞ SATIŞ (abonelik ürününe bağlı tek-seferlik)
  const caravan = await prisma.caravanItem.findMany({
    include: {
      storeProduct: { select: { appleProductId: true, productType: true, status: true } },
      item: { select: { itemCode: true, status: true } },
    },
  });
  for (const c of caravan) {
    const visible = (!c.startsAt || c.startsAt <= now) && (!c.endsAt || c.endsAt > now);
    if (!visible) continue;
    if (c.storeProduct?.productType === 'SUBSCRIPTION') {
      violations.push({
        kind: 'YANLIŞ_SATIŞ',
        surface: 'caravanItem',
        id: c.id,
        detail: `${c.item?.itemCode ?? '?'} → ${c.storeProduct.appleProductId} (ABONELİK ürünü tek-seferlik satışta)`,
      });
      blockedCaravanItemIds.add(c.id);
    } else if (!c.storeProduct || c.storeProduct.status !== 'ACTIVE') {
      violations.push({
        kind: 'ÖLÜ_BUTON',
        surface: 'caravanItem',
        id: c.id,
        detail: `${c.item?.itemCode ?? '?'} → satılabilir ürünü yok`,
      });
      blockedCaravanItemIds.add(c.id);
    } else if (!c.item || c.item.status !== 'ACTIVE') {
      violations.push({
        kind: 'ÖLÜ_BUTON',
        surface: 'caravanItem',
        id: c.id,
        detail: `${c.storeProduct.appleProductId} → teslim edilecek item aktif değil`,
      });
      blockedCaravanItemIds.add(c.id);
    }
  }

  // ── C1.1b caravanItem — BOŞ VİTRİN (2026-09-09, indeks:21.3)
  //
  // 🔴 KALKANIN BAŞARISI İLE KÖRLÜĞÜ AYNI ŞEKLE SAHİPTİ. Yukarıdaki döngü her
  // caravan kaydını TEK TEK sınıyor; hiç kayıt yoksa hiç ihlal doğmuyor ve
  // kalkan "temiz" diyor. `all([])` doğrudur — ve bu, boş bir rafın önünde
  // "her şey yolunda" demektir ([[feedback_vakum_basari]]).
  //
  // ⚠ AMA "ŞU AN BOŞ" BİR KUSUR DEĞİLDİR: caravan dönen bir vitrindir, iki
  // tur arasında boş kalabilir. Yanlış alarm veren nöbet bir hafta içinde
  // kapatılır. O yüzden yasa DAHA DAR: raf şu an boş **VE** yolda hiçbir şey
  // yok. Yani bir daha dolacağına dair kayıt bulunmuyor.
  //
  // CANCELED sayılmaz (bilerek iptal edilmiş), süresi geçmiş de sayılmaz —
  // sayılan tek şey GELECEĞE bakan bir pencere.
  // 🔴 ENGELLİ SATIR "CANLI" DEĞİLDİR (2026-09-11, kervan rafı seed ölçümü).
  // Bu yasa ilk yazımında yalnız takvime bakıyordu: yukarıda C1.1 ile
  // ENGELLENMİŞ (`blockedCaravanItemIds`) bir satır — abonelik ürününe bağlı
  // ITM_004/005 gibi — burada "canlı" sayılıyordu. Oyuncunun gördüğü liste ise
  // `caravan.item.service` süzgecinden geçer ve o satırları HİÇ göstermez.
  // Sonuç: raf fiilen boşken kalkan susuyordu — başarısı ile körlüğü aynı
  // şekle sahipti, ikinci kez ([[feedback_vakum_basari]]). Sayılan tek şey
  // oyuncunun GÖREBİLECEĞİ satırdır: takvimde VE teslim edilebilir.
  const caravanCanli = caravan.filter(
    c =>
      c.status !== 'CANCELED' &&
      !blockedCaravanItemIds.has(c.id) &&
      (!c.startsAt || c.startsAt <= now) &&
      (!c.endsAt || c.endsAt > now),
  );
  const caravanPlanli = caravan.filter(
    c =>
      c.status !== 'CANCELED' &&
      !blockedCaravanItemIds.has(c.id) &&
      c.startsAt &&
      c.startsAt > now,
  );
  // ⚠ VE HİÇ KAYIT YOKKEN SUSAR. İlk yazımda bu koşul yoktu ve ölçüm anında
  // gösterdi: sıfırlanmış bir veritabanında (her testin başlangıcı) kalkan
  // "boş vitrin" diye bağırıyordu. Ama sıfır kayıt "raf boşaldı" değil
  // "bu yüzey hiç kurulmadı" demektir — başka bir durum, ve onu burada
  // bağırmak yanlış alarmdır. Yasa yalnız RAF VARDI VE BOŞALDI hâlini sınar.
  // 🔴 ULAŞILABİLİRLİK DİSİPLİNİ — BU YASA DA O KOVAYA DÜŞTÜ (2026-09-17).
  //
  // Aşağıdaki `AYRICALIK_YÜKSELTME` kuralı bu dersi bu dosyada zaten yazdı:
  // *"kalıcı degraded bir sinyali gürültüye çevirir ve bir sonraki GERÇEK
  // ihlal onun içinde kaybolur."* Ölçüm (21.283) gösterdi ki BOŞ_VİTRİN tam
  // olarak o sınıfa düşmüş durumda ve kimse fark etmemişti:
  //
  //   · Rafa yalnız `com.cryptohighway.item.<itemCode>` önekli bir ürün
  //     girebilir (bağlama sözleşmesi; `scripts/seed-caravan-rafi.ts` K5).
  //   · Bugün katalogda o önekten TEK BİR ÜRÜN YOK — yalnız gold_tier_* ·
  //     pack.* · sub.* var.
  //   ⇒ Raf HİÇBİR veri yazımıyla dolmaz. Yeni bir App Store ürünü açılması
  //     gerekir (READER-EL + Apple incelemesi).
  //
  // Yani ihlal "birileri raf koymayı unuttu" demiyordu; kapatılması bu
  // sunucunun elinde OLMAYAN bir durumu süresiz kırmızı tutuyordu — ve
  // `/health` her ihlalde `degraded` olduğu için, PARA YOLUNDAKİ bir sonraki
  // gerçek ihlal bunun içinde kaybolacaktı. Ayrım tek soruda, komşu kuralın
  // birebir aynısı:
  //   · rafa girebilecek ürün VAR → bir veri yazımı rafı doldurur → İHLAL
  //   · rafa girebilecek ürün YOK → bugün kimse dolduramaz → GÖRÜNÜR ama
  //     kırmızı DEĞİL (WARN; raf tablosunda ve logda durur)
  // Gizlemek ile önceliklendirmek farklı şeylerdir; ikincisi yapılıyor.
  //
  // ⚠ KENDİLİĞİNDEN GERİ DÖNER: ASC'de item başına ürün açıldığı gün
  // `rafaGirebilirUrunler` > 0 olur ve yasa KOD DEĞİŞMEDEN yeniden kırmızıya
  // döner. Muafiyet bir tarihe değil, ÖLÇÜLEN bir olguya bağlı.
  const rafaGirebilirUrunler = products.filter(
    p => p.status === 'ACTIVE' && p.appleProductId.startsWith(KERVAN_RAFI_URUN_ONEKI),
  );
  if (caravan.length > 0 && caravanCanli.length === 0 && caravanPlanli.length === 0) {
    if (rafaGirebilirUrunler.length > 0) {
      violations.push({
        kind: 'BOŞ_VİTRİN',
        surface: 'caravanItem',
        id: 'caravan',
        detail:
          `caravan rafında şu an 0 kalem var ve GELECEĞE planlanmış 0 kalem — ` +
          `oyuncu vitrine bakıyor, hiçbir şey görmüyor ve bir daha dolacağına ` +
          `dair kayıt yok (toplam ${caravan.length} kayıt, hepsi bitmiş/iptal). ` +
          `Rafa girebilecek ${rafaGirebilirUrunler.length} ürün VAR → bir veri ` +
          `yazımı bunu kapatır (scripts/seed-caravan-rafi.ts --yaz).`,
      });
    } else {
      logger.warn('storefront.caravanShelf.unfillable', {
        toplamKayit: caravan.length,
        canli: 0,
        planli: 0,
        onek: KERVAN_RAFI_URUN_ONEKI,
        why:
          'Kervan rafı boşaldı AMA rafa girebilecek hiçbir ACTIVE ürün yok ' +
          '(bağlama sözleşmesi: ' + KERVAN_RAFI_URUN_ONEKI + '<itemCode>). ' +
          'Hiçbir veri yazımı dolduramaz; ASC\'de item başına ürün açılması ' +
          'gerekir (READER-EL). O gün bu satır kendiliğinden İHLAL olur.',
      });
    }
  }

  // ── C1.2 packDefinition — ürünü VE içeriği bulunmalı (C2 ile birleşik)
  const packs = await prisma.packDefinition.findMany({ where: { active: true } });
  for (const k of packs) {
    if (!satilabilirUrunVar(k.appleProductId)) {
      violations.push({
        kind: 'ÖLÜ_BUTON',
        surface: 'packDefinition',
        id: k.key,
        detail: `${k.appleProductId} → satılabilir ürünü yok`,
      });
      blockedPackKeys.add(k.key);
      blockedProductIds.add(k.appleProductId);
      continue;
    }
    // TİP KAPISI (2026-08-10 tip denetimi): paket ürünü NON_CONSUMABLE olmak
    // ZORUNDA. Paket grant'ı idempotent (`iap:<provider>:<transactionId>`) ve
    // tek-seferliği App Store'un Non-Consumable kilidi taşıyor. Ürün yanlışlıkla
    // Consumable/Subscription tanımlanırsa mağaza aynı paketi İKİNCİ KEZ satar,
    // oyuncu öder ve hiçbir şey almaz. ASC'de bu hata bir kez fiilen yapıldı
    // (season1_premium_pass Consumable yaratıldı) — kural artık kodda.
    const packProductType = productByAppleId.get(k.appleProductId)?.productType;
    if (packProductType !== 'NON_CONSUMABLE') {
      violations.push({
        kind: 'YANLIŞ_SATIŞ',
        surface: 'packDefinition',
        id: k.key,
        detail: `${k.appleProductId} → ürün tipi ${packProductType ?? 'YOK'}, NON_CONSUMABLE olmalı (ikinci satın alma parayı alır, teslim etmez)`,
      });
      blockedPackKeys.add(k.key);
      blockedProductIds.add(k.appleProductId);
      // `continue` YOK: içerik denetimi de koşsun — iki ihlal varsa ikisi de
      // raporlansın, biri diğerini gizlemesin.
    }
    const packCodes = new Set<string>();
    collectItemCodes(k.itemsJson, packCodes);
    for (const code of packCodes) {
      if (!itemCodes.has(code)) {
        violations.push({
          kind: 'TESLİM_EDİLEMEZ',
          surface: 'packDefinition',
          id: k.key,
          // En sinsi sınıf: Apple parayı ALDIKTAN sonra grant tx'i patlar —
          // "tam ödeme, sıfır teslimat". Satıştan çekmek her koşulda ucuz.
          detail: `içerik item'ı üretimde YOK: ${code} (ödeme sonrası patlar)`,
        });
        blockedPackKeys.add(k.key);
        blockedProductIds.add(k.appleProductId);
      }
    }
  }

  // ── C1.11 BOŞ PACK — satılabilir ama HİÇBİR ŞEY vermeyen paket (2026-08-21)
  //
  // C1.2 üç şeyi soruyor: satılabilir ürün var mı · tip doğru mu · içerikteki
  // itemCode'lar üretimde var mı. Sormadığı bir soru vardı: **bu paketin bir
  // İÇERİĞİ var mı?**
  //
  // Pack teslimi iki yoldan gider (`purchase.service` PACK dalı):
  //   1. `applyMutationTx` → `gold` + `itemsJson`  (paketin KENDİ verisi)
  //   2. `grantSeasonPremiumByPackKey` → sezon premium şeridi
  //      ⚠ eşleşme yoksa SESSİZ no-op — hata atmaz, log da basmaz.
  //
  // Yani `gold: 0` + `itemsJson` boş + hiçbir sezonun `premiumPackKey`i DEĞİL
  // bir paket satılabilir durumdaysa: para alınır, HİÇBİR ŞEY verilmez ve
  // hiçbir yerde iz kalmaz. "Ödeme sonrası patlar"dan daha sinsi bir hâl —
  // burada patlama bile olmaz, işlem BAŞARILI görünür.
  //
  // ÖLÇÜLDÜ (2026-08-21): 5 paketin 0'ı boş, yani bugün canlı ihlal YOK.
  // Ama iki paketin (`season_2__premium_pass`, `season_launch_1__premium_pass`)
  // değeri YALNIZ sezon eşleşmesinden geliyor — `gold=0, item=0`. Bir sezonun
  // `premiumPackKey`i değişir ya da silinirse o paket bir anda boşalır ve
  // SATILMAYA DEVAM EDER. Kural bu yüzden bugünü değil YARINI koruyor.
  const sezonPremiumAnahtarlari = new Set(
    (
      await prisma.seasonDefinition.findMany({
        where: { premiumPackKey: { not: null } },
        select: { premiumPackKey: true },
      })
    )
      .map(x => x.premiumPackKey)
      .filter((x): x is string => typeof x === 'string'),
  );

  for (const k of packs) {
    // ⚠ PASİF KAPISI BURADA YOK VE OLMAMALI: `packs` sorgusu zaten
    // `where: { active: true }` ile çekiliyor (C1.2 başında). İlk yazımda
    // buraya bir `if (!k.active) continue;` koymuştum ve mutasyon turu onu
    // ÖLÜ KOD olarak yakaladı: satırı sökmek hiçbir testi kırmadı.
    // Bu oturumun üç kez kovaladığı sınıfın dördüncüsüydü — bu kez kaynağı
    // benim. Kural, sorgunun kendisinde yaşıyor ve nöbet ORAYA bakıyor.
    const goldVar = (k.gold ?? 0) > 0;
    const itemKodlari = new Set<string>();
    collectItemCodes(k.itemsJson, itemKodlari);
    const sezonPassi = sezonPremiumAnahtarlari.has(k.key);

    if (!goldVar && itemKodlari.size === 0 && !sezonPassi) {
      violations.push({
        kind: 'TESLİM_EDİLEMEZ',
        surface: 'packDefinition',
        id: k.key,
        detail:
          'AKTİF ama İÇERİĞİ YOK: gold 0 · item 0 · hiçbir sezonun premium ' +
          'anahtarı değil → satın alma BAŞARILI görünür, oyuncu hiçbir şey almaz',
      });
      blockedPackKeys.add(k.key);
      blockedProductIds.add(k.appleProductId);
    }
  }

  // ── C1.12 YETİM PREMIUM PACK — pack→sezon yönü (2026-09-27, DERSLER KARAR 19 turu)
  //
  // 🔴 KAPISIZ KALAN DİLİM (kapı-doğrulama 2026-08-25, kritik): kalkanın sezon
  // kuralları hep SEZON→PACK yönündeydi (C1.5 · C1.6b · C1.7 · C1.8). Ters yön
  // — anahtarı `__premium_pass` ile biten AKTİF bir paketi HİÇBİR sezonun
  // `premiumPackKey`i göstermiyorsa — hiçbir kuralın görüş alanında değildi.
  // O paket satılır, `grantSeasonPremiumByPackKey` yetim dalına düşer:
  // Gold/item kısmı verilir (varsa), premium şerit AÇILMAZ, borç deftere
  // düşer (`season_orphan_packkey`). Yani "para alınır, asıl ürün verilmez"
  // ÖDEME SONRASI yakalanıyordu; kalkanın işi ise ÖDEME ÖNCESİ kapatmaktır.
  // C1.11 yalnız `gold 0 · item 0` yetimi yakalar; Gold taşıyan yetim geçer.
  // `sezonPremiumAnahtarlari` (C1.11) her statüdeki sezonu içerir: ENDED
  // sezonun paketi burada yetim DEĞİLDİR — onu C1.6b kapatır.
  for (const k of packs) {
    if (!k.key.endsWith(SEZON_PREMIUM_PACK_SONEKI)) continue;
    if (sezonPremiumAnahtarlari.has(k.key)) continue;
    violations.push({
      kind: 'YANLIŞ_SATIŞ',
      surface: 'packDefinition',
      id: k.key,
      detail:
        `AKTİF premium paket ama hiçbir SeasonDefinition.premiumPackKey onu göstermiyor → ` +
        'satın alma premium şeridi AÇAMAZ (yetim dal); ödeme öncesi kapatıldı',
    });
    blockedPackKeys.add(k.key);
    blockedProductIds.add(k.appleProductId);
  }

  // ── C1.3 subscriptionPlan — LIFETIME (verilen plan) BİLEREK denetim dışı
  const plans = await prisma.subscriptionPlan.findMany({
    include: { storeProduct: { select: { appleProductId: true, productType: true, status: true } } },
  });
  for (const pl of plans) {
    if (!pl.storeProduct) {
      if (pl.duration === 'LIFETIME') continue; // verilen plan — satılmaz
      violations.push({
        kind: 'ÖLÜ_BUTON',
        surface: 'subscriptionPlan',
        id: pl.name,
        detail: 'satılık plan ürüne bağlı değil',
      });
    } else if (pl.storeProduct.productType !== 'SUBSCRIPTION') {
      violations.push({
        kind: 'YANLIŞ_SATIŞ',
        surface: 'subscriptionPlan',
        id: pl.name,
        detail: `${pl.storeProduct.appleProductId} ABONELİK ürünü DEĞİL (${pl.storeProduct.productType})`,
      });
      blockedProductIds.add(pl.storeProduct.appleProductId);
    }
  }

  // ── C1.4 offerTemplate (YENİ yüzey) — RET DÜZELTMESİYLE:
  // SKU'suz şablon = NAVİGASYON karosu → denetim DIŞI (yanlış alarm yasağı).
  const templates = await prisma.offerTemplate.findMany({ where: { active: true } });
  for (const t of templates) {
    const payload = (t.payloadJson ?? {}) as { appleProductId?: string; packKey?: string };
    const sku = payload.appleProductId;
    const packKey = payload.packKey;
    if (!sku && !packKey) continue; // navigasyon karosu — para istemez

    if (sku) {
      const product = productByAppleId.get(sku);
      if (!product || product.status !== 'ACTIVE') {
        violations.push({
          kind: 'ÖLÜ_BUTON',
          surface: 'offerTemplate',
          id: t.code,
          detail: `${sku} → satılabilir ürünü yok (kart VIEW'a düşer, sekme ürünü satmaz)`,
        });
        blockedProductIds.add(sku);
      }
    }
    if (packKey) {
      const pack = packs.find(p => p.key === packKey);
      if (!pack) {
        violations.push({
          kind: 'ÖLÜ_BUTON',
          surface: 'offerTemplate',
          id: t.code,
          detail: `packKey ${packKey} → aktif PackDefinition yok`,
        });
      } else if (blockedPackKeys.has(packKey)) {
        violations.push({
          kind: 'ÖLÜ_BUTON',
          surface: 'offerTemplate',
          id: t.code,
          detail: `packKey ${packKey} → paket ihlal kümesinde (yukarıya bak)`,
        });
      }
    }
  }

  // ── C1.5 seasonPremium (YENİ yüzey) — H6'nın ters yönü
  const seasons = await prisma.seasonDefinition.findMany({
    where: { active: true, status: 'ACTIVE' },
    select: { code: true, premiumPackKey: true },
  });
  for (const sdef of seasons) {
    if (!sdef.premiumPackKey) continue;
    const pack = await prisma.packDefinition.findUnique({ where: { key: sdef.premiumPackKey } });
    if (!pack || !pack.active) {
      violations.push({
        kind: 'ÖLÜ_BUTON',
        surface: 'seasonPremium',
        id: sdef.code,
        detail: `premiumPackKey ${sdef.premiumPackKey} → aktif paket yok`,
      });
      // 🔴 EKSİK OLAN SATIR (2026-08-19). Bu dal ihlali YAZIYOR ama kümeye
      // EKLEMİYORDU — yani kalkan "ÖLÜ BUTON" diyor, `season.service` ise
      // `premiumPurchasable: !isPackBlocked(...)` ile **true** dönüyordu.
      //
      // Deponun KENDİ yazılı invaryantı bunu yasaklıyor (`tests/faz3/season.test.ts`):
      //   *"kalkan bir pack'i ÖLÜ_BUTON işaretlediyse o pack'in satış CTA'sı
      //     sunucu tarafından KAPATILIR."*
      // O test invaryantı TÜKETİCİ tarafında (kümeyi elle enjekte ederek)
      // çiviliyordu; ÜRETİCİ tarafı — kümeyi kimin doldurduğu — kapsanmamıştı.
      // İki daldan biri sözleşmeyi tutuyor, diğeri tutmuyordu.
      //
      // Sonucu, tam da Sezon 1'i sessizce sıfırlayan sınıf: CTA çizilir,
      // oyuncu dokunur, Packs kataloğu pasif paketi göstermez (`active:true`
      // filtresi) ve dokunuş hiçbir yere çıkmaz.
      // ⚠ `pack` null olabilir → anahtar sezondan okunur, pack'ten değil.
      blockedPackKeys.add(sdef.premiumPackKey);
    } else if (!satilabilirUrunVar(pack.appleProductId)) {
      violations.push({
        kind: 'ÖLÜ_BUTON',
        surface: 'seasonPremium',
        id: sdef.code,
        detail: `${pack.appleProductId} → satılabilir ürünü yok`,
      });
      blockedPackKeys.add(pack.key);
      blockedProductIds.add(pack.appleProductId);
    }
  }

  // ── C1.6b · BİTMİŞ SEZONUN PASS'İ SATIŞTA KALAMAZ (2026-08-19) ──────────
  //
  // 🔴 "TAM ÖDEME, SIFIR TESLİMAT" — kataloğun en pahalı sessizliği.
  //
  // Üç kural birden bu vakayı ıskalıyordu:
  //   · Katalog (`getPackCatalogHandler`) sezon TAKVİMİNE hiç bakmıyor:
  //     `findMany({ where: { active: true } })`.
  //   · C1.5 yalnız `status:'ACTIVE'` sezonları geziyor → ENDED sezonun
  //     `premiumPackKey`i HİÇBİR kuralın görüş alanında değil.
  //   · `season-rollover.job` yalnız `status` yazar, pakete dokunmaz
  //     (doğrudur: `active` admin'in dark-launch kararıdır, cron'un değil).
  //
  // Sonuç: devir gecesinden sonra Packs sekmesi "Highway Pass — Premium
  // (Sezon 1)" kartını $4.99 ile listelemeye devam eder. Satın alan oyuncuya
  // `grantSeasonPremiumByPackKey` BİTMİŞ sezonun premium'unu yazar — ama o
  // sezonda `tickSeasonXp` artık HXP vermez (`getActiveSeason` null döner),
  // tier 0'da donar ve claim edilebilecek premium ödül sayısı SIFIRDIR.
  // Oyuncu öder, hiçbir şey alamaz, ve hiçbir yerde bir hata görünmez.
  //
  // ⚠ Blok GÜVENLİ: `isProductBlocked` kapısı `purchase.service`te Apple
  // doğrulamasından ÖNCE duruyor ("D1 — ÖDEME ÖNCESİ") → ücret hiç oluşmaz.
  // Sonradan reddetmek "para alındı, mal yok"u ÜRETİRDİ; bu onu ÖNLER.
  // ⚠ Ve KAZANILMIŞ HAK ETKİLENMEZ: bu yalnız SATIŞI kapatır. Bitmiş sezonun
  // premium'unu ZATEN almış oyuncu ödüllerini claim etmeye devam eder
  // (arşiv claim yolu ayrı ve açık — "ALDIĞIN ŞERİT KAPANMAZ").
  const bitmisSezonlar = await prisma.seasonDefinition.findMany({
    where: { status: 'ENDED', premiumPackKey: { not: null } },
    select: { code: true, premiumPackKey: true },
  });
  for (const sdef of bitmisSezonlar) {
    const pack = await prisma.packDefinition.findUnique({
      where: { key: sdef.premiumPackKey! },
      select: { key: true, active: true, appleProductId: true },
    });
    if (!pack || !pack.active) continue; // zaten satılmıyor — doğru hâl
    violations.push({
      kind: 'YANLIŞ_SATIŞ',
      surface: 'seasonPremium',
      id: sdef.code,
      detail:
        `${pack.key} → sezon BİTTİ (ENDED) ama paket hâlâ active — satın alan oyuncu ` +
        `o sezonda artık HXP kazanamaz, tier 0'da donar ve HİÇBİR premium ödül claim edemez. ` +
        `Düzeltme: PackDefinition.active=false (kazanılmış premium'lar etkilenmez).`,
    });
    blockedPackKeys.add(pack.key);
    blockedProductIds.add(pack.appleProductId);
  }

  // ── C1.7 seasonWindow — SEZON DEVRİ (2026-08-16)
  //
  // KÖR NOKTA: yukarıdaki C1.5 yalnız ZATEN GÖRÜNÜR sezonlara bakıyor
  // (`active:true, status:'ACTIVE'`). Karanlığa devreden sezonu göremez.
  //
  // Mekanizma: `season-rollover.job` YALNIZ `status` yönetir — bitmiş sezonu
  // ENDED, penceresi gelmiş SCHEDULED sezonu ACTIVE yapar. `active` bayrağı
  // ise admin'in dark-launch kararıdır ve job ona DOKUNMAZ. `getActiveSeason`
  // dört kapılıdır (status ACTIVE + active true + pencere). Yani `active:false`
  // bir sezon devir gecesi ACTIVE olur ama oyuncuya GÖRÜNMEZ:
  // Highway Pass — kataloğun tek TEKRARLAYAN gelir hattı — sessizce kararır.
  // Sezon 1 tam olarak böyle kapandı: 61 ilerleme, 0 premium satış.
  //
  // Bu kural o sessizliği imkânsız kılar. İki hâl:
  //   A) ÖNGÖRÜLÜ — görünür sezon 7 gün içinde bitiyor ve ardılı `active:false`
  //      → ihlal BUGÜN yanar, devirden GÜNLER ÖNCE.
  //   B) GERÇEKLEŞMİŞ — penceresi şu anı kapsayan ACTIVE sezon `active:false`
  //      → karanlık zaten başlamış.
  // İkisi de tek bir boolean ile söner; kural düzeltmeyi de söyler.
  //
  // Hiç sezon yoksa kural SUSAR (sistem kullanımda değil — yanlış alarm,
  // kalkanı öldürür; RET düzeltmesinin dersi).
  const SEZON_DEVIR_UYARI_MS = 7 * 24 * 60 * 60 * 1000;
  const tumSezonlar = await prisma.seasonDefinition.findMany({
    // orderBy ZORUNLU: sırasız findMany'de "görünür sezon" seçimi rastgele
    // olur ve kalkan aynı veriye iki farklı cevap verebilir. Takvim işi,
    // takvim sırasıyla okunur.
    orderBy: { startsAt: 'asc' },
    // C1.8 (2026-08-17) — `premiumPackKey` eklendi: ardılın GÖRÜNÜRLÜĞÜ yetmez,
    // premium şeridinin SATILABİLİR olması da devirden önce kanıtlanmalı.
    select: {
      code: true,
      status: true,
      active: true,
      startsAt: true,
      endsAt: true,
      premiumPackKey: true,
    },
  });
  if (tumSezonlar.length > 0) {
    const simdi = new Date();
    const penceredeMi = (s: { startsAt: Date; endsAt: Date }, t: Date) =>
      s.startsAt <= t && s.endsAt > t;

    // B) karanlık BAŞLAMIŞ
    for (const s of tumSezonlar) {
      if (s.status === 'ACTIVE' && !s.active && penceredeMi(s, simdi)) {
        violations.push({
          kind: 'ÖLÜ_BUTON',
          surface: 'seasonWindow',
          id: s.code,
          detail:
            `sezon ACTIVE ve penceresi açık ama active=false → oyuncuya GÖRÜNMÜYOR; ` +
            `Highway Pass hattı KARANLIK. Düzeltme: SeasonDefinition.active=true`,
        });
      }
    }

    // ── 20.10 (2026-09-06) — YETİM DEDEKTÖRÜ KÖR KALMASIN ────────────────
    // `grantSeasonPremiumByPackKey` bir anahtarın sezon paketi olup olmadığını
    // YALNIZ `SEZON_PREMIUM_PACK_SONEKI`nden anlar. Eşleşen sezon yoksa:
    // sonek varsa → PurchaseIncident (borç deftere düşer), sonek yoksa →
    // SESSİZ return. Yani soneksiz bir `premiumPackKey`, o sezonun paketini
    // "normal paket" sınıfına düşürür ve seed/ASC uyuşmazlığında oyuncu öder,
    // premium açılmaz, HİÇBİR KAYIT OLUŞMAZ.
    //
    // ⚠ Bu bir stil kuralı DEĞİL: dedektör bu sözleşmeye YASLANIYOR. Kalkanın
    // "yanlış alarm kalkanı öldürür" dersiyle de çelişmez — `premiumPackKey`
    // NULL olan sezon (premium henüz kurulmamış) BİLİNÇLİ hâldir ve burada
    // ihlal SAYILMAZ; yalnız DOLU ama soneksiz anahtar yakalanır.
    for (const sezon of tumSezonlar) {
      if (!sezon.premiumPackKey) continue;
      if (sezon.premiumPackKey.endsWith(SEZON_PREMIUM_PACK_SONEKI)) continue;
      violations.push({
        kind: 'SEED_SAPMASI',
        surface: 'seasonWindow',
        id: sezon.code,
        detail:
          `premiumPackKey='${sezon.premiumPackKey}' '${SEZON_PREMIUM_PACK_SONEKI}' ile BİTMİYOR → ` +
          `yetim-paket dedektörü bu sezona KÖRDÜR: sezon satırı kaybolursa oyuncu öder, ` +
          `premium şerit açılmaz ve PurchaseIncident DOĞMAZ (sessiz kayıp geri gelir). ` +
          `Düzeltme: SeasonDefinition{code:${sezon.code}}.premiumPackKey = ` +
          `'${sezon.code}${SEZON_PREMIUM_PACK_SONEKI}' (PackDefinition.key ile birlikte)`,
      });
    }

    // A) karanlığa GİDİYOR
    const gorunur = tumSezonlar.find(
      s => s.status === 'ACTIVE' && s.active && penceredeMi(s, simdi),
    );
    if (gorunur) {
      const kalanMs = gorunur.endsAt.getTime() - simdi.getTime();
      if (kalanMs <= SEZON_DEVIR_UYARI_MS) {
        // Ardıl = takvimde SIRADAKİ sezon (tumSezonlar startsAt'e göre sıralı).
        // `status` BİLEREK bakılmıyor: ardıl bugün SCHEDULED'dır, devir gecesi
        // job onu ACTIVE yapar. Tek belirsiz bayrak `active`tir.
        //
        // ⚠ İLK YAZIMIN HATASI (aynı turda testle yakalandı): ardıl,
        // "bitiş ANINI KAPSAYAN sezon" diye aranıyordu (startsAt <= endsAt).
        // Bu, devrin MİLİSANİYE-TAM olmasını şart koşuyordu; seed iki sezonu
        // ayrı `Date.now()` çağrılarıyla yazdığında ardıl birkaç ms geç
        // başlıyor ve kalkan "ARDIL SEZON YOK" diye YANLIŞ alarm veriyordu.
        // Kalkanın yanlış alarmı kalkanı öldürür (RET düzeltmesinin dersi).
        // Doğru soru "tam mı yapışıyor" değil, "sıradaki sezon NE ve
        // aralarında BOŞLUK var mı".
        const DEVIR_TOLERANS_MS = 60_000; // saniyelik zamanlama gürültüsü boşluk değildir
        const ardil = tumSezonlar.find(
          s => s.code !== gorunur.code && s.endsAt > gorunur.endsAt,
        );
        const kalanGun = (kalanMs / 86_400_000).toFixed(1);
        if (!ardil) {
          violations.push({
            kind: 'ÖLÜ_BUTON',
            surface: 'seasonWindow',
            id: gorunur.code,
            detail:
              `sezon ${kalanGun} gün sonra bitiyor ve ARDIL SEZON YOK → devir gecesi ` +
              `Highway Pass hattı kararır. Düzeltme: ardıl sezon seed'lenir (scripts/seed-season-2.ts emsali)`,
          });
        } else if (!ardil.active) {
          violations.push({
            kind: 'ÖLÜ_BUTON',
            surface: 'seasonWindow',
            id: ardil.code,
            detail:
              `ardıl sezon ${kalanGun} gün sonra devralacak ama active=false → devir gecesi ` +
              `status ACTIVE olur, oyuncuya GÖRÜNMEZ. Düzeltme: SeasonDefinition{code:${ardil.code}}.active=true`,
          });
        } else {
          const boslukMs = ardil.startsAt.getTime() - gorunur.endsAt.getTime();
          if (boslukMs > DEVIR_TOLERANS_MS) {
            const boslukSaat = (boslukMs / 3_600_000).toFixed(1);
            violations.push({
              kind: 'ÖLÜ_BUTON',
              surface: 'seasonWindow',
              id: ardil.code,
              detail:
                `ardıl sezon hazır ama devirde ${boslukSaat} saatlik BOŞLUK var → o aralıkta ` +
                `hiçbir sezon görünmez. Düzeltme: ardıl startsAt, ${gorunur.code}.endsAt'e zincirlenir`,
            });
          }
        }

        // ── C1.8 ARDILIN PREMIUM ZİNCİRİ (2026-08-17)
        //
        // KALKANIN KÖR NOKTASI, BİR KATMAN DAHA DERİNDE. Yukarıdaki C1.7
        // ardılın GÖRÜNÜRLÜĞÜNÜ (`active`) ve takvim boşluğunu denetliyor;
        // C1.5 ise premium paket zincirini denetliyor ama YALNIZ
        // `status:'ACTIVE'` sezon için. Yani ardılın premium zinciri kırıksa
        // İKİ KURAL DA SUSAR: `/health` `clean` der ve kusur tam DEVİR
        // GECESİ — gelir hattının açılması gereken anda — ortaya çıkar.
        // Sezon 1 zaten bir kez sessiz sıfırla kapandı (61 ilerleme, 0 satış);
        // kalkan tam bunu tekrarlamasın diye yazıldı. Kapının iddiası
        // ("devirde gelir hattı yaşar") doğruladığından GÜÇLÜYDÜ.
        //
        // 🔴 EŞİK KARARI — NEDEN "null packKey" TEK BAŞINA İHLAL DEĞİL:
        // `premiumPackKey == null` BİLİNÇLİ bir hâl olabilir; sezon servisi
        // bunu yazıyor (`season.service.ts:260`: "premium henüz kurulmadıysa
        // PREMIUM şerit gizlenir"). Serbest-şeritli bir sezonu "bozuk"
        // ilan etmek kalkanın YANLIŞ ALARMI olur ve yanlış alarm kalkanı
        // öldürür (RET düzeltmesinin dersi, bu dosyada iki kez yazılı).
        //
        // Doğru soru şudur: **gelir hattı KAYBOLUYOR mu?** Yani BUGÜN premium
        // satılabilirken devirden sonra satılamaz hâle mi geliyor. Kural bu
        // yüzden REGRESYON-TABANLI: yalnız görünür sezonun premium'u VARSA
        // ardılın zinciri denetlenir. Özellik yokluğu değil, KAYIP yakalanır.
        if (gorunur.premiumPackKey && ardil) {
          if (!ardil.premiumPackKey) {
            violations.push({
              kind: 'ÖLÜ_BUTON',
              surface: 'seasonWindow',
              id: ardil.code,
              detail:
                `bugün premium ŞERİT satılabilir (${gorunur.code}) ama ardılın premiumPackKey'i YOK → ` +
                `devirden sonra Highway Pass gelir hattı KAYBOLUR. ` +
                `Düzeltme: SeasonDefinition{code:${ardil.code}}.premiumPackKey = '${ardil.code}__premium_pass'`,
            });
          } else {
            const ardilPack = await prisma.packDefinition.findUnique({
              where: { key: ardil.premiumPackKey },
            });
            if (!ardilPack || !ardilPack.active) {
              violations.push({
                kind: 'ÖLÜ_BUTON',
                surface: 'seasonWindow',
                id: ardil.code,
                detail:
                  `ardılın premiumPackKey ${ardil.premiumPackKey} → ${ardilPack ? 'paket PASİF' : 'PackDefinition YOK'}; ` +
                  `devir gecesi premium şerit ÖLÜ BUTON olur. ` +
                  `Düzeltme: paket seed'lenir ve active=true (scripts/activate-t0-packs.ts emsali)`,
              });
            } else if (!satilabilirUrunVar(ardilPack.appleProductId)) {
              // ⚠ BU KURAL `blockedPackKeys`e EKLEMEZ — ama bu "paket
              // bloklanmaz" DEMEK DEĞİLDİR ve ilk yorumum orada yanlıştı;
              // testim onu çürüttü. Gerçek iş bölümü:
              //   · C1.4 (packDefinition): aktif paket + satılabilir ürün yok
              //     → BUGÜN de ölü buton (paketi gösteren HER yüzeyde),
              //     sezondan bağımsız → ihlal YAZAR ve BLOKLAR.
              //   · C1.8 (burası): devir gecesine dair ÖNGÖRÜLÜ uyarı; blokla-
              //     mayı tekrarlamaz. Aynı kümeye iki kez yazmak, iki kuraldan
              //     biri silindiğinde sessizce koruma kaybetmek demektir.
              // İkisi ayrı kural, ayrı yüzey, ayrı gerekçe — test bunu çiviliyor.
              violations.push({
                kind: 'ÖLÜ_BUTON',
                surface: 'seasonWindow',
                id: ardil.code,
                detail:
                  `ardılın paketi ${ardilPack.appleProductId} → SATILABİLİR ÜRÜNÜ YOK ` +
                  `(StoreProduct eksik ya da ACTIVE değil); devir gecesi oyuncu ödeyemez. ` +
                  `Düzeltme: ASC ürünü yaratılır + StoreProduct ACTIVE`,
              });
            }
          }
        }
      }
    }
  }

  // ── C1.9 ABONELİK PLANI YÖNETİCİ ROLÜ ATAYAMAZ (2026-08-21) ───────────
  //
  // 🔴 Prod'da ölçüldü: `VIP Lifetime` planı `SUPER_ADMIN` atıyor.
  // BUGÜN canlı bir açık DEĞİL — planın `storeProduct`ı yok (satın alınamaz),
  // onu tutan abonelik 0, SUPER_ADMIN'i olan kullanıcı 0.
  //
  // AMA YOL AÇIK: o plana bir `storeProduct` bağlandığı gün, bir SATIN ALMA
  // bir SÜPER YÖNETİCİ üretir — `purchaseSubscription` planın
  // `roleToAssignId`ini rolün NE OLDUĞUNA bakmadan `userRole.upsert` ediyor.
  //
  // Kural neden BURADA: bu bir VERİ yanlışıdır, kod yanlışı değil — seed'den
  // ya da elle bir UPDATE'ten gelir. Testler test veritabanına bakar; kalkan
  // PROD'a bakar. Bir yapılandırma değişmezinin gerçek evi burasıdır.
  //
  // ⚠ Kalkan RAPOR EDER, veriyi DEĞİŞTİRMEZ: rol atamasını düzeltmek bir
  // prod veri kararıdır ve Reader'ındır.
  // ── C1.10 SEED ↔ PROD SAPMASI (2026-08-25) ────────────────────────────
  //
  // 🔴 ÖLÇÜLDÜ (prod, salt-okur): `VIP Lifetime` planı seed'de
  //    `tierLevel: 99`, PROD'da **tierLevel 2**. Rol düzelmiş (USER) ama
  //    tierLevel sapması DURUYOR.
  //
  // KÖK NEDEN — ve bu C1.9'un yorumundan DAHA DERİN: seed'in sapma onarımı
  // `774b262`te yazıldı, o commit prod'a DEPLOY EDİLDİ, ama
  // `scripts/deploy.sh` **seed'i KOŞMUYOR** (yalnız `prisma migrate deploy`).
  // Yani onarım kodu var, ÇALIŞMA YOLU YOK — mekanizma yazıldı, hiç koşmadı.
  // C1.9 "seed'den ya da elle bir UPDATE'ten gelir" diyordu; ölçüm üçüncü
  // bir yol gösterdi: **seed hiç koşmadığı için ESKİ DEĞER YAŞIYOR**.
  //
  // ⚠ Kalkan RAPOR EDER, veriyi DEĞİŞTİRMEZ (C1.9 ile aynı sınır).
  // ⚠ Tek kaynak: `SUBSCRIPTION_PLAN_SEEDS` — kalkan kendi kopyasını
  //    taşımaz; iki kopya bu deponun ölçülmüş ayrışma kusurudur.
  for (const beklenen of SUBSCRIPTION_PLAN_SEEDS) {
    const canli = await prisma.subscriptionPlan.findUnique({
      where: { id: beklenen.id },
      select: { name: true, tierLevel: true },
    });
    if (!canli) continue; // yokluk ayrı bir kural (plan hiç seed'lenmemiş)
    if (canli.tierLevel !== beklenen.tierLevel) {
      violations.push({
        kind: 'SEED_SAPMASI',
        surface: 'subscriptionPlan',
        id: beklenen.id,
        detail:
          `"${beklenen.name}" tierLevel ${canli.tierLevel} ≠ seed ${beklenen.tierLevel} — ` +
          'seed sapma onarımı KODDA var ama `deploy.sh` seed\'i koşmuyor ' +
          '(yalnız `prisma migrate deploy`). Ya deploy hattına seed eklenir ya da ' +
          'düzeltme bir migration olarak yazılır (bu deponun kendi deseni: ' +
          'UPDATE taşıyan 3 migration emsali var).',
      });
    }
  }

  const YONETICI_ROLLERI = ['SUPER_ADMIN', 'ADMIN'];
  const adminPlanlar = await prisma.subscriptionPlan.findMany({
    where: { roleToAssign: { name: { in: YONETICI_ROLLERI } } },
    select: {
      name: true,
      tierLevel: true,
      storeProductId: true,
      roleToAssign: { select: { name: true } },
    },
  });
  for (const pl of adminPlanlar) {
    // ⚠ ULAŞILABİLİRLİK DİSİPLİNİ — bu kural İLK YAZIMDA fazla bağırıyordu
    // ve kendi kuralımı çiğniyordu: kalkanın DİĞER tüm ihlalleri "bir oyuncu
    // BUGÜN buna dokunabilir" anlamına gelir. Ulaşılamayan bir yapılandırmayı
    // aynı kovaya koymak `count`u iki farklı şeyin karışımı yapar ve
    // `/health`i süresiz kırmızıda tutar — *"kalıcı degraded bir sinyali
    // gürültüye çevirir ve bir sonraki GERÇEK ihlal onun içinde kaybolur."*
    //
    // Ayrım tek soruda: plan SATIN ALINABİLİR Mİ?
    //   · storeProduct VAR  → bir satın alma süper yönetici üretir → İHLAL
    //   · storeProduct YOK  → bugün kimse geçemez → GÖRÜNÜR ama kırmızı DEĞİL
    // Gizlemek ile önceliklendirmek farklı şeylerdir; ikincisi yapılıyor.
    if (pl.storeProductId) {
      violations.push({
        kind: 'AYRICALIK_YÜKSELTME',
        surface: 'subscriptionPlan',
        id: pl.name,
        detail:
          `${pl.name} (tier ${pl.tierLevel}) → ${pl.roleToAssign?.name} rolü atıyor ` +
          've SATIN ALINABİLİR: bir satın alma SÜPER YÖNETİCİ üretir',
      });
    } else {
      logger.warn('storefront.privilegeConfig.unreachable', {
        plan: pl.name,
        tierLevel: pl.tierLevel,
        role: pl.roleToAssign?.name,
        why:
          'Plan admin rolü atıyor ama storeProduct YOK → bugün satın alınamaz. ' +
          'Bir storeProduct bağlandığı gün bu bir AYRICALIK_YÜKSELTME ihlali olur.',
      });
    }
  }

  // ── C1.10 KODA GÖMÜLÜ TESLİM SABİTLERİ (2026-08-21) ────────────────────
  //
  // 🔴 KALKANIN EN ESKİ KÖR NOKTASI. `collectItemCodes` yalnız JSON içindeki
  // `itemCode` alanlarını topluyor — yani VERİDE yazan kodları. Ama teslim
  // yolunun bir kısmı item'ı KODDA sabit adla arıyor:
  //
  //   purchase.service.ts        → where: { itemCode: 'GOLD' }
  //                                bulamazsa: HttpError(500, 'GOLD item not found')
  //   subscription-grant.service → addUserItemByCode(tx, userId, 'REFINEMENT_BOOST_SCROLL', …)
  //
  // Bu kodlardan biri prod'da silinir ya da pasifleşirse kalkan SESSİZ kalır,
  // `/health` "clean" der ve kusur ÖDEME ALINDIKTAN SONRA 500 olarak patlar.
  // Bu, bu deponun en pahalı sınıfının ta kendisi: *para alındı, ürün yok.*
  //
  // ⚠ LİSTE ELLE YAZILI AMA ELLE BAKIMLI DEĞİL: `tests/purchase/teslim-sabitleri.test.ts`
  // kaynağı tarar ve teslim yolunda geçen HER sabit kodun bu listede olduğunu
  // doğrular. Yeni bir sabit eklenip listeye yazılmazsa o test kırılır —
  // "kapsamı elle yazma, türet ve SAY" dersinin uygulaması.
  //
  // Ölçüm günü (2026-08-21) prod'da 7/7 ACTIVE idi; yani bu kural bir kusuru
  // KAPATMIYOR, bir KÖR NOKTAYI kapatıyor.
  const eksikSabitler: string[] = [];
  const sabitKayitlar = await prisma.item.findMany({
    where: { itemCode: { in: [...TESLIM_SABIT_ITEM_KODLARI] } },
    select: { itemCode: true, status: true },
  });
  const sabitHarita = new Map(sabitKayitlar.map(i => [i.itemCode, i.status]));
  for (const kod of TESLIM_SABIT_ITEM_KODLARI) {
    const durum = sabitHarita.get(kod);
    if (durum === undefined) {
      violations.push({
        kind: 'TESLİM_EDİLEMEZ',
        surface: 'teslimSabiti',
        id: kod,
        detail:
          `${kod} Item tablosunda YOK — teslim yolu onu KODDA sabit adla arıyor; ` +
          'satın alma tamamlanır, teslim 500 ile patlar',
      });
      eksikSabitler.push(kod);
    } else if (durum !== 'ACTIVE') {
      violations.push({
        kind: 'TESLİM_EDİLEMEZ',
        surface: 'teslimSabiti',
        id: kod,
        detail: `${kod} durumu ${durum} — teslim yolu ACTIVE bekliyor`,
      });
      eksikSabitler.push(kod);
    }
  }
  // 🔴 VAKUM KORUMASI: sorgu hiç satır döndürmediyse "hepsi eksik" demek de
  // "hepsi sağlam" demek kadar yanlıştır — tablo okunamıyor olabilir.
  if (sabitKayitlar.length === 0 && TESLIM_SABIT_ITEM_KODLARI.length > 0) {
    logger.warn('storefront.teslimSabitleri.hicSatirYok', {
      aranan: TESLIM_SABIT_ITEM_KODLARI.length,
      why: 'Item tablosu okunamamış olabilir — ihlaller güvenilmez.',
    });
  }

  // ── C1.6 topUp (YENİ yüzey — bugüne dek hiç kapsanmıyordu)
  const topups = await prisma.topUp.findMany({
    include: { storeProduct: { select: { appleProductId: true, productType: true, status: true } } },
  });
  for (const tu of topups) {
    if (tu.storeProduct.productType === 'SUBSCRIPTION') {
      violations.push({
        kind: 'YANLIŞ_SATIŞ',
        surface: 'topUp',
        id: tu.id,
        detail: `${tu.storeProduct.appleProductId} ABONELİK ürünü — topup tek-seferliktir`,
      });
      blockedTopupIds.add(tu.id);
    } else if (tu.storeProduct.status !== 'ACTIVE') {
      violations.push({
        kind: 'ÖLÜ_BUTON',
        surface: 'topUp',
        id: tu.id,
        detail: `${tu.storeProduct.appleProductId} → ürün aktif değil`,
      });
      blockedTopupIds.add(tu.id);
    }
  }

  // ── C2 tierGrant — abonelik grant'ı bu veritabanında teslim edilebilir mi
  const seasonTiers = await prisma.seasonRewardTier.findMany({
    where: { season: { active: true, status: 'ACTIVE' } },
    select: { id: true, tier: true, track: true, itemsJson: true },
  });
  for (const st of seasonTiers) {
    const codes = new Set<string>();
    collectItemCodes(st.itemsJson, codes);
    for (const code of codes) {
      if (!itemCodes.has(code)) {
        violations.push({
          kind: 'TESLİM_EDİLEMEZ',
          surface: 'tierGrant',
          id: `season-tier-${st.tier}-${st.track}`,
          detail: `sezon tier item'ı üretimde YOK: ${code}`,
        });
      }
    }
  }
  // BUG-AVI 1 (2026-08-09) — canlı/planlı ETKİNLİK ödül konfigleri de
  // teslim edilebilirlik taramasına girer: rewardConfig'te üretimde olmayan
  // itemCode, settlement anında grant'i düşürür (artık SETTLING'de kalır
  // ama kök neden BURADA, açılıştan görünmeli).
  const liveEvents = await prisma.liveEvent.findMany({
    where: { active: true, status: { in: ['SCHEDULED', 'ACTIVE', 'SETTLING'] } },
    select: { code: true, rewardConfigJson: true },
  });
  for (const ev of liveEvents) {
    const codes = new Set<string>();
    collectItemCodes(ev.rewardConfigJson, codes);
    for (const code of codes) {
      if (!itemCodes.has(code)) {
        violations.push({
          kind: 'TESLİM_EDİLEMEZ',
          surface: 'tierGrant',
          id: `live-event-${ev.code}`,
          detail: `etkinlik ödül item'ı üretimde YOK: ${code} (settlement'ta grant düşer)`,
        });
      }
    }
  }

  for (const [tier, bundle] of Object.entries(TIER_GRANTS)) {
    const codes = new Set<string>();
    collectItemCodes(bundle, codes);
    for (const code of codes) {
      if (!itemCodes.has(code)) {
        violations.push({
          kind: 'TESLİM_EDİLEMEZ',
          surface: 'tierGrant',
          id: `subscription-tier-${tier}`,
          detail: `TIER_GRANTS item'ı üretimde YOK: ${code} (grant tx'i ödeme sonrası patlar)`,
        });
        // İlgili SATILIK planın ürünü de kapıya girer: parası alınıp hiçbir
        // şey teslim edilmeyecek bir abonelik hiç teklif edilmemelidir.
        const plan = plans.find(
          p => p.tierLevel === Number(tier) && p.storeProduct && p.duration !== 'LIFETIME',
        );
        if (plan?.storeProduct) blockedProductIds.add(plan.storeProduct.appleProductId);
      }
    }
  }

  // ── UZLAŞTIRMA — İKİ KÜMENİN ASİMETRİSİ (2026-08-28) ──────────────────────
  //
  // 🔴 KALKANIN KENDİ KURALINDA BİR ASİMETRİ VARDI ve üç yüzey ondan etkileniyordu.
  //
  // Paket ihlallerinin HEPSİ iki kümeye BİRLİKTE yazıyor (`blockedPackKeys` +
  // `blockedProductIds`). Ama iki ihlal yalnız ÜRÜN düzeyinde doğuyor ve pack
  // anahtarını hiç görmüyor:
  //   · C1.x  AKTİF ürün fiyatı 0        (yukarıda, `activeProducts` döngüsü)
  //   · tierGrant  eksik item → planın ürünü
  //
  // Sonuç: o ürüne bağlı bir `PackDefinition` için `isProductBlocked` TRUE ama
  // `isPackBlocked` **FALSE** olabiliyordu. Yalnız anahtara bakan yüzeyler
  // (`purchase.controller` liste süzgeci · `season.premiumPurchasable`) o
  // paketi **ÇİZİYORDU**. Ödeme kapısı iki kapıyı da okuduğu için para
  // alınmıyordu — yani kusur ÖLÜ BUTON olarak, sessizce yaşıyordu.
  //
  // ⚠ Ve bu, `season.service`in kendi yazdığı dersin ikizi: *"bir şeyin
  // engellenmemiş olması satılabilir olduğu anlamına gelmez — engellenmemiş
  // olabilir çünkü hiç bakılmamıştır."*
  //
  // ⇒ Kural ÇAĞRI YERLERİNDE tekrarlanmaz ([[feedback_muhur_kapsami_tiptir]]:
  //   dört yerde elle yazılan bir kapı bir gün ayrışır). Asimetri KAYNAĞINDA
  //   kapanır: bir paketin ürünü engelliyse paketin ANAHTARI da engellidir.
  //   Böylece tek kapıya bakan her yüzey aynı anda düzelir.
  for (const k of packs) {
    if (blockedProductIds.has(k.appleProductId)) blockedPackKeys.add(k.key);
  }

  return { violations, ranAt: now, blockedPackKeys, blockedProductIds, blockedCaravanItemIds, blockedTopupIds };
}

// ── Bellek durumu (boot tespit eder, çalışma zamanı okur) ────────────────

let current: StorefrontAuditResult | null = null;

export function getStorefrontAudit(): StorefrontAuditResult | null {
  return current;
}

export function isStorefrontDegraded(): boolean {
  return (current?.violations.length ?? 0) > 0;
}

/** D1 — ödeme öncesi kapıların soruları (küme yoksa AÇIK: kalkan arıza
 * yaptığında satışı durdurmayız — kalkanın kendisi tek hata noktası olamaz). */
/**
 * TESLİM EDİLEBİLİR ÜRÜN — kalkanın C1.1/C1.6 kurallarının **SORGU** karşılığı.
 *
 * `CaravanItem` ve `TopUp` şekilli yüzeyler blokeyi bellek kümesinden değil
 * SORGUDAN süzer (liste zaten DB'den geliyor; id kümesiyle süzmek N+1 üretir).
 * Kural üç yerde kullanılıyordu ve **elle yazılıyordu** — üçüncüsü
 * (`events.service` etkinlik paketleri) yazılmayı unutmuştu ve hiç süzmüyordu.
 *
 * ⇒ Parça TEK YERDE ([[feedback_muhur_kapsami_tiptir]]); üç yüzey de bunu
 *   import eder. Kopyalanan kural bir gün ayrışır.
 *
 * ⚠ İki koşul, iki AYRI ihlal sınıfı:
 *   `status !== 'ACTIVE'`         → ÖLÜ_BUTON (satılamaz ürüne giden düğme)
 *   `productType === SUBSCRIPTION` → YANLIŞ_SATIŞ (Product ID KALICI yanar)
 */
export const TESLIM_EDILEBILIR_URUN = {
  status: 'ACTIVE',
  productType: { not: 'SUBSCRIPTION' },
} as const;

/**
 * Bir PACK yüzeyi oyuncuya ÇİZİLEBİLİR mi — **iki kapı, tek soru**.
 *
 * `isPackBlocked` tek başına yetmiyordu (yukarıdaki uzlaştırma notu). Bugün
 * uzlaştırma sayesinde anahtar tek başına da doğru cevabı veriyor, ama
 * çağıranın hangi kapıya bakacağını HATIRLAMASI gerekmesin diye tek soru
 * bırakılıyor: elde `appleProductId` varsa o da sorulur.
 */
export function packYuzeyiCizilebilir(
  pack: { key: string; appleProductId?: string | null } | null | undefined,
): boolean {
  if (!pack) return false;
  if (isPackBlocked(pack.key)) return false;
  if (pack.appleProductId && isProductBlocked(pack.appleProductId)) return false;
  return true;
}

export function isPackBlocked(packKey: string): boolean {
  return current?.blockedPackKeys.has(packKey) ?? false;
}
export function isProductBlocked(appleProductId: string): boolean {
  return current?.blockedProductIds.has(appleProductId) ?? false;
}
export function isCaravanItemBlocked(id: string): boolean {
  return current?.blockedCaravanItemIds.has(id) ?? false;
}
export function isTopupBlocked(id: string): boolean {
  return current?.blockedTopupIds.has(id) ?? false;
}

export async function refreshStorefrontGuard(reason: string): Promise<void> {
  try {
    const result = await runStorefrontAudit();
    current = result;
    if (result.violations.length > 0) {
      logger.warn('storefrontGuard.violations', {
        reason,
        count: result.violations.length,
        violations: result.violations.map(v => `[${v.kind}] ${v.surface}/${v.id}: ${v.detail}`),
      });
    } else {
      logger.info('storefrontGuard.clean', { reason });
    }
  } catch (error) {
    // Kalkan arızası satışı DURDURMAZ (küme eski hâlinde kalır) ama sessiz
    // de değildir.
    logger.error('storefrontGuard.audit_failed', {
      reason,
      error: String((error as Error)?.message ?? error),
    });
  }
}

/** Boot bağlantısı: ilk koşu + 15dk cron. process.exit ASLA. */
export function startStorefrontGuard(): void {
  void refreshStorefrontGuard('boot');
  cron.schedule('*/15 * * * *', () => {
    void refreshStorefrontGuard('cron');
  });
}

/** Testler bellek durumunu deterministik kurabilsin (yalnız test). */
export function __setStorefrontAuditForTest(result: StorefrontAuditResult | null): void {
  current = result;
}
