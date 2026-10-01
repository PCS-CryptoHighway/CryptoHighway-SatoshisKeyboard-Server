/**
 * TABAN FPS/HITCH — prod'dan OKUMA (TALEP-05'in kapanış yarısı, 2026-08-24)
 *
 * ═══ NİYE VAR ═════════════════════════════════════════════════════════════
 * `karne/perf-taban-2026-08-22/OLCUM.md` bugüne dek `OLCULEMEDI` ile durdu.
 * Kural yazılıydı — *"taban alınmadan chrome/hareket dokunuşu land edilemez"* —
 * ve dosyanın kendi itirafı: **479 commit boyunca sessizce çiğnendi.**
 * Sebebi ölçümün zorluğu değildi: ölçüm birinin telefonda HUD'a bakıp sayıyı
 * ELLE YAZMASINA bağlıydı ve o adım hiç gelmedi.
 *
 * Bu turda iOS tarafı `perf_sample` olayı göndermeye başladı (HUD açıkken,
 * ~30 sn'de bir, ısınma penceresi hariç). Bu script o örnekleri okur ve
 * KAPI-1 ölçütünü uygular: **min fps ≥ 110 VE hitch ≤ 5 ms/s.**
 *
 * ═══ VAKUM KORUMASI ═══════════════════════════════════════════════════════
 * Sıfır örnek "performans iyi" DEĞİLDİR — "kimse HUD'u açmadı" demektir.
 * İkisi aynı şekle sahip olamaz, o yüzden örnek yoksa exit 1 + ÖLÇÜLEMEDİ.
 * Aynı sebeple az örnek de hüküm vermez: tek bir 30 sn'lik pencere bir
 * cihazın tabanı değildir.
 *
 * 🔴🔴 VE İLK YAZIM YANLIŞ TABLOYU OKUYORDU (2026-08-24, aynı gün yakalandı).
 * `perf_sample` olayını `FunnelTelemetry` gönderiyor ve o hat bilerek
 * `POST /logs/error` → **`UiErrorLog`** kullanıyor (public uç; `/analytics/events`
 * token ZORUNLU tutuyor ve misafirde 401 verirdi — performans ölçümü HERKESTEN
 * gelmeli). Ben ise `AnalyticsEvent` tablosunu sorguyordum: veri gitse bile
 * script onu ASLA bulamazdı ve "kimse HUD'u açmadı" diye YANLIŞ teşhis koyardı.
 * Çıktı doğruydu (0 örnek), sebebi yanlıştı — en pahalı hata sınıfı.
 *
 * 🔴 VE BU SCRIPT İLK YAZIMINDA HANGİ VERİTABANINA BAKTIĞINI SÖYLEMİYORDU
 * (2026-08-24, aynı gün yakalandı). Yerel `.env` `localhost/chw-test-tmp`e
 * bakıyor — yani kapı prod'u değil TEST veritabanını okuyordu ve çıktısı
 * yine de "ölçüm" gibi görünüyordu. Sayının kendisi makuldü; kaynağı yanlıştı.
 * Artık hedef HER koşumda basılır ve yerel bir hedefte hüküm VERİLMEZ.
 *
 * Kullanım:
 *   npx tsx scripts/perf-taban-oku.ts [--build <n> [--ekran]]   (--help: ayrıntı)
 *   PROD_OK=1 DATABASE_URL=<prod> npx tsx ...  · ekran tablosu → karne/kapi1/<n>.md
 */
import { PrismaClient } from '@prisma/client';
import { dbHedefi } from '../src/features/app/db-hedefi';
import { argumanlariOku, buildAl, buildSayilari, ekranKirilimi, karneMd, karneYaz, kirilimSatiri, konsolSatiri, YARDIM } from './perf-kirilim';

const prisma = new PrismaClient();

/** KAPI-1 ölçütü — plan §4.11, Apple'ın kendi hitch metriği. */
const MIN_FPS_ESIK = 110;
const HITCH_ESIK = 5.0;
/** Bir cihazın tabanı tek pencereden okunmaz. */
const EN_AZ_ORNEK = 3;

type Props = {
  /** iOS `AuthTelemetry.appBuild` — `--build` bununla süzer. */
  build?: string;
  minFps?: string;
  hitchMsPerSec?: string;
  windows?: string;
  /** "1" = DEBUG derleme. KAPI-1 hükmü Debug örnekten VERİLEMEZ. */
  dbg?: string;
  /** "1" = simülatör. fps/hitch yalnız GERÇEK cihazda anlamlıdır. */
  sim?: string;
  /** Örneğin alındığı ekran — hitch'in ADRESİ. */
  ekran?: string;
  /** Oturum içindeki faz: acilis (~30 sn) · orta (30–180) · uzun (180+). */
  faz?: string;
  /** Bu pencerede kaç `PriceStore.shared.tickers[k]=v` ataması oldu. */
  priceStorePub?: string;
  /**
   * 🔴 APPLE EŞİĞİNİN KIYASLANABİLİR ALANI (2026-08-24).
   * `hitchMsPerSec` pencere MAX'ıdır ("en kötü yarım saniye"); Apple'ın
   * `5 ms/s` eşiği ise **hitch time ratio** — tüm süre boyunca biriken
   * hitch'in toplam süreye oranı, yani bir ORTALAMA. Bir MAX'ı ORTALAMA
   * eşiğiyle kıyaslamak sistematik olarak kırmızı üretir; ölçüm bu yüzden
   * "0/94 geçiyor" diyordu ve o cümle FAZLA SERTTİ.
   * ⇒ KAPI-1'in hitch yarısı artık YALNIZ bu alana uygulanır.
   */
  hitchOrt?: string;
};

// Hedef host/db çözümü TEK KAYNAKTA: `src/features/app/db-hedefi.ts`.
// Buraya ikinci bir kopya yazmak, bir gün ayrışacak iki gerçek üretmek
// olurdu — ve ayrışan yarı bir SIZINTI olurdu.
const hedef = () => dbHedefi(process.env.DATABASE_URL ?? '');

async function main(): Promise<number> {
  // `--help` ve bozuk argüman veritabanına HİÇ dokunmadan döner.
  const arg = argumanlariOku(process.argv.slice(2));
  if (!arg.ok) {
    console.error(`🔴 ${arg.hata}\n\n${YARDIM}`);
    return 2;
  }
  if (arg.yardim) {
    console.log(YARDIM);
    return 0;
  }

  // 🔴 KAYNAĞI ÖNCE BAS. Bir ölçümün sayısı doğru olsa bile YANLIŞ
  // veritabanından geliyorsa ölçüm değildir.
  const h = hedef();
  console.log(`\n   kaynak: ${h.host} / ${h.db}${arg.build ? ` · build ${arg.build}` : ''}`);
  if (h.yerel && process.env.PROD_OK !== '1') {
    console.error('\n🔴 ÖLÇÜLEMEDİ: hedef YEREL veritabanı — prod tabanı buradan okunmaz.');
    console.error('   Yerel DB test verisi taşır; oradan çıkan sayı "taban" DEĞİLDİR.');
    console.error('   Prod için: DATABASE_URL=<prod> PROD_OK=1 npx tsx scripts/perf-taban-oku.ts');
    return 1;
  }

  // `FunnelTelemetry` → `POST /logs/error` → `UiErrorLog`.
  // `message` = "funnel <olay>", `meta` = props. Emsal: first-60s-report.
  // `--build` süzmesi JS'te yapılır (JSON yol filtresi canlı DB'siz
  // sınanamaz); pencere o yüzden geniş — `perf-tarihce` emsali.
  const pencere = arg.build ? 5000 : 500;
  const tumu = await prisma.uiErrorLog.findMany({
    where: { message: 'funnel perf_sample' },
    orderBy: { createdAt: 'desc' },
    take: pencere,
    select: { createdAt: true, meta: true, userId: true },
  });
  const olaylar = arg.build ? tumu.filter((o) => buildAl(o.meta) === arg.build) : tumu;

  if (arg.build && tumu.length > 0 && olaylar.length === 0) {
    // 🔴 "Bu build'de örnek yok" ile "build alanı okunmuyor" aynı şekle
    // sahip — ayırt etmek için pencerede HANGİ build'ler var, basılır.
    console.error(`🔴 ÖLÇÜLEMEDİ: build ${arg.build} için hiç \`perf_sample\` yok.`);
    console.error(`   Son ${tumu.length} örnekteki build'ler: ` +
      buildSayilari(tumu.map((o) => o.meta)).slice(0, 12).map(([b, n]) => `${b}×${n}`).join(' · '));
    if (tumu.length === pencere) {
      console.error(`   ⚠ pencere doldu (${pencere}) — daha eski örnekler okunmadı.`);
    }
    console.error('   Yapılacak: o build cihaza kurulup HUD açık gezilmeden tablo çıkmaz.');
    return 1;
  }
  if (arg.build && tumu.length === pencere) {
    console.log(`   ⚠ pencere doldu (${pencere}) — build ${arg.build}in daha eski örnekleri okunmamış olabilir.`);
  }

  if (olaylar.length === 0) {
    // 🔴 İKİ FARKLI SIFIR VAR ve aynı şekle sahipler — ayırt edilmeden
    // hüküm verilmez:
    //   (a) telemetri hattı ÇALIŞIYOR ama HUD hiç açılmadı
    //   (b) telemetri hattı ÖLÜ — hiçbir olay gelmiyor
    // (b)'yi (a) sanmak, "kimse denemedi" diye bekleyip aylarca kör kalmaktır.
    const hatCanli = await prisma.uiErrorLog.count({
      where: { message: { startsWith: 'funnel ' } },
    });
    if (hatCanli === 0) {
      console.error('🔴 ÖLÇÜLEMEDİ: telemetri hattı ÖLÜ — hiç `funnel ` olayı yok.');
      console.error('   Bu "HUD açılmadı" DEĞİLDİR: hiçbir olay gelmiyor demektir.');
      console.error('   Önce hattı onar (FunnelTelemetry → POST /logs/error).');
      return 1;
    }
    console.error(`🔴 ÖLÇÜLEMEDİ: hiç \`perf_sample\` yok (hat CANLI — ${hatCanli} funnel olayı var).`);
    console.error('   Bu "performans iyi" DEĞİLDİR — HUD hiç açılmamış demektir.');
    console.error('   Yapılacak: cihazda Ayarlar → Graphics → FPS sayacını AÇ, 1-2 dk gez.');
    return 1;
  }

  const okunan = olaylar
    .map((o) => {
      const p = (o.meta ?? {}) as Props;
      const minFps = Number(p.minFps);
      const hitch = Number(p.hitchMsPerSec);
      return { minFps, hitch, windows: Number(p.windows), at: o.createdAt,
               id: o.userId ?? '?', dbg: p.dbg, sim: p.sim,
               ekran: p.ekran ?? '?', faz: p.faz ?? '?',
               pspub: Number(p.priceStorePub),
               hitchOrt: p.hitchOrt === undefined ? null : Number(p.hitchOrt) };
    })
    .filter((x) => Number.isFinite(x.minFps) && Number.isFinite(x.hitch) && x.minFps > 0);

  // 🔴 DEBUG ÖRNEĞİ HÜKÜM VEREMEZ (2026-08-24'te canlı yakalandı).
  //
  // İlk gerçek ölçüm geldiğinde 176 örneğin 176'sı `dbg=1` çıktı: Debug
  // derlemede optimizasyon kapalı (`-Onone`), assertion'lar açık, SwiftUI
  // hata ayıklama yükü var. O sayılarla "oyun kasıyor" demek, aletin
  // maliyetini oyunun maliyeti sanmaktır. Planın kendi kuralı zaten
  // "Release + cihaz" diyordu; eksik olan, ölçümün BUNU DENETLEMESİYDİ.
  //
  // ⚠ Debug örnekler SİLİNMEZ — sayılır ve raporlanır. "Ölçüm yok" ile
  // "ölçüm var ama geçersiz" farklı şeylerdir ve karıştırılmamalıdır.
  const debugOrnek = okunan.filter((x) => x.dbg === '1').length;
  const simOrnek = okunan.filter((x) => x.sim === '1').length;
  const gecerli = okunan.filter((x) => x.dbg !== '1' && x.sim !== '1');

  // 🔴 EKRAN × BUILD KARNESİ (M5 S6-d) — hüküm kuralı aşağıdakiyle AYNI,
  // ekran başına uygulanır. Geçerli örnek olmasa da yazılır: "ölçüm var
  // ama geçersiz" de bir kayıttır ve sayıları karnede durur.
  if (arg.ekran && arg.build) {
    const esik = { minFps: MIN_FPS_ESIK, hitchOrt: HITCH_ESIK, enAzOrnek: EN_AZ_ORNEK };
    const satirlar = ekranKirilimi(gecerli, esik);
    const md = karneMd({
      build: arg.build,
      kaynak: h,
      uretildi: new Date(),
      esik,
      sayim: { okunan: okunan.length, debug: debugOrnek, sim: simOrnek, gecerli: gecerli.length,
               cihaz: new Set(gecerli.map((x) => x.id)).size },
      aralik: gecerli.length ? { ilk: gecerli[gecerli.length - 1].at, son: gecerli[0].at } : null,
      genel: kirilimSatiri('(build geneli)', gecerli, esik),
      satirlar,
    });
    const goreli = karneYaz(arg.build, md);
    console.log(`\n   ── ekran × build ${arg.build} (en kötüden; hüküm hitch ORT'a) ──`);
    satirlar.forEach((s) => console.log(konsolSatiri(s)));
    console.log(`   karne yazıldı: ${goreli}\n`);
  }

  if (gecerli.length === 0) {
    console.error(`🔴 ÖLÇÜLEMEDİ: ${okunan.length} örnek var ama HİÇBİRİ hüküm veremez.`);
    console.error(`   DEBUG derlemeden: ${debugOrnek} · simülatörden: ${simOrnek}`);
    console.error('   Debug\'da optimizasyon KAPALI (-Onone) — o sayılar oyunun değil');
    console.error('   ALETİN maliyetidir. KAPI-1 yalnız RELEASE + GERÇEK CİHAZ ister.');
    console.error('   Yapılacak: TestFlight sürümünü (Release) cihaza kur, HUD\'u aç, gez.');
    return 1;
  }
  if (debugOrnek > 0 || simOrnek > 0) {
    console.log(`   ⓘ ${debugOrnek} Debug + ${simOrnek} simülatör örneği HÜKÜMDEN DÜŞÜLDÜ.`);
  }

  if (gecerli.length < EN_AZ_ORNEK) {
    console.error(`🔴 ÖLÇÜLEMEDİ: yalnız ${gecerli.length} geçerli örnek (en az ${EN_AZ_ORNEK} gerek).`);
    console.error('   Tek bir 30 sn\'lik pencere bir cihazın TABANI değildir.');
    return 1;
  }

  // Taban = en kötü gözlenen değer. Ortalama YANILTIR: 120Hz'de tek bir
  // 40 ms takılma ortalamayı ancak birkaç fps düşürür ama oyuncunun gördüğü
  // şey tam olarak o takılmadır.
  const enKotuFps = Math.min(...gecerli.map((x) => x.minFps));
  const enKotuHitch = Math.max(...gecerli.map((x) => x.hitch));
  const cihazlar = new Set(gecerli.map((x) => x.id)).size;

  // 🔴 KAPI-1'in HITCH YARISI — yalnız `hitchOrt`a uygulanır (2026-08-24).
  // `hitch` (= `hitchMsPerSec`) pencere MAX'ıdır; Apple'ın 5 ms/s eşiği
  // ORTALAMA (`hitch time ratio`) içindir. Eski karşılaştırma elma-armuttu.
  const ortluOrnek = gecerli.filter((x) => x.hitchOrt !== null && Number.isFinite(x.hitchOrt));
  const enKotuOrt = ortluOrnek.length ? Math.max(...ortluOrnek.map((x) => x.hitchOrt as number)) : null;
  // Tutarlılık: ortalama MAX'ı geçemez. Geçiyorsa hesap bozuktur.
  const tutarsiz = ortluOrnek.filter((x) => (x.hitchOrt as number) > x.hitch + 0.05).length;

  console.log('\n═══ TABAN FPS / HITCH — prod örnekleri ═══\n');
  console.log(`   örnek     : ${gecerli.length} · cihaz ${cihazlar}`);
  console.log(`   ilk/son   : ${gecerli[gecerli.length - 1].at.toISOString()} → ${gecerli[0].at.toISOString()}`);
  console.log(`   min fps   : ${enKotuFps}   (eşik ≥ ${MIN_FPS_ESIK})`);
  console.log(`   hitch MAX : ${enKotuHitch.toFixed(1)} ms/s   (en kötü 0,5 sn penceresi — EŞİK UYGULANMAZ)`);
  if (enKotuOrt === null) {
    console.log(`   hitch ORT : ⓘ ÖLÇÜLEMEDİ — ${gecerli.length} örneğin hiçbirinde \`hitchOrt\` yok.`);
    console.log('               Bu alan olmadan KAPI-1\'in hitch yarısı yargılanamaz;');
    console.log('               `hitchMsPerSec` bir MAX\'tır, Apple eşiği ORTALAMA içindir.');
  } else {
    console.log(`   hitch ORT : ${enKotuOrt.toFixed(1)} ms/s   (eşik ≤ ${HITCH_ESIK}) · ${ortluOrnek.length}/${gecerli.length} örnek`);
    if (tutarsiz > 0) {
      console.log(`   🔴 TUTARSIZ: ${tutarsiz} örnekte ORT > MAX — hesap bozuk, sayı okunmaz.`);
    }
  }
  console.log('');

  // 🔴 EKRAN KIRILIMI — bir ölçüm sebebi göstermiyorsa yalnız bir alarmdır.
  // "Oyun kasıyor" bir cümle; "şu ekran kasıyor" bir ADRES.
  const ekranlar = new Map<string, { n: number; enKotuFps: number; enKotuHitch: number }>();
  for (const x of gecerli) {
    const k = x.ekran ?? '?';
    const g = ekranlar.get(k) ?? { n: 0, enKotuFps: Infinity, enKotuHitch: 0 };
    g.n += 1;
    g.enKotuFps = Math.min(g.enKotuFps, x.minFps);
    g.enKotuHitch = Math.max(g.enKotuHitch, x.hitch);
    ekranlar.set(k, g);
  }
  if (ekranlar.size > 1 || !ekranlar.has('?')) {
    // `--ekran` açıkken bu blok basılmaz: yukarıdaki karne aynı kırılımı
    // DOĞRU metrikle (hitch ORT) verir; bu blok eşiği MAX'a uyguluyor.
    if (!arg.ekran) {
      console.log('   ── ekran kırılımı (en kötüden) ──');
      [...ekranlar.entries()]
        .sort((a, b) => b[1].enKotuHitch - a[1].enKotuHitch)
        .slice(0, 8)
        .forEach(([k, g]) => {
          const bayrak = g.enKotuHitch > HITCH_ESIK || g.enKotuFps < MIN_FPS_ESIK ? '🔴' : '✅';
          console.log(
            `   ${bayrak} ${k.padEnd(28)} n=${String(g.n).padStart(3)} · ` +
            `min ${String(g.enKotuFps).padStart(3)} · hitch ${g.enKotuHitch.toFixed(1)}`,
          );
        });
    }

    // 🔴 EKRAN × FAZ kırılımı — bir hitch açılışta mı orta oturumda mı uzun
    // oturumun sonunda mı? İkisi çok farklı kusur sınıflarıdır:
    // açılış = tek seferlik kurulum · orta+uzun = kalıcı sürücü.
    const ef = new Map<string, { n: number; enKotuFps: number; enKotuHitch: number; pubMax: number; pubOrt: number; pubSayi: number }>();
    for (const x of gecerli) {
      if (x.hitch <= HITCH_ESIK && x.minFps >= MIN_FPS_ESIK) continue; // sağlam örnek — gürültü
      const k = `${x.ekran ?? '?'}·${x.faz ?? '?'}`;
      const g = ef.get(k) ?? { n: 0, enKotuFps: Infinity, enKotuHitch: 0, pubMax: 0, pubOrt: 0, pubSayi: 0 };
      g.n += 1;
      g.enKotuFps = Math.min(g.enKotuFps, x.minFps);
      g.enKotuHitch = Math.max(g.enKotuHitch, x.hitch);
      if (Number.isFinite(x.pspub) && x.pspub >= 0) {
        g.pubMax = Math.max(g.pubMax, x.pspub);
        g.pubOrt += x.pspub;
        g.pubSayi += 1;
      }
      ef.set(k, g);
    }
    if (ef.size) {
      console.log('   ── ekran × faz (yalnız BAŞARISIZ örnekler, en kötüden) ──');
      [...ef.entries()]
        .sort((a, b) => b[1].enKotuHitch - a[1].enKotuHitch)
        .slice(0, 10)
        .forEach(([k, g]) => {
          const pub = g.pubSayi > 0
            ? `· PS pub ort ${Math.round(g.pubOrt / g.pubSayi)} · max ${g.pubMax}`
            : '';
          console.log(
            `   🔴 ${k.padEnd(28)} n=${String(g.n).padStart(3)} · ` +
            `min ${String(g.enKotuFps).padStart(3)} · hitch ${g.enKotuHitch.toFixed(1)} ${pub}`,
          );
        });
      console.log(
        '   ⓘ PS pub = bu 30 sn\'de kaç `PriceStore.tickers[k]=v` ataması oldu.\n' +
        '     Yüksek + hitch yüksek = kaynak PriceStore. Düşük + hitch yüksek = başka.',
      );
    }
    console.log('');
  }

  const fpsGecti = enKotuFps >= MIN_FPS_ESIK;
  // 🔴 Hitch hükmü YALNIZ `hitchOrt`tan verilir. Alan yoksa hüküm
  // VERİLMEZ — "geçti" de denmez, "kaldı" da: ÖLÇÜLEMEDİ denir.
  // Eski kod `enKotuHitch` (pencere MAX'ı) ile yargılıyordu ve o, Apple'ın
  // ORTALAMA eşiğiyle kıyaslanamaz; sistematik olarak kırmızı üretiyordu.
  const hitchGecti = enKotuOrt === null ? null : enKotuOrt <= HITCH_ESIK;

  if (enKotuOrt === null) {
    console.error('🔴 KAPI-1 ÖLÇÜLEMEDİ — hitch yarısı yargılanamıyor.');
    console.error(`   min fps yarısı: ${fpsGecti ? '✅ geçti' : `✕ ${enKotuFps} < ${MIN_FPS_ESIK}`}`);
    console.error('   `hitchOrt` alanı hiçbir örnekte yok. Bu alanı taşıyan bir');
    console.error('   sürüm cihaza kurulup HUD ile gezilmeden hitch hükmü verilemez.');
    console.error('   ⚠ "Geçti" demek de "kaldı" demek de yanlış olurdu.');
    return 1;
  }

  if (fpsGecti && hitchGecti) {
    console.log('✅ KAPI-1 AÇIK — min fps ve hitch ölçütü karşılanıyor.');
    console.log('   ⚠ Bu bir TABANDIR, garanti değil: yalnız HUD açıkken gezilen');
    console.log('     ekranları kapsar. Kapsanmayan ekran ölçülmemiştir.');
    return 0;
  }

  console.error('🔴 KAPI-1 KAPALI:');
  if (!fpsGecti) console.error(`   ✕ min fps ${enKotuFps} < ${MIN_FPS_ESIK}`);
  if (!hitchGecti) {
    console.error(`   ✕ hitch ORT ${enKotuOrt.toFixed(1)} > ${HITCH_ESIK} ms/s`);
    console.error(`     (en kötü pencere MAX'ı ${enKotuHitch.toFixed(1)} — bilgi, eşik değil)`);
  }
  console.error('   ⇒ BLOK B (piksel-diff riskli kalemler) açılmaz; önce BLOK A.');
  return 1;
}

main()
  .then((c) => prisma.$disconnect().then(() => process.exit(c)))
  .catch(async (e) => {
    console.error(`🔴 ÖLÇÜLEMEDİ: ${e instanceof Error ? e.message : String(e)}`);
    await prisma.$disconnect();
    process.exit(1);
  });
