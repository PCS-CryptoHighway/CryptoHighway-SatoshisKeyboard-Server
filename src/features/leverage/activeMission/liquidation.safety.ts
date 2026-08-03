/**
 * LİKİDASYON GÜVENLİK PENCERESİ — deploy anında toplu likidasyonu önler.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (düzeltmenin CANLI YAN ETKİSİ)
 *
 * `hydratePubSubMission` düzeltmesinden ÖNCE, `activeMissions:change`
 * kanalından gelen pozisyonlar `liquidation.watcher` içinde `calculatePnL`
 * çağrısında `baseEnergy.times is not a function` fırlatıyordu; catch bloğu
 * `continue` ediyordu. Yani o pozisyonlar bugüne kadar HİÇ likidasyon kontrolü
 * GÖRMEDİ. Düzeltme canlıya çıktığı an, aylardır birikmiş sualtı pozisyonlar
 * İLK FİYAT TICK'İNDE topluca likide olur. Bu gerçek oyuncu zararıdır ve
 * plansız yapılamaz.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * SEÇİLEN MEKANİZMA: (i) BOOT'TA GÖZLEM PENCERESİ  [+ zorunlu (iii) denetim
 * script'i: `scripts/audit-underwater-positions.ts`]
 *
 * Watcher ayağa kalktıktan sonraki ilk `LIQUIDATION_OBSERVE_ONLY_MS` boyunca
 * eşiği aşan pozisyon KAPATILMAZ; tam künyesiyle `WOULD_LIQUIDATE` olarak
 * loglanır. Pencere bitince normal uygulama başlar.
 *
 * NEDEN (ii) "pozisyon başına tolerans" DEĞİL:
 *   • Kalıcı per-pozisyon state ister (hangi pozisyona ne kadar süre tanındı) —
 *     restart'ta ya sıfırlanır (tolerans anlamsızlaşır) ya da yeni bir tabloya
 *     yazılır (likidasyon yolunun sıcak döngüsüne DB yazımı sokar).
 *   • Seçici lütuf sömürülebilir: eşiği bilen oyuncu toleransı zamanlar,
 *     eşiği bilmeyen oyuncu ödemez. Aynı eşik herkese aynı anda uygulanmalı.
 *   • "Ne kadar tolerans" sorusunun dürüst bir cevabı yok — keyfî bir sayı
 *     ekonomiye kalıcı olarak gömülür.
 * Gözlem penceresi ise: SÜRESİ BELLİ, PROSES BAŞINA BİR KEZ, state'siz,
 * herkese aynı, ve pencerenin sonunda kendi kendini kapatır.
 *
 * NEDEN EKONOMİK OLARAK BEDAVA (gecikmiş likidasyon zarar büyütmez):
 *   `closeActiveMission` (activeMission.service.ts) LIQUIDATION kapanışında
 *   `finalPnl = max(finalPnl, -baseEnergy)` ile zararı REZERVE EDİLMİŞ
 *   teminatla sınırlar ve `refund = max(0, baseEnergy + finalPnl)` ile
 *   bakiyeyi negatife düşürmez. Yani pencere boyunca fiyat ne kadar aleyhe
 *   giderse gitsin platformun üstlendiği tavan DEĞİŞMEZ. Tek yönlü maliyet:
 *   pozisyon pencere içinde TOPARLARSA, aksi hâlde alıkonacak teminat iade
 *   edilir — sınırlı, oyuncu LEHİNE ve kasıtlı.
 *
 * LİKİDASYON YOLLARI VE PENCEREYİ KİMLER PAYLAŞIR (2026-08-03 denetimi):
 *
 *   ÜÇ yol `closeReason = LIQUIDATION` üretir. ÜÇÜ DE eşiği yalnız
 *   `isPastLiquidationThreshold`'dan okur (ham karşılaştırma YASAK — bkz.
 *   tests/side/side.liquidation-two-paths.test.ts P3 regresyon kapanı).
 *   PENCEREYİ ise yalnız sürekli çalışan İKİ yol paylaşır:
 *
 *   ① `liquidation.watcher`  (API süreci)      — pencereli, `decideLiquidation`
 *   ② `activeMission.worker` (run-worker)      — pencereli, `decideLiquidation`
 *                                                 ← ÖNCEDEN PENCERESİZDİ
 *   ③ `src/scripts/liquidate-underwater-positions.ts` (operatör aracı)
 *      — PENCERESİZ, BİLEREK. Doğrudan `isPastLiquidationThreshold` çağırır.
 *        Gerekçe: pencere "süreç boot'undan sonraki ilk N ms" demektir; tek
 *        seferlik bir script'te pencere HER ÇALIŞTIRMADA açık olurdu ⇒ `--apply`
 *        hiçbir şey kapatmaz, araç sessizce ölü olurdu. Tetikleyen operatörün
 *        kendisidir, varsayılan mod dry-run'dır. Karşılığında: dosya başında ve
 *        her çalıştırmada EKRANDA "bu araç pencereyi atlar, önce
 *        scripts/audit-underwater-positions.ts" uyarısı basar.
 *
 *   ①/② yalnız `decideLiquidation`'dan geçer. Yeni bir SÜREKLİ likidasyon yolu
 *   eklenirse O DA buradan geçmek zorundadır; ham eşik karşılaştırması
 *   pencereyi sessizce bypass eder ve mekanizmayı hükümsüz kılar.
 *
 * OPERATÖR AKIŞI:
 *   1. Deploy ÖNCESİ  → `npx tsx scripts/audit-underwater-positions.ts`
 *                       (salt-okunur; kaç pozisyonun etkileneceğini RAKAMLA
 *                       verir. EXIT KODUNA BAK: 2 ⇒ fiyat kapsaması yetersiz,
 *                       rapor güvenilmez, deploy etme.)
 *   2. Deploy         → pencere açık; log'da `WOULD_LIQUIDATE` künyeleri
 *   3. Rakam beklenmedikse pencere KAPANMADAN `pm2 stop` ile geri çekilir
 *   4. Kabul edilirse hiçbir şey yapılmaz; pencere kendiliğinden kapanır
 *
 * `LIQUIDATION_OBSERVE_ONLY_MS=0` → mekanizma tamamen kapalı (bugünkü
 * davranış). Varsayılan 120000 (2 dk): normal bir restart'ta en fazla 2 dk
 * gecikmiş likidasyon, tavanı değişmeyen zararla.
 */
import { Decimal } from '@prisma/client/runtime/library';

/* ═══════════════════════════════════════════════════════════════════════════
 * EŞİK BİRLEŞTİRMESİ (2026-08-03) — PROD'DA İKİ FARKLI EŞİK VARDI
 *
 * BULGU: aynı pozisyon, hangi süreç değerlendirirse ona göre FARKLI noktada
 * likide oluyordu.
 *   • `liquidation.watcher` (API süreci)   : |pnl| ≥ baseEnergy × 0,995
 *   • `activeMission.worker` (worker süreci): |pnl| ≥ baseEnergy × 1,0  (ham)
 * İkisi de canlıydı ve ikisi de kapatma yetkisine sahipti. "Tek karar noktası"
 * iddiası bu yüzden yanlıştı.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * KARAR: TEK EŞİK = 1,0 (teminatın TAMAMI). Gerekçe:
 *
 * 1) HİÇBİR POZİSYON BUGÜNKÜNDEN ERKEN LİKİDE OLMAZ.
 *    Bu birleştirmenin tek yön seçme kriteri budur. 0,995'te birleştirmek
 *    worker yolunu SIKILAŞTIRIR: bugün 1,0'a kadar yaşayan pozisyonlar
 *    yarın %99,5'te kapanır — yani düzeltme oyuncudan para alır. 1,0'da
 *    birleştirmek yalnızca watcher yolunu GEVŞETİR; kimsenin pozisyonu
 *    erkene çekilmez. Şüphede oyuncu lehine olan taraf budur ve seçilen
 *    budur.
 *
 * 2) 0,995 BUFFER'IN ORİJİNAL GEREKÇESİ ARTIK GEÇERSİZ.
 *    RDL §liquidation epsilon (2026-05-10) notu: "threshold `pos.baseEnergy`
 *    ile TAM EŞİT olduğunda tetikliyordu, sınır tick'i kaçıyordu". Buradaki
 *    karşılaştırma `gte` — eşitlik ZATEN yakalanır (`-100 ≥ 100×1,0` ⇒ true,
 *    aşağıdaki `S1` testleriyle pinlendi). Epsilon determinizm için gerekli
 *    değildi; yalnızca tetiği erkene alıyordu.
 *
 * 3) DAHA GEÇ EŞİK PLATFORM RİSKİNİ ARTIRMAZ.
 *    `closeActiveMission` (activeMission.service.ts:266-270)
 *        finalPnl = max(finalPnl, -baseEnergy)
 *        refund   = max(0, baseEnergy + finalPnl)
 *    Zarar REZERVE EDİLMİŞ teminatla tavanlıdır ve bakiye negatife düşemez.
 *    Eşik 0,995 de olsa 1,0 da olsa platformun üstlendiği tavan AYNI. Yani
 *    "1,0 = platform riski" iddiasının bu kod tabanında karşılığı yok.
 *
 * TAKAS (dürüstçe): 0,995'te likide olan oyuncu teminatının %0,5'ini geri
 * alırdı; 1,0'da 0 alır. Buna karşılık %99,5–%100 aralığındaki pozisyon
 * zorla kapatılmaz, toparlarsa teminatının TAMAMINI korur. Zorla kapatmamak
 * = oyuncunun kararını elinden almamak; seçilen taraf bu.
 *
 * CANLI ETKİ ÖLÇÜLEBİLİR: `scripts/audit-underwater-positions.ts` her iki
 * oranı da hesaplar ve "1,0 yerine 0,995 olsaydı kaç pozisyon FAZLADAN
 * likide olurdu" farkını RAKAMLA basar (`thresholdDelta`).
 * ═══════════════════════════════════════════════════════════════════════ */

/** TEK likidasyon eşiği. Her iki likidasyon yolu da BUNU kullanır. */
export const LIQUIDATION_THRESHOLD_RATIO = 1;

/**
 * Birleştirmeden ÖNCE watcher'ın kullandığı oran. Karar için KULLANILMAZ —
 * yalnız denetim script'i "değişimin canlı etkisi kaç pozisyon" farkını
 * raporlayabilsin diye durur.
 */
export const PREVIOUS_WATCHER_THRESHOLD_RATIO = 0.995;

/** Varsayılan gözlem penceresi (ms). 0 = mekanizma kapalı. */
export const DEFAULT_OBSERVE_WINDOW_MS = 120_000;

export type LiquidationDecision =
  /** Eşiğin altında — dokunma. */
  | 'HEALTHY'
  /** Eşiği aştı ve pencere kapalı — kapat. */
  | 'LIQUIDATE'
  /** Eşiği aştı ama gözlem penceresi açık — YALNIZ logla, KAPATMA. */
  | 'OBSERVE_ONLY';

/**
 * `LIQUIDATION_OBSERVE_ONLY_MS` env'ini okur.
 * Tanımsız → varsayılan. Geçersiz/negatif → varsayılan (sessizce güvenli
 * tarafa yuvarlanır; yazım hatası pencereyi KAZAYLA kapatmasın).
 * Açıkça "0" → kapalı.
 */
export const readObserveWindowMs = (env: NodeJS.ProcessEnv = process.env): number => {
  const raw = env.LIQUIDATION_OBSERVE_ONLY_MS;
  if (raw == null || String(raw).trim() === '') return DEFAULT_OBSERVE_WINDOW_MS;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return DEFAULT_OBSERVE_WINDOW_MS;
  return Math.floor(n);
};

/**
 * Eşiği aştı mı? TEK eşik kuralı — ÜÇ likidasyon yolu da (`liquidation.watcher`,
 * `activeMission.worker`, `src/scripts/liquidate-underwater-positions.ts`) bu
 * fonksiyondan geçer, ham karşılaştırma yapmaz.
 *
 * `ratio` yalnız ÖLÇÜM için parametreleştirildi (denetim script'i eski oranla
 * farkı raporlar). Üretim çağrıları argümansız çağırır ⇒ tek eşik.
 */
export const isPastLiquidationThreshold = (
  pnl: Decimal,
  baseEnergy: Decimal,
  ratio: number = LIQUIDATION_THRESHOLD_RATIO,
): boolean => {
  if (!pnl.isNegative()) return false;
  return pnl.abs().gte(new Decimal(baseEnergy).mul(ratio));
};

/**
 * TEK karar noktası. HER İKİ SÜREKLİ likidasyon yolu (watcher + worker) yalnız
 * bunu çağırır — eşik kuralı ve pencere kuralı burada birlikte durur ki biri
 * diğerinden habersiz değişemesin. (Operatör aracı ③ pencereye tabi olmadığı
 * için doğrudan `isPastLiquidationThreshold` çağırır; gerekçe dosya başlığında.)
 */
export const decideLiquidation = (params: {
  pnl: Decimal;
  baseEnergy: Decimal;
  /** Gözlemcinin (watcher VEYA worker) `start()` anı (ms epoch). */
  observerStartedAt: number;
  now: number;
  observeWindowMs: number;
}): LiquidationDecision => {
  const { pnl, baseEnergy, observerStartedAt, now, observeWindowMs } = params;
  if (!isPastLiquidationThreshold(pnl, baseEnergy)) return 'HEALTHY';
  if (observeWindowMs > 0 && now < observerStartedAt + observeWindowMs) return 'OBSERVE_ONLY';
  return 'LIQUIDATE';
};

/* ───────────────────────────────────────────────────────────────────────────
 * SÜREÇ-BAŞINA TEK PENCERE
 *
 * İki SÜREKLİ likidasyon yolu var ve ikisi de aynı pencereyi görmek zorunda: aksi
 * hâlde biri gözlemdeyken diğeri kapatır ⇒ pencere hiçbir şey korumaz.
 * Aşağıdaki modül-seviyesi kayıt, aynı süreçte kim önce `start()` ederse
 * etsin TEK bir pencere açılmasını sağlar (idempotent).
 *
 * Süreçler ayrı olduğunda (API = watcher, run-worker = worker) her süreç
 * kendi boot'unda AYNI env'den AYNI süreyi okur; `pm2 restart` ikisini
 * birlikte kaldırdığı için pencereler pratikte örtüşür. Paylaşılan şey
 * pencerenin KURALI ve SÜRESİ — süreçler arası ortak state (Redis) eklemek
 * likidasyonun sıcak döngüsüne ağ çağrısı sokardı, bilinçli olarak yapılmadı.
 * ─────────────────────────────────────────────────────────────────────────── */
export type ObserveWindow = {
  /** Pencereyi ilk açan çağıranın `start()` anı (ms epoch). */
  startedAt: number;
  /** Pencere süresi (ms). 0 = mekanizma kapalı. */
  windowMs: number;
};

let processObserveWindow: ObserveWindow | null = null;

/**
 * Süreçteki gözlem penceresini açar (idempotent). İkinci çağıran AYNI
 * pencereyi geri alır — pencere yeniden başlatılmaz.
 */
export const beginObserveWindow = (opts?: {
  env?: NodeJS.ProcessEnv;
  now?: number;
}): ObserveWindow => {
  if (!processObserveWindow) {
    processObserveWindow = {
      startedAt: opts?.now ?? Date.now(),
      windowMs: readObserveWindowMs(opts?.env ?? process.env),
    };
  }
  return processObserveWindow;
};

/** Açılmamışsa pencere YOK (windowMs=0) ⇒ eşik üstü pozisyon anında kapanır. */
export const getObserveWindow = (): ObserveWindow =>
  processObserveWindow ?? { startedAt: 0, windowMs: 0 };

/** Yalnız testler için — süreç penceresini sıfırlar. */
export const __resetObserveWindowForTests = (): void => {
  processObserveWindow = null;
};
