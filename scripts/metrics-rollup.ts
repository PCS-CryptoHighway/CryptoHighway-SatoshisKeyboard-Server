/**
 * METRİK ROLLUP — p95 istek gecikmesi + WS bağlantısı + en yavaş cron
 * (2026-08-22)
 *
 * ═══ KUSUR NEYDİ ═════════════════════════════════════════════════════════
 * Sunucuda gecikme/metrik-alarm katmanı YOKTU. Ölçüldü:
 *   `grep -rlnE 'p95|percentile|histogram' src/` → yalnız LOG dosyaları;
 *   kaynak dosya sayısı SIFIR. `wsConnections|p95RequestMs|slowestCronMs`
 *   → src/ + scripts/ + tests/ genelinde 0 isabet.
 * Gözlem `pm2` + `/health` ile sınırlıydı: bir uç yavaşladığında, bir cron
 * bir sonraki tik'inin üstüne bindiğinde ya da soketler sessizce koptuğunda
 * hiçbir satır bunu söylemiyordu.
 *
 * ═══ 🔴 BU BETİĞİN KENDİ VAKUM TUZAĞI — VE NASIL KAPATILDI ═══════════════
 * Kalemin ilk tasarımı rollup'ı `logger.info('cron:*.completed', { ms })`
 * alanlarından türetiyordu. O ALAN YOKTU. Bugün yazılsaydı betik BOŞ LİSTE
 * üretir ve "eşik aşımı yok" derdi — aracın BAŞARISIZLIĞI başarısıyla aynı
 * şekle sahip olurdu. Bu depoda kayıtlı en pahalı hata sınıfı budur.
 *
 * Bu yüzden burada İKİ koruma var ve İKİSİ DE ÖNCE koşar:
 *   1. `dedektorSelftest()` — SENTETİK girdiyle ayrıştırıcının GERÇEKTEN
 *      çalıştığını kanıtlar. Günün durumuna değil, DEDEKTÖRE çapalıdır:
 *      log bugün boş olsa da bu test yeşil/kırmızı olmalıdır.
 *   2. ÖRNEK SAYISI — 0 istek satırı ayrıştırıldıysa çıkış 3'tür ve ekrana
 *      "ÖLÇÜM KOŞMADI" yazılır. `p95: 0` ASLA basılmaz; yokluk iyi habere
 *      çevrilmez.
 *
 * ═══ VERİ NEREDEN GELİYOR ════════════════════════════════════════════════
 * İstek süresi ZATEN ölçülüyor ama yalnız LOGA yazılıyor:
 *   `src/core/middlewares/logger.ts` → res.on('finish') → Date.now() - start
 *   çıktı satırı:  [2026-08-22 22:16:44] info: POST /x/y 200 - 8ms - ip: …
 * Bu betik o satırları okur. Süreç-içi biriktirme (ve dolayısıyla `/health`
 * üzerinden canlı p95) o middleware'e bir kanca ister; bu değişikliğin dosya
 * kapsamı dışında olduğu için `/health` p95'i `unmeasured` diye ADIYLA
 * bildiriyor — sıfır diye değil.
 *
 * ═══ KULLANIM ════════════════════════════════════════════════════════════
 *   npx tsx scripts/metrics-rollup.ts
 *   npx tsx scripts/metrics-rollup.ts --gun 2026-08-22
 *   npx tsx scripts/metrics-rollup.ts --log /yol/app.log --health http://127.0.0.1:3000/health
 *   npx tsx scripts/metrics-rollup.ts --selftest      # yalnız dedektör kanıtı
 *
 * ÇIKIŞ KODLARI
 *   0 = ölçüldü, tüm eşikler içinde
 *   2 = ÖLÇÜLDÜ ve en az bir eşik AŞILDI
 *   3 = ÖLÇÜM KOŞMADI / okunamadı / dedektör kırık   ← bilinmeyen ≠ temiz
 *
 * ⚠ Bu betik DEPLOY'U DURDURMAZ. Çağıranı `scripts/lib/health-verdict.sh`
 * sözleşmesindeki VERİ sınıfıdır: yüksek sesle bildirir, rollback tetiklemez.
 */

import fs from 'fs';
import path from 'path';
import readline from 'readline';

// ═══════════════════════════════════════════════════════════════════════════
// AYRIŞTIRICI — saf, yan etkisiz, sınanabilir
// ═══════════════════════════════════════════════════════════════════════════

export interface IstekOlcumu {
  yontem: string;
  yol: string;
  kod: number;
  ms: number;
}

/**
 * Winston'ın HTTP satırı:
 *   [2026-08-22 22:16:44] info: POST /refinement/refine 200 - 8ms - ip: ::ffff:127.0.0.1
 *
 * 🔴 SATIR BAŞINA ÇAPALI (`^\[`). Sebep: log dosyalarında çok satırlı nesne
 * dökümleri var ve içlerinde "8ms" gibi diziler geçebiliyor. Serbest bir
 * `(\d+)ms` araması, bir DÖKÜM SATIRINI istek satırı sanardı — bu deponun
 * kayıtlı dersi: *bir yorum, kodu taklit edebilir*. Desen tam biçimi ister:
 * damga + seviye + YÖNTEM + yol + 3 haneli kod + `- Nms -` + `ip:`.
 */
const ISTEK_DESENI =
  /^\[[^\]]+\]\s+(?:info|warn|error):\s+([A-Z]{3,7})\s+(\S+)\s+(\d{3})\s+-\s+(\d+)ms\s+-\s+ip:/;

export function satirdanIstek(satir: string): IstekOlcumu | null {
  const m = ISTEK_DESENI.exec(satir);
  if (m === null) return null;
  return { yontem: m[1], yol: m[2], kod: Number(m[3]), ms: Number(m[4]) };
}

/**
 * Yüzdelik. BOŞ KÜMEDE `null` DÖNER — `0` DEĞİL.
 * `0` dönmek "hiç ölçüm yok" ile "her istek anında bitti"yi aynı şekle
 * sokardı; bu betiğin var olma sebebi tam olarak o karışıklığı önlemek.
 */
export function yuzdelik(degerler: number[], p: number): number | null {
  if (degerler.length === 0) return null;
  const sirali = [...degerler].sort((a, b) => a - b);
  const indeks = Math.min(sirali.length - 1, Math.max(0, Math.ceil((p / 100) * sirali.length) - 1));
  return sirali[indeks];
}

export interface GecikmeOzeti {
  ornek: number;
  p50: number | null;
  p95: number | null;
  p99: number | null;
  enYavas: IstekOlcumu | null;
}

export function gecikmeOzeti(olcumler: IstekOlcumu[]): GecikmeOzeti {
  const ms = olcumler.map(o => o.ms);
  let enYavas: IstekOlcumu | null = null;
  for (const o of olcumler) if (enYavas === null || o.ms > enYavas.ms) enYavas = o;
  return {
    ornek: olcumler.length,
    p50: yuzdelik(ms, 50),
    p95: yuzdelik(ms, 95),
    p99: yuzdelik(ms, 99),
    enYavas,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// 🔴 DEDEKTÖR SELFTEST — SENTETİK GİRDİ, GÜNÜN DURUMU DEĞİL
//
// Bir kapı KENDİ KURULUMUNU ÖLÇMEMELİ ve DURUMA ÇAPALANMAMALI. Bugün log boş
// olsa da, yarın dolsa da bu testin hükmü DEĞİŞMEZ: kanıtladığı şey
// ayrıştırıcının çalıştığıdır. Ayrıştırıcı bozulursa (desen kayar, alan adı
// değişir) rollup sessizce "0 istek" der ve o sessizlik "trafik yoktu" diye
// okunurdu.
// ═══════════════════════════════════════════════════════════════════════════

export function dedektorSelftest(): { gecti: boolean; notlar: string[] } {
  const notlar: string[] = [];
  const yaz = (ok: boolean, ad: string) => {
    notlar.push(`${ok ? '✓' : '✕'} ${ad}`);
    return ok;
  };
  let gecti = true;

  const gercek = satirdanIstek(
    '[2026-08-22 22:16:44] info: POST /refinement/refine 200 - 8ms - ip: ::ffff:127.0.0.1',
  );
  gecti = yaz(gercek !== null && gercek.ms === 8 && gercek.kod === 200, 'gerçek biçimli satır ayrışıyor (8ms)') && gecti;

  const hata = satirdanIstek(
    '[2026-08-22 22:16:45] warn: GET /user/me 401 - 1240ms - ip: 10.0.0.1',
  );
  gecti = yaz(hata !== null && hata.ms === 1240 && hata.kod === 401, '4xx satırı da sayılıyor (gecikme başarıdan bağımsız)') && gecti;

  // 🔴 TAKLİT SATIR: içinde "500ms" geçiyor ama istek satırı DEĞİL.
  gecti = yaz(
    satirdanIstek("  reason: 'binance flush every 500ms - ip: yok',") === null,
    'döküm satırı istek sanılmıyor',
  ) && gecti;
  gecti = yaz(satirdanIstek('') === null, 'boş satır ayrışmıyor') && gecti;
  gecti = yaz(
    satirdanIstek('[2026-08-22 22:16:44] info: Scheduler service initialized. [17] jobs running.') === null,
    'istek olmayan info satırı ayrışmıyor',
  ) && gecti;

  // Yüzdelik matematiği + BOŞ KÜME sözleşmesi.
  const yuz = Array.from({ length: 100 }, (_, i) => i + 1);
  gecti = yaz(yuzdelik(yuz, 95) === 95, '1..100 için p95 = 95') && gecti;
  gecti = yaz(yuzdelik(yuz, 50) === 50, '1..100 için p50 = 50') && gecti;
  gecti = yaz(yuzdelik([], 95) === null, 'BOŞ küme p95 = null (0 DEĞİL)') && gecti;
  gecti = yaz(gecikmeOzeti([]).ornek === 0 && gecikmeOzeti([]).p95 === null, 'boş özet 0 örnek + null p95') && gecti;

  return { gecti, notlar };
}

// ═══════════════════════════════════════════════════════════════════════════
// LOG OKUMA
// ═══════════════════════════════════════════════════════════════════════════

function bugununLogu(kok: string, gun: string): string {
  return path.join(kok, 'src', 'logs', `application-${gun}.log`);
}

function isoGun(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export async function logdanOlc(dosya: string): Promise<IstekOlcumu[]> {
  const olcumler: IstekOlcumu[] = [];
  // Akış: log dosyaları 18 MB'a çıkabiliyor; tamamını belleğe almak gereksiz.
  const akis = readline.createInterface({
    input: fs.createReadStream(dosya, { encoding: 'utf-8' }),
    crlfDelay: Infinity,
  });
  for await (const satir of akis) {
    const o = satirdanIstek(satir);
    if (o !== null) olcumler.push(o);
  }
  return olcumler;
}

// ═══════════════════════════════════════════════════════════════════════════
// EŞİKLER — ortam değişkeniyle ayarlanabilir ki SINANABİLSİN
// ═══════════════════════════════════════════════════════════════════════════

function sayiEnv(ad: string, varsayilan: number): number {
  const ham = Number(process.env[ad]);
  return Number.isFinite(ham) && ham >= 0 ? ham : varsayilan;
}

// ═══════════════════════════════════════════════════════════════════════════
// ANA AKIŞ
// ═══════════════════════════════════════════════════════════════════════════

function argAl(ad: string): string | null {
  const i = process.argv.indexOf(ad);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : null;
}

async function main(): Promise<number> {
  const kok = path.resolve(__dirname, '..');

  // ── 1. NÖBETİN İLK TESTİ VAKUM KORUMASIDIR.
  const st = dedektorSelftest();
  for (const n of st.notlar) console.log(`   ${n}`);
  if (!st.gecti) {
    console.log('');
    console.log('🔴 DEDEKTÖR KIRIK — ayrıştırıcı sentetik girdide bile başarısız.');
    console.log('   Bu durumda "0 istek" çıktısı TRAFİK YOKLUĞU DEĞİL, ARIZA demektir.');
    return 3;
  }
  if (process.argv.includes('--selftest')) {
    console.log('');
    console.log('✅ DEDEKTÖR SAĞLAM (sentetik girdi kanıtı).');
    return 0;
  }

  // ── 2. LOG
  const gun = argAl('--gun') ?? isoGun(new Date());
  const dosya = argAl('--log') ?? bugununLogu(kok, gun);
  console.log('');
  console.log(`══ METRİK ROLLUP — ${gun} ══`);
  console.log(`   log: ${dosya}`);

  if (!fs.existsSync(dosya)) {
    console.log('');
    console.log(`🔴 ÖLÇÜM KOŞMADI: log dosyası YOK → ${dosya}`);
    console.log('   "Log yok" ile "gecikme iyi" AYNI ŞEY DEĞİLDİR.');
    return 3;
  }

  const olcumler = await logdanOlc(dosya);
  const ozet = gecikmeOzeti(olcumler);

  // ── 3. 🔴 VAKUM: sıfır örnek ASLA yeşil değildir.
  if (ozet.ornek === 0 || ozet.p95 === null) {
    console.log('');
    console.log('🔴 ÖLÇÜM KOŞMADI: dosyada TEK BİR istek satırı bile ayrıştırılamadı.');
    console.log('   Dedektör sağlam olduğu YUKARIDA kanıtlandı — yani sorun log biçiminde');
    console.log('   ya da dosyanın içeriğinde. "p95 iyi" DEMİYORUZ; ölçüm YOK.');
    return 3;
  }

  const p95Esik = sayiEnv('METRIC_P95_MS', 800);
  const asimlar: string[] = [];

  console.log(`   istek örneği : ${ozet.ornek}`);
  console.log(`   p50 / p95 / p99 : ${ozet.p50}ms / ${ozet.p95}ms / ${ozet.p99}ms   (eşik p95 ${p95Esik}ms)`);
  if (ozet.enYavas !== null) {
    console.log(`   en yavaş istek : ${ozet.enYavas.yontem} ${ozet.enYavas.yol} → ${ozet.enYavas.ms}ms`);
  }
  if (ozet.p95 > p95Esik) asimlar.push(`p95 ${ozet.p95}ms > ${p95Esik}ms`);

  // ── 4. /health — WS ve cron SÜREÇ-İÇİ sayaçlardır, logdan türetilemez.
  const healthUrl = argAl('--health');
  if (healthUrl === null) {
    console.log('   ⓘ  wsConnections + slowestCronMs okunmadı (--health verilmedi).');
  } else {
    try {
      const cevap = await fetch(healthUrl);
      const govde = (await cevap.json()) as {
        metrics?: {
          ws?: { status?: string; wsConnections?: number | null };
          cron?: { status?: string; slowestCronMs?: number | null; slowestJob?: string | null };
        };
      };
      const m = govde.metrics;
      if (m === undefined) {
        console.log('   🔴 /health gövdesinde `metrics` bloğu YOK — ölçüm katmanı taşımayan bir dist.');
        asimlar.push('/health metrics bloğu yok');
      } else {
        const ws = m.ws;
        const cron = m.cron;
        console.log(
          `   wsConnections : ${ws?.status === 'ok' ? ws.wsConnections : `OKUNAMADI (${ws?.status ?? '?'})`}`,
        );
        console.log(
          `   slowestCronMs : ${
            cron?.status === 'ok' || cron?.status === 'slow'
              ? `${cron.slowestCronMs}ms (${cron.slowestJob})`
              : `ÖLÇÜM YOK (${cron?.status ?? '?'})`
          }`,
        );
        if (cron?.status === 'slow') asimlar.push(`cron ${cron.slowestJob} ${cron.slowestCronMs}ms eşik üstü`);
      }
    } catch (err) {
      console.log(`   🔴 /health OKUNAMADI: ${err instanceof Error ? err.message : String(err)}`);
      return 3;
    }
  }

  console.log('');
  if (asimlar.length > 0) {
    console.log(`⚠⚠ EŞİK AŞIMI (${asimlar.length}): ${asimlar.join(' · ')}`);
    console.log('   Bu bir PERFORMANS durumudur — deploy DURMAZ, ama görünmez de kalmaz.');
    return 2;
  }
  console.log('✅ METRİKLER EŞİK İÇİNDE — ve bu hüküm GERÇEK bir örneklemden geliyor');
  console.log(`   (${ozet.ornek} istek satırı ayrıştırıldı; sıfır örnek yeşil sayılmazdı).`);
  return 0;
}

// `require.main === module`: test dosyası bu modülü İTHAL ettiğinde main
// koşmaz — süiti bir dosya sistemi okumasına bağlamak, sınadığımız saf
// fonksiyonları duruma çapalardı.
if (require.main === module) {
  main()
    .then(kod => process.exit(kod))
    .catch(err => {
      console.error('🔴 metrics-rollup çöktü:', err);
      process.exit(3);
    });
}
