/**
 * GELİR RAPORU — CLI (2026-08-19).
 *
 *   set -a && . ./.env && set +a && npx tsx scripts/revenue-report.ts
 *   GUN=365 npx tsx scripts/revenue-report.ts
 *
 * ═══ NE EKLER — ve neyi EKLEMEZ ═══════════════════════════════════════════
 * 🔴 İlk yazımda başlığa *"`priceUsd`'yi okuyan hiçbir rapor yok"* yazmıştım.
 * **YANLIŞTI.** Ölçüm aracım yanlıştı: yalnız `scripts/` altını taradım, orada
 * seeder'lar çıktı, ve yokluğa hükmettim. `src/features/analytics/funnel.service.ts`
 * onu ZATEN okuyor, ARPPU'yu ZATEN hesaplıyor ve fiyatsız satırları ZATEN
 * ayrı raporluyor; `GET /admin/kpi` de onu sunuyor.
 * *(Bu deponun kayıtlı dersi: bir şeyin "0" görünmesi yapılmadığını değil,
 * BAKTIĞIN YERDE olmadığını kanıtlar.)*
 *
 * Bu script o yüzden bir ikiz değil, **dört EK sütun**dur — hiçbiri
 * `computeFunnel`da yok:
 *   1. İADELER düşülür (`computeFunnel` yalnız COMPLETED'a bakar)
 *   2. BRÜT ≠ NET — Apple komisyonu ayrı satır
 *   3. ÜRÜN BAZLI kırılım
 *   4. FİİLEN tahsil edilen para birimi (`localCurrency`)
 * Ayrıca kabuktan koşar: admin secret ve HTTP gerektirmez.
 *
 * ═══ ÜÇ DÜRÜSTLÜK KURALI ══════════════════════════════════════════════════
 *
 * 1. `priceUsd = null` **SIFIR SAYILMAZ** — ayrı satırda raporlanır. Ve
 *    sebebi UYDURULMAZ: kolon `2026-08-12`de doğdu; öncesi tarih artığı,
 *    sonrası KIRIK YAZMA YOLU'dur ve rapor ikisini AYIRIR.
 * 2. `defaultPrice` JOIN'iyle TAHMİN YAPILMAZ (şemanın kendi gerekçesi:
 *    prod'da `defaultPrice = 0` olan aktif SKU var). Otorite `Purchase.priceUsd`.
 * 3. BRÜT ≠ NET. Komisyon oranı BİLİNMİYORSA uydurulmaz — iki senaryo da
 *    gösterilir.
 */
import prisma from '../src/core/config/db';
import { Prisma } from '@prisma/client';
import { PRICE_COLUMN_SINCE } from '../src/features/analytics/funnel.service';

const GUN = Number(process.env.GUN ?? 30);

const usd = (d: Prisma.Decimal | number) => `$${Number(d).toFixed(2)}`;
const pad = (s: string, n: number) => s.padEnd(n);

async function main(): Promise<void> {
  const bas = new Date(Date.now() - GUN * 86_400_000);

  const hepsi = await prisma.purchase.findMany({
    where: { createdAt: { gte: bas } },
    select: {
      status: true,
      type: true,
      priceUsd: true,
      localPrice: true,
      localCurrency: true,
      userId: true,
      createdAt: true,
      pack: { select: { key: true } },
      topup: { select: { id: true } },
    },
    orderBy: { createdAt: 'asc' },
  });

  console.log(`═══ GELİR RAPORU — son ${GUN} gün ═══\n`);

  if (hepsi.length === 0) {
    console.log('  Bu pencerede hiç satın alma kaydı YOK.');
    console.log('  ⚠ Bu bir kusur değil: uygulama App Store incelemesinde,');
    console.log('    yani yabancı bir oyuncunun satın alması henüz mümkün değil.');
    await prisma.$disconnect();
    return;
  }

  // ── DURUM DAĞILIMI ──────────────────────────────────────────────────────
  const durum: Record<string, number> = {};
  for (const p of hepsi) durum[p.status] = (durum[p.status] ?? 0) + 1;
  console.log('  ── DURUM DAĞILIMI ─────────────────────────────────────');
  for (const [k, v] of Object.entries(durum).sort((a, b) => b[1] - a[1])) {
    console.log(`     ${pad(k, 12)} ${v}`);
  }
  console.log('');

  // ── §0/1  KAÇ SATIŞ ─────────────────────────────────────────────────────
  const tamam = hepsi.filter(p => p.status === 'COMPLETED');
  const iade = hepsi.filter(p => p.status === 'REFUNDED');

  // 🔴 KURAL 1: tutarı bilinmeyen AYRILIR — ve SEBEBİNE göre ikiye bölünür.
  const tutarli = tamam.filter(p => p.priceUsd !== null);
  const tutarsiz = tamam.filter(p => p.priceUsd === null);
  const tutarsizKolondanSonra = tutarsiz.filter(p => p.createdAt >= PRICE_COLUMN_SINCE);

  const brut = tutarli.reduce((t, p) => t + Number(p.priceUsd), 0);
  const iadeTutar = iade
    .filter(p => p.priceUsd !== null)
    .reduce((t, p) => t + Number(p.priceUsd), 0);
  const iadeTutarsiz = iade.filter(p => p.priceUsd === null).length;

  console.log('  ── KAÇ SATIŞ GELİYOR ──────────────────────────────────');
  console.log(`     COMPLETED        : ${tamam.length}`);
  console.log(`     ↳ tutarı bilinen : ${tutarli.length}   ${usd(brut)}`);
  if (tutarsiz.length > 0) {
    const oncesi = tutarsiz.length - tutarsizKolondanSonra.length;
    console.log(`     ↳ tutarı BİLİNMEYEN: ${tutarsiz.length}  ← SIFIR SAYILMADI`);
    if (oncesi > 0) {
      console.log(
        `        · ${oncesi} tanesi priceUsd kolonundan ÖNCE ` +
          `(${PRICE_COLUMN_SINCE.toISOString().slice(0, 10)}) — geri doldurulamaz TARİH, kusur değil`,
      );
    }
    if (tutarsizKolondanSonra.length > 0) {
      console.log(`        · 🔴 ${tutarsizKolondanSonra.length} tanesi kolondan SONRA — bu bir KUSUR:`);
      console.log('          `resolvePurchasePriceUsd` çözemedi, satın alma yine de tamamlandı.');
      console.log('          Oyuncu ödedi, ürününü aldı, GELİR SAYILAMIYOR.');
      console.log('          → `purchase.priceUsd.unresolved` uyarıları okunur.');
    }
  }
  console.log(
    `     REFUNDED         : ${iade.length}   -${usd(iadeTutar)}` +
      (iadeTutarsiz ? `  (+${iadeTutarsiz} tutarı bilinmeyen iade)` : ''),
  );
  console.log('');

  // ── MÜŞTERİ BAŞI DEĞER ──────────────────────────────────────────────────
  const odeyenler = new Set(tutarli.map(p => p.userId));
  const netBrut = brut - iadeTutar;
  console.log('  ── MÜŞTERİ BAŞI DEĞER ─────────────────────────────────');
  console.log(`     ödeyen tekil kullanıcı : ${odeyenler.size}`);
  if (odeyenler.size > 0) {
    console.log(`     ARPPU (iade düşülmüş)  : ${usd(netBrut / odeyenler.size)}`);
  } else {
    console.log('     ARPPU: — (tutarı bilinen ödeyen yok)');
  }
  console.log('');

  // ── BRÜT ≠ NET ──────────────────────────────────────────────────────────
  console.log('  ── BRÜT ≠ NET (kural 3) ───────────────────────────────');
  console.log(`     brüt (iade düşülmüş)        : ${usd(netBrut)}`);
  console.log(`     Apple %15 (Small Business)  : ${usd(netBrut * 0.85)}  elde kalır`);
  console.log(`     Apple %30 (standart)        : ${usd(netBrut * 0.7)}  elde kalır`);
  console.log('     ⚠ Hangi oranın geçerli olduğu ASC hesabına bağlıdır ve burada');
  console.log('       UYDURULMAZ. İki senaryo da gösterilir.');
  console.log('');

  // ── ÜRÜN BAZLI ──────────────────────────────────────────────────────────
  //
  // 🔴 İlk yazımda etiket `pack?.key ?? '(pack bağlantısı yok)'` idi ve prod'da
  // 8 satırı öyle gösterdi. YANILTICIYDI: o sekizi TOPUP (Gold) satın almasıdır
  // ve `packId` taşımaması DOĞRUDUR — şema `packId`i "NULL = pack değil/legacy"
  // diye tanımlıyor. Rapor, meşru bir veri şeklini kırık bir bağ gibi gösteriyordu.
  // Doğru eksen `type`; pack anahtarı yalnız PACK satırında anlamlıdır.
  const urun: Record<string, { adet: number; tutar: number; bilinmeyen: number }> = {};
  for (const p of tamam) {
    const k = p.pack?.key ?? (p.topup ? `${p.type} (Gold)` : String(p.type));
    urun[k] ??= { adet: 0, tutar: 0, bilinmeyen: 0 };
    urun[k].adet++;
    if (p.priceUsd === null) urun[k].bilinmeyen++;
    else urun[k].tutar += Number(p.priceUsd);
  }
  console.log('  ── ÜRÜN BAZLI (COMPLETED) ─────────────────────────────');
  for (const [k, v] of Object.entries(urun).sort((a, b) => b[1].tutar - a[1].tutar)) {
    console.log(
      `     ${pad(k, 34)} ${String(v.adet).padStart(3)} adet  ${usd(v.tutar).padStart(10)}` +
        (v.bilinmeyen ? `   (${v.bilinmeyen} tutarı bilinmeyen)` : ''),
    );
  }
  console.log('');

  // ── PARA BİRİMİ GERÇEĞİ ─────────────────────────────────────────────────
  const yerel = tamam.filter(p => p.localCurrency);
  if (yerel.length > 0) {
    const pb: Record<string, number> = {};
    for (const p of yerel) pb[p.localCurrency!] = (pb[p.localCurrency!] ?? 0) + 1;
    console.log('  ── FİİLEN TAHSİL EDİLEN PARA BİRİMİ ───────────────────');
    for (const [k, v] of Object.entries(pb)) console.log(`     ${pad(k, 8)} ${v} işlem`);
    console.log("     ⚠ `priceUsd` KATALOG fiyatı, `localPrice` StoreKit'in FİİLEN");
    console.log('       tahsil ettiği tutardır. Kur ve bölgesel fiyat farkı yüzünden');
    console.log('       ikisi AYRILIR — USD toplamı bir YAKLAŞIKTIR, kasa değil.');
    console.log('');
  }

  console.log('  ── HEDEF (bu raporun VEREMEYECEĞİ sayı) ───────────────');
  console.log("     [ARAŞTIRILMADI] — hedef gelir Reader'ın girdisidir. Motorun");
  console.log('     kuralı: hedef bilinmeden yukarıdaki hiçbir sayı "iyi" ya da');
  console.log('     "kötü" diye yorumlanamaz — yalnız sayılabilir.');

  await prisma.$disconnect();
}

main().catch(async e => {
  console.error('🔴', e?.message ?? e);
  await prisma.$disconnect().catch(() => undefined);
  process.exit(1);
});
