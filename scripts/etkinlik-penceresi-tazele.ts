/**
 * ETKİNLİK PENCERESİ TAZELEME — üç etkinlik 15+ gündür ölü (2026-08-22).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════════
 * Prod ölçümü (salt-okur): `EVENTS_ENABLED` bayrağı **%100 AÇIK** ama aktif
 * etkinlik **SIFIR** — üçü de 15-19 gün önce bitmiş:
 *   double_yield_weekend   ENDED, 19 gün önce
 *   trading_cup_launch     ENDED, 15 gün önce
 *   lfa_tournament_launch  ENDED, 15 gün önce
 *
 * Sonuç: oyuncu Events'e giriyor ve boş görüyor. Ve `LiveEventDetailView`
 * pack satıyor — yani bir GELİR HATTI kapalı. `money-in-master-plan.md` §2c
 * bunu *"[CLAUDE, onayla] tarih tazeleme"* diye bırakmış.
 *
 * ⚠ Bu, ana planın F1.15'te kaydettiği sınıfın aynısı: **kod doğru, İÇERİK yok.**
 * Sezon 2 de, ASC ürünleri de aynı şekilde kapalıydı. Gelir makinesi hazır,
 * depo boş.
 *
 * ═══ NE YAPAR / NE YAPMAZ ════════════════════════════════════════════════════
 * · YALNIZ `startsAt` / `endsAt` / `status` / `active` alanlarına dokunur.
 * · Ödül tablosuna (`rewardConfigJson`), tipe, koda, isme DOKUNMAZ — içerik
 *   kararı LiveOps'a aittir ve bu script bir tarih tazelemesidir, bir tasarım
 *   değişikliği değil.
 * · Yeni etkinlik YARATMAZ. Var olanı yeniden açar (dönüştür-silme ruhu).
 * · Pencere: bir sonraki Cuma 18:00 UTC → Pazar 22:00 UTC. Sabit değil,
 *   ÇALIŞMA ANINDA hesaplanır — böylece script bayatlamaz.
 * · Sezon penceresiyle çakışma DENETLENİR: aktif sezon yoksa ya da etkinlik
 *   penceresi sezonun dışına taşıyorsa UYARIR (sezon ödülleri etkinlik
 *   çarpanlarına bağlı olabilir).
 *
 * ═══ KULLANIM ════════════════════════════════════════════════════════════════
 *   npx tsx scripts/etkinlik-penceresi-tazele.ts             # SALT-OKUR
 *   ALLOW_WRITE=1 npx tsx scripts/etkinlik-penceresi-tazele.ts
 *
 * ⚠ Varsayılan salt-okurdur ve neyin neye döneceğini TEK TEK basar.
 */
import prisma from '../src/core/config/db';

const YAZ = process.env.ALLOW_WRITE === '1';

/** Bir sonraki Cuma 18:00 UTC → Pazar 22:00 UTC. Çalışma anında hesaplanır. */
function haftaSonuPenceresi(now: Date): { basla: Date; bit: Date } {
  const basla = new Date(now);
  const gun = (5 - basla.getUTCDay() + 7) % 7 || 7; // 5 = Cuma
  basla.setUTCDate(basla.getUTCDate() + gun);
  basla.setUTCHours(18, 0, 0, 0);
  const bit = new Date(basla);
  bit.setUTCDate(bit.getUTCDate() + 2);
  bit.setUTCHours(22, 0, 0, 0);
  return { basla, bit };
}

async function main() {
  const now = new Date();
  const { basla, bit } = haftaSonuPenceresi(now);

  const ev = await prisma.liveEvent.findMany({ orderBy: { startsAt: 'desc' } });

  // 🔴 VAKUM: tablo boşsa "tazelenecek bir şey yok" iyi haber DEĞİLDİR.
  if (ev.length === 0) {
    console.log('🔴 VAKUM: LiveEvent tablosu BOŞ — tazelenecek etkinlik yok, YARATMAK bu scriptin işi değil.');
    process.exitCode = 1;
    return;
  }

  const aktif = ev.filter(
    e => e.status === 'ACTIVE' && e.active && e.startsAt <= now && e.endsAt > now,
  );
  console.log(`\n═══ ${ev.length} etkinlik · ŞU AN AKTİF: ${aktif.length}`);
  console.log(`═══ HEDEF PENCERE: ${basla.toISOString()} → ${bit.toISOString()}\n`);

  if (aktif.length > 0) {
    console.log('✅ Zaten aktif etkinlik VAR — tazeleme YAPILMAZ.');
    for (const e of aktif) console.log(`   · ${e.code} (${e.endsAt.toISOString()}'e kadar)`);
    return;
  }

  // Sezon penceresi denetimi — etkinlik çarpanları sezon içinde anlamlı.
  const sezon = await prisma.seasonDefinition.findFirst({
    where: { status: 'ACTIVE', active: true, startsAt: { lte: now }, endsAt: { gt: now } },
    orderBy: [{ startsAt: 'desc' }, { id: 'asc' }],
  });
  if (!sezon) {
    console.log('⚠ AKTİF SEZON YOK — etkinlik açılabilir ama sezon çarpanı bağlamı eksik.');
  } else if (bit > sezon.endsAt) {
    console.log(
      `⚠ PENCERE SEZONUN DIŞINA TAŞIYOR: sezon ${sezon.endsAt.toISOString()}'de bitiyor, ` +
        `etkinlik ${bit.toISOString()}'de. Ödül/çarpan bağlamı yarıda kesilir.`,
    );
  } else {
    console.log(`✅ Pencere aktif sezonun içinde (sezon bitişi ${sezon.endsAt.toISOString()}).`);
  }

  console.log('\n── TAZELENECEK:');
  for (const e of ev) {
    const gun = Math.round((now.getTime() - e.endsAt.getTime()) / 86_400_000);
    console.log(`   ${e.code}`);
    console.log(`      şu an : ${e.status} · ${e.startsAt.toISOString()} → ${e.endsAt.toISOString()} (${gun} gün önce bitti)`);
    console.log(`      olacak: SCHEDULED · ${basla.toISOString()} → ${bit.toISOString()}`);
  }

  if (!YAZ) {
    console.log('\n== ÖN KONTROL (hiçbir şey yazılmadı). Uygulamak için:');
    console.log('   ALLOW_WRITE=1 npx tsx scripts/etkinlik-penceresi-tazele.ts\n');
    return;
  }

  // SCHEDULED yazılır, ACTIVE değil: durumu `reconcileEvents` cron'u çevirir.
  // Doğrudan ACTIVE yazmak, state-machine'i atlayıp cron'un beklediği geçişi
  // bozardı (aynı sınıfın emsali: season-rollover `active` bayrağına dokunmaz).
  const r = await prisma.liveEvent.updateMany({
    where: { id: { in: ev.map(e => e.id) } },
    data: { startsAt: basla, endsAt: bit, status: 'SCHEDULED', active: true },
  });
  console.log(`\n✅ ${r.count} etkinlik SCHEDULED olarak tazelendi.`);
  console.log('   Durumu `reconcileEvents` cron\'u (saatlik) ACTIVE\'e çevirecek.');
  console.log('   Doğrulama: npx tsx scripts/etkinlik-penceresi-tazele.ts (aktif ≥1 demeli)\n');
}

main()
  .catch(e => {
    console.error('🔴 ÖLÇÜLEMEDİ:', e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
