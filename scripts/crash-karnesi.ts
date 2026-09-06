/**
 * ÇÖKÜŞ KARNESİ — SALT OKUR.
 *
 *   sunucuda:   set -a && . ./.env && set +a && npx tsx scripts/crash-karnesi.ts
 *   son 7 gün:  DAYS=7 npx tsx scripts/crash-karnesi.ts
 *
 * Ne söyler: gerçek cihazda (dbg=0 sim=0) temiz-kapanış oranı, build başına
 * açılış/kirli/çöküş/donma, kirli kapanışın son sahnesi, cihaz yoğunluğu ve
 * MetricKit tanıları. Kurallar ve gerekçe: `src/features/analytics/crash-karnesi.service.ts`.
 *
 * 🔴 BOŞ SONUÇ BİR CEVAP DEĞİLDİR (PK-surec-10): hiç satır yoksa `exit 1`.
 * HİÇBİR ŞEY YAZMAZ.
 */
import { crashKarnesi, ORTAMLAR, type CrashKarnesi, K9_TABAN } from '../src/features/analytics/crash-karnesi.service';

const yuzde = (r: number | null): string => (r == null ? 'PAYDA YOK' : `%${(r * 100).toFixed(1)}`);

function bas(k: CrashKarnesi, gun: number): void {
  console.log(`ÇÖKÜŞ KARNESİ — son ${gun} gün (${k.since.toISOString()} → şimdi) · okunan satır ${k.toplamSatir}`);
  console.log('');
  console.log('ORTAM        açılış  kirli   temiz-kapanış  çöküş  donma  bellek-uyarısı  istisna');
  for (const o of ORTAMLAR) {
    const s = k.ortamlar[o];
    console.log(
      `${o.padEnd(12)} ${String(s.acilis).padStart(6)}  ${String(s.kirli).padStart(5)}   ${yuzde(s.temizOran).padStart(13)}  ${String(s.cokus).padStart(5)}  ${String(s.donma).padStart(5)}  ${String(s.bellekUyarisi).padStart(14)}  ${String(s.istisna).padStart(7)}`,
    );
  }
  console.log('');
  // K1‴ — MANŞET DÖNEN OYUNCUDAN. Tek-açılış kovası (Apple beta incelemesi /
  // duman testi sınıfı) ayrı basılır: sayı gerçektir, "oyuncu" değildir.
  const kd = k.gercek.kohort.donen;
  const kt = k.gercek.kohort.tekAcilis;
  console.log(
    `MANŞET (DÖNEN oyuncu — uygulamayı >=2 kez açan; ${kd.install} install): açılış ${kd.acilis} · temiz-kapanış ${yuzde(kd.temizOran)} · çöküş ${kd.cokus} · donma ${kd.donma}`,
  );
  console.log(
    `  tek-açılış kohortu (Apple beta incelemesi / duman sınıfı; ${kt.install} install): açılış ${kt.acilis} · temiz-kapanış ${yuzde(kt.temizOran)} · çöküş ${kt.cokus} · donma ${kt.donma}`,
  );
  console.log(`  (eski manşet — iki kohort birlikte: temiz-kapanış ${yuzde(k.ortamlar.gercek.temizOran)} · çöküş ${k.ortamlar.gercek.cokus} · donma ${k.ortamlar.gercek.donma} · cihaz ${k.gercek.cihazSayisi})`);
  console.log('');
  console.log('BUILD (gerçek)   açılış  kirli  temiz-kapanış  çöküş  donma');
  for (const b of k.gercek.buildler) {
    console.log(
      `${b.build.padEnd(16)} ${String(b.acilis).padStart(6)}  ${String(b.kirli).padStart(5)}  ${yuzde(b.temizOran).padStart(13)}  ${String(b.cokus).padStart(5)}  ${String(b.donma).padStart(5)}`,
    );
  }
  if (k.gercek.buildler.length === 0) console.log('  (gerçek cihazdan satır yok)');
  console.log('');
  console.log('KİRLİ KAPANIŞIN SON SAHNESİ (gerçek):');
  for (const s of k.gercek.sahneler) console.log(`  ${s.stage.padEnd(24)} ${s.n}`);
  if (k.gercek.sahneler.length === 0) console.log('  (yok)');
  console.log('');
  // K8 — donmanın sahnesi (⚠ donmanın YERİ değil, ZAMANI: son huni olayı)
  console.log(`DONMANIN SAHNESİ (donmadan önceki son huni olayı; toplam ${k.gercek.donmaSahneleri.reduce((a, s) => a + s.n, 0)}):`);
  for (const s of k.gercek.donmaSahneleri) console.log(`  ${s.stage.padEnd(28)} ${s.n}`);
  if (k.gercek.donmaSahneleri.length === 0) console.log('  (donma yok ya da sahne satırı okunmadı)');
  console.log('');
  // K9 — DÜŞEN KUYRUK VURUŞU (20.40): bağlantı koptuğunda kuyruğa giren ve
  // 25 sn+ eski diye DÜŞÜRÜLEN vuruş. Oyuncuya SÖYLENMİYOR (ağırlık 1).
  // ⚠ "0" tek başına TEMİZ demek değildir — hüküm tabanı da basılır.
  const dv = k.dusenVurus;
  const dvIsaret = dv.hukum === 'SESSİZ KAYIP' ? '🔴' : dv.hukum === 'TABAN YETERSİZ' ? '⚠' : '✅';
  console.log(
    `DÜŞEN KUYRUK VURUŞU (v3 zarfı): ${dvIsaret} ${dv.hukum} — ` +
      `düşen ${dv.qdToplam} · giden ${dv.qfToplam} · etkilenen oturum ${dv.qdVarOturum}/${dv.v3Oturum} ` +
      `(karar tabanı ${K9_TABAN})`,
  );
  console.log('');
  console.log('CİHAZ YOĞUNLUĞU (gerçek, ilk 5, kimlik 8 karakter):');
  for (const c of k.gercek.cihazlar) console.log(`  ${c.cihaz}  açılış ${c.acilis}  kirli ${c.kirli}`);
  if (k.gercek.cihazlar.length === 0) console.log('  (yok)');
  console.log('');
  // K7 — MetricKit çıkış sayaçları (20.18): OOM'un dürüst sayacı
  const cx = k.ortamlar.gercek.cikis;
  console.log(`ÇIKIŞ SAYAÇLARI (gerçek, MetricKit MXAppExitMetric; payload ${cx.payload}): ön plan — bellek ${cx.fgMem} · watchdog ${cx.fgWatchdog} · anormal ${cx.fgAbnormal} · badaccess ${cx.fgBadAccess} · illegal ${cx.fgIllegal} · normal ${cx.fgNormal} | arka plan — bellek ${cx.bgMem} · baskı ${cx.bgPressure} · watchdog ${cx.bgWatchdog} · anormal ${cx.bgAbnormal}`);
  console.log('');
  // K6 — çöküşün yeri (20.17): tepe ofset + dSYM UUID; sembolizasyon yalnız bu Mac'te.
  console.log(`ÇÖKÜŞÜN YERİ (gerçek; çerçeveli ${k.gercek.cerceveliCokus}/${k.ortamlar.gercek.cokus}) — build · uuid · f0 · n:`);
  for (const c of k.gercek.cerceveler) console.log(`  ${c.build.padEnd(6)} ${c.uuid.padEnd(36)} ${c.f0.padEnd(12)} ${c.n}`);
  if (k.gercek.cerceveler.length === 0) console.log('  (çerçeve taşıyan çöküş yok)');
  console.log('  sembolize: atos -o ~/Library/Developer/Xcode/DerivedData/chw-tf/CryptoHighway-<build>.xcarchive/dSYMs/CryptoHighway.app.dSYM/Contents/Resources/DWARF/CryptoHighway -arch arm64 -l 0x100000000 $((0x100000000 + f0))');
  console.log('');
  if (k.verKirliCokus > 0) console.log(`build'i bilinmeyen çöküş (pazarlama sürümü): ${k.verKirliCokus}`);
  if (k.uyarilar.length) {
    console.log('UYARILAR:');
    for (const u of k.uyarilar) console.log(`  ⚠ ${u}`);
  }
}

async function main(): Promise<number> {
  const gun = Number(process.env.DAYS ?? 30);
  if (!Number.isFinite(gun) || gun <= 0) {
    console.error(`DAYS geçersiz: ${process.env.DAYS}`);
    return 2;
  }
  const k = await crashKarnesi(gun);
  if (k.toplamSatir === 0) {
    console.error(`ARIZA: son ${gun} günde karne olayı hiç okunmadı — bağlantı/tablo/olay adları kontrol edilmeli (bu bir "0 çöküş" değildir)`);
    return 1;
  }
  bas(k, gun);
  return 0;
}

main()
  .then((kod) => process.exit(kod))
  .catch((e) => {
    console.error('ARIZA:', e instanceof Error ? e.message : e);
    process.exit(1);
  });
