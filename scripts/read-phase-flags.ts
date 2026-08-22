/**
 * FAZ BAYRAKLARININ ANLIK DURUMU — salt-okur (2026-08-22)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * `LAUNCH_FLAGS_RUNBOOK.md` durumu bir CÜMLE olarak taşıyordu:
 *   *"Durum (2026-07-21, prod doğrulandı): 6 faz flag'inin hepsi
 *     enabled=false … kullanıcıya SIFIR iz gösteriyor."*
 * O cümle BAYATLADI ve kendi deposundaki daha yeni ölçümler onu çürüttü
 * (plan §F0-B, 2026-08-11: REFORGE_TRIAL/VIP/QUESTS/SEASON/EVENTS/DAILY/
 * ORDERS/OFFERS **açık** görünüyordu). Bir belge, durumu YAZDIĞI anda
 * bayatlamaya başlar.
 *
 * Çözüm cümleyi güncellemek DEĞİL — cümlenin yerine ÖLÇÜMÜ koymak. Bu script
 * runbook'un "Durum" bölümünün yerine geçer: her koştuğunda gerçeği söyler.
 *
 * ⚠ SALT-OKUR. Hiçbir flag'i açmaz/kapatmaz, hiçbir satır yazmaz.
 * ⚠ Liste `PHASE_FLAG_SEED`den TÜRETİLİR — elle tutulan liste sessizce küçülür.
 *   Seed'de olup DB'de olmayan anahtar da, DB'de olup seed'de olmayan da ayrı
 *   ayrı raporlanır.
 *
 * Kullanım (prod):
 *   set -a && . ./.env && set +a && npx tsx scripts/read-phase-flags.ts
 */
import prisma from '../src/core/config/db';
import { PHASE_FLAG_SEED } from '../src/features/configuration/feature-flag.service';

async function main() {
  const satirlar = await prisma.featureFlag.findMany({
    select: { key: true, enabled: true, rolloutPercent: true },
    orderBy: { key: 'asc' },
  });

  // 🔴 VAKUM: tablo boş dönerse "hepsi kapalı" DEMEK DEĞİLDİR — bağlantı
  // yanlış yere gitmiş ya da migration koşmamış olabilir. Sessiz boş liste,
  // bu betiğin en tehlikeli çıktısı olurdu.
  if (satirlar.length === 0) {
    console.log('🔴 ÖLÇÜLEMEDİ: `FeatureFlag` tablosu BOŞ.');
    console.log('   Bu "hepsi kapalı" DEĞİLDİR — yanlış veritabanı ya da');
    console.log('   koşmamış migration anlamına gelir. Rapor edilecek durum YOK.');
    process.exitCode = 1;
    return;
  }

  const dbAnahtarlari = new Set(satirlar.map(s => s.key));
  const seedAnahtarlari = new Set(PHASE_FLAG_SEED.map(s => s.key));

  const acik = satirlar.filter(s => s.enabled);
  const kapali = satirlar.filter(s => !s.enabled);

  console.log(`\n═══ FAZ BAYRAKLARI — ${new Date().toISOString()} ═══\n`);
  console.log(`AÇIK  (${acik.length}):`);
  for (const s of acik) {
    const pct = s.rolloutPercent === 100 ? '' : `  [rollout %${s.rolloutPercent}]`;
    console.log(`   🟢 ${s.key}${pct}`);
  }
  if (acik.length === 0) console.log('   (yok)');

  console.log(`\nKAPALI (${kapali.length}):`);
  for (const s of kapali) console.log(`   ⚫ ${s.key}`);
  if (kapali.length === 0) console.log('   (yok)');

  // Seed ↔ DB farkı: sessiz kalması en kolay, en pahalı bilgi.
  const seeddeOlupDbdeYok = [...seedAnahtarlari].filter(k => !dbAnahtarlari.has(k));
  const dbdeOlupSeeddeYok = [...dbAnahtarlari].filter(k => !seedAnahtarlari.has(k));

  if (seeddeOlupDbdeYok.length) {
    console.log(`\n⚠ SEED'DE VAR, DB'DE YOK (${seeddeOlupDbdeYok.length}):`);
    for (const k of seeddeOlupDbdeYok) {
      console.log(`   · ${k} — satırı yok ⇒ \`flags.${k}?.enabled\` undefined ⇒ KAPALI sayılır`);
    }
  }
  if (dbdeOlupSeeddeYok.length) {
    console.log(`\n⚠ DB'DE VAR, SEED'DE YOK (${dbdeOlupSeeddeYok.length}):`);
    for (const k of dbdeOlupSeeddeYok) {
      console.log(`   · ${k} — yeni ortam kurulursa BU SATIR DOĞMAZ`);
    }
  }

  console.log(
    `\nÖZET: ${satirlar.length} satır · ${acik.length} açık · ${kapali.length} kapalı`,
  );
  console.log('⚠ Bu çıktı ANLIK bir ölçümdür; kopyalanıp belgeye yazılırsa o gün bayatlar.\n');
}

main()
  .catch(e => {
    console.error('🔴 ÖLÇÜLEMEDİ:', e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
