/**
 * SEZON AÇILIŞI — `SeasonDefinition.active` bayrağını ve sezonun premium
 * paketini (`PackDefinition.active`) BİRLİKTE kaldırır. Yalnız yerel DB.
 *
 *   ön kontrol (HİÇBİR ŞEY YAZMAZ):  npx tsx scripts/open-season-2.ts
 *   gerçek koşum:                    ALLOW_WRITE=1 npx tsx scripts/open-season-2.ts
 *   başka sezon:                     SEASON_CODE=season_3 ... (varsayılan season_2)
 *
 * Mantık ve gerekçe: `open-season-2.core.ts` (paket adımı + yerel kapı, 2026-09-25).
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN AYRI BİR SCRIPT
 *
 * `season-rollover.job` YALNIZ `status` yönetir (ENDED / ACTIVE). `active`
 * bayrağı bilerek ona bırakılmadı: sezonun oyuncuya AÇILMASI bir dark-launch
 * kararıdır, takvimin otomatiği değil. Ama o karar unutulabilir bir tek
 * boolean'dır ve unutulursa hiçbir şey bağırmaz — Sezon 1 tam olarak böyle
 * kapandı: 61 ilerleme, 0 premium satış, sıfır uyarı.
 *
 * Bu script o kararı TEK KOMUTA indirir ve öncesinde hattın tamamını ölçer.
 * Kalkanın C1.7 kuralı (storefront-guard) devirden 7 gün önce bağırır;
 * bu script de bağırılan şeyi kapatan alettir. İkisi bir çifttir.
 *
 * `getActiveSeason` DÖRT kapılıdır: status ACTIVE + active true + startsAt<=now
 * + endsAt>now. Bu script yalnız İKİNCİ kapıyı açar. Sezon penceresi gelmeden
 * hiçbir şey görünmez — yani devirden ÖNCE koşmak GÜVENLİDİR ve doğrusudur.
 */

import prisma from '../src/core/config/db';
import { sezonAcilisi } from './open-season-2.core';

const SEASON_CODE = process.env.SEASON_CODE ?? 'season_2';

async function main(): Promise<void> {
  const write = process.env.ALLOW_WRITE === '1';
  console.log(
    write
      ? '== GERÇEK KOŞUM (ALLOW_WRITE=1) =='
      : '== ÖN KONTROL — hiçbir şey yazılmaz (yazmak için ALLOW_WRITE=1) ==',
  );
  console.log(`== hedef sezon: ${SEASON_CODE}`);

  const s = await sezonAcilisi({ seasonCode: SEASON_CODE, write, log: l => console.log(l) });
  console.log('');

  if (s.kod === 'YEREL_DEGIL') {
    console.error('HATA: bağlantı yerel geliştirme DB\'si değil — sezon verisi okunmadı, hiçbir şey yazılmadı.');
    process.exitCode = 3;
    return;
  }
  if (s.kod === 'SEZON_YOK') {
    console.error(`HATA: '${SEASON_CODE}' kodlu sezon YOK. Önce seed edilmeli.`);
    process.exitCode = 1;
    return;
  }

  for (const k of s.kontroller) {
    console.log(`  ${k.durum.padEnd(8)} ${k.ad.padEnd(18)} ${k.detay}`);
  }
  console.log(`\n== vitrin kalkanı · bu sezonun ihlalleri: ${s.sezonIhlalleri.length}`);
  for (const v of s.sezonIhlalleri) console.log(`   [${v.kind}] ${v.surface}/${v.id}: ${v.detail}`);

  switch (s.kod) {
    case 'ENGEL': {
      const eksik = s.kontroller.filter(k => k.durum === 'EKSİK').map(k => k.ad);
      console.error(`\n== AÇILMADI — ${eksik.length} ön koşul eksik: ${eksik.join(', ')}`);
      console.error('   Bunlar kapanmadan açmak vitrine ölü buton koyar. Hiçbir şey yazılmadı.');
      process.exitCode = 1;
      return;
    }
    case 'ZATEN_ACIK':
      console.log('\n== SEZON VE PAKETİ ZATEN AÇIK — yapılacak bir şey yok. ==');
      return;
    case 'ON_KONTROL_TEMIZ':
      console.log('\n== ÖN KONTROL TEMİZ. Açmak için:');
      console.log(`   ${SEASON_CODE !== 'season_2' ? `SEASON_CODE=${SEASON_CODE} ` : ''}ALLOW_WRITE=1 npx tsx scripts/open-season-2.ts`);
      return;
    case 'ACILDI':
      console.log(`\n== AÇILDI (tek işlem): ${s.yazilan.join(' · ')}`);
      if (s.sezonIhlalleri.length > 0) {
        console.error('   ⚠ Kalkan bu sezon için hâlâ ihlal görüyor — yukarıdaki satırlar.');
        process.exitCode = 1;
      } else {
        console.log('   Kalkan bu sezon için 0 ihlal görüyor.');
      }
  }
}

main()
  .catch(e => {
    console.error('HATA:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
