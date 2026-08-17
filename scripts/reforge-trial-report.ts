/**
 * REFORGE TRIAL HUNİSİ — SALT OKUR.
 *
 *   sunucuda:  set -a && . ./.env && set +a && npx tsx scripts/reforge-trial-report.ts
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (2026-08-17)
 *
 * `plan-authenticity-true-power-chain §2B` kalemi: *"Reforge Trial hunisi
 * (tat→bitiş→sahiplik→offer segmenti) uçtan uca akış denetimi flag açılınca
 * yapılacak."* Flag ÖLÇÜLDÜ: `REFORGE_TRIAL_ENABLED = true` — şart sağlandı
 * (plandaki "karanlık" notu bayat).
 *
 * Denetim yapıldı ve iki ayrı sonuç verdi:
 *
 *   ✅ MEKANİZMA ÇALIŞIYOR — iki kullanıcı da 3/3 hakkını tüketmiş, ikisinde
 *      de `completedAt` dolu, biri trial SONRASI gerçek klavye edinmiş
 *      ("tat, sonra kazan" tezinin ilk gerçek örneği). `endsAt` null =
 *      tasarımın "sıfır sahte-aciliyet" kanonu, doğrulandı.
 *
 *   🔴 ÖLÇÜM HATTI YOK — analytics'te YALNIZ `reforge_trial_start` var.
 *      Bitiş, sahiplik ve offer geçişi için OLAY YOK; huni ancak tablolar
 *      elle JOIN'lenerek çıkıyordu. Bu dosya o elle işi ORTADAN KALDIRIR.
 *
 * ⚠ YENİ İSTEMCİ OLAYI EKLENMEDİ, bilerek: bitiş `UserTrialGrant.completedAt`
 * ile, sahiplik `UserItem.createdAt > grant.createdAt` ile, offer segmenti
 * `OfferEvent` ile DB'den zaten türetilebiliyor. Türetilebilen şey için yeni
 * telemetri yüzeyi açmak, ölçülecek şeyi büyütmeden gürültüyü büyütür.
 *
 * HİÇBİR ŞEY YAZMAZ.
 */

import prisma from '../src/core/config/db';

const KIND = 'REFORGE';
/** Altında karar dayanağı OLMAZ; sayı yine basılır ama işaretlenir. */
const MIN_KOHORT = 20;

function pct(a: number, b: number): string {
  return b > 0 ? `%${Math.round((100 * a) / b)}` : '—';
}

async function main(): Promise<void> {
  const grantlar = await prisma.userTrialGrant.findMany({
    where: { kind: KIND },
    orderBy: { createdAt: 'asc' },
  });

  if (!grantlar.length) {
    console.log('\n═══ REFORGE TRIAL — hiç grant yok. Huni okunamaz.\n');
    return;
  }

  type Satir = {
    kullanici: string;
    kullanildi: number;
    toplam: number;
    bitti: boolean;
    sahiplikSonra: number;
    offer: number;
    satinAlma: number;
  };
  const satirlar: Satir[] = [];

  for (const g of grantlar) {
    const [u, klavyeler, offer, satinAlma] = await Promise.all([
      prisma.user.findUnique({ where: { id: g.userId }, select: { username: true } }),
      prisma.userItem.findMany({
        where: { userId: g.userId, item: { itemCode: { contains: 'KEYBOARD' } } },
        select: { createdAt: true },
      }),
      prisma.offerEvent.count({ where: { userId: g.userId } }),
      prisma.purchase.count({ where: { userId: g.userId, status: 'COMPLETED' } }),
    ]);

    satirlar.push({
      kullanici: u?.username ?? g.userId.slice(0, 10),
      kullanildi: g.usesTotal - g.usesRemaining,
      toplam: g.usesTotal,
      bitti: g.completedAt != null,
      // SAHİPLİK = trial'dan SONRA edinilen klavye. Öncekiler sayılmaz —
      // soru "tattıktan sonra kazandı mı", "klavyesi var mı" değil.
      sahiplikSonra: klavyeler.filter(k => k.createdAt > g.createdAt).length,
      offer,
      satinAlma,
    });
  }

  const n = satirlar.length;
  console.log(`\n═══ REFORGE TRIAL HUNİSİ  ·  ${n} grant / ${new Set(grantlar.map(g => g.userId)).size} kullanıcı\n`);

  for (const s of satirlar) {
    const uyari = s.kullanildi === 0 ? '  🔴 HİÇ KULLANMAMIŞ' : '';
    console.log(
      `  ${s.kullanici.padEnd(16)} kullanım ${s.kullanildi}/${s.toplam}` +
        ` · bitiş ${s.bitti ? '✅' : '🔴 YOK'}` +
        ` · trial SONRASI klavye ${s.sahiplikSonra}` +
        ` · offer ${s.offer} · satın alma ${s.satinAlma}${uyari}`,
    );
  }

  // ── HUNİ
  const tat = n;
  const kullanan = satirlar.filter(s => s.kullanildi > 0).length;
  const bitiren = satirlar.filter(s => s.bitti).length;
  const sahip = satirlar.filter(s => s.sahiplikSonra > 0).length;
  const offerli = satirlar.filter(s => s.offer > 0).length;
  const odeyen = satirlar.filter(s => s.satinAlma > 0).length;

  console.log('\n─── HUNİ (plan §2B: tat → bitiş → sahiplik → offer segmenti)\n');
  const satir = (ad: string, v: number) =>
    console.log(`  ${String(v).padStart(4)}  ${pct(v, tat).padStart(5)}  ${ad}`);
  satir('TAT — trial başlattı', tat);
  satir('kullandı (≥1 hak)', kullanan);
  satir('BİTİŞ — hakları tüketti', bitiren);
  satir('SAHİPLİK — trial SONRASI klavye edindi', sahip);
  satir('OFFER — teklif rayında göründü', offerli);
  satir('ödeme yaptı', odeyen);

  // ── TEZİN KENDİSİ
  console.log('\n─── TEZ: "tat, sonra kazan"\n');
  if (bitiren > 0) {
    console.log(
      `  Hakkını bitirenlerin ${pct(sahip, bitiren)}'i sonrasında GERÇEK klavye edindi` +
        ` (${sahip}/${bitiren}).`,
    );
  } else {
    console.log('  Hakkını bitiren yok — tez sınanamaz.');
  }

  if (n < MIN_KOHORT) {
    console.log(
      `\n  ⚠ Kohort ${n} grant. ≥${MIN_KOHORT} olmadan bu oranlar KARAR DAYANAĞI` +
        ' değildir; yalnız hattın uçtan uca ÇALIŞTIĞINI gösterir.',
    );
  }

  // ── ÖLÇÜM HATTININ KENDİ DURUMU
  const olaylar = await prisma.analyticsEvent.findMany({
    where: { name: { startsWith: 'reforge' } },
    select: { name: true },
  });
  const sayim = new Map<string, number>();
  for (const e of olaylar) sayim.set(e.name, (sayim.get(e.name) ?? 0) + 1);
  console.log('\n─── ÖLÇÜM HATTI (istemci olayları)\n');
  if (!sayim.size) console.log('  reforge_* olayı YOK.');
  for (const [k, v] of sayim) console.log(`  ${String(v).padStart(4)}  ${k}`);
  console.log(
    '\n  ⓘ Bitiş / sahiplik / offer için İSTEMCİ OLAYI YOK ve eklenmedi:' +
      '\n    üçü de DB\'den türetilebiliyor (completedAt · UserItem.createdAt · OfferEvent).' +
      '\n    Türetilebilen şey için yeni telemetri açmak gürültüyü büyütür.',
  );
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
