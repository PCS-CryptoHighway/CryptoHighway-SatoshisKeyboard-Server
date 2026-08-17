/**
 * DÖNÜŞ KARTI (DOJO RETURN) TETİK ORANI — SALT OKUR.
 *
 *   sunucuda:  set -a && . ./.env && set +a && npx tsx scripts/dojo-return-report.ts
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (2026-08-17)
 *
 * `plan-authenticity-true-power-chain §2B` kalemi: *"DojoReturn tetik oranı
 * için ölçüm (FunnelTelemetry'ye event ya da server sorgusu)."*
 *
 * Denetim şunu buldu: `DojoReturnCardHost.tryPresent()` içinde **HİÇBİR
 * telemetri yoktu** — kart aday mı oldu, neden düştü, gösterildi mi, kabul
 * edildi mi, hiçbiri bilinmiyordu.
 *
 * ⚠ VE BU, Reforge Trial'ın TERSİ bir durumdu. Orada bitiş/sahiplik/offer
 * DB'den türetilebildiği için istemciye olay EKLENMEDİ. Burada karar tamamen
 * istemcide veriliyor (`@AppStorage("lfaLastChainTs")` + tören dışlama
 * bayrakları); sunucu kartın var olduğunu bile öğrenmiyor. **Türetilemeyen
 * tek şey için olay eklenir** — kural budur, refleks değil.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * İKİ AYRI SORU — TEK SAYIYA SIKIŞTIRILMAZ
 *
 *   TETİK ORANI = shown / candidate   → "kart görünebiliyor mu"
 *   KARTIN DEĞERİ = enter / shown     → "görününce işe yarıyor mu"
 *
 * Biri düşükse diğerini düzeltmek boşa iştir. Bu yüzden ayrı basılır.
 *
 * HİÇBİR ŞEY YAZMAZ.
 */

import prisma from '../src/core/config/db';

type Kayit = { meta: Record<string, string> | null };

const KOVA = ['candidate', 'in_dojo', 'busy', 'shown', 'enter', 'dismiss'] as const;

function pct(a: number, b: number): string {
  return b > 0 ? `%${Math.round((100 * a) / b)}` : '—';
}

async function main(): Promise<void> {
  const rows = (await prisma.uiErrorLog.findMany({
    where: { message: 'funnel dojo_return' },
    select: { meta: true },
  })) as unknown as Kayit[];

  let sim = 0;
  let dbg = 0;
  let bayraksiz = 0;
  const sayim = new Map<string, number>();
  const kisi = new Map<string, Set<string>>(); // install → görülen kovalar
  const gunler: number[] = [];

  for (const r of rows) {
    const m = r.meta ?? {};
    if (m.sim === '1') { sim++; continue; }
    if (m.dbg === '1') { dbg++; continue; }
    if (m.sim === undefined && m.dbg === undefined) bayraksiz++;

    const k = m.k;
    if (!k) continue;
    sayim.set(k, (sayim.get(k) ?? 0) + 1);

    const id = m.install_id;
    if (id) {
      if (!kisi.has(id)) kisi.set(id, new Set());
      kisi.get(id)!.add(k);
    }
    if (m.d !== undefined) {
      const d = Number(m.d);
      if (Number.isFinite(d) && d > 0) gunler.push(d);
    }
  }

  console.log(`\n═══ DÖNÜŞ KARTI — TETİK ORANI  ·  ${rows.length} ham olay`);
  console.log(
    `    🖥 dışlanan simülatör: ${sim}  ·  🛠 geliştirme build'i: ${dbg}` +
      `  ·  ⚠ bayraksız: ${bayraksiz}`,
  );

  if (!sayim.size) {
    console.log(
      '\n  ⏳ Henüz hiç `dojo_return` olayı yok.' +
        '\n     Olay 2026-08-17 build\'inde eklendi; test cihazlarına yayılınca dolar.' +
        '\n     (Bu boşluk bir ürün sinyali DEĞİL — aletin yaşı.)\n',
    );
    return;
  }

  console.log('\n─── KOVALAR (kişi bazlı · olay bazlı)\n');
  for (const k of KOVA) {
    const olay = sayim.get(k) ?? 0;
    const kisiSayisi = [...kisi.values()].filter(s => s.has(k)).length;
    console.log(`  ${k.padEnd(11)} kişi ${String(kisiSayisi).padStart(4)}  ·  olay ${String(olay).padStart(4)}`);
  }

  const aday = [...kisi.values()].filter(s => s.has('candidate')).length;
  const gosterilen = [...kisi.values()].filter(s => s.has('shown')).length;
  const giren = [...kisi.values()].filter(s => s.has('enter')).length;
  const mesgul = [...kisi.values()].filter(s => s.has('busy') && !s.has('shown')).length;
  const dojoda = [...kisi.values()].filter(s => s.has('in_dojo')).length;

  console.log('\n─── İKİ SORU\n');
  console.log(`  TETİK ORANI    ${gosterilen}/${aday}  ${pct(gosterilen, aday)}   (shown / candidate)`);
  console.log(`  KARTIN DEĞERİ  ${giren}/${gosterilen}  ${pct(giren, gosterilen)}   (enter / shown)`);

  console.log('\n─── ADAY NEDEN GÖSTERİLEMEDİ\n');
  console.log(`  zaten dōjō'daydı (aday DÜŞÜRÜLDÜ)  ${dojoda}`);
  console.log(`  meşguldü ve hiç gösterilemedi      ${mesgul}`);
  console.log(
    '\n  ⓘ İkisi FARKLI iş kalemi: dōjōda olmak doğru davranıştır (davet' +
      '\n    gereksiz), MEŞGUL kalmak ise KAYIPTIR — tören sırası sorunudur.',
  );

  if (gunler.length) {
    const s = [...gunler].sort((a, b) => a - b);
    const med = s[Math.floor(s.length / 2)];
    console.log(`\n  dönüş aralığı (gün) — medyan ${med} · min ${s[0]} · max ${s[s.length - 1]}`);
  }
  console.log('');
}

main()
  .catch(e => {
    console.error('HATA:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
