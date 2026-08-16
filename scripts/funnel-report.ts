/**
 * HUNİ RAPORU — SALT OKUR.
 *
 *   sunucuda:  set -a && . ./.env && set +a && npx tsx scripts/funnel-report.ts
 *   son 7 gün: DAYS=7 npx tsx scripts/funnel-report.ts
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (2026-08-16)
 *
 * Dört sayı bu tarihte İLK KEZ hesaplandı — ve elle yazılmış tek kullanımlık
 * bir script'le hesaplandı. Planın hükmü bunu yasaklar: *"ilk gerçek trafik
 * ancak bir kez gelir; ölçüsüz karşılanan ilk kohort GERİ GETİRİLEMEZ."*
 * Bir kez koşan ölçüm, ölçüm değildir. Bu dosya onu TEKRARLANABİLİR kılar.
 *
 * `GET /kpi` aynı sayıları döndürür ama `X-Admin-Secret` ister; bu script
 * sunucuda doğrudan koşar ve sır görmez (env zaten yüklüdür).
 *
 * HİÇBİR ŞEY YAZMAZ. `ALLOW_WRITE` diye bir dalı yoktur.
 */

import { computeFunnel, PAYER_RATE_MIN_INSTALLS } from '../src/features/analytics/funnel.service';

function bar(pct: number | null): string {
  if (pct == null) return '';
  const n = Math.round(pct / 5);
  return '█'.repeat(n) + '░'.repeat(Math.max(0, 20 - n));
}

async function main(): Promise<void> {
  const days = process.env.DAYS ? Number(process.env.DAYS) : undefined;
  const r = await computeFunnel(days);

  console.log(
    `\n═══ KİŞİ BAZLI HUNİ${days ? ` — son ${days} gün` : ' — tüm zaman'}` +
      `  ·  taban ${r.base} kurulum (app_launch)`,
  );
  // ⚠ VERİNİN GÜVENİ ÖNCE YAZILIR (2026-08-16). Bu rapor bir kez
  // simülatörleri "kurulum" saydı ve `store_view` paydasını ÜÇ KAT şişirdi.
  // Ayrım artık kanıta dayanıyor ama eski kayıtlarda bayrak YOK — o sayı
  // GİZLENMEZ; sıfıra inene kadar her okumada gözün önünde durur.
  console.log(
    `    🖥  dışlanan simülatör: ${r.excludedSimulators}` +
      `  ·  🛠 dışlanan geliştirme build'i: ${r.excludedDebugBuilds}` +
      `  ·  ⚠ sınıflanamayan (eski build, bayraksız): ${r.unclassifiedInstalls}` +
      (r.unclassifiedInstalls > 0
        ? `\n    → bu ${r.unclassifiedInstalls} kurulum simülatör OLABİLİR; yeni build yayıldıkça sayı sıfıra iner.`
        : ''),
  );
  console.log('');
  let prev: number | null = null;
  for (const s of r.steps) {
    // Adım-adım DÜŞÜŞ de basılır: en büyük sızıntı toplam yüzdeden değil,
    // KOMŞU iki adım arasındaki farktan görünür.
    const drop =
      prev != null && prev > 0 && s.people < prev
        ? `  ↓ ${(100 - (100 * s.people) / prev).toFixed(0)}%`
        : '';
    console.log(
      `  ${String(s.people).padStart(5)} kişi  ${String(s.pct ?? '—').padStart(5)}%  ` +
        `${bar(s.pct)}  ${s.event}${drop}`,
    );
    prev = s.people;
  }

  const n = r.numbers;
  console.log('\n═══ DÖRT SAYI\n');
  const isaret = (ok: boolean) => (ok ? '✅' : '⏳');

  console.log(
    `  ${isaret(n.activation.readable)} AKTİVASYON   ${n.activation.numerator}/${n.activation.denominator}` +
      ` = ${n.activation.value ?? '—'}%   (app_launch → first_core_action)`,
  );
  if (n.activation.note) console.log(`       ${n.activation.note}`);

  console.log(
    `  ${isaret(n.payerRate.readable)} ÖDEYEN%      ${n.payerRate.numerator}/${n.payerRate.denominator}` +
      ` = ${n.payerRate.value ?? '—'}%   (store_view → purchase_success)`,
  );
  if (n.payerRate.note) console.log(`       ${n.payerRate.note}`);

  console.log(
    `  ${isaret(n.arppu.readable)} ARPPU        $${n.arppu.revenueUsd.toFixed(2)} / ${n.arppu.payers} ödeyen` +
      ` = ${n.arppu.value != null ? '$' + n.arppu.value.toFixed(2) : '—'}` +
      `   (${n.arppu.purchasesCounted} satın alma sayıldı)`,
  );
  if (n.arppu.note) console.log(`       ${n.arppu.note}`);

  console.log(
    `  ${isaret(n.monthTwoRetention.readable)} 2. AY TUTMA  ${n.monthTwoRetention.realAppleSubs} gerçek Apple aboneliği` +
      ` · ${n.monthTwoRetention.grantOnlySubs} GRANT`,
  );
  if (n.monthTwoRetention.note) console.log(`       ${n.monthTwoRetention.note}`);

  if (r.base < PAYER_RATE_MIN_INSTALLS) {
    console.log(
      `\n  ⚠ Taban ${r.base} kurulum. Ödeyen% ve ARPPU ancak ≥${PAYER_RATE_MIN_INSTALLS}` +
        ' kurulumdan sonra KARAR DAYANAĞI olur; şimdilik yalnız hattın çalıştığını gösterir.',
    );
  }
  console.log('');
}

main()
  .catch(e => {
    console.error('HATA:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(async () => {
    const prisma = (await import('../src/core/config/db')).default;
    await prisma.$disconnect();
  });
