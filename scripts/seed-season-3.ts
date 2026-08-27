/**
 * SEZON 3 — "THE LONG HOLD". Kataloğun TEK tekrarlanan gelir hattı kararmasın.
 *
 * ═══ NEDEN ŞİMDİ ═════════════════════════════════════════════════════════
 * Prod `/health` bugün şunu diyor: **"ARDIL SEZON YOK (planlama) — devre
 * 643,6 sa var, ufuk 168 sa"**. `season-rollover.job.ts` şunu yapar:
 *   ACTIVE && endsAt <= now      → ENDED
 *   SCHEDULED && startsAt <= now → ACTIVE
 * Yani 18 Eylül gecesi Sezon 2 ENDED olur ve yerine HİÇBİR ŞEY gelmez.
 * Kod doğru; eksik olan SEED — Sezon 1→2 devrinde yaşanan sınıfın aynısı.
 *
 * ═══ ÜÇ KARAR VE DAYANAKLARI (READER_RUNBOOK §12) ════════════════════════
 *
 * 1 · UZUNLUK 30 GÜN — DEĞİŞMEDİ. Ölçüm sürede bir sorun göstermiyor; sorun
 *     kalibrasyondaydı. Devir ritmi de buna bağlı (saniyesi saniyesine).
 *
 * 2 · FİYAT $4.99 — DEĞİŞMEDİ, çünkü VERİ YOK. Her iki sezonda da satın alma
 *     yolu hiç açılmadı (uygulama incelemede, IAP sandbox). *"0 premium"* bir
 *     talep ölçümü değil ERİŞİM YOKLUĞUDUR. Olmayan bir sinyale tepki vermek
 *     uydurmadır.
 *
 * 3 · 🔴 `xpPerTier` 1.000 → **400**. Bu bir tercih değil, ÖLÇÜMÜN DAYATTIĞI
 *     karar (§4.10.A soru 2 → OLCUM: ekonomi/LiveOps kalemi, ölçüm karar verir):
 *
 *       Kademe başına 1.000 XP × 50 kademe = 50.000 XP gerekiyordu.
 *       Gerçek günlük tavan 3.000 XP ⇒ kusursuz oyunla **17 GÜN** —
 *       30 günlük sezonun %57'si, her gün, hiç aksatmadan.
 *       Sezon 1'in EN İYİ oyuncusu: 17.820 XP = tier 17 (gerekenin %35,6).
 *       Tier dağılımı: {0: 67, 1: 1, 5: 1, 9: 1, 17: 1}
 *
 *     **Sezon 1'de tier 50'yi hiç kimse görmedi; üst 33 kademe yazıldı,
 *     ödendi, hiç görünmedi.** 400 ile aynı oyuncu tier 44'e, ikinci oyuncu
 *     tier 23'e çıkar; hedef CANLI kalır (50 garanti değil) ama şerit görünür.
 *
 *     ⚠ DÜRÜST SINIR: bu Gold EMİSYONUNU ARTIRIR — tablo sabittir ama daha
 *     çok kişi daha çok kademeye ulaşır. Etki kabul edilmiştir ve burada
 *     yazılıdır; gizlenmiyor.
 *
 * 4 · 🔴 ITEM — ŞART. Ölçüldü: **Sezon 2'nin 100 kademesinin 100'ünde
 *     `itemsJson = []`**. Yani satılabilir pack'i açık olan sezonun premium
 *     şeridi saf Gold. Kazanım yasası bunu doğrudan ihlal ediyor: *içerik
 *     kazanımla gelir; Gold bir içerik değil, bir SAYAÇTIR.*
 *     Sezon 3 item deseni Sezon 1'den BİREBİR alındı (9 kademe) — item
 *     kodları UYDURULMADI, prod kataloğundan doğrulandı.
 *
 * 5 · TEMA: **THE LONG HOLD** — "uzun tutuş" hem trade davranışı hem disiplin;
 *     *"It is going to hurt more"* doktriniyle aynı ailede. Zahmetsizlik dili
 *     yok, kanonik adlar korunur.
 *
 * ═══ KARANLIK DOĞAR ══════════════════════════════════════════════════════
 * `status: SCHEDULED` + `active: false`. Rollover cron pencere gelince ACTIVE
 * yapar; `active` bayrağı ayrı ve bilinçli bir karardır.
 *
 * KULLANIM:
 *   npx tsx scripts/seed-season-3.ts              # DRY RUN (varsayılan)
 *   ALLOW_WRITE=1 npx tsx scripts/seed-season-3.ts
 */

import prisma from '../src/core/config/db';
import {
  SEASON_XP_PER_TIER,
  sezonGuncellemeAlanlari,
} from '../src/features/season/season.config';

const PREV_CODE = 'season_2';
const SEASON_CODE = 'season_3';
const TITLE = 'HIGHWAY PASS — SEASON 3 · THE LONG HOLD';
const MAX_TIER = 50;

/**
 * 🔴 400 — ölçümün dayattığı kalibrasyon (başlıktaki gerekçe).
 * Sezon 1 ve 2'de 1.000'di ve tier 50 ULAŞILAMAZDI.
 */
// ⚠ SABİT TEK KAYNAKTAN — üç seeder'da üç ayrı değer vardı (1000·1000·400).
const XP_PER_TIER = SEASON_XP_PER_TIER;
const DURATION_DAYS = 30;

// Gold eğrisi Sezon 1/2 ile BİREBİR aynı — değiştirilecek dönüşüm verisi YOK
// ([ARAŞTIRILMADI]); elde olmayan veriye göre eğri oynatmak uydurmadır.
function freeGold(tier: number): number {
  return tier % 5 === 0 ? 300 : 120;
}
function premiumGold(tier: number): number {
  if (tier === MAX_TIER) return 2000;
  return tier % 5 === 0 ? 600 : 250;
}

type Odul = { level: number; itemCode: string; quantity: number };

/**
 * Item deseni — Sezon 1'den BİREBİR (prod ölçümü, 2026-08-23).
 * Kodlar katalogda doğrulandı: REFINEMENT_BOOST_SCROLL · REFINEMENT_COPY_SCROLL
 * · ITM_001. Uydurma kod YOK.
 */
function items(tier: number, track: 'FREE' | 'PREMIUM'): Odul[] {
  const boost = (q: number): Odul => ({ level: 0, itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: q });
  const copy = (q: number): Odul => ({ level: 0, itemCode: 'REFINEMENT_COPY_SCROLL', quantity: q });

  if (track === 'FREE') {
    if (tier === 10) return [boost(1)];
    if (tier === 30) return [copy(1)];
    if (tier === 50) return [boost(2)];
    return [];
  }
  if (tier === 5) return [boost(2)];
  if (tier === 10) return [copy(2)];
  if (tier === 20) return [boost(3)];
  if (tier === 30) return [copy(3)];
  if (tier === 40) return [boost(3), copy(3)];
  if (tier === 50) return [{ level: 0, itemCode: 'ITM_001', quantity: 1 }, boost(3)];
  return [];
}

function etiket(track: 'FREE' | 'PREMIUM', gold: number, ods: Odul[]): string {
  const bas = `${track === 'PREMIUM' ? 'Premium' : 'Free'} · +${gold} Gold`;
  if (ods.length === 0) return bas;
  const ek = ods.map(o => `${o.quantity}× ${o.itemCode}`).join(' + ');
  return `${bas} · ${ek}`;
}

async function main() {
  const write = process.env.ALLOW_WRITE === '1';
  console.log(write ? '== YAZIM MODU ==' : '== DRY RUN (yazmaz) ==');

  const prev = await prisma.seasonDefinition.findUnique({ where: { code: PREV_CODE } });
  if (!prev?.endsAt) {
    console.error(`DURDU: ${PREV_CODE} bulunamadı ya da endsAt boş — uydurma tarih YAZILMAZ.`);
    process.exit(1);
  }

  // 🔴 VAKUM: item kodları katalogda GERÇEKTEN var mı? Olmayan bir koda ödül
  // yazmak, claim anında sessizce hiçbir şey vermek demektir.
  const gereken = new Set<string>();
  for (let t = 1; t <= MAX_TIER; t++) {
    for (const tr of ['FREE', 'PREMIUM'] as const) {
      for (const o of items(t, tr)) gereken.add(o.itemCode);
    }
  }
  const katalog = await prisma.item.findMany({
    where: { itemCode: { in: [...gereken] } },
    select: { itemCode: true },
  });
  const eksik = [...gereken].filter(k => !katalog.some(c => c.itemCode === k));
  if (eksik.length > 0) {
    console.error(`DURDU: katalogda OLMAYAN item kodu: ${eksik.join(', ')}`);
    console.error('  Olmayan bir koda ödül yazmak, claim anında SESSİZCE hiçbir şey vermektir.');
    process.exit(1);
  }
  console.log(`✓ item kodları katalogda doğrulandı: ${[...gereken].join(' · ')}`);

  const startsAt = prev.endsAt;
  const endsAt = new Date(startsAt.getTime() + DURATION_DAYS * 24 * 60 * 60 * 1000);

  console.log(`\nSezon 2 biter : ${prev.endsAt.toISOString()}`);
  console.log(`Sezon 3 başlar: ${startsAt.toISOString()}  (boşluk YOK)`);
  console.log(`Sezon 3 biter : ${endsAt.toISOString()}`);
  console.log(`xpPerTier     : ${XP_PER_TIER}  (Sezon 1/2: ${prev.xpPerTier})`);

  const existing = await prisma.seasonDefinition.findUnique({ where: { code: SEASON_CODE } });
  if (existing) {
    console.log(`\n${SEASON_CODE} ZATEN VAR (status=${existing.status}, active=${existing.active}) — idempotent.`);
  }

  const itemliKademe = [...Array(MAX_TIER).keys()]
    .flatMap(i => (['FREE', 'PREMIUM'] as const).map(tr => items(i + 1, tr).length > 0))
    .filter(Boolean).length;

  if (!write) {
    console.log(`\nPLAN: ${SEASON_CODE} · SCHEDULED · active=false`);
    console.log(`      ${MAX_TIER} tier × 2 şerit = ${MAX_TIER * 2} kayıt`);
    console.log(`      item TAŞIYAN kademe: ${itemliKademe} (Sezon 1 deseni)`);
    console.log(`      tema: ${TITLE}`);
    console.log('\nDRY RUN bitti. Yazmak için: ALLOW_WRITE=1 npx tsx scripts/seed-season-3.ts');
    return;
  }

  // 🔴 BAŞLAMIŞ SEZONUN EKONOMİSİ EZİLMEZ (2026-08-27).
  // `update` dalı `xpPerTier`/`maxTier`/pencereyi KOŞULSUZ yazıyordu: bu
  // komutu bugün koşan biri ÖDEMELİ müşterisi olan CANLI bir sezonun
  // merdivenini ve penceresini yeniden yazardı — ve hiçbir şey söylemezdi.
  // Karar `season-chain.service.ts`de KAYITLIYDI (*"aktif sezonun ekonomisi
  // CANLI BİR SÖZLEŞMEDİR"*); onu UYGULAYAN mekanizma yoktu.
  const mevcutSezon = await prisma.seasonDefinition.findUnique({
    where: { code: SEASON_CODE },
    select: { status: true, startsAt: true },
  });
  const season = await prisma.seasonDefinition.upsert({
    where: { code: SEASON_CODE },
    create: {
      code: SEASON_CODE,
      title: TITLE,
      status: 'SCHEDULED',
      active: false, // KARANLIK doğar — açılış ayrı ve bilinçli karar
      startsAt,
      endsAt,
      xpPerTier: XP_PER_TIER,
      maxTier: MAX_TIER,
      premiumPackKey: `${SEASON_CODE}__premium_pass`,
    },
    update: sezonGuncellemeAlanlari(mevcutSezon, {
      title: TITLE,
      startsAt,
      endsAt,
      xpPerTier: XP_PER_TIER,
      maxTier: MAX_TIER,
      premiumPackKey: `${SEASON_CODE}__premium_pass`,
    }),
  });

  let count = 0;
  let itemli = 0;
  for (let tier = 1; tier <= MAX_TIER; tier++) {
    for (const track of ['FREE', 'PREMIUM'] as const) {
      const deltaGold = track === 'FREE' ? freeGold(tier) : premiumGold(tier);
      const ods = items(tier, track);
      if (ods.length > 0) itemli++;
      await prisma.seasonRewardTier.upsert({
        where: { seasonId_tier_track: { seasonId: season.id, tier, track } },
        create: {
          seasonId: season.id,
          tier,
          track,
          deltaGold,
          itemsJson: ods,
          label: etiket(track, deltaGold, ods),
        },
        update: {
          deltaGold,
          itemsJson: ods,
          label: etiket(track, deltaGold, ods),
        },
      });
      count++;
    }
  }

  console.log(`\n✓ ${season.code} (status=${season.status}, active=${season.active})`);
  console.log(`  ${count} kademe · ${itemli} tanesi item taşıyor · xpPerTier=${XP_PER_TIER}`);
  console.log('  Rollover cron 18 Eylül gecesi Sezon 2yi ENDED, bunu ACTIVE yapar.');
  console.log('\n  ⚠ KALAN: ASC ürünü `com.cryptohighway.pack.hpremium.s3` — her sezon');
  console.log('    YENİ bir SKU ister; yoksa premium şerit yine satılamaz.');
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
