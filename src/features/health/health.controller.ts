import { Request, Response } from 'express';
import {
  checkActiveMissionWorker,
  checkDb,
  checkFirebaseAdmin,
  checkLiquidationWatcher,
  checkMailTransport,
  checkRedis,
  checkSeasonChain,
  checkSkArenaWorker,
} from './health.servise';
import { getStorefrontAudit } from '../purchase/storefront-guard';
import { checkAppleReadiness } from './health.servise';
import { fiyatYazariDurumu } from '../market/binance.service';
// Hafif modül (db + logger): `jobs/scheduler`ı ve kesim servisini ÇEKMEZ.
import { kesimTohumDurumu } from '../sk-kesim/kesim.tohum';
import { SAGLIK_DENETIM_SURE_MS, sinirliDenetim, zamanAsimiMi } from './sinirli-kontrol';
// #468: yan etkisiz saf modül (yalnız süreç içi durum) — statik ithal güvenli.
import { hazirKurulumIsAyrintisi } from '../../core/process/redis-hazir-kurulum';

// ═══════════════════════════════════════════════════════════════════════════
// METRİK KATMANI (2026-08-22)
//
// ═══ KUSUR NEYDİ ══════════════════════════════════════════════════════════
// Sunucuda gecikme/metrik katmanı YOKTU. Ölçüldü: `p95|percentile|histogram`
// → src/ altında KAYNAK dosyada 0 isabet (yalnız log dosyaları eşleşiyordu);
// `wsConnections|p95RequestMs|slowestCronMs` → src/+scripts/+tests/ genelinde
// 0 isabet. Gözlem `pm2` + bu uç ile sınırlıydı ve bu uç ne kaç soket açık
// olduğunu ne de bir cron'un ne kadar sürdüğünü söylüyordu.
//
// ═══ NEDEN DİNAMİK `import`, NEDEN TEPEDE STATİK DEĞİL ════════════════════
// Bu dosya `health.routes` → `app.ts` zincirindedir. `wssOnline` ve
// `jobs/scheduler`ı TEPEDEN ithal etmek, ikisinin dev geçişli grafiğini
// (activeMission.service → leaderboard/notification/memoryCore/… ve 15 iş
// modülü) `app.ts`in MODÜL-İLKLENDİRME anına sokardı. Bu deponun kayıtlı bir
// çökmesi tam olarak budur: `server.ts`in kendi yorumu, istekli bir named
// import'un `backfillTradePairsForOwnedItems`i `undefined` okutan bir dairesel
// bağımlılık doğurup boot'u çökerttiğini yazıyor (commit 23d7e2e). Bir metrik
// OKUMASI için üretim boot sırasını değiştirmek kabul edilemez.
// Dinamik `import()` bu deponun yerleşik deyimidir (`server.ts` storefront
// kalkanını, `scheduler.ts` trade.pair.service'i böyle alır) ve modül zaten
// yüklüyse require önbelleğinden döner — ilk çağrıdan sonra maliyeti yok.
//
// ═══ EŞİK ════════════════════════════════════════════════════════════════
// İstek anında okunur (modül yüklenirken değil) ki sınanabilsin. En yavaş
// cron 2 dakikayı aşarsa GÖRÜNÜR olur: dakikada bir koşan
// `marketplace.expiredOrders` bir sonraki tik'in üstüne binmeye başladığında
// bugün hiçbir satır bunu söylemiyordu.
const VARSAYILAN_YAVAS_CRON_MS = 120_000;

function yavasCronEsigiMs(): number {
  const ham = Number(process.env.HEALTH_SLOW_CRON_MS);
  return Number.isFinite(ham) && ham >= 0 ? ham : VARSAYILAN_YAVAS_CRON_MS;
}

type WsMetrik =
  | { status: 'ok'; wsConnections: number }
  | { status: 'unknown'; wsConnections: null; why: string };

type CronMetrik =
  | {
      status: 'ok' | 'slow';
      slowestCronMs: number;
      slowestJob: string | null;
      trackedJobs: number;
      ranJobs: number;
      thresholdMs: number;
      ranAt: string | null;
    }
  | { status: 'unknown' | 'unmeasured'; slowestCronMs: null; trackedJobs: number; why: string };

/**
 * 🔴 OKUMA BAŞARISIZLIĞI İYİ HABERE ÇEVRİLMEZ.
 * Modül yüklenemez ya da beklenen imzayı taşımazsa `unknown` döner — `0`
 * DEĞİL. `0 bağlantı` sağlıklı bir ölçümdür; "okuyamadım" değildir ve ikisi
 * aynı şekle sahip olamaz.
 */
async function wsMetrigiOku(): Promise<WsMetrik> {
  try {
    const m = await import('../../sockets/wssOnline');
    // `as` denetlemez, SUSTURUR — dış modülün imzası ÇALIŞMA ZAMANINDA sorulur.
    if (typeof m.aktifBaglantiSayisi !== 'function' || typeof m.wsSunucusuKurulduMu !== 'function') {
      return { status: 'unknown', wsConnections: null, why: 'wssOnline metrik imzası yok' };
    }
    if (!m.wsSunucusuKurulduMu()) {
      // 0 bağlantı ile "WS sunucusu bu süreçte hiç kurulmadı" AYNI SAYIYI
      // üretir; ayıran tek şey bu dal.
      return { status: 'unknown', wsConnections: null, why: 'WS sunucusu bu süreçte kurulmadı' };
    }
    return { status: 'ok', wsConnections: m.aktifBaglantiSayisi() };
  } catch {
    return { status: 'unknown', wsConnections: null, why: 'wssOnline okunamadı' };
  }
}

/**
 * #466 · fiyatın TELEFONA giden yarısı. `fiyatYazariDurumu` yalnız Redis'e
 * YAZIMI ölçer; 2026-11-22'de yazar `ok` iken WS aboneliği hiç kurulmamıştı
 * (`PUBSUB NUMSUB market:price_update` = 0) ve telefon ÇEVRİMDIŞI gördü.
 * Süreç-içi bayrak okunur (ağ yok): NUMSUB öteki süreçlerin (worker) aboneliğini
 * de sayardı, bu sürecin köprüsünü değil. Okunamazsa `unknown` — `live` DEĞİL.
 */
type FiyatAbonelik = 'live' | 'down' | 'unknown';

async function fiyatAboneligiOku(): Promise<FiyatAbonelik> {
  try {
    const m = await import('../../sockets/wssOnline');
    if (typeof m.wsFiyatAboneligiDurumu !== 'function') return 'unknown';
    return m.wsFiyatAboneligiDurumu();
  } catch {
    return 'unknown';
  }
}

async function cronMetrigiOku(esikMs: number): Promise<CronMetrik> {
  try {
    const m = await import('../../jobs/scheduler');
    if (typeof m.cronMetrikOzeti !== 'function') {
      return {
        status: 'unmeasured',
        slowestCronMs: null,
        trackedJobs: 0,
        why: 'scheduler ölçüm özeti dışa aktarılmıyor',
      };
    }
    const o = m.cronMetrikOzeti();
    // ÜÇ HÂL AYRI TUTULUR — ikisini "0 ms" diye tek sayıya ezmek, bu deponun
    // en pahalı hata sınıfıdır (`all([])` · boş liste · exit 0).
    if (o.izlenenIs === 0) {
      return {
        status: 'unmeasured',
        slowestCronMs: null,
        trackedJobs: 0,
        why: 'hiçbir cron ölçüm sarmalayıcısından geçmiyor (initializeJobs koşmadı ya da sarmalayıcı söküldü)',
      };
    }
    if (o.kosanIs === 0 || o.enYavasMs === null) {
      return {
        status: 'unknown',
        slowestCronMs: null,
        trackedJobs: o.izlenenIs,
        why: 'işler kayıtlı ama henüz hiçbiri koşmadı — taze boot',
      };
    }
    return {
      status: o.enYavasMs > esikMs ? 'slow' : 'ok',
      slowestCronMs: o.enYavasMs,
      slowestJob: o.enYavasIs,
      trackedJobs: o.izlenenIs,
      ranJobs: o.kosanIs,
      thresholdMs: esikMs,
      ranAt: o.sonBitisIso,
    };
  } catch {
    return {
      status: 'unmeasured',
      slowestCronMs: null,
      trackedJobs: 0,
      why: 'scheduler okunamadı',
    };
  }
}

/** X418: denetim süresi istek anında okunur (sınanabilsin); geçersizse 3 sn. */
function denetimSuresiMs(): number {
  const ham = Number(process.env.HEALTH_CHECK_TIMEOUT_MS);
  return Number.isFinite(ham) && ham > 0 ? ham : SAGLIK_DENETIM_SURE_MS;
}

export async function health(_req: Request, res: Response) {
  // X418 (`sinirli-kontrol.ts`): her denetim SÜRELİ — biri asılı kalırsa uç
  // asılı kalmaz, o denetim `timeout` olur ve gövdede `timeouts` ADIYLA durur.
  const sure = denetimSuresiMs();
  const [db, firebase, redis, activeMissionWorker, liquidationWatcher, mail, season, skArenaWorker] =
    await Promise.all([
      sinirliDenetim(checkDb(), sure),
      sinirliDenetim(checkFirebaseAdmin(), sure),
      sinirliDenetim(checkRedis(), sure),
      sinirliDenetim(checkActiveMissionWorker(), sure),
      sinirliDenetim(checkLiquidationWatcher(), sure),
      sinirliDenetim(checkMailTransport(), sure),
      sinirliDenetim(checkSeasonChain(), sure),
      sinirliDenetim(checkSkArenaWorker(), sure), // M4 · S5-c
    ]);
  const denetimler = { db, firebase, redis, activeMissionWorker, liquidationWatcher, mail, season, skArenaWorker };
  const zamanAsimlari = Object.entries(denetimler)
    .filter(([, v]) => zamanAsimiMi(v))
    .map(([ad]) => ad);

  // Apple hazırlığı SENKRON (yalnız dosya/env okur) — Promise.all'a girmez.
  const apple = checkAppleReadiness();

  // Metrik okumaları SÜREÇ-İÇİ sayaçlardır (ağ/DB yok). `initializeJobs()` ve
  // `initWebSocketServer()` ikisi de bu süreçte koşar (`src/server.ts`), yani
  // okunan defterler bu uca cevap veren sürecin KENDİ defterleridir.
  const yavasEsigi = yavasCronEsigiMs();
  const [wsHam, cronHam] = await Promise.all([
    sinirliDenetim(wsMetrigiOku(), sure),
    sinirliDenetim(cronMetrigiOku(yavasEsigi), sure),
  ]);
  const wsMetrik: WsMetrik = zamanAsimiMi(wsHam)
    ? { status: 'unknown', wsConnections: null, why: `okuma ${sure} ms içinde dönmedi` }
    : wsHam;
  const cronMetrik: CronMetrik = zamanAsimiMi(cronHam)
    ? { status: 'unknown', slowestCronMs: null, trackedJobs: 0, why: `okuma ${sure} ms içinde dönmedi` }
    : cronHam;

  // Core dependencies must all be ok. Worker liveness is reported but at
  // least ONE liquidation path (worker OR watcher) must be alive — otherwise
  // margin-exhausted positions would not auto-close.
  const coreOk = db.ok && firebase.ok && redis.ok;
  const liquidationOk = activeMissionWorker.ok || liquidationWatcher.ok;
  const allOk = coreOk && liquidationOk;
  // PARA YOLU KALKANI (T0-4): vitrin ihlali durumu 'degraded'e düşürür ama
  // HTTP 200 KALIR — bozuk bir paket API'yi "down" gösteremez (deploy health
  // kapısı ve LB probe'ları 200'e bakar); ihlal ayrıntısı gövdededir.
  // 🔴 "CLEAN" İLE "HİÇ BAKMADIM" AYRIMI (2026-08-17, sezon devrine 48 saat kala).
  //
  // Buradaki ifade `getStorefrontAudit()?.violations.length ?? 0` idi ve
  // `current === null` (denetim HİÇ KOŞMAMIŞ) durumunda **0** dönüyordu →
  // `/health` "clean" diyordu. Yani kalkan boot'ta düşse ya da henüz koşmamış
  // olsa bile vitrin "temiz" raporlanıyordu.
  //
  // Bu, bu oturumda defalarca yakalanan sınıfın kendisi: İDDİASINI
  // DOĞRULAMAYAN KAPI. Ve en kötü anda ısırırdı — sezon devri gecesi
  // `/health` "clean" derken kalkan aslında hiç bakmamış olabilirdi.
  //
  // Artık ÜÇ hâl ayrı: `clean` (koştu, ihlal yok) · `violations` (koştu,
  // ihlal var) · `unknown` (HİÇ KOŞMADI). `unknown` da `degraded` sayılır —
  // bilinmeyeni "temiz" saymak bu sistemde en pahalı hatadır; aynı ders
  // `bot.identity.ts`te de yazılı ("hata durumunda BOŞ KÜME DÖNMEZ ... boş
  // küme 'bot yok' demektir ve ödül yolları botları insan sayar").
  // HTTP 200 KALIR: LB probe'ları ve deploy kapısı 200'e bakar.
  // ═══ POSTA YOLU (2026-08-19) — HTTP 200 KALIR, ama `status` DÜŞER ═══
  //
  // Neden `coreOk`a KATILMIYOR: posta çöktüğünde API'nin kendisi sağlıklıdır
  // (oyun oynanır, işlem yapılır) ve `deploy.sh` `curl -sf` ile 200'e bakar —
  // 503 döndürmek her deploy'u rollback'e sokardı. Ama `status: degraded`
  // OLMAK ZORUNDA: bu yol öldüğünde HİÇ KİMSE OYUNA KAYDOLAMAZ
  // (`auth.controller` aynı transporter'ı kullanıyor) ve bu 2026-08-19'da
  // TAM OLARAK YAŞANDI — sessizce, günlerce, hiçbir kapı sormadan.
  //
  // `unknown` de `degraded` sayılır: bilinmeyeni temiz saymak bu depoda en
  // pahalı hata (`storefront` aynı dersle üç hâle ayrılmıştı).
  const mailOk = !zamanAsimiMi(mail) && mail.status === 'ok';
  // Sezon zinciri de `mail` ile AYNI sözleşmeye tabi: HTTP 200 kalır (API
  // sağlıklı, oyun oynanır) ama `status` DÜŞER — çünkü zincir koptuğunda
  // Highway Pass, kataloğun TEK tekrarlanan gelir hattı, kararır ve bu
  // 2026-07'de bir kez SESSİZCE yaşandı. `unknown` da degraded sayılır.
  // `planned` de SAĞLIKLI sayılır: sistemde bir kusur yok, eksik olan bir
  // SEED ve devre daha ufuk kadar var. Bulgu `season` bloğunda GÖRÜNÜR
  // kalır — üst `status`u kırmızıya boyamaz. (2026-08-20)
  const seasonOk = !zamanAsimiMi(season) && (season.status === 'ok' || season.status === 'planned');
  const audit = getStorefrontAudit();
  const storefrontViolations = audit?.violations.length ?? 0;
  const storefrontRan = audit !== null;
  // Apple hazırlığı `mail`/`season` ile AYNI sözleşmede: HTTP 200 kalır,
  // `status` düşer. Rollback bir env değişkenini onarmaz — görünür kılmak
  // doğru davranıştır (health-verdict'in VERİ/ALTYAPI ayrımı).
  const appleOk = apple.ok;
  // ═══ METRİK, `mail`/`season`/`apple` İLE AYNI SÖZLEŞMEDE ═════════════════
  // HTTP 200 KALIR, `status` DÜŞER — ama YALNIZ ÖLÇÜLMÜŞ BİR AŞIMDA (`slow`).
  //
  // 🔴 NEDEN `unknown`/`unmeasured` ÜST `status`U DÜŞÜRMÜYOR — bilinçli, ve
  // `storefront`/`mail` kararının TERSİ. Sebep: o iki denetim SÜREÇTEN
  // BAĞIMSIZ koşar ve koşmamış olmaları bir arızadır. Cron ölçümü ise
  // `initializeJobs()`e bağlıdır ve o çağrı YALNIZ `src/server.ts` boot'unda
  // yapılır — uygulamayı doğrudan ithal eden her birim testi, her `supertest`
  // koşusu ve her offline araç için defter haklı olarak boştur. Bunu
  // `degraded` saymak, KUSUR OLMAYAN bir durumda kalıcı bir alarm üretirdi;
  // kalıcı alarm ise operatöre `degraded`ı yok saymayı öğretir ve GERÇEK
  // aşımı sağırlaştırır. Bu, sessiz kaybın uzun yoldan hâlidir.
  //
  // Bilinmeyen SESSİZ DE DEĞİL: `metrics.cron.status` gövdede ADIYLA görünür
  // ve deploy kapısı (`scripts/lib/health-verdict.sh` → `metrik_hukmu`) onu
  // YÜKSEK SESLE bildirir. O kapı GERÇEK bir boot'a karşı koşar — yani
  // "initializeJobs koştu" varsayımı orada GEÇERLİDİR, burada değil.
  // Emsal aynı dosyada: `season: 'planned'` GÖRÜNÜR kalır, üst `status`u
  // boyamaz.
  // FİYAT YAZARI (2026-09-28 olayı): akış 2 saat sustu, bu uç `ok` dedi.
  // `cron` ile AYNI sözleşme — yalnız ÖLÇÜLMÜŞ aşım (`stale`) üst `status`u
  // düşürür; `off` (akış bu süreçte kapalı) ve `unknown` (taze açılış)
  // düşürmez, gövdede ADIYLA görünür. Eşik okuyucuların OFFLINE eşiğidir.
  // #466: yazar sağlam ama WS aboneliği yoksa (`down`) fiyat telefona GİTMEZ →
  // `unsubscribed`, ÖLÇÜLMÜŞ aşım sayılır (üst `status` degraded, HTTP 200 KALIR).
  // `unknown` (WS sunucusu bu süreçte kurulmadı) düşürmez. `stale` öncelikli:
  // yazar susmuşsa asıl arıza odur. `status` ilk alan kalır (deploy kapısı sözleşmesi).
  const fiyatYazari = fiyatYazariDurumu();
  const wsSubscription = await fiyatAboneligiOku();
  const fiyatMetrik =
    wsSubscription === 'down' && fiyatYazari.status !== 'stale'
      ? { ...fiyatYazari, status: 'unsubscribed' as const, writer: fiyatYazari.status, wsSubscription }
      : { ...fiyatYazari, wsSubscription };
  const metricsOk =
    cronMetrik.status !== 'slow' && fiyatMetrik.status !== 'stale' && fiyatMetrik.status !== 'unsubscribed';
  // KESİM TOHUMU (2026-10-02, `kesim.tohum`): `mail`/`season` ile AYNI
  // sözleşme — HTTP 200 kalır, ÖLÇÜLMÜŞ eksik (`seed_missing`) üst `status`u
  // düşürür: kazanılmış günlük ödül o eşya gelene dek ödenemez. `unknown`
  // (denetim bu süreçte koşmadı; yalnız `server.ts` açılışı koşturur)
  // `cron` gibi DÜŞÜRMEZ, gövdede ADIYLA görünür.
  const kesimTohum = kesimTohumDurumu();
  const kesimTohumOk = kesimTohum.status !== 'seed_missing';
  // X418: çekirdek denetimin YALNIZ zaman aşımı `error` değil `degraded`dır —
  // "bakamadım" ile "bozuk" aynı şekle sahip olamaz. HTTP kuralı değişmedi
  // (`allOk` değilse 503): asılı DB deploy kapısını geçemez.
  const coreHata = [db, firebase, redis].some((r) => !r.ok && !zamanAsimiMi(r));
  // X323: fiyat taraması (GRID_STREAM_ENABLED) worker canlılığından AYRI
  // raporlanır. `season: 'planned'`/`apple: sandbox` emsali — GÖRÜNÜR kalır,
  // üst `status`u boyamaz. Worker ile API aynı `core/config/env` (.env) okur.
  const activeMissionGridStream: 'on' | 'off' =
    process.env.GRID_STREAM_ENABLED !== 'false' ? 'on' : 'off';
  const status = allOk
    ? (storefrontViolations > 0 || !storefrontRan || !mailOk || !seasonOk || !appleOk || !metricsOk || !kesimTohumOk || zamanAsimlari.length > 0 ? 'degraded' : 'ok')
    : coreOk || !coreHata ? 'degraded' : 'error';

  res.status(allOk ? 200 : 503).json({
    status,
    db: db.status,
    firebase: firebase.status,
    redis: redis.status,
    workers: {
      activeMission: activeMissionWorker.status,
      activeMissionGridStream, // X323: raporlanır, üst `status`u boyamaz
      liquidationWatcher: liquidationWatcher.status,
      skArena: skArenaWorker.status, // M4 · S5-c: raporlanır, üst `status`u boyamaz
    },
    // #468: bekçinin BU süreçteki kurulumu (`up` · `retrying` · `waiting` · `starting`,
    // kurulum yoksa `unknown`). `workers` bloğunun DIŞINDA: deploy kapısı
    // (`scripts/lib/health-verdict.sh`) `workers` içinde yalnız `"alive"` kabul eder.
    // Raporlanır, üst `status`u boyamaz — tasfiye yolunun hükmü `liquidationOk`
    // (nabız) olarak aynen kalır. Hata METNİ basılmaz, yalnız zamanı.
    liquidationWatcherSetup: hazirKurulumIsAyrintisi('liquidationWatcher') ?? {
      status: 'unknown',
      why: 'bekçi kurulumu bu süreçte başlatılmadı',
    },
    storefront: !storefrontRan
      ? { status: 'unknown', why: 'denetim henüz koşmadı ya da düştü' }
      : storefrontViolations > 0
        ? { status: 'violations', count: storefrontViolations }
        // `ranAt` KANITTIR: "clean" diyen bir yanıtın NE ZAMAN ölçüldüğü
        // görünmezse, bayat bir sonuç taze sanılır. Devir gecesi bu fark eder.
        : { status: 'clean', ranAt: audit!.ranAt.toISOString() },
    // `code` ayrı basılır: EAUTH (kimlik geçersiz) ile ECONNECTION (ağ)
    // apayrı müdahale ister; "error" demek nöbeti yarım bırakırdı.
    mail: zamanAsimiMi(mail)
      ? { status: 'timeout', timeoutMs: mail.timeoutMs }
      : mail.status === 'ok'
      ? { status: 'ok', ranAt: mail.ranAt }
      : mail.status === 'unknown'
        ? { status: 'unknown', why: 'denetim henüz koşmadı — bir sonraki çağrıda taze olur' }
        : { status: 'error', code: mail.code, ranAt: mail.ranAt },
    // `first` ayrı basılır: "issues: 3" müdahale ettirmez, NE olduğunu
    // söylemek ettirir (mail probundaki `code` ile aynı gerekçe).
    season: zamanAsimiMi(season)
      ? { status: 'timeout', timeoutMs: season.timeoutMs }
      : season.status === 'ok'
      ? { status: 'ok', ranAt: season.ranAt }
      : season.status === 'unknown'
        ? { status: 'unknown', why: 'denetim henüz koşmadı — bir sonraki çağrıda taze olur' }
        // `planned` GÖRÜNÜR kalır — yalnız üst `status`u degraded YAPMAZ.
        // Gizlemek ile önceliklendirmek farklı şeylerdir.
        : { status: season.status, count: season.count, first: season.first, ranAt: season.ranAt },
    // `eksikler` ADIYLA basılır: "issues" demek müdahale ettirmez, NEYİN
    // eksik olduğunu söylemek ettirir (mail `code`u ve season `first`i ile
    // aynı gerekçe). Bu ayak İLK ÖDEYEN MÜŞTERİDEN ÖNCE cevap versin diye var.
    apple: apple.status === 'ok'
      ? { status: 'ok', env: apple.env, ranAt: apple.ranAt }
      : apple.status === 'unknown'
        ? { status: 'unknown', why: 'hazırlık okunamadı' }
        // `sandbox` GÖRÜNÜR kalır — üst `status`u degraded YAPMAZ (bugün
        // kusur yok) ama "ok" diye de okunmaz. Yayın günü tek bakışta
        // görülmesi gereken şey budur.
        : apple.status === 'sandbox'
          ? { status: 'sandbox', env: apple.env, not: apple.not, ranAt: apple.ranAt }
          : { status: 'issues', env: apple.env, eksikler: apple.eksikler, ranAt: apple.ranAt },
    // `eksik` ve `cozum` ADIYLA: "seed_missing" demek müdahale ettirmez, HANGİ
    // eşyanın eksik olduğunu ve onu doğuran komutu söylemek ettirir.
    skCutoff: kesimTohum.status === 'unknown'
      ? { status: 'unknown', why: 'tohum denetimi bu süreçte koşmadı (server.ts açılışı koşturur)' }
      : kesimTohum,
    // ═══ METRİKLER — gözlem artık `pm2` + üç dize DEĞİL ═══════════════════
    // Her metrik KENDİ `status`unu taşır ve `status` HER BLOĞUN İLK ALANIDIR:
    // deploy kapısı bash `case` ile `*'"cron":{"status":"slow"'*` arıyor,
    // anahtar sırası bu yüzden sözleşmenin parçasıdır.
    metrics: {
      ws: wsMetrik,
      cron: cronMetrik,
      price: fiyatMetrik,
      // 🔴 `p95RequestMs` BİLEREK `null` VE `unmeasured` — UYDURULMADI.
      //
      // İstek süresi ZATEN ölçülüyor: `src/core/middlewares/logger.ts` her
      // yanıtta `res.on('finish')` içinde süreyi hesaplayıp
      // `"POST /x 200 - 8ms - ip: …"` satırını yazıyor. Eksik olan tek şey o
      // sayının SÜREÇ İÇİNDE biriktirilmesi — ve o kanca bu değişikliğin
      // dosya kapsamı dışındaki bir middleware'de.
      //
      // Buraya bir `0` ya da uydurma bir yüzdelik yazmak, bu depodaki en
      // pahalı hata olurdu: "ölçüm hiç koşmadı" ile "gecikme iyi" AYNI ŞEKLE
      // sahip olurdu. Onun yerine boşluk ADIYLA duruyor ve nereden
      // ölçüleceğini söylüyor: `scripts/metrics-rollup.ts` aynı log
      // satırlarından GERÇEK p95'i hesaplar.
      request: {
        status: 'unmeasured',
        p95RequestMs: null,
        why: 'istek süresi yalnız loga yazılıyor (src/core/middlewares/logger.ts); süreç-içi biriktirme yok',
        source: 'scripts/metrics-rollup.ts',
      },
    },
    // X418: süresinde dönmeyen denetimler ADIYLA (yalnız varsa; add-only).
    ...(zamanAsimlari.length > 0 ? { timeouts: { checks: zamanAsimlari, timeoutMs: sure } } : {}),
    timestamp: new Date().toISOString(),
  });
}
