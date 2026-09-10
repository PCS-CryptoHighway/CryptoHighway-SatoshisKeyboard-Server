/**
 * KERVAN RAFI SEED — kuru koşu varsayılan, `--yaz` ile idempotent yazım.
 * (motor:caravan-icerik-girisi · PARK-PROD · 2026-09-10)
 *
 * ═══ NE YAPAR ════════════════════════════════════════════════════════════
 * `CaravanItem` rafını (Terminal › CARAVAN, iOS `TerminalCaravanView`)
 * MEVCUT `StoreProduct` + MEVCUT `Item` kataloğundan TÜRETİR. Uydurma ürün
 * yok, uydurma sanat yok (§8.14): raf yalnız veritabanında ve App Store
 * Connect'te (ASC) ZATEN var olan şeylerden kurulur.
 *
 *   varsayılan  → KURU KOŞU: kararları ve satırları basar, HİÇBİR ŞEY YAZMAZ
 *   --yaz       → kabul edilen satırları idempotent yazar (ikinci koşu no-op)
 *
 * ═══ NİYE BİR "KURAL MOTORU", NİYE DÜZ BİR LİSTE DEĞİL ══════════════════
 * Bir caravan satırı üç şeyi birbirine bağlar: bir Apple ürün kimliği
 * (`StoreProduct.appleProductId`), teslim edilecek bir `Item` ve bir takvim.
 * Ölçüldü (2026-09-10, kod okumasıyla):
 *   · iOS `CaravanViewModel.buyItem` → StoreKit `purchase(product)`: Apple'ın
 *     ödeme levhası ASC'deki ÜRÜN ADINI basar ("Gold 1,000", "Starter Pack").
 *   · Sunucu `purchase.service` ITEM yolu → `addItemToUser(...)`: **1 adet**
 *     Item teslim eder — Gold miktarı ya da paket içeriği DEĞİL.
 *   · iOS `IAPManager.notifyBackend`: `com.cryptohighway.pack.` öneki her
 *     zaman PAKET yoluna, `com.cryptohighway.sub.` öneki ABONELİK yoluna
 *     gider; kalan ürünlerde `appleProductId → (tip, backendId)` haritası
 *     tek anahtarlıdır — aynı ürün kimliği hem TOPUP hem ITEM olamaz.
 * Yani "Chaos Blade'i gold_tier_1'e bağla" gibi bir satır oyuncuya levhada
 * "Gold 1,000 — $0.99" gösterip 1 adet kılıç teslim ederdi: SESSİZ KAYIP
 * (ağırlık merdiveni 1) ve İDDİA YANLIŞLIĞI (2). Böyle bir satır bu betikten
 * ÇIKAMAZ — kural olarak reddedilir ve reddi gerekçesiyle basılır.
 *
 * ═══ BAĞLAMA SÖZLEŞMESİ (tek kural) ═════════════════════════════════════
 * Bir `StoreProduct` yalnız şu biçimde bir Apple ürün kimliği taşıyorsa rafa
 * girer:      com.cryptohighway.item.<itemCode küçük harf>
 * ve o `itemCode` katalogda ACTIVE bir `Item` ise. Levha o zaman tam olarak
 * teslim edilen şeyi söyler (ürün adı ASC'de o item'ın adıdır) ve iOS
 * yönlendirmesi çakışmaz (önek ne pack ne sub; harita anahtarı tekil).
 *
 * ═══ KURALLAR — her biri koşar, her ret gerekçesiyle basılır ════════════
 *  K1 ASC        appleProductId ASC listesinde olmalı (storekit dosyası
 *                ya da `--asc-liste`). ASC'de olmayan kimlik YAZILMAZ.
 *  K2 TESLİM     `storefront-guard.TESLIM_EDILEBILIR_URUN` sorgusundan
 *                geçmeli (status ACTIVE · abonelik değil). Kopya kural yok;
 *                kalkanın kendi sorgusu kullanılır.
 *  K3 GOLD RAYI  Ürünün `TopUp` satırı varsa RET (levha Gold miktarı der,
 *                ITEM yolu 1 adet verir; iOS harita anahtarı çakışır).
 *  K4 PAKET YOLU Ürünün `PackDefinition` satırı varsa ya da kimliği
 *                `com.cryptohighway.pack.`/`.sub.` ile başlıyorsa RET
 *                (iOS bu önekleri caravan yoluna hiç sokmaz; tek-alım).
 *  K5 SÖZLEŞME   Kimlik `com.cryptohighway.item.<code>` biçiminde olmalı
 *                ve `<code>` ACTIVE bir Item'a çözülmeli. Çözülmüyorsa
 *                teslim edilecek şey BİLİNMİYOR demektir; uydurulmaz.
 *  K6 TR PARİTE  Item açıklamasının TR çevirisi `ContentTranslation`
 *                (ITEM · description · tr) satırında olmalı. Ad çevrilmez
 *                ([K] yasası, content-translation.seed.ts).
 *  K7 DİL        Ad/açıklama (EN+TR) kıtlık-aciliyet dili taşıyamaz
 *                (`ACILIYET_KALIPLARI`). Fiyat TEKTİR: `StoreProduct.
 *                defaultPrice` — çapa, üstü çizili, "indirim" yok.
 *  K8 PENCERE    startsAt = koşu gününün UTC gece yarısı (`--baslangic`
 *                ile sabitlenebilir), endsAt = +`--gun` (varsayılan 365).
 *                Şema kuralı: en az 1 gün. Sayaç/aciliyet metni yok;
 *                pencere gerçektir, biter, `caravan.job` statüyü çevirir.
 *  K9 ÇAKIŞMA    Aynı ürün için SCHEDULED/ACTIVE ve pencereyle kesişen bir
 *                satır zaten varsa: aynı item ise MEVCUT (no-op), farklı
 *                item ise RET (`caravan.item.rules` noOverlap paritesi).
 *
 * ═══ VAKUM ═══════════════════════════════════════════════════════════════
 * 0 kabul = başarı DEĞİL. Betik `🔴 VAKUM` basar ve 3 ile çıkar — kuru
 * koşuda da, `--yaz`da da. Bugünün ASC kataloğunda `com.cryptohighway.item.`
 * kimliği YOK (gold_tier_* · pack.* · sub.*); bu yüzden bugün dürüst sayı
 * 0'dır ve betik bunu söyler. Raf, ASC'de item başına ürün açıldığı gün
 * (READER-EL / ASC kapısı) kendiliğinden dolar — kod değişmeden.
 *
 * Kullanım:
 *   npx tsx scripts/seed-caravan-rafi.ts                      # kuru
 *   npx tsx scripts/seed-caravan-rafi.ts --yaz                # yazar
 *   npx tsx scripts/seed-caravan-rafi.ts --gun 90 --baslangic 2026-09-15
 *   npx tsx scripts/seed-caravan-rafi.ts --asc-liste /tmp/asc.json
 * Çıkış: 0 tamam · 2 kullanım/ASC listesi yok · 3 VAKUM (0 kabul)
 *
 * Nöbet: tests/caravan/kervan-rafi-seed.test.ts
 * Mutasyon: tools/plan/kanit/mutasyon_kervan_rafi.py
 */
import fs from 'fs';
import path from 'path';
import { CaravanItemStatus, Prisma } from '@prisma/client';
import prisma from '../src/core/config/db';
import { iosRepoKoku } from '../src/test-support/ios-repo';
import { resolveCaravanItemStatus } from '../src/features/caravan/item/caravan.item.status';
import { TESLIM_EDILEBILIR_URUN, runStorefrontAudit } from '../src/features/purchase/storefront-guard';

/** Bağlama sözleşmesi — K5. Tek yerde. */
export const ITEM_URUN_ONEKI = 'com.cryptohighway.item.';

/** iOS `IAPManager.notifyBackend`in caravan yoluna hiç sokmadığı önekler — K4. */
export const YOL_DISI_ONEKLER = ['com.cryptohighway.pack.', 'com.cryptohighway.sub.'] as const;

/** Varsayılan pencere (gün). Gerçek bir pencere; sayaç çizdirmez. */
export const VARSAYILAN_PENCERE_GUN = 365;

/** Çıkış kodları. */
export const CIKIS = { TAMAM: 0, KULLANIM: 2, VAKUM: 3 } as const;

/**
 * K7 — kıtlık/aciliyet/çapa dili. Yorum değil, KOD: raf metnine girecek her
 * dize buradan geçer. Liste yalnız GENİŞLER.
 */
export const ACILIYET_KALIPLARI: ReadonlyArray<RegExp> = [
  /last\s+chance/i,
  /limited[\s-]*time/i,
  /only\s+\d+\s+left/i,
  /\bhurry\b/i,
  /count\s*down/i,
  /ends?\s+soon/i,
  /don'?t\s+miss/i,
  /act\s+now/i,
  /sold\s+out/i,
  /flash\s+sale/i,
  /%\s*off\b/i,
  /\bdiscount/i,
  /\bwas\s+\$/i,
  /son\s+şans/i,
  /sınırlı\s+süre/i,
  /geri\s+sayım/i,
  /\bacele\b/i,
  /kaçırma/i,
  /tükendi/i,
  /sadece\s+\d+\s+kaldı/i,
  /indirim/i,
];

export const aciliyetVarMi = (metin: string | null | undefined): RegExp | null => {
  if (!metin) return null;
  for (const k of ACILIYET_KALIPLARI) if (k.test(metin)) return k;
  return null;
};

export type Karar = 'KABUL' | 'RET' | 'MEVCUT';

export type RafKarari = {
  appleProductId: string;
  storeProductId: string;
  productType: string;
  productStatus: string;
  fiyat: string; // "4.99 USD" — tam sayı, tek fiyat
  itemCode: string | null;
  itemId: string | null;
  adEN: string | null;
  aciklamaEN: string | null;
  aciklamaTR: string | null;
  startsAt: Date;
  endsAt: Date;
  status: CaravanItemStatus;
  karar: Karar;
  sebep: string[];
  /** MEVCUT ise kesişen satırın id'si. */
  mevcutId?: string;
};

/** Rafta ZATEN duran bir satır — kalkanın KENDİ hükmüyle (kopya kural yok). */
export type RafSatiri = {
  id: string;
  itemCode: string;
  appleProductId: string;
  productType: string;
  status: string;
  startsAt: Date;
  endsAt: Date;
  /** 'GEÇER' ya da 'ENGELLİ (YANLIŞ_SATIŞ)' gibi — `runStorefrontAudit` söyler. */
  kalkan: string;
};

export type RafPlani = {
  simdi: Date;
  ascKaynak: string;
  ascSayisi: number;
  urunSayisi: number;
  kararlar: RafKarari[];
  kabul: RafKarari[];
  mevcut: RafKarari[];
  raf: RafSatiri[];
};

export type PlanSecenekleri = {
  simdi?: Date;
  baslangic?: Date;
  gun?: number;
  ascListesi?: string[];
  ascKaynak?: string;
};

// ── ASC listesi ────────────────────────────────────────────────────────────

/** `.storekit` dosyasındaki tüm ürün kimlikleri (tüketilebilir + paket + abonelik). */
export const storekitKimlikleri = (dosya: string): string[] => {
  const d = JSON.parse(fs.readFileSync(dosya, 'utf8')) as {
    products?: Array<{ productID?: string }>;
    nonRenewingSubscriptions?: Array<{ productID?: string }>;
    subscriptionGroups?: Array<{ subscriptions?: Array<{ productID?: string }> }>;
  };
  const out = new Set<string>();
  for (const p of d.products ?? []) if (p.productID) out.add(p.productID);
  for (const p of d.nonRenewingSubscriptions ?? []) if (p.productID) out.add(p.productID);
  for (const g of d.subscriptionGroups ?? []) for (const s of g.subscriptions ?? []) if (s.productID) out.add(s.productID);
  return [...out].sort();
};

/** iOS deposundaki storekit dosyası — bulunamazsa `null` (uydurulmaz). */
export const storekitYolu = (): string | null => {
  const kok = iosRepoKoku();
  if (!kok) return null;
  const yol = path.join(kok, 'CryptoHighway', 'CryptoHighway.storekit');
  return fs.existsSync(yol) ? yol : null;
};

// ── Yardımcılar ────────────────────────────────────────────────────────────

const utcGeceYarisi = (d: Date): Date =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));

const gunEkle = (d: Date, gun: number): Date => new Date(d.getTime() + gun * 24 * 60 * 60 * 1000);

/** Fiyat tam yazılır: "4.99 USD". Kısaltma yok, çapa yok. */
const fiyatMetni = (p: { defaultPrice: number; defaultPriceCurrency: string }): string =>
  `${p.defaultPrice.toFixed(2)} ${p.defaultPriceCurrency}`;

/** `com.cryptohighway.item.<code>` → `<code>` (küçük harf); değilse null. */
export const sozlesmeKodu = (appleProductId: string): string | null => {
  if (!appleProductId.startsWith(ITEM_URUN_ONEKI)) return null;
  const kod = appleProductId.slice(ITEM_URUN_ONEKI.length).trim();
  return kod.length > 0 ? kod.toLowerCase() : null;
};

// ── Plan ───────────────────────────────────────────────────────────────────

/**
 * Rafı PLANLAR — okur, karar verir, döner. YAZMAZ.
 * Her ürün için K1–K9 sırayla koşar; ilk ret sebebi kararı belirler ama
 * diğer retler de toplanır (dürüst tablo: bir ürün üç sebeple de reddedilebilir).
 */
export const planla = async (sec: PlanSecenekleri = {}): Promise<RafPlani> => {
  const simdi = sec.simdi ?? new Date();
  const gun = sec.gun ?? VARSAYILAN_PENCERE_GUN;
  if (!Number.isInteger(gun) || gun < 1) throw new Error(`--gun en az 1 olmalı (verilen: ${gun})`);
  const startsAt = utcGeceYarisi(sec.baslangic ?? simdi);
  const endsAt = gunEkle(startsAt, gun);

  let ascListesi = sec.ascListesi;
  let ascKaynak = sec.ascKaynak ?? '--asc-liste';
  if (!ascListesi) {
    const yol = storekitYolu();
    if (!yol) throw new Error('ASC listesi yok: storekit dosyası bulunamadı ve --asc-liste verilmedi.');
    ascListesi = storekitKimlikleri(yol);
    ascKaynak = yol;
  }
  const asc = new Set(ascListesi);

  const [urunler, teslimEdilebilir, topuplar, paketler] = await Promise.all([
    prisma.storeProduct.findMany({ orderBy: { appleProductId: 'asc' } }),
    prisma.storeProduct.findMany({ where: TESLIM_EDILEBILIR_URUN, select: { id: true } }),
    prisma.topUp.findMany({ select: { storeProductId: true } }),
    prisma.packDefinition.findMany({ select: { appleProductId: true } }),
  ]);
  const teslimKumesi = new Set(teslimEdilebilir.map(u => u.id));
  const topupUrunleri = new Set(topuplar.map(t => t.storeProductId));
  const paketUrunleri = new Set(paketler.map(p => p.appleProductId));

  const kararlar: RafKarari[] = [];
  for (const u of urunler) {
    const sebep: string[] = [];
    const k: RafKarari = {
      appleProductId: u.appleProductId,
      storeProductId: u.id,
      productType: u.productType,
      productStatus: u.status,
      fiyat: fiyatMetni(u),
      itemCode: null,
      itemId: null,
      adEN: null,
      aciklamaEN: null,
      aciklamaTR: null,
      startsAt,
      endsAt,
      status: resolveCaravanItemStatus({ startsAt, endsAt, now: simdi }),
      karar: 'RET',
      sebep,
    };

    // K1 ASC
    if (!asc.has(u.appleProductId)) sebep.push('K1 ASC_DISI: appleProductId ASC listesinde yok');
    // K2 TESLİM (kalkanın kendi sorgusu)
    if (!teslimKumesi.has(u.id)) {
      sebep.push(`K2 TESLIM_EDILEMEZ: status=${u.status} productType=${u.productType} (kalkan sorgusu geçmedi)`);
    }
    // K3 GOLD RAYI
    if (topupUrunleri.has(u.id)) {
      sebep.push('K3 GOLD_RAYI: ürün bir TopUp — levha Gold miktarı söyler, ITEM yolu 1 adet teslim eder; iOS route haritası çakışır');
    }
    // K4 PAKET/ABONELİK YOLU
    if (paketUrunleri.has(u.appleProductId)) {
      sebep.push('K4 PAKET_YOLU: ürün bir PackDefinition — iOS paket yoluna yönlendirir, tek-alım');
    }
    for (const onek of YOL_DISI_ONEKLER) {
      if (u.appleProductId.startsWith(onek)) {
        sebep.push(`K4 YOL_DISI_ONEK: '${onek}' öneki iOS'ta caravan yoluna hiç girmez`);
        break;
      }
    }
    // K5 SÖZLEŞME
    const kod = sozlesmeKodu(u.appleProductId);
    if (!kod) {
      sebep.push(`K5 TESLIM_ITEMI_BILINMIYOR: kimlik '${ITEM_URUN_ONEKI}<itemCode>' biçiminde değil — teslim edilecek şey uydurulmaz`);
    } else {
      const item = await prisma.item.findFirst({
        where: { itemCode: { equals: kod, mode: 'insensitive' } },
        select: { id: true, itemCode: true, name: true, description: true, status: true },
      });
      if (!item) {
        sebep.push(`K5 TESLIM_ITEMI_BILINMIYOR: '${kod}' katalogda yok`);
      } else {
        k.itemCode = item.itemCode;
        k.itemId = item.id;
        k.adEN = item.name;
        k.aciklamaEN = item.description;
        if (item.status !== 'ACTIVE') sebep.push(`K5 ITEM_PASIF: item.status=${item.status}`);
        // K6 TR PARİTE
        const tr = await prisma.contentTranslation.findUnique({
          where: {
            entityType_entityId_locale_field: {
              entityType: 'ITEM',
              entityId: item.id,
              locale: 'tr',
              field: 'description',
            },
          },
          select: { value: true },
        });
        if (!tr) sebep.push('K6 TR_PARITESI_YOK: ContentTranslation(ITEM · description · tr) satırı yok');
        else k.aciklamaTR = tr.value;
        // K7 DİL
        for (const [alan, metin] of [
          ['name', item.name],
          ['description', item.description],
          ['description.tr', k.aciklamaTR],
        ] as const) {
          const hit = aciliyetVarMi(metin);
          if (hit) sebep.push(`K7 ACILIYET_DILI: ${alan} '${hit.source}' kalıbını taşıyor`);
        }
      }
    }

    // K9 ÇAKIŞMA — yalnız buraya kadar temiz olanlar için anlamlı
    if (sebep.length === 0 && k.itemId) {
      const kesisen = await prisma.caravanItem.findFirst({
        where: {
          storeProductId: u.id,
          status: { in: [CaravanItemStatus.SCHEDULED, CaravanItemStatus.ACTIVE] },
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
        },
        select: { id: true, itemId: true, startsAt: true, endsAt: true },
      });
      if (kesisen && kesisen.itemId === k.itemId) {
        k.karar = 'MEVCUT';
        k.mevcutId = kesisen.id;
      } else if (kesisen) {
        sebep.push(`K9 PENCERE_CAKISMASI: aynı ürün başka bir item ile canlı/planlı (${kesisen.id})`);
      } else {
        k.karar = 'KABUL';
      }
    }
    kararlar.push(k);
  }

  // Rafta ZATEN duranlar — hükmü kalkan verir, burada kural kopyalanmaz.
  const [rafSatirlari, denetim] = await Promise.all([
    prisma.caravanItem.findMany({
      orderBy: { startsAt: 'asc' },
      include: {
        storeProduct: { select: { appleProductId: true, productType: true } },
        item: { select: { itemCode: true } },
      },
    }),
    runStorefrontAudit(simdi),
  ]);
  const raf: RafSatiri[] = rafSatirlari.map(r => ({
    id: r.id,
    itemCode: r.item.itemCode,
    appleProductId: r.storeProduct.appleProductId,
    productType: r.storeProduct.productType,
    status: r.status,
    startsAt: r.startsAt,
    endsAt: r.endsAt,
    kalkan: denetim.blockedCaravanItemIds.has(r.id)
      ? `ENGELLİ (${denetim.violations
          .filter(v => v.surface === 'caravanItem' && v.id === r.id)
          .map(v => v.kind)
          .join('+') || 'kalkan'})`
      : 'GEÇER',
  }));

  return {
    simdi,
    ascKaynak,
    ascSayisi: asc.size,
    urunSayisi: urunler.length,
    kararlar,
    kabul: kararlar.filter(k => k.karar === 'KABUL'),
    mevcut: kararlar.filter(k => k.karar === 'MEVCUT'),
    raf,
  };
};

// ── Yazım ──────────────────────────────────────────────────────────────────

/**
 * Kabul edilen satırları idempotent yazar. Anahtar: `@@unique([itemId,
 * startsAt, endsAt])`; aynı gün ikinci koşu upsert → no-op, başka gün ikinci
 * koşu K9 ile MEVCUT → hiç gelmez. Döndürdüğü liste yazılan/güncellenen id'ler.
 */
export const yaz = async (plan: RafPlani): Promise<string[]> => {
  const idler: string[] = [];
  for (const k of plan.kabul) {
    if (!k.itemId) continue; // KABUL yalnız itemId ile doğar; tip için
    const data: Prisma.CaravanItemUncheckedCreateInput = {
      storeProductId: k.storeProductId,
      itemId: k.itemId,
      startsAt: k.startsAt,
      endsAt: k.endsAt,
      status: k.status,
    };
    const row = await prisma.caravanItem.upsert({
      where: { itemId_startsAt_endsAt: { itemId: k.itemId, startsAt: k.startsAt, endsAt: k.endsAt } },
      create: data,
      update: { storeProductId: k.storeProductId, status: k.status },
    });
    idler.push(row.id);
  }
  return idler;
};

// ── Çıktı ──────────────────────────────────────────────────────────────────

export const planMetni = (plan: RafPlani, yazildi: string[] | null): string => {
  const s: string[] = [];
  s.push(`== KERVAN RAFI · ${yazildi ? 'YAZIM' : 'KURU KOŞU'} · ${plan.simdi.toISOString()}`);
  s.push(`ASC kaynağı: ${plan.ascKaynak} (${plan.ascSayisi} kimlik) · StoreProduct: ${plan.urunSayisi}`);
  s.push(`Fiyat tek kaynak: StoreProduct.defaultPrice (ASC ile aynı) — çapa yok, üstü çizili yok, sayaç yok`);
  s.push(`Mevcut raf: ${plan.raf.length} satır${plan.raf.length ? '' : ' (bu yüzey hiç kurulmamış)'}`);
  for (const r of plan.raf) {
    s.push(
      `  · ${r.itemCode} ← ${r.appleProductId} (${r.productType}) · ${r.status} · ` +
        `${r.startsAt.toISOString()} → ${r.endsAt.toISOString()} · kalkan: ${r.kalkan}`,
    );
  }
  s.push('');
  s.push('appleProductId | tip | status | fiyat | karar | item | sebep(ler)');
  for (const k of plan.kararlar) {
    s.push(
      `${k.appleProductId} | ${k.productType} | ${k.productStatus} | ${k.fiyat} | ${k.karar}` +
        ` | ${k.itemCode ?? '-'} | ${k.sebep.length ? k.sebep.join(' ; ') : k.karar === 'MEVCUT' ? `mevcut ${k.mevcutId}` : '-'}`,
    );
  }
  s.push('');
  if (plan.kabul.length === 0 && plan.mevcut.length === 0) {
    s.push(`🔴 VAKUM: 0 kalem kabul edildi (mevcut 0). Bu bir başarı DEĞİLDİR — raf bugün dolamaz.`);
    s.push(`   Sebep özeti: ${ozet(plan)}`);
  } else {
    s.push(`KABUL ${plan.kabul.length} · MEVCUT ${plan.mevcut.length} · RET ${plan.kararlar.length - plan.kabul.length - plan.mevcut.length}`);
    for (const k of plan.kabul) {
      s.push(`  + ${k.itemCode} ← ${k.appleProductId} · ${k.fiyat} · ${k.startsAt.toISOString()} → ${k.endsAt.toISOString()} · ${k.status}`);
      s.push(`      EN: ${k.adEN} — ${k.aciklamaEN}`);
      s.push(`      TR: ${k.adEN} — ${k.aciklamaTR}`);
    }
    for (const k of plan.mevcut) s.push(`  = ${k.itemCode} ← ${k.appleProductId} · mevcut ${k.mevcutId} (no-op)`);
  }
  if (yazildi) s.push(`YAZILDI: ${yazildi.length} satır${yazildi.length ? ' → ' + yazildi.join(', ') : ''}`);
  else s.push('YAZILMADI (kuru koşu). Yazmak için: --yaz');
  return s.join('\n');
};

const ozet = (plan: RafPlani): string => {
  const sayac = new Map<string, number>();
  for (const k of plan.kararlar) {
    for (const s of k.sebep) {
      const anahtar = s.split(':')[0];
      sayac.set(anahtar, (sayac.get(anahtar) ?? 0) + 1);
    }
  }
  return [...sayac.entries()].map(([a, n]) => `${a}×${n}`).join(' · ') || '(sebep yok)';
};

// ── CLI ────────────────────────────────────────────────────────────────────

const argDeger = (argv: string[], ad: string): string | undefined => {
  const i = argv.indexOf(ad);
  return i >= 0 ? argv[i + 1] : undefined;
};

/** `main` — çıkış kodunu DÖNER (process.exit yalnız doğrudan koşumda). */
export const main = async (argv: string[], cikti: (m: string) => void = m => console.log(m)): Promise<number> => {
  const YAZ = argv.includes('--yaz');
  const gunArg = argDeger(argv, '--gun');
  const baslangicArg = argDeger(argv, '--baslangic');
  const simdiArg = argDeger(argv, '--simdi');
  const ascArg = argDeger(argv, '--asc-liste');

  const sec: PlanSecenekleri = {};
  if (gunArg !== undefined) sec.gun = Number(gunArg);
  if (baslangicArg) sec.baslangic = new Date(baslangicArg);
  if (simdiArg) sec.simdi = new Date(simdiArg);
  if (ascArg) {
    if (!fs.existsSync(ascArg)) {
      cikti(`🔴 --asc-liste dosyası yok: ${ascArg}`);
      return CIKIS.KULLANIM;
    }
    const liste = JSON.parse(fs.readFileSync(ascArg, 'utf8'));
    if (!Array.isArray(liste) || !liste.every(x => typeof x === 'string')) {
      cikti('🔴 --asc-liste bir dize dizisi olmalı (["com.cryptohighway.item.x", …])');
      return CIKIS.KULLANIM;
    }
    sec.ascListesi = liste;
    sec.ascKaynak = ascArg;
  }

  let plan: RafPlani;
  try {
    plan = await planla(sec);
  } catch (e) {
    cikti(`🔴 ${(e as Error).message}`);
    return CIKIS.KULLANIM;
  }

  const vakum = plan.kabul.length === 0 && plan.mevcut.length === 0;
  let yazildi: string[] | null = null;
  if (YAZ && !vakum) {
    yazildi = await yaz(plan);
  }
  cikti(planMetni(plan, YAZ ? (yazildi ?? []) : null));
  return vakum ? CIKIS.VAKUM : CIKIS.TAMAM;
};

if (require.main === module) {
  main(process.argv.slice(2))
    .then(async kod => {
      await prisma.$disconnect();
      process.exit(kod);
    })
    .catch(async err => {
      console.error(err);
      await prisma.$disconnect().catch(() => undefined);
      process.exit(1);
    });
}
