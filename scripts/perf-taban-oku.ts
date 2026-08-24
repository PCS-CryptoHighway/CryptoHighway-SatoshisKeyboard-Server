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
 *   npx tsx scripts/perf-taban-oku.ts                    (hedefi basar)
 *   PROD_OK=1 DATABASE_URL=<prod> npx tsx ...            (prod okuması)
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/** KAPI-1 ölçütü — plan §4.11, Apple'ın kendi hitch metriği. */
const MIN_FPS_ESIK = 110;
const HITCH_ESIK = 5.0;
/** Bir cihazın tabanı tek pencereden okunmaz. */
const EN_AZ_ORNEK = 3;

type Props = {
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
};

/** Hedef veritabanının HOST + DB adı — kimlik bilgisi ASLA basılmaz. */
function hedef(): { host: string; db: string; yerel: boolean } {
  const u = process.env.DATABASE_URL ?? '';
  const m = /@([^/:]+)(?::\d+)?\/([^?\s]+)/.exec(u);
  const host = m?.[1] ?? '(bilinmiyor)';
  return { host, db: m?.[2] ?? '(bilinmiyor)', yerel: host === 'localhost' || host === '127.0.0.1' };
}

async function main(): Promise<number> {
  // 🔴 KAYNAĞI ÖNCE BAS. Bir ölçümün sayısı doğru olsa bile YANLIŞ
  // veritabanından geliyorsa ölçüm değildir.
  const h = hedef();
  console.log(`\n   kaynak: ${h.host} / ${h.db}`);
  if (h.yerel && process.env.PROD_OK !== '1') {
    console.error('\n🔴 ÖLÇÜLEMEDİ: hedef YEREL veritabanı — prod tabanı buradan okunmaz.');
    console.error('   Yerel DB test verisi taşır; oradan çıkan sayı "taban" DEĞİLDİR.');
    console.error('   Prod için: DATABASE_URL=<prod> PROD_OK=1 npx tsx scripts/perf-taban-oku.ts');
    return 1;
  }

  // `FunnelTelemetry` → `POST /logs/error` → `UiErrorLog`.
  // `message` = "funnel <olay>", `meta` = props. Emsal: first-60s-report.
  const olaylar = await prisma.uiErrorLog.findMany({
    where: { message: 'funnel perf_sample' },
    orderBy: { createdAt: 'desc' },
    take: 500,
    select: { createdAt: true, meta: true, userId: true },
  });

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
               pspub: Number(p.priceStorePub) };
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

  console.log('\n═══ TABAN FPS / HITCH — prod örnekleri ═══\n');
  console.log(`   örnek     : ${gecerli.length} · cihaz ${cihazlar}`);
  console.log(`   ilk/son   : ${gecerli[gecerli.length - 1].at.toISOString()} → ${gecerli[0].at.toISOString()}`);
  console.log(`   min fps   : ${enKotuFps}   (eşik ≥ ${MIN_FPS_ESIK})`);
  console.log(`   hitch     : ${enKotuHitch.toFixed(1)} ms/s   (eşik ≤ ${HITCH_ESIK})`);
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
  const hitchGecti = enKotuHitch <= HITCH_ESIK;

  if (fpsGecti && hitchGecti) {
    console.log('✅ KAPI-1 AÇIK — min fps ve hitch ölçütü karşılanıyor.');
    console.log('   ⚠ Bu bir TABANDIR, garanti değil: yalnız HUD açıkken gezilen');
    console.log('     ekranları kapsar. Kapsanmayan ekran ölçülmemiştir.');
    return 0;
  }

  console.error('🔴 KAPI-1 KAPALI:');
  if (!fpsGecti) console.error(`   ✕ min fps ${enKotuFps} < ${MIN_FPS_ESIK}`);
  if (!hitchGecti) console.error(`   ✕ hitch ${enKotuHitch.toFixed(1)} > ${HITCH_ESIK} ms/s`);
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
