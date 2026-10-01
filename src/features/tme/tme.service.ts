/**
 * TRUE MIND (TME) servisi — şema + servis + testler + KABLO.
 * (Başlık 2026-09-08'e dek 'KABLO YOK' diyordu; aşağıdaki ölçüm bunu çürüttü.)
 *
 * Tasarım kaynağı: `CryptoHighwayIOS/Doctrine/TME_STREAK_DESIGN_V3.md`.
 *
 * 🔴 BAŞLIK BİR COMMIT DEĞİL ÜÇ FAZ ESKİYDİ (2026-09-08 ölçümü). Eski metin
 * *"`tickTme` hiçbir yerden çağrılmaz, route mount edilmez, cron kayıtlı
 * değildir, canlı davranış değişimi SIFIR"* diyordu. Bugün ÜÇÜ DE YANLIŞ:
 *  - `tickTme` DÖRT yerden çağrılıyor (`lfa.socket.ts:237` OMEGATSU_COMPLETE ·
 *    `market.deployment.service.ts:423` TRADE_COMPLETE · `activeMission.
 *    service.ts:553` ve `:1008` POSITION_CLOSE),
 *  - route MOUNT EDİLMİŞ (`app.ts:247` → `/tme`),
 *  - cron KAYITLI (`jobs/scheduler.ts:21` → `processTmeRoll`).
 * Yalan söyleyen bir başlık, okuyanı ölçüm yapmadan karar vermeye çağırır
 * ([[feedback_yorum_kodu_taklit_eder]]). Servis CANLIDIR; davranış kapısı
 * artık dosyanın kablosuzluğu değil `TME_ENABLED` bayrağıdır.
 *
 * DEĞİŞMEZLER (belge §0.3 — hiçbiri sulandırılmadı):
 *  - Taban 1: streakDays / willDays / mindScore / league / peakLeague asla 0.
 *  - `sessionTarget` ve `extraTarget` TAVANSIZ +1 merdivenleri, asla azalmaz.
 *  - Borç YALNIZ hareketle ödenir. Para/reklam/VIP/Pass ASLA dokunmaz. Faiz yok,
 *    bileşik ceza yok, borç tavanı yok (telafi borcuna da yok).
 *  - TME hiçbir Gold/P1X/HXP/item vermez; mühürler claim'siz.
 *  - Freeze / repair / revive YOKTUR (kalıcı yasak).
 *  - Lig düşüşü roll başına EN FAZLA 1 kademe — agrega telafide bile.
 *  - `TME_ENABLED` kapalıyken hiçbir satır yaratılmaz (retroaktif borç imkânsız).
 *
 * ── UYGULAMADA BELGEDEN SAPAN ÜÇ NOKTA (sorgucu turunda pinlenen düzeltmeler) ─
 *
 * (Y1 / YENİ-1) CUMA SAYIMI. Belge §10'un kapalı formu
 * `floor((n + ((5 − w) mod 7)) / 7)` ARİTMETİK OLARAK YANLIŞTIR (7 başlangıç
 * gününün 6'sında). Doğrusu — ilk Cuma'nın 0-tabanlı indeksi `d = (5 − w) mod 7`
 * iken `i ∈ [0, n−1], i ≡ d (mod 7)` sayısı:
 *      fridays = floor( (n + 6 − d) / 7 )
 * `countFridayWindows` bu hâliyle yazıldı ve testte üç karşı-örnekle pinlendi.
 *
 * (Y2 / YENİ-2) OTURUŞ SAYACI İKİYE AYRILDI. H1 (bölme kapısı) ve H2 (nitelikli
 * oturuşun ≥750 sn süre tabanı) BİRLEŞTİĞİNDE, belgenin kendi kalıcı yasağını
 * (§12 madde 18: "minimum süre şartı YOK") çiğneyen bir zincir-kıran asgari
 * süre doğuyordu ve `sessionTarget = 1` olan yeni oyuncuda bölme yolu fiilen
 * ULAŞILAMAZ oluyordu (üstelik "oturuşu 750 sn'ye taşımak için bekle" teşviki).
 * Uygulama, iki sorgucunun da önerdiği sadık bileşimi alır:
 *   - `sittingsReached`   → hedefe ULAŞMIŞ oturuş (SÜRE ŞARTSIZ) → planMet KAPISI
 *   - `sittingsQualified` → hedefe ulaşmış VE ≥750 sn sürmüş → YALNIZ mühürler
 *     (`tme.twice`, `tme.nine`)
 * Böylece H2'nin gerçek hedefi (farmlanabilir mühür) korunur, madde 18 ayakta
 * kalır, monotonluk bozulmaz.
 *
 * (Y3 / YENİ-3) `tme.nine` predicate'i `== 9` DEĞİL `>= 9`. `== 9`, on nitelikli
 * oturuş yapan oyuncudan mührü geri alırdı — belgenin kendi monotonluk yasasının
 * ihlali. Ayrıca `grantSeals`'in çağrı noktası burada pinlendi: `tickTme`'nin
 * transaction'ı COMMIT olduktan SONRA, aynı fire-and-forget try içinde.
 */

import { Prisma } from '@prisma/client';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';
import { DAY_MS } from '../../utils/time';

// ── Sabitler ─────────────────────────────────────────────────────────────────

/** Oturuş (sitting) boşluğu: gap ≤ 750 sn aynı oturuş, > 750 sn yeni oturuş. */
export const SITTING_GAP_SECONDS = 750;
export const SITTING_GAP_MS = SITTING_GAP_SECONDS * 1000;

/** UTC hafta günü 5 = Cuma. YAKLAŞIMDIR (H5) — yerel cuma gecesi garanti değil. */
export const FRIDAY_WEEKDAY_UTC = 5;

/** Çapa: ilk MOVEMENT saati + 12 sa. Bir kez yazılır, DEĞİŞMEZ (FIX-4). */
export const ANCHOR_OFFSET_HOURS = 12;

/** Oturuş açıkken roll ertelemesinin sert tavanı: pencere sonu + 4 sa. */
export const ROLL_DEFER_HARD_CAP_MS = 4 * 60 * 60 * 1000;
export const ROLL_DEFER_STEP_MS = 15 * 60 * 1000;

/** Agrega telafi eşiği: missed <= 3 sıralı roll, > 3 tek yazımlık agrega. */
export const CATCHUP_SEQUENTIAL_LIMIT = 3;

/** mindScore momentum tavanı (gün). */
export const MOMENTUM_DAY_CAP = 365;

/** Cron advisory lock anahtarı. */
export const TME_ROLL_ADVISORY_LOCK_KEY = 872_310_041;

/**
 * Kilidi taşıyan transaction'ın tavanı (Prisma interactive tx `timeout`).
 * Aşılırsa Prisma transaction'ı geri alır ve kilit erken bırakılır — bu yüzden
 * parti aşağıdaki bütçeyle bundan ÖNCE durur.
 */
export const TME_ROLL_LOCK_TX_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * Partinin zaman bütçesi: aşılınca yeni oyuncuya başlanmaz, kalanlar sonraki
 * tura (15 dk) kalır. Tavanla arasındaki 2 dk, sürmekte olan tek oyuncunun
 * devri ve commit içindir.
 */
export const TME_ROLL_TIME_BUDGET_MS = 8 * 60 * 1000;

export interface MindLeague {
  index: number;
  name: string;
  floor: number;
  /** İSPATLANMIŞ minimum kesintisiz gün (azami skor = 20 × gün). */
  minDays: number;
}

/** 9 kademe. Tepe lig kasıtlı olarak THE READER DEĞİLDİR. */
export const MIND_LEAGUES: ReadonlyArray<MindLeague> = [
  { index: 1, name: 'THE WANTING', floor: 1, minDays: 1 },
  { index: 2, name: 'THE MOVING', floor: 50, minDays: 3 },
  { index: 3, name: 'THE DIVIDING', floor: 150, minDays: 8 },
  { index: 4, name: 'THE TRACKING', floor: 350, minDays: 18 },
  { index: 5, name: 'THE UNYIELDING', floor: 700, minDays: 35 },
  { index: 6, name: 'THE GATHERING', floor: 1200, minDays: 60 },
  { index: 7, name: 'THE RELENTLESS', floor: 2000, minDays: 100 },
  { index: 8, name: 'THE ILLUMINATOR', floor: 3500, minDays: 175 },
  { index: 9, name: 'ETERNITY WITNESS', floor: 6000, minDays: 300 },
];

/**
 * MOVEMENT birimi — "zinciri tamamlayan, oyuncu-kararlı aksiyon" (§2.1).
 * Liste KESİNDİR; genişletilmesi S4'e (kod-bloklayıcı soru) bağlıdır.
 */
export const TME_MOVEMENT_METRICS = [
  'OMEGATSU_COMPLETE',
  'TRADE_COMPLETE',
  'POSITION_CLOSE',
] as const;
export type TmeMetric = (typeof TME_MOVEMENT_METRICS)[number];

/**
 * ATTACK butonunun tanınan varış noktaları. iOS `TrueMindCard.attackButonu`
 * BU İKİSİNİ bilir; bilmediği bir değerde hiçbir şey yapmaz (dürüst sessizlik,
 * uydurma varış değil). Buraya değer eklemek iOS'a da eklemeden CANLI BİR ÖLÜ
 * BUTON üretir — nöbet `tme_cta_rotasi_guard.py` bunu iki depoda birden sınar.
 */
export const TME_CTA_ROUTES = ['lfa', 'terminal'] as const;
export type TmeCtaRoute = (typeof TME_CTA_ROUTES)[number];

/**
 * HER hareket metriğinin KAPISI — oyuncunun o hareketi ÜRETTİĞİ ekran.
 *
 * `Record<TmeMetric, …>` olması kasıtlıdır: `TME_MOVEMENT_METRICS`e yeni bir
 * metrik girerse bu tablo DERLENMEZ ve rota kararı vermek ZORUNLU olur. Eski
 * hâlde karar bir YORUMDA duruyordu ve yorum sessizce bayatladı.
 */
export const TME_METRIC_ROUTE: Record<TmeMetric, TmeCtaRoute> = {
  OMEGATSU_COMPLETE: 'lfa',
  TRADE_COMPLETE: 'terminal',
  POSITION_CLOSE: 'terminal',
};

/**
 * ATTACK'in rotası — ELLE YAZILMAZ, sayılan İLK metriğin kapısından TÜRETİLİR.
 *
 * `TME_MOVEMENT_METRICS` DOKTRİN ZİNCİRİ SIRASINDADIR: `LFA(ItemTerminal(
 * CryptoMarket))`. Zincirin ilk halkası odaktır, sonuncusu ticaret. Bu yüzden
 * "hareket üret" diyen tek CTA, oyuncuyu önce ODAĞA gönderir — ve o kapı
 * SERMAYESİZ, KARŞI TARAFSIZ, HER AN açıktır; ticaret üçünü de ister.
 *
 * Metrik listesinden LFA düşerse rota kendiliğinden `terminal`e iner. Kural
 * artık hatırlanmıyor, HESAPLANIYOR ([[feedback_hatirlamak_mekanizma_degil]]).
 */
export function tmeCtaRoute(): TmeCtaRoute {
  return TME_METRIC_ROUTE[TME_MOVEMENT_METRICS[0]];
}

/**
 * Pozisyon kapanışında rep guard'ı `source` üzerinden DEĞİL, ÜRETİLEN
 * `closeReason` üzerinden kurulur (DÜŞÜK-11). `MANUAL` sayılır; `SIGNAL_CLOSE`
 * / `LIQUIDATION` / `TAKE_PROFIT` / `STOP_LOSS` sayılmaz. FAZ 1a-ii bu
 * predicate'i çağrı noktalarında kullanır; burada test edilebilir hâlde durur.
 */
export function isMovementCloseReason(closeReason: string | null | undefined): boolean {
  return closeReason === 'MANUAL';
}

/** 12 mühür — claim YOK, para YOK. */
export const TME_SEAL_CODES = [
  'tme.want',
  'tme.first_plan',
  'tme.twice',
  'tme.friday',
  'tme.extra_seven',
  'tme.week_unbroken',
  'tme.nine',
  'tme.gathering',
  'tme.debt_cleared',
  'tme.hundred',
  'tme.return',
  'tme.eternity',
  // THE STANDING (v5) — duruş kendi para biriminde ödenir: seviyenin kendisi.
  'tme.first_stand',
  'tme.unmoved',
] as const;
export type TmeSealCode = (typeof TME_SEAL_CODES)[number];

// ── Saf yardımcılar (yeni; utils/time.ts'e DOKUNULMADI — YENİ-6c) ────────────

/** UTC hafta günü: 0 = Pazar … 5 = Cuma … 6 = Cumartesi. */
export function weekdayUtc(d: Date): number {
  return d.getUTCDay();
}

/** "Cuma 3×" — YAKLAŞIM (H5), garanti değil. */
export function sessionsForDayKey(dayKeyUtc: Date): number {
  return weekdayUtc(dayKeyUtc) === FRIDAY_WEEKDAY_UTC ? 3 : 2;
}

/** `now`'u içeren pencerenin AÇILIŞ instant'ı (çapa saatine hizalı). */
export function windowStartFor(now: Date, anchorHourUtc: number): Date {
  const candidate = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), anchorHourUtc, 0, 0, 0),
  );
  if (candidate.getTime() > now.getTime()) {
    return new Date(candidate.getTime() - DAY_MS);
  }
  return candidate;
}

/** İlk MOVEMENT'ten türetilen kalıcı çapa saati. Ayarlanamaz (tz-shopping yok). */
export function anchorHourFromFirstMovement(now: Date): number {
  return (now.getUTCHours() + ANCHOR_OFFSET_HOURS) % 24;
}

/**
 * `firstAbsentDayKeyUtc`'ten başlayan `n` ardışık pencerenin kaçının çapası UTC
 * Cuma'ya düştüğü — O(1), döngüsüz, TAM.
 *
 * d = (5 − weekday(first)) mod 7 → ilk Cuma'nın 0-tabanlı indeksi.
 * i ∈ [0, n−1] ve i ≡ d (mod 7) olan i sayısı = floor((n + 6 − d) / 7).
 *
 * (Belge §10'un `floor((n + d)/7)` formülü YANLIŞTI — bkz. dosya başlığı Y1.)
 */
export function countFridayWindows(firstAbsentDayKeyUtc: Date, n: number): number {
  if (n <= 0) return 0;
  const d = (FRIDAY_WEEKDAY_UTC - weekdayUtc(firstAbsentDayKeyUtc) + 7) % 7;
  return Math.floor((n + 6 - d) / 7);
}

export interface MindInput {
  streakDays: number;
  crestRun: number;
  debt: number;
  planVolume: number;
}

/**
 * MIND SCORE (§2.7, H3) — hız momentumu ÇARPAR, yerine geçmez.
 *
 *   momentum   = min(streakDays, 365) × 8                    // TAVANLI (max 2920)
 *   gatherNum  = min(crestRun, planVolume)                    // plana göreli clamp
 *   speedBoost = floor(momentum × 3 × gatherNum / (2 × planVolume))
 *   mindScore  = max(1, momentum + speedBoost − debt × 6)     // ceza TAVANSIZ
 *
 * NOT (Y7a — KASITLI birim karışımı): payda HACİM (`planVolume`), pay KARAR
 * (`crestRun`, crestSteps cinsinden). Bu bir hata DEĞİLDİR: R18'i (tek-tıklık
 * toplu kapanış) sınırlayan şey tam da budur — `volume=N, crestSteps=1` yazan
 * toplu kapanış hacmi doldurur ama `speedBoost ≈ 0` verir. `crestVolumeRun`'a
 * çevrilirse H7'nin koruması ÇÖKER.
 */
export function computeMind(input: MindInput): number {
  const planVolume = Math.max(1, input.planVolume);
  const momentum = Math.min(Math.max(1, input.streakDays), MOMENTUM_DAY_CAP) * 8;
  const gatherNum = Math.min(Math.max(0, input.crestRun), planVolume);
  const speedBoost = Math.floor((momentum * 3 * gatherNum) / (2 * planVolume));
  const positive = momentum + speedBoost;
  const debtPenalty = Math.max(0, input.debt) * 6;
  return Math.max(1, positive - debtPenalty);
}

/** Skordan lig indeksi (1..9). Taban 1 — "unranked" / 0 YOKTUR. */
export function resolveLeague(score: number): number {
  let index = 1;
  for (const lg of MIND_LEAGUES) {
    if (score >= lg.floor) index = lg.index;
  }
  return index;
}

export function leagueByIndex(index: number): MindLeague {
  return MIND_LEAGUES[Math.min(MIND_LEAGUES.length, Math.max(1, index)) - 1];
}

/** Ligin tavanı (son ligde null). */
export function leagueCeil(index: number): number | null {
  const next = MIND_LEAGUES.find(l => l.index === index + 1);
  return next ? next.floor - 1 : null;
}

// ── İç tipler ────────────────────────────────────────────────────────────────

type StateRow = {
  userId: string;
  streakDays: number;
  willDays: number;
  sessionTarget: number;
  extraTarget: number;
  crestRun: number;
  crestLifetime: number;
  debt: number;
  mindScore: number;
  league: number;
  peakLeague: number;
  leagueSlipping: boolean;
  dayAnchorHourUtc: number | null;
  currentDayKeyUtc: Date | null;
  nextRollAt: Date | null;
  lastRollDayUtc: Date | null;
  // THE STANDING (v5 §6.9)
  standLifetime: number;
  standRun: number;
  standPeak: number;
  /// MAKRO ARK — günün gördüğü en yüksek faz (1..5). Salt-okunur; hiçbir
  /// puan/borç/lig hesabına girmez.
  standPhase: number;
  lastStandAt: Date | null;
};

/**
 * Ham SQL'de zaman parametresi. ZORUNLU: Prisma bir `Date`'i `timestamptz`
 * olarak bağlar; kolonlar `timestamp(3)` (tz'siz) olduğu için karşılaştırma
 * OTURUM SAAT DİLİMİNE göre kayar (yerelde Europe/Istanbul → 3 sa sapma, hiçbir
 * satır eşleşmez, hata da vermez). ISO metnini `::timestamp`'e cast etmek
 * UTC duvar-saatini birebir verir ve saat diliminden BAĞIMSIZDIR.
 */
function ts(d: Date) {
  return Prisma.sql`${d.toISOString()}::timestamp`;
}

async function tmeEnabled(userId: string): Promise<boolean> {
  const flags = await evaluateFlagsForUser(userId);
  return flags.TME_ENABLED?.enabled === true;
}

function planVolumeFor(dayKeyUtc: Date, sessionTarget: number): number {
  return sessionsForDayKey(dayKeyUtc) * Math.max(1, sessionTarget);
}

/**
 * Lig yürüyüşü — roll başına EN FAZLA 1 kademe, asla sürpriz değil.
 *  - normal roll: skor tabanın altına ilk düştüğünde YALNIZ `leagueSlipping`
 *    yazılır; hâlâ altındaysa BİR SONRAKİ roll'da tam bir kademe iner.
 *  - agrega telafi (`immediate`): tek yazımda EN FAZLA bir kademe iner
 *    (kalan mesafe sonraki roll'larda yürünür — toplu düşüş YOKTUR).
 * Terfi burada ASLA olmaz (yalnız `tickTme`'nin 5. ifadesinde, anında).
 */
function applyLeagueWalk(s: StateRow, score: number, immediate: boolean): void {
  s.mindScore = score;
  const target = resolveLeague(score);
  if (target >= s.league) {
    s.leagueSlipping = false;
    return;
  }
  if (immediate || s.leagueSlipping) {
    s.league = Math.max(1, s.league - 1);
    s.leagueSlipping = resolveLeague(score) < s.league;
    return;
  }
  s.leagueSlipping = true;
}

// ── State / Day garantileri ──────────────────────────────────────────────────

/**
 * İlk MOVEMENT'te TmeState'i doğurur (çapa burada donar). Flag kapalıyken
 * ASLA çağrılmaz → retroaktif borç imkânsız (T20).
 */
async function ensureTmeState(userId: string, now: Date): Promise<StateRow> {
  const existing = await prisma.tmeState.findUnique({ where: { userId } });
  if (existing) return existing as StateRow;

  const anchor = anchorHourFromFirstMovement(now);
  const dayKey = windowStartFor(now, anchor);
  // 🔴 İLK TİCK YARIŞI (2026-09-04, deploy kapısında yakalandı): burası
  // `upsert` idi. Prisma'nın upsert'i eşzamanlı İLK oluşturmada tekillik
  // hatası (P2002) fırlatabilir; `tickTme` her hatayı `tme.tick_failed` ile
  // YUTTUĞU için oyuncunun ilk hareketleri SESSİZCE kayboluyordu — tam süit
  // yükünde T7 "10 paralel tick" 7 saydı, tek başına 10 (kararsız test =
  // sinyal). Kardeş `ensureTmeDay` doğru deseni taşıyordu: `createMany
  // skipDuplicates` (Postgres ON CONFLICT DO NOTHING — yarışsız) + oku.
  await prisma.tmeState.createMany({
    data: [
      {
        userId,
        dayAnchorHourUtc: anchor,
        currentDayKeyUtc: dayKey,
        nextRollAt: new Date(dayKey.getTime() + DAY_MS),
      },
    ],
    skipDuplicates: true,
  });
  const row = await prisma.tmeState.findUnique({ where: { userId } });
  if (!row) throw new Error('tme.ensureTmeState: row missing after create');
  return row as StateRow;
}

/**
 * Açık pencerenin TmeDay satırını garanti eder. Plan pencere açılışında DONAR.
 *
 * DÜŞÜK-12: geriye dönük `planVolume` düzeltmesi YALNIZ `movements == 0` iken
 * yapılır. Hareket başladıysa pencere İLAN EDİLEN sayıyla kapanır — ilan
 * edilmiş bir sayının gün ortasında yükselmesi karanlık desendir.
 */
async function ensureTmeDay(userId: string, state: StateRow, _now: Date) {
  const dayKey = state.currentDayKeyUtc;
  if (!dayKey) throw new Error('tme.ensureTmeDay: currentDayKeyUtc missing');

  const sessionsToday = sessionsForDayKey(dayKey);
  const planVolume = sessionsToday * state.sessionTarget;

  await prisma.tmeDay.createMany({
    data: [
      {
        userId,
        dayKeyUtc: dayKey,
        planVolume,
        sessionsToday,
        sessionTargetSnap: state.sessionTarget,
        extraTargetSnap: state.extraTarget,
      },
    ],
    skipDuplicates: true,
  });

  await prisma.tmeDay.updateMany({
    where: { userId, dayKeyUtc: dayKey, movements: 0, closedAt: null },
    data: {
      planVolume,
      sessionsToday,
      sessionTargetSnap: state.sessionTarget,
      extraTargetSnap: state.extraTarget,
    },
  });

  const row = await prisma.tmeDay.findUnique({
    where: { userId_dayKeyUtc: { userId, dayKeyUtc: dayKey } },
  });
  if (!row) throw new Error('tme.ensureTmeDay: row missing after create');
  return row;
}

// ── ROLL — gün kapanışı + iki dallı telafi (BLOKE-3) ─────────────────────────

type ClosableDay = {
  planVolume: number;
  sessionsToday: number;
  movements: number;
  extras: number;
  extraTargetSnap: number;
  sittingsReached: number;
  gathered: boolean;
  /// THE STANDING: kanıtsız gün `standRun`'ı sıfırlar (v5 §2.6).
  standProofs: number;
} | null;

/** Bir pencerenin kapanış muhasebesi (state'i YERİNDE günceller). */
function closeWindowInto(
  s: StateRow,
  dayKeyUtc: Date,
  day: ClosableDay,
): { planMet: boolean; debtWritten: number } {
  const sessionsToday = day?.sessionsToday ?? sessionsForDayKey(dayKeyUtc);
  const planVolume = day?.planVolume ?? sessionsToday * s.sessionTarget;
  const movements = day?.movements ?? 0;
  const reached = day?.sittingsReached ?? 0;
  const gathered = day?.gathered ?? false;
  // THE STANDING (v5 §2.6): kanıtsız gün duruş DERİNLİĞİNİ sıfırlar. Bu,
  // "park et-unut" ve "günde bir önemsiz hareket" mini-freeze'ini öldüren
  // kapıdır — derinlik biriktirmek HER GÜN ödeme ister.
  const standProofs = day?.standProofs ?? 0;
  if (standProofs === 0) s.standRun = 0;

  // H1 KAPISI — hacim VE şekil. Şekil kapısı SÜRE ŞARTSIZ `sittingsReached`
  // üzerinden kurulur (bkz. dosya başlığı Y2); tek istisna `gathered`.
  const planMet = movements >= planVolume && (reached >= sessionsToday || gathered);

  if (planMet) {
    s.streakDays += 1;
    s.sessionTarget += 1;
    if (day && day.extras >= day.extraTargetSnap) s.extraTarget += 1;
    s.willDays += 1;
    return { planMet: true, debtWritten: 0 };
  }

  // Şekil-kırığı gün BORÇ YAZMAZ (hacim tamsa yapılmamış iş yoktur); zincir
  // yine de kırılır. İki defter ayrıdır (§2.3).
  const debtWritten = Math.max(0, planVolume - movements);
  s.debt += debtWritten;
  s.streakDays = 1;
  s.crestRun = 0;
  // v5: hareketsiz gün de İSTEK sayılır — ama YALNIZ duruş kanıtı varsa.
  // "Başaramazken denemeye devam ettin" bir istek beyanıdır; hiç denemeyen
  // gün değildir.
  if (movements >= 1 || standProofs >= 1) s.willDays += 1;
  return { planMet: false, debtWritten };
}

export interface RollOutcome {
  rolled: number;
  deferred: boolean;
  aggregate: boolean;
  debtAdded: number;
}

/**
 * `rollUserIfDue` — HER giriş noktasında `ensureTmeDay`'den ÖNCE (FIX-3).
 *
 *  - `missed <= 3` → SIRALI ROLL (TmeDay satırları materyalize edilir).
 *  - `missed >  3` → AGREGA TELAFİ: tek transaction, tek yazım, ARA SATIR YOK,
 *    Cuma sayımı O(1). Sıcak yolda `n`'e bağlı hiçbir döngü yoktur.
 *
 * Oturuş açıkken (son hareket ≤ 750 sn önce) roll ERTELENİR (+15 dk), sert
 * tavan pencere sonu + 4 sa. Erteleme bir dayKey'i ATLAYAMAZ: pencere anahtarı
 * her zaman ÇAPADAN türetilir, saatten değil.
 */
export async function rollUserIfDue(userId: string, now: Date = new Date()): Promise<RollOutcome> {
  const none: RollOutcome = { rolled: 0, deferred: false, aggregate: false, debtAdded: 0 };

  const state = (await prisma.tmeState.findUnique({ where: { userId } })) as StateRow | null;
  if (!state) return none;
  const anchor = state.dayAnchorHourUtc;
  if (anchor == null || !state.currentDayKeyUtc || !state.nextRollAt) return none;
  if (now.getTime() < state.nextRollAt.getTime()) return none;

  const newDayKey = windowStartFor(now, anchor);
  const missed = Math.round((newDayKey.getTime() - state.currentDayKeyUtc.getTime()) / DAY_MS);
  if (missed <= 0) return none;

  // Oturuş açıkken erteleme (FIX-4). Yalnız missed === 1'de tetiklenebilir.
  const hardCap = state.currentDayKeyUtc.getTime() + DAY_MS + ROLL_DEFER_HARD_CAP_MS;
  if (now.getTime() < hardCap) {
    const openDay = await prisma.tmeDay.findUnique({
      where: { userId_dayKeyUtc: { userId, dayKeyUtc: state.currentDayKeyUtc } },
      select: { lastMovementAt: true, closedAt: true },
    });
    const last = openDay?.lastMovementAt;
    if (openDay && !openDay.closedAt && last && now.getTime() - last.getTime() <= SITTING_GAP_MS) {
      const deferTo = Math.min(now.getTime() + ROLL_DEFER_STEP_MS, hardCap);
      await prisma.tmeState.update({
        where: { userId },
        data: { nextRollAt: new Date(deferTo) },
      });
      return { ...none, deferred: true };
    }
  }

  const aggregate = missed > CATCHUP_SEQUENTIAL_LIMIT;
  let s: StateRow = { ...state };
  let debtAdded = 0;
  let baskaTurYapti = false;

  await prisma.$transaction(async tx => {
    // Kilit sırası HER ZAMAN TmeState → TmeDay (deadlock imkânsız).
    await tx.$queryRaw`SELECT 1 FROM "TmeState" WHERE "userId" = ${userId} FOR UPDATE`;

    // 🔴 KİLİDİN ALDIĞI SATIRI OKU — 2026-08-29.
    //
    // Buraya kadar kullanılan `state` KİLİTTEN ÖNCE okunmuştu. Kilit turları
    // sıraya sokuyor ama ikinci turun elindeki veriyi TAZELEMİYORDU: aşağıdaki
    // `tx.tmeState.update` koşulsuz yazdığı için ikinci tur, birincinin
    // yazdığını BAYAT değerlerle eziyordu.
    //
    // `day.closedAt` idempotency'si yalnız **TmeDay**'i koruyor (pencere
    // yeniden kapanmaz, `continue`) — ama tur oradan çıkıp yine de state
    // yazıyordu. Ölçüldü (`tests/tme/devir-yarisi.test.ts`), iki yönlü kayıp:
    //   · PLAN MET günü: streakDays 5→6 oluyor, ikinci tur 5'e geri yazıyor
    //     ⇒ hak edilmiş gün BUHARLAŞIYOR
    //   · BROKEN günü: streakDays 9→1 oluyor, ikinci tur 9'a geri yazıyor
    //     ⇒ hak EDİLMEMİŞ seri KORUNUYOR (borç TmeDay'e doğru yazılmışken)
    // İkisi de sessiz: hata yok, log yok, TmeDay tutarlı.
    const taze = (await tx.tmeState.findUnique({ where: { userId } })) as StateRow | null;
    if (!taze || !taze.currentDayKeyUtc) {
      baskaTurYapti = true;
      return;
    }
    // Pencere kaymışsa devir ZATEN yapılmış: bu tur no-op olmalı. `missed` ve
    // `newDayKey` kilitten önce bu pencereden türetilmişti; pencere aynıysa
    // ikisi de geçerli kalır, değişmişse hesabın tamamı bayattır.
    if (taze.currentDayKeyUtc.getTime() !== (state.currentDayKeyUtc as Date).getTime()) {
      baskaTurYapti = true;
      return;
    }
    s = { ...taze };

    const windows = aggregate ? 1 : missed;
    let lastClosedKey = state.currentDayKeyUtc as Date;

    for (let i = 0; i < windows; i++) {
      const dayKey = new Date((state.currentDayKeyUtc as Date).getTime() + i * DAY_MS);
      lastClosedKey = dayKey;

      const day = await tx.tmeDay.findUnique({
        where: { userId_dayKeyUtc: { userId, dayKeyUtc: dayKey } },
      });
      if (day?.closedAt) continue; // idempotency: kapanmış pencere no-op

      const res = closeWindowInto(s, dayKey, day);
      if (day) {
        await tx.tmeDay.updateMany({
          where: { userId, dayKeyUtc: dayKey, closedAt: null },
          data: { closedAt: now, planMet: res.planMet, debtWritten: res.debtWritten },
        });
      }

      if (!aggregate) {
        const nextKey = new Date(dayKey.getTime() + DAY_MS);
        const score = computeMind({
          streakDays: s.streakDays,
          crestRun: s.crestRun,
          debt: s.debt,
          planVolume: planVolumeFor(nextKey, s.sessionTarget),
        });
        applyLeagueWalk(s, score, false);
      }
    }

    if (aggregate) {
      // Kalan n pencere HİÇ materyalize edilmez — borçları O(1) hesaplanır.
      const n = missed - 1;
      const firstAbsent = new Date((state.currentDayKeyUtc as Date).getTime() + DAY_MS);
      const fridays = countFridayWindows(firstAbsent, n);
      debtAdded = s.sessionTarget * (2 * n + fridays);

      s.debt += debtAdded;
      s.streakDays = 1;
      s.crestRun = 0;
      // 10 gün kayıp oyuncu duruş DERİNLİĞİNİ koruyamaz: materyalize
      // edilmeyen pencerelerin hiçbirinde kanıt yoktur (v5 §2.6 AGGREGATE).
      s.standRun = 0;
      lastClosedKey = new Date(newDayKey.getTime() - DAY_MS);

      const score = computeMind({
        streakDays: s.streakDays,
        crestRun: s.crestRun,
        debt: s.debt,
        planVolume: planVolumeFor(newDayKey, s.sessionTarget),
      });
      // Agrega telafi: TEK kademe iner, kalan mesafe sonraki roll'larda yürünür.
      applyLeagueWalk(s, score, true);
      s.leagueSlipping = true;
    }

    s.peakLeague = Math.max(s.peakLeague, s.league);

    await tx.tmeState.update({
      where: { userId },
      data: {
        streakDays: s.streakDays,
        willDays: s.willDays,
        sessionTarget: s.sessionTarget,
        extraTarget: s.extraTarget,
        crestRun: s.crestRun,
        debt: s.debt,
        mindScore: s.mindScore,
        league: s.league,
        peakLeague: s.peakLeague,
        leagueSlipping: s.leagueSlipping,
        currentDayKeyUtc: newDayKey,
        nextRollAt: new Date(newDayKey.getTime() + DAY_MS),
        lastRollDayUtc: lastClosedKey,
        // THE STANDING — standRun `closeWindowInto` içinde kanıtsız günde
        // sıfırlanır; lifetime/peak MONOTON olduğu için buradan yalnız
        // taşınırlar (asla düşmezler).
        standRun: s.standRun,
        standLifetime: s.standLifetime,
        standPeak: s.standPeak,
      },
    });
  });

  // Başka bir tur devri yaptıysa bu tur HİÇBİR ŞEY yapmadı — öyle raporlanır.
  // "1 pencere devrettim" demek, çağıranın loguna ve sayaçlarına yalan yazardı.
  if (baskaTurYapti) return none;

  return { rolled: aggregate ? missed : missed, deferred: false, aggregate, debtAdded };
}

// ── TICK — hareket (fire-and-forget, oyun yoluna sıfır etki) ─────────────────

export interface TickTmeOptions {
  /** Yapılan İŞ (plan/borç/ekstra muhasebesi). */
  volume?: number;
  /** Verilen KARAR (oturuş karar sayacı ve crest). Toplu kapanış = 1. */
  crestSteps?: number;
}

type MovementReturn = {
  movements: number;
  crestDay: number;
  crestVolumeDay: number;
  sittingsReached: number;
  sittingsQualified: number;
  sessionsToday: number;
  gathered: boolean;
  gatheredHeld: boolean;
  planVolume: number;
  planMet: boolean;
  debtPaid: number;
  extras: number;
  /// MAKRO ARK — aynı UPDATE'ten döner; `standPhase` bundan türetilir (§6b.2).
  phaseMask: number;
};

/**
 * MAKRO ARKın faz index'i — `phaseMask`in EN YÜKSEK set bitinin sırası.
 *
 * 🔴 V5-13 DÜZELTMESİ, ve düzeltilen şey SESSİZ bir çöp değerdi: v4 bunu
 * `64 − clz(mask)` diye yazıyordu ama `Math.clz32` **32 bitliktir** —
 * `mask=1` için 33 döndürürdü ve `standPhase` ile ark şeridi 5 çentikli bir
 * yaya **33** yazardı. Hiçbir tip hatası vermez, hiçbir test kırılmaz;
 * yalnız yay çöp gösterir ([[feedback_vakum_basari]]).
 *
 * mask=1 → 1 (STABLE) · 2 → 2 (ACCEL) · 4 → 3 (İLK DURUŞ) · 8 → 4 (BURST)
 * · 16 → 5 (MONO LOOP). Taban daima ≥ 1: bit0 her zaman set edilir.
 */
export function phaseOf(mask: number): number {
  return 32 - Math.clz32(mask);
}

/**
 * `tickTme` — MOVEMENT tick'i. `tickQuest` kardeşi: `void`, hata YUTULUR,
 * oyun yoluna sıfır etki.
 *
 * 🔴 ESKİ CÜMLE BAYATTI: *"Şu an HİÇBİR yerden çağrılmaz (FAZ 1a-ii
 * kablo)."* Bugün DÖRT çağıranı var — `lfa.socket.ts:237`
 * (OMEGATSU_COMPLETE) · `market.deployment.service.ts:423`
 * (TRADE_COMPLETE) · `activeMission.service.ts:553` ve `:1008`
 * (POSITION_CLOSE). Kablosuzluk artık davranış kapısı DEĞİL; kapı
 * `TME_ENABLED` bayrağıdır. Bir fonksiyonun 'çağrılmıyorum' demesi,
 * onu okuyanın ölçüm yapmadan karar vermesine yol açar
 * ([[feedback_yorum_kodu_taklit_eder]]).
 *
 * Beş ifadeli TEK transaction, sabit kilit sırası TmeState → TmeDay:
 *  (1) TmeState FOR UPDATE      — eşzamanlı tick'ler serileşir
 *  (2) hareket + oturuş + crest — TEK atomik UPDATE … RETURNING (yarışsız)
 *  (3) borç/ekstra settle       — MUTLAK hedef + `debtPaid <= $target` guard
 *  (4) planMet damgası          — idempotent, H1 kapısını içerir
 *  (5) TmeState                 — crest/mindScore/lig TERFİSİ (düşüş asla burada)
 */
export async function tickTme(
  userId: string,
  metric: TmeMetric,
  opts: TickTmeOptions = {},
  now: Date = new Date(),
): Promise<void> {
  try {
    if (!TME_MOVEMENT_METRICS.includes(metric)) return;
    if (!(await tmeEnabled(userId))) return;

    const volume = Math.max(1, Math.floor(opts.volume ?? 1));
    const steps = Math.max(1, Math.floor(opts.crestSteps ?? 1));

    await ensureTmeState(userId, now);
    await rollUserIfDue(userId, now);
    const state = (await prisma.tmeState.findUnique({ where: { userId } })) as StateRow | null;
    if (!state || !state.currentDayKeyUtc) return;

    const dayKey = state.currentDayKeyUtc;
    await ensureTmeDay(userId, state, now);

    const gapCut = new Date(now.getTime() - SITTING_GAP_MS);

    // ⟨NEW⟩ / ⟨VOL⟩ / ⟨STP⟩ / ⟨HELD⟩ makroları — her geçtiği yere BİREBİR
    // aynı ifadeyle genişler. CTE / self-JOIN alias KULLANILMAZ (kilitsiz
    // ikinci okuma yarış açar). Postgres'te SET sağ tarafı ESKİ satırdır.
    const NEW_SIT = Prisma.sql`("lastMovementAt" IS NULL OR "lastMovementAt" < ${ts(gapCut)})`;
    const VOL = Prisma.sql`(CASE WHEN ${NEW_SIT} THEN ${volume}::int ELSE "sittingVolume" + ${volume}::int END)`;
    const STP = Prisma.sql`(CASE WHEN ${NEW_SIT} THEN ${steps}::int ELSE "sittingSteps" + ${steps}::int END)`;
    const HELD = Prisma.sql`((NOT ${NEW_SIT}) AND "sittingStartedAt" IS NOT NULL AND "sittingStartedAt" <= ${ts(gapCut)})`;

    // ═══ MAKRO ARK (v5 §6b.2) — aynı ifadenin İÇİNE, yeni statement YOK ═══
    // Eşikler MUTLAK değil ORANSAL: oyuncunun KENDİ temposuna göre. Bir
    // "hızlanma" herkeste aynı saniye değildir; kendi ewma'sının altına
    // düşmektir. Katsayılar tamsayı aritmetiğiyle yazıldı (çarpan karşıya
    // taşındı) — float yuvarlama bir eşiği sessizce kaydırmasın
    // ([[feedback_olcek_sessiz_yuvarlar]]).
    const GAP = Prisma.sql`(CASE WHEN "lastMovementAt" IS NULL THEN 0
        ELSE EXTRACT(EPOCH FROM (${ts(now)}::timestamptz - "lastMovementAt"))::int END)`;
    const EWMA = Prisma.sql`(CASE WHEN ${NEW_SIT} THEN 0
        WHEN "sittingGapEwma" = 0 THEN ${GAP}
        ELSE ("sittingGapEwma" * 2 + ${GAP}) / 3 END)`;
    const LOOP = Prisma.sql`(CASE WHEN ${NEW_SIT} OR "sittingGapEwma" = 0 THEN 0
        WHEN abs(${GAP} - "sittingGapEwma") * 4 <= "sittingGapEwma" THEN "sittingLoopRun" + 1
        ELSE 0 END)`;
    // gap <= ewma × 0,6  ⇒  gap*5 <= ewma*3
    const ACC = Prisma.sql`((NOT ${NEW_SIT}) AND ${STP} >= 2 AND "sittingGapEwma" > 0
        AND ${GAP} * 5 <= "sittingGapEwma" * 3)`;
    // gap <= ewma × 0,35 ⇒  gap*20 <= ewma*7 · ön şart: mask'te ACC VEYA DURUŞ
    const BURST = Prisma.sql`((NOT ${NEW_SIT}) AND ${STP} >= 4 AND ("phaseMask" & 6) <> 0
        AND "sittingGapEwma" > 0 AND ${GAP} * 20 <= "sittingGapEwma" * 7)`;
    const MONO = Prisma.sql`(${LOOP} >= 5 AND ${STP} >= 8 AND ("phaseMask" & 8) <> 0)`;

    await prisma.$transaction(async tx => {
      // (1) — kilit; sonraki türetimler yarışsız.
      const locked = await tx.$queryRaw<Array<{ debt: number; streakDays: number; crestRun: number }>>`
        SELECT "debt", "streakDays", "crestRun"
        FROM "TmeState" WHERE "userId" = ${userId} FOR UPDATE`;
      if (!locked.length) return;
      const st = locked[0];

      // (2) — hareket + oturuş + crest, TEK İFADE.
      const rows = await tx.$queryRaw<MovementReturn[]>`
        UPDATE "TmeDay" SET
          "movements"        = "movements" + ${volume}::int,
          "sittingStartedAt" = CASE WHEN ${NEW_SIT} THEN ${ts(now)} ELSE "sittingStartedAt" END,
          "sittingVolume"    = ${VOL},
          "sittingSteps"     = ${STP},
          "crestVolumeDay"   = GREATEST("crestVolumeDay", ${VOL}),
          "crestDay"         = GREATEST("crestDay", ${STP}),

          -- ŞEKİL KAPISI sayacı (SÜRE ŞARTSIZ) — planMet buradan geçer.
          "sittingReached"   = CASE
              WHEN ${NEW_SIT} THEN (${VOL} >= "sessionTargetSnap")
              ELSE ("sittingReached" OR ${VOL} >= "sessionTargetSnap")
            END,
          "sittingsReached"  = "sittingsReached" + CASE
              WHEN ${NEW_SIT} THEN (CASE WHEN ${VOL} >= "sessionTargetSnap" THEN 1 ELSE 0 END)
              ELSE (CASE WHEN (NOT "sittingReached") AND ${VOL} >= "sessionTargetSnap" THEN 1 ELSE 0 END)
            END,

          -- NİTELİKLİ oturuş (hedef + >= 750 sn) — YALNIZ mühürler için.
          -- Yeni oturuşun İLK hareketinde ⟨HELD⟩ daima FALSE → boşta-bekleme
          -- ile nitelik kazanılamaz.
          "sittingQualified" = CASE
              WHEN ${NEW_SIT} THEN false
              ELSE "sittingQualified" OR (${VOL} >= "sessionTargetSnap" AND ${HELD})
            END,
          "sittingsQualified" = "sittingsQualified" + CASE
              WHEN (NOT "sittingQualified") AND (${VOL} >= "sessionTargetSnap") AND ${HELD}
              THEN 1 ELSE 0 END,

          "gathered"     = "gathered" OR (${VOL} >= "planVolume"),
          "gatheredHeld" = "gatheredHeld" OR (${VOL} >= "planVolume" AND ${HELD}),

          -- MAKRO ARK (v5 §6b.2) — üç satır, yeni statement YOK.
          -- ⚠ Bit 2 (İLK DURUŞ, değer 4) burada YAZILMAZ ve yazılamaz:
          -- onu yalnız creditStandProof yazar (§6b.3). Bir boşluğu duruş
          -- saymak *"çabasız bir bekleyiş yok"* cümlesinin ihlalidir.
          "sittingGapEwma" = ${EWMA},
          "sittingLoopRun" = ${LOOP},
          "phaseMask"      = (CASE WHEN ${NEW_SIT} THEN 1 ELSE "phaseMask" END)
                             | (CASE WHEN ${ACC}   THEN 2  ELSE 0 END)
                             | (CASE WHEN ${BURST} THEN 8  ELSE 0 END)
                             | (CASE WHEN ${MONO}  THEN 16 ELSE 0 END) | 1,

          "lastMovementAt" = ${ts(now)}
        WHERE "userId" = ${userId} AND "dayKeyUtc" = ${ts(dayKey)} AND "closedAt" IS NULL
        RETURNING "movements", "crestDay", "crestVolumeDay", "sittingsReached",
                  "sittingsQualified", "sessionsToday", "gathered", "gatheredHeld",
                  "planVolume", "planMet", "debtPaid", "extras", "phaseMask"`;
      if (!rows.length) return; // pencere kapanmış → no-op
      const d = rows[0];

      // (3) — settle. Sıra PLAN → DEBT → EXTRA. `targetDebtPaid` MUTLAK hedef
      // (artımsal değil) → çift ödeme imkânsız; guard geri sarmayı engeller.
      const overflowTotal = Math.max(0, d.movements - d.planVolume);
      const targetDebtPaid = Math.min(st.debt + d.debtPaid, overflowTotal);
      const deltaDebt = Math.max(0, targetDebtPaid - d.debtPaid);
      const targetExtras = overflowTotal - targetDebtPaid;

      await tx.$executeRaw`
        UPDATE "TmeDay" SET "debtPaid" = ${targetDebtPaid}, "extras" = ${targetExtras}
        WHERE "userId" = ${userId} AND "dayKeyUtc" = ${ts(dayKey)}
          AND "debtPaid" <= ${targetDebtPaid}`;

      // (4) — planMet damgası, idempotent. H1 KAPISI burada.
      await tx.$executeRaw`
        UPDATE "TmeDay" SET "planMet" = true
        WHERE "userId" = ${userId} AND "dayKeyUtc" = ${ts(dayKey)} AND "planMet" = false
          AND "movements" >= "planVolume"
          AND ("sittingsReached" >= "sessionsToday" OR "gathered" = true)`;

      // (5) — TmeState. Lig burada YALNIZ YÜKSELİR (GREATEST).
      const newCrestRun = Math.max(st.crestRun, d.crestDay);
      const newDebt = Math.max(0, st.debt - deltaDebt);
      const score = computeMind({
        streakDays: st.streakDays,
        crestRun: newCrestRun,
        debt: newDebt,
        planVolume: d.planVolume,
      });
      const lg = resolveLeague(score);
      await tx.$executeRaw`
        UPDATE "TmeState" SET
          "debt"          = GREATEST(0, "debt" - ${deltaDebt}::int),
          "crestRun"      = GREATEST("crestRun", ${d.crestDay}::int),
          "crestLifetime" = GREATEST("crestLifetime", ${d.crestDay}::int),
          "mindScore"     = ${score}::int,
          "league"        = GREATEST("league", ${lg}::int),
          "peakLeague"    = GREATEST("peakLeague", ${lg}::int),
          -- MAKRO ARK — günün gördüğü EN YÜKSEK faz. GREATEST ile: bir gün
          -- içinde faz DÜŞMEZ. Yeni oturuş mask'i 1'e çeker (yeni ark) ama
          -- günün TEPESİ yaşanmış olarak kalır (crestLifetime deseni).
          -- UYARI: phaseOf uygulama tarafında hesaplanır — Postgres'te clz YOK.
          "standPhase"    = GREATEST("standPhase", ${phaseOf(d.phaseMask)}::int),
          "updatedAt"     = ${ts(now)}
        WHERE "userId" = ${userId}`;
    });

    // Mühürler — COMMIT SONRASI, aynı fire-and-forget try içinde (YENİ-3).
    await grantSeals(userId, now);
  } catch (err) {
    logger.warn('tme.tick_failed', { userId, metric, err: String(err) });
  }
}

// ── MÜHÜRLER ─────────────────────────────────────────────────────────────────

type SealAgg = {
  met_days: bigint;
  extra_days: bigint;
  twice_days: bigint;
  nine_days: bigint;
  gather_days: bigint;
  friday_days: bigint;
  full_debt_days: bigint;
  broken_days: bigint;
};

/**
 * Mühür değerlendirmesi. Otomatik basılır, CLAIM YOKTUR, hiçbir para/ödül
 * vermez. Tek savunma `TmeSealGrant @@unique([userId, sealCode])`.
 * Yeni basılan kodları döner (kutlama yüzeyi FAZ 1b'de bunu kullanır).
 */
export async function grantSeals(userId: string, now: Date = new Date()): Promise<string[]> {
  const state = (await prisma.tmeState.findUnique({ where: { userId } })) as StateRow | null;
  if (!state) return [];

  const aggRows = await prisma.$queryRaw<SealAgg[]>`
    SELECT
      COUNT(*) FILTER (WHERE "planMet")                                        AS met_days,
      COUNT(*) FILTER (WHERE "extras" >= 1)                                    AS extra_days,
      COUNT(*) FILTER (WHERE "sittingsQualified" >= 2)                         AS twice_days,
      COUNT(*) FILTER (WHERE "sittingsQualified" >= 9 AND "planMet")           AS nine_days,
      COUNT(*) FILTER (WHERE "gatheredHeld")                                   AS gather_days,
      COUNT(*) FILTER (WHERE "planMet" AND EXTRACT(DOW FROM "dayKeyUtc") = 5)  AS friday_days,
      COUNT(*) FILTER (WHERE "debtWritten" >= "planVolume")                    AS full_debt_days,
      COUNT(*) FILTER (WHERE "closedAt" IS NOT NULL AND NOT "planMet")         AS broken_days
    FROM "TmeDay" WHERE "userId" = ${userId}`;
  const agg = aggRows[0];
  const n = (v: bigint | number | null | undefined) => Number(v ?? 0);

  const lastClosed = await prisma.tmeDay.findMany({
    where: { userId, closedAt: { not: null } },
    orderBy: { dayKeyUtc: 'desc' },
    take: 7,
    select: { planMet: true, extras: true, extraTargetSnap: true },
  });
  const weekUnbroken =
    lastClosed.length === 7 && lastClosed.every(d => d.planMet && d.extras >= d.extraTargetSnap);

  const earned: string[] = [];
  const add = (code: TmeSealCode, cond: boolean) => {
    if (cond) earned.push(code);
  };

  add('tme.want', state.willDays >= 1);
  add('tme.first_plan', n(agg?.met_days) >= 1);
  add('tme.twice', n(agg?.twice_days) >= 1);
  add('tme.friday', n(agg?.friday_days) >= 1);
  add('tme.extra_seven', n(agg?.extra_days) >= 7);
  add('tme.week_unbroken', weekUnbroken);
  // Y3: `>= 9` — on nitelikli oturuş mührü GERİ ALMAZ (monotonluk yasası).
  add('tme.nine', n(agg?.nine_days) >= 1);
  add('tme.gathering', n(agg?.gather_days) >= 1);
  // THE STANDING — ilk credit edilmiş kanıt. `standLifetime` MONOTON olduğu
  // için bu mühür de geri alınmaz (mühür monotonluğu yasası).
  add('tme.first_stand', state.standLifetime >= 1);
  // v5'te GERÇEKTEN pahalı: gün tavanı 2 (Cuma 3) VE kanıtsız gün standRun'ı
  // sıfırlıyor ⇒ en az 5 ardışık gün, her gününde ≥1 kanıt.
  add('tme.unmoved', state.standRun >= 9);
  // "≥1 tam plan iken 0'a döndü": tam bir günün planı kadar borç yazılmış VE
  // borç şu an sıfır.
  add('tme.debt_cleared', state.debt === 0 && n(agg?.full_debt_days) >= 1);
  add('tme.hundred', state.crestLifetime >= 100);
  // Kırılmadan SONRA 7 ardışık planMet: kırılma günü streakDays'i 1'e indirir,
  // 7 met gün onu 8 yapar.
  add('tme.return', state.streakDays >= 8 && n(agg?.broken_days) >= 1);
  add('tme.eternity', state.league >= 9);

  if (!earned.length) return [];

  const already = await prisma.tmeSealGrant.findMany({
    where: { userId, sealCode: { in: earned } },
    select: { sealCode: true },
  });
  const have = new Set(already.map(r => r.sealCode));
  const fresh = earned.filter(c => !have.has(c));
  if (!fresh.length) return [];

  const dayKey = state.currentDayKeyUtc ?? now;
  await prisma.tmeSealGrant.createMany({
    data: fresh.map(sealCode => ({ userId, sealCode, dayKeyUtc: dayKey })),
    skipDuplicates: true,
  });
  return fresh;
}

// ── HOME kompozisyonu ────────────────────────────────────────────────────────

export type TmeAskLineKind =
  | 'slipping'
  | 'debt'
  | 'plan'
  | 'shape'
  | 'stand'
  | 'extra'
  | 'crest';

export interface TmeHome {
  available: boolean;
  serverNow: Date;
  dayKey: Date | null;
  dayClosesAt: Date | null;
  state: {
    streakDays: number;
    willDays: number;
    sessionTarget: number;
    extraTarget: number;
    crestRun: number;
    crestLifetime: number;
    mindScore: number;
    peakLeague: number;
  };
  today: {
    movements: number;
    planVolume: number;
    remaining: number;
    sittingsReached: number;
    sittingsQualified: number;
    sessionsToday: number;
    gathered: boolean;
    extras: number;
    extraTarget: number;
    planMet: boolean;
  };
  league: {
    index: number;
    name: string;
    floor: number;
    ceil: number | null;
    minDays: number;
    slipping: boolean;
    holdNeeded: number;
  };
  debt: { amount: number; tier: 'CLEAR' | 'PRESSED' | 'THRESHOLD'; daysToClearAtPace: number | null };
  forecast: { days: number; score: number; league: number; delta: number };
  /**
   * THE STANDING (v5 §6.5) — duruş defterinin görünür yüzü.
   *
   * 🔴 `run` EKRANDA RAKAM OLARAK BASILMAZ. Duruş derinliği daima yay/pip
   * şekliyle gösterilir; sunucu sayıyı verir çünkü şekli çizen odur, ama
   * "0'dan başlarım" ile "hiçbir yerde 0 glifi" ancak böyle birlikte yaşar.
   * Basılabilen iki sayı `lifetime` ve `peak`tir — ikisi de ASLA düşmez.
   *
   * `chainOpen`: son deneme BARREN, credit'siz ve 12 saatlik zincir penceresi
   * hâlâ açık ⇒ oyuncu "aynı yerde tekrar dene" satırını hak ediyor.
   */
  stand: {
    run: number;
    lifetime: number;
    peak: number;
    proofsToday: number;
    capToday: number;
    chainOpen: boolean;
  };
  /**
   * MAKRO ARK (v5 §6b) — oturuşun ŞEKLİ. **Deftere girmez**: movement, crest,
   * mindScore, borç, lig, mühür — hiçbirine dokunmaz. Yalnız HİS.
   *
   * `phase` günün gördüğü en yüksek faz (1..5), `notchCount` yayın kaç çentik
   * çizeceği. `standLifetime == 0` iken çentik **4**'tür ve İLK DURUŞ çentiği
   * hiç render edilmez — boş bir yuva değil, **yok** (§6b.6). Kazanılmamış
   * bir basamağı karanlık göstermek, onu erişilebilir sanmaya yol açar.
   *
   * ⚠ `phase` daima >= 1: taban STABLE'dır, hiçbir yerde 0 glifi doğmaz.
   */
  arc: {
    phase: number;
    notchCount: number;
  };
  askLine: string;
  askKind: TmeAskLineKind;
  /**
   * ATTACK butonunun VARIŞ NOKTASI — belge §8: *"rotasını sunucu verir"*.
   *
   * 🔴 ESKİ YORUM KENDİ KEHANETİNİ GERÇEKLEŞTİRDİ. Şöyle yazıyordu: *"rota
   * `lfa` DEĞİL, çünkü `tickTme` YALNIZ iki yerden çağrılıyor ve o iki nokta
   * TİCARETTİR… çağrı noktaları artarsa bu satır ONLARA GÖRE dallanır —
   * sabit kalırsa sessizce yanlışa döner."* Çağrı noktaları arttı (2 → 4) ve
   * `OMEGATSU_COMPLETE` `TME_MOVEMENT_METRICS`in İLK üyesi; satır sabit kaldı.
   * Yani kart, hareketin ÜRETİLDİĞİ üç kapıdan yalnız sonuncusunu gösteriyor
   * ve doktrinin İLK halkasını (odak) hiç anmıyordu.
   *
   * Rota artık `tmeCtaRoute()` ile TÜRETİLİR; bu yorum bir karar taşımaz,
   * yalnız kararın nerede HESAPLANDIĞINI söyler.
   */
  ctaRoute: TmeCtaRoute;
  ctaLabel: 'ATTACK';
  namingLine: string | null;
  evidence: { presenceDays: number; vigilDays: number; seasonTier: number };
  seals: string[];
}

const ASK_LINES: Record<TmeAskLineKind, (ctx: { debt: number; remaining: number }) => string> = {
  slipping: () => 'HOW DO YOU HOLD THE LINE?',
  // ⚠ SAYI BURADA MEŞRU — ve bu bir istisna değil, KURALIN KENDİSİ.
  // Borç bir GEÇMİŞ OLGUSUDUR ("ne kadar biriktirdin"), çabanın ortasındaki
  // bir geri sayım değil. Hakem hükmü bunu açıkça ayırıyor
  // (`TME_STREAK_DESIGN_V5.md:976`): `HOW DO YOU PAY 12?` (borç = FACT) ✔.
  debt: c => `HOW DO YOU PAY ${c.debt}?`,
  /**
   * 🔴 GERİ SAYIM SÖKÜLDÜ — The Reader'ın 6. kuralı (2026-08-30'da uygulandı).
   *
   * Eskiden: `HOW DO YOU FINISH ${c.remaining} MORE?`
   *
   * Şınav doktrininin 6. kuralı birebir: **"SAYMA YOK, GÖRSEL ÖLÇEKLENDİRME
   * VAR — performans sırasında sayı yok; SAYI ZİHNİ LİMİTİN ALTINDA TUTAN
   * ÇIPADIR, feedback SONRA gelir."** ([[user_sinav_cekme_doktrini]])
   *
   * Yani "4 kaldı" bir yardım değil bir TAVANDIR: oyuncuya bitişin nerede
   * olduğunu söyler ve zihni oraya demirler. T10'un tersi
   * ([[user_zorluk_gece_bekcisi]]): zorluk bir sinyalse, sinyali kısan her
   * çıpa öğretiyi bozar.
   *
   * ⚠ VE BU YENİ BİR TASARIM DEĞİL — MÜHÜRLÜ AMA UYGULANMAMIŞ BİR HÜKÜM.
   * `Doctrine/TME_STREAK_DESIGN_V5.md:976` hakem turunda karara bağlamış:
   *   `HOW DO YOU FINISH 4 MORE?`      ✘ REDDEDİLDİ
   *   `HOW DO YOU FINISH THE SITTING?` ✔ ONAYLANDI
   * ve §1009 tablosu (satır 1016) da onaylı biçimi yazıyor. Kod o turda
   * güncellenmemiş; hüküm tasarımda kalmış, oyuncuya HİÇ ULAŞMAMIŞ.
   *
   * ⚠ `remaining` alanı KALDIRILMADI: kart durumu (`18 TO GO`) tasarımın §7
   * kalemidir ve meşrudur. Yasak olan şey DURUM değil, çabanın ortasında
   * sorulan SORUNUN içine gömülen geri sayımdır.
   */
  plan: () => 'HOW DO YOU FINISH THE SITTING?',
  shape: () => 'HOW DO YOU SIT WITH IT AGAIN?',
  // THE STANDING (v5 §8) — satır "durmaya devam et" DEĞİL, "aynı yerde tekrar
  // dene" der; çünkü ölçtüğümüz şey budur. Bant, süre ve tavan ekranda ASLA
  // anlatılmaz — satır bir görev listesi değildir.
  stand: () => 'HOW DO YOU TRY AGAIN IN THE SAME PLACE?',
  extra: () => 'HOW DO YOU GIVE ONE MORE?',
  crest: () => 'HOW DO YOU GATHER IT IN ONE?',
};

function debtTier(debt: number, planVolume: number): 'CLEAR' | 'PRESSED' | 'THRESHOLD' {
  if (debt <= 0) return 'CLEAR';
  if (debt >= 9 * planVolume) return 'THRESHOLD';
  if (debt >= 3 * planVolume) return 'PRESSED';
  return 'CLEAR';
}

/**
 * "IF NOTHING MOVES: N DAYS → skor · lig" — hesaplanmış gelecek. Uyku
 * MEKANİZE EDİLMEZ; önsezi talebi bu satırla karşılanır. Hiçbir kayıp sürpriz
 * olmasın diye lig düşüşü de aynı yürüyüş kuralıyla simüle edilir.
 */
function forecastFrom(
  s: StateRow,
  fromDayKey: Date,
  days: number,
): { days: number; score: number; league: number; delta: number } {
  const sim: StateRow = { ...s };
  for (let i = 0; i < days; i++) {
    const key = new Date(fromDayKey.getTime() + i * DAY_MS);
    const plan = planVolumeFor(key, sim.sessionTarget);
    sim.debt += plan;
    sim.streakDays = 1;
    sim.crestRun = 0;
    const nextKey = new Date(key.getTime() + DAY_MS);
    const score = computeMind({
      streakDays: sim.streakDays,
      crestRun: sim.crestRun,
      debt: sim.debt,
      planVolume: planVolumeFor(nextKey, sim.sessionTarget),
    });
    applyLeagueWalk(sim, score, false);
  }
  return { days, score: sim.mindScore, league: sim.league, delta: sim.league - s.league };
}

async function readEvidence(userId: string) {
  const out = { presenceDays: 0, vigilDays: 0, seasonTier: 0 };
  try {
    const mp = await prisma.userMissionProgress.findUnique({
      where: { userId },
      select: { currentStreak: true },
    });
    out.presenceDays = mp?.currentStreak ?? 0;
  } catch {
    // kanıt çipleri best-effort — TME yüzeyi asla bunlara bağlı değildir
  }
  try {
    const claim = await prisma.dailyReturnClaim.findFirst({
      where: { userId },
      orderBy: { dayKeyUtc: 'desc' },
      select: { streak: true },
    });
    out.vigilDays = claim?.streak ?? 0;
  } catch {
    // yok sayılır
  }
  return out;
}

function emptyHome(now: Date): TmeHome {
  return {
    available: false,
    serverNow: now,
    dayKey: null,
    dayClosesAt: null,
    state: {
      streakDays: 1,
      willDays: 1,
      sessionTarget: 1,
      extraTarget: 1,
      crestRun: 0,
      crestLifetime: 0,
      mindScore: 1,
      peakLeague: 1,
    },
    stand: { run: 0, lifetime: 0, peak: 0, proofsToday: 0, capToday: 0, chainOpen: false },
    // Karanlık dal da ZeroLaw'a tabi: yay çizilmez ama şekli boş DEĞİL.
    arc: { phase: 1, notchCount: 4 },
    today: {
      movements: 0,
      planVolume: 0,
      remaining: 0,
      sittingsReached: 0,
      sittingsQualified: 0,
      sessionsToday: 0,
      gathered: false,
      extras: 0,
      extraTarget: 1,
      planMet: false,
    },
    league: {
      index: 1,
      name: MIND_LEAGUES[0].name,
      floor: 1,
      ceil: leagueCeil(1),
      minDays: 1,
      slipping: false,
      holdNeeded: 0,
    },
    debt: { amount: 0, tier: 'CLEAR', daysToClearAtPace: null },
    forecast: { days: 7, score: 1, league: 1, delta: 0 },
    askLine: ASK_LINES.plan({ debt: 0, remaining: 0 }),
    ctaRoute: tmeCtaRoute(),
    ctaLabel: 'ATTACK' as const,
    askKind: 'plan',
    namingLine: null,
    evidence: { presenceDays: 0, vigilDays: 0, seasonTier: 0 },
    seals: [],
  };
}

/**
 * `GET /tme/home` gövdesi (route FAZ 1a-ii'de mount edilir).
 *
 * Flag kapalıyken `available:false` döner ve HİÇBİR SATIR YARATMAZ.
 * State yoksa (oyuncu hiç hareket etmemiş) yine satır yaratılmaz — çapa
 * YALNIZ ilk MOVEMENT'te donar; "THE PLAN BEGINS TODAY."
 */
export async function getTmeHome(userId: string, now: Date = new Date()): Promise<TmeHome> {
  if (!(await tmeEnabled(userId))) return emptyHome(now);

  const existing = (await prisma.tmeState.findUnique({ where: { userId } })) as StateRow | null;
  if (!existing) {
    const home = emptyHome(now);
    home.available = true;
    const key = windowStartFor(now, anchorHourFromFirstMovement(now));
    home.today.sessionsToday = sessionsForDayKey(key);
    home.today.planVolume = home.today.sessionsToday;
    home.today.remaining = home.today.planVolume;
    home.askLine = ASK_LINES.plan({ debt: 0, remaining: home.today.remaining });
    return home;
  }

  // Lazy-roll güvenlik ağı — cron bir doğruluk bağımlılığı değil, optimizasyon.
  await rollUserIfDue(userId, now);
  const s = (await prisma.tmeState.findUnique({ where: { userId } })) as StateRow;
  const day = await ensureTmeDay(userId, s, now);
  const dayKey = s.currentDayKeyUtc as Date;

  const remaining = Math.max(0, day.planVolume - day.movements);
  const shapeMissing = day.movements >= day.planVolume && !day.planMet;

  /**
   * AÇIK ZİNCİR (v5 §8) — **SON deneme** `BARREN` ve 12 saatlik zincir
   * penceresi hâlâ açık. Pair'e bakılmaz: oyuncunun herhangi bir yerde
   * sürmekte olan bir mücadelesi varsa satır onu sorar.
   *
   * 🔴 "SON ÇÖZÜLMÜŞ DENEME" — ve bu tanım ÖLÇÜMLE bulundu, iki yanlış
   * yazımdan sonra:
   *   (1) `where: { outcome: 'BARREN', creditedAt: null }` — `creditedAt`
   *       şartının belgede karşılığı YOK; kredilenmiş bir BARREN zincirin
   *       SÜRDÜĞÜ anlamına gelir (chainIndex 3, 4 …), kapandığı değil.
   *   (2) filtresiz "son deneme" — bu da hiç `true` üretmezdi: yeni bir emir
   *       açıldığı anda son deneme PENDING olur ve o hâl KALICIDIR (deneme
   *       ancak BİR SONRAKİ taahhütte çözülür). Alan var ama hiç dolmuyorsa
   *       ölüdür ([[feedback_var_olmak_anlamli_degil]]).
   * PENDING bir "deneme SONUCU" değildir; soru en son BİTMİŞ denemeye bakar:
   * *"en son bitirdiğin şey sonuçsuzdu ve pencere hâlâ açık — tekrar dene."*
   */
  const sonDeneme = await prisma.tmeStandAttempt.findFirst({
    where: { userId, outcome: { not: 'PENDING' } },
    orderBy: { openedAt: 'desc' },
    select: { outcome: true, resolvedAt: true },
  });
  const chainOpen =
    sonDeneme?.outcome === 'BARREN' &&
    sonDeneme.resolvedAt != null &&
    now.getTime() - sonDeneme.resolvedAt.getTime() <= STAND_CHAIN_WINDOW_MS;

  let askKind: TmeAskLineKind;
  if (s.leagueSlipping) askKind = 'slipping';
  else if (s.debt > 0) askKind = 'debt';
  else if (remaining > 0) askKind = 'plan';
  else if (shapeMissing) askKind = 'shape';
  // THE STANDING — öncelik ACIYA göredir (v5 §8):
  //   slipping > debt > plan > shape > stand > extra > crest
  // Açık bir zincir, "bir tane daha ver"den daha yakın bir acıdır: oyuncu
  // ORADA, aynı yerde, henüz sonuç alamamış durumdadır.
  else if (chainOpen) askKind = 'stand';
  else if (day.extras < day.extraTargetSnap) askKind = 'extra';
  else askKind = 'crest';

  const lg = leagueByIndex(s.league);
  const holdNeeded = Math.max(0, lg.floor - s.mindScore);

  const seals = await prisma.tmeSealGrant.findMany({
    where: { userId },
    orderBy: { createdAt: 'asc' },
    select: { sealCode: true },
  });

  const pace = await recentPace(userId, dayKey);
  const evidence = await readEvidence(userId);

  /**
   * 🥇 T10 — ZORLUK BİR ENGEL DEĞİL, BEKÇİDİR (The Reader, 2026-08-30).
   *
   * Reader'ın birebir cümlesi: *"zor geliyor ağır geliyor motive kalmakta
   * zorlanıyorum … **bu işe yarayacağı anlamına gelir**"* ve *"**zorluk
   * istediğim şeyin gece bekçisi gibi, istediğim şeyi diğerlerinden koruyan
   * tek şey zorluk**"* ([[user_zorluk_gece_bekcisi]] · `HUKUM-DEFTERI § T10`).
   *
   * ═══ NEDEN BURAYA, NEDEN YENİ BİR YÜZEY DEĞİL ════════════════════════════
   * `askLine` mühürlü: yüzeyde TAM BİR TANE, hep `HOW` ile başlar, acıya göre
   * öncelikli. Oraya bir şey eklemek 6 hakem turundan geçmiş bir tasarımı tek
   * taraflı açmak olurdu. `namingLine` ise tasarımın **adlandırma sesi**dir:
   * *"deneyimden SONRA isimlendirir · günde en fazla 1 · motivasyon dili
   * YASAK · yalnız soru, sayı ve gerçek"* (V5 §1042) — ve havuzu zaten T10'un
   * BİRİNCİ yarısını konuşuyor (*"The stand resets. The count does not."* ·
   * *"The posture broke. The count did not."* = zorluk aldı ama silmedi).
   *
   * 🔴 EKSİK OLAN İKİNCİ YARIYDI — ve deliği ölçüm gösterdi: zincirin beş
   * koşulu da geçilince `namingLine` **null** kalıyordu. Yani oyuncu her şeyi
   * DOĞRU yaptığı, yani zorluğu TUTTUĞU anda oyun **susuyordu**. Bekçiliğin
   * yeri tam orası: kaybın değil, KORUMANIN adlandırıldığı an.
   *
   * ⚠ İki satır da tasarımın grameriyle yazıldı: iki cümle · düz beyan ·
   * motivasyon fiili YOK · ünlem YOK · **sayı YOK** (Kural 6: performans
   * sırasında sayı zihni limitin altında tutan çıpadır).
   * ⚠ Ve "hepsi tamam" satırı DEĞİLLER: biri ağırlığı okur, diğeri neyin
   * korunduğunu söyler. Kutlama değil, ADLANDIRMA.
   */
  let namingLine: string | null = null;
  if (shapeMissing) namingLine = 'The work was done. The day was not.';
  else if (day.gatheredHeld) namingLine = 'You divided it into nine. Now you gather it in one.';
  else if (day.sittingsQualified >= 9) namingLine = 'Nine sittings. The gaps taught you to recover.';
  // T10-a · SİNYAL — borç taşırken günü kapatmak: ağırlık gerçekti, geçti.
  // ⚠ Sırası `debt > 0`dan ÖNCE: "borç var" genel hâl, "borçluyken kapattın"
  // ondan DAHA ÖZEL bir gerçektir; genel satır önce gelirse özel olan hiç
  // görünmez ([[feedback_mutasyon_yesil_kalirsa]]: kural iki yerdeyse biri ölür).
  else if (s.debt > 0 && day.planMet) namingLine = 'It was heavy. Heavy is what working feels like.';
  else if (s.debt > 0) namingLine = 'A debt is a debt.';
  else if (s.streakDays === 1 && s.willDays > 1) namingLine = 'Momentum resets. Wanting does not.';
  // T10-b · BEKÇİ — borç yok, gün kapandı, zincir sürüyor: TUTUYORSUN.
  // Eskiden burası `null`dı; oyunun sustuğu tek yer buydu.
  else if (day.planMet && s.debt === 0 && s.streakDays > 1)
    namingLine = 'You still hold it. Difficulty is what keeps it yours.';

  return {
    available: true,
    serverNow: now,
    dayKey,
    dayClosesAt: new Date(dayKey.getTime() + DAY_MS),
    state: {
      streakDays: s.streakDays,
      willDays: s.willDays,
      sessionTarget: s.sessionTarget,
      extraTarget: s.extraTarget,
      crestRun: s.crestRun,
      crestLifetime: s.crestLifetime,
      mindScore: s.mindScore,
      peakLeague: s.peakLeague,
    },
    stand: {
      run: s.standRun,
      lifetime: s.standLifetime,
      peak: s.standPeak,
      proofsToday: day.standProofs,
      capToday: day.sessionsToday,
      chainOpen,
    },
    arc: {
      // Taban 1 — `standPhase` şemada `@default(1)` ama eski satırlar 0
      // taşıyabilir; ZeroLaw burada da geçerli, yay asla boş çizilmez.
      phase: Math.max(1, s.standPhase),
      notchCount: s.standLifetime >= 1 ? 5 : 4,
    },
    today: {
      movements: day.movements,
      planVolume: day.planVolume,
      remaining,
      sittingsReached: day.sittingsReached,
      sittingsQualified: day.sittingsQualified,
      sessionsToday: day.sessionsToday,
      gathered: day.gathered,
      extras: day.extras,
      extraTarget: day.extraTargetSnap,
      planMet: day.planMet,
    },
    league: {
      index: s.league,
      name: lg.name,
      floor: lg.floor,
      ceil: leagueCeil(s.league),
      minDays: lg.minDays,
      slipping: s.leagueSlipping,
      holdNeeded,
    },
    debt: {
      amount: s.debt,
      tier: debtTier(s.debt, day.planVolume),
      daysToClearAtPace: s.debt > 0 && pace > 0 ? Math.ceil(s.debt / pace) : null,
    },
    forecast: forecastFrom(s, new Date(dayKey.getTime() + DAY_MS), 7),
    askLine: ASK_LINES[askKind]({ debt: s.debt, remaining }),
    askKind,
    // Rota TÜRETİLİR: `tmeCtaRoute()` sayılan İLK metriğin kapısını verir.
    // Eskiden burada sabit `'terminal'` vardı ve yanındaki yorum "çağrı
    // noktaları artarsa bu satır ONLARA GÖRE dallanır" diyordu; noktalar arttı,
    // satır dallanmadı. Bir kuralı yorumda tutmak onu korumaz.
    ctaRoute: tmeCtaRoute(),
    ctaLabel: 'ATTACK' as const,
    namingLine,
    evidence,
    seals: seals.map(r => r.sealCode),
  };
}

/** Son 7 kapanmış pencerenin günlük ortalama hareketi (AT YOUR PACE). */
async function recentPace(userId: string, dayKey: Date): Promise<number> {
  const rows = await prisma.tmeDay.findMany({
    where: { userId, closedAt: { not: null }, dayKeyUtc: { lt: dayKey } },
    orderBy: { dayKeyUtc: 'desc' },
    take: 7,
    select: { movements: true },
  });
  if (!rows.length) return 0;
  const total = rows.reduce((a, r) => a + r.movements, 0);
  return total / rows.length;
}

// ── CRON gövdesi (scheduler kaydı FAZ 1a-ii) ─────────────────────────────────

export interface RollBatchResult {
  processed: number;
  skipped: boolean;
}

/**
 * `rollTmeDays` — cron gövdesi. `WHERE "nextRollAt" <= now()` + indeks →
 * çapa-agnostik, chunk'lanabilir. Advisory lock ile tek koşucu.
 * Doğruluk bağımlılığı DEĞİLDİR: `tickTme` / `getTmeHome` kendi kullanıcısı
 * için aynı guard'larla lazy-roll dener.
 *
 * 🔴 KİLİT TRANSACTION DÜZEYİNDEDİR — 2026-10-02.
 *
 * Eski hâl oturum düzeyi `pg_try_advisory_lock`u havuzdan bir `$queryRaw` ile
 * alıp `pg_advisory_unlock`u AYRI bir `$queryRaw` ile bırakıyordu. Havuz iki
 * sorguyu aynı bağlantıya vermek zorunda değil: unlock başka bağlantıya
 * düşünce `false` döner (`.catch` de yutuyordu), kilit ilk bağlantıda o
 * bağlantı yaşadıkça kalır ve her sonraki parti `skipped: true` alır — cron
 * sessizce durur. Ölçüldü (2026-10-02): aynı istemcide tek bir eşzamanlı
 * sorgu döngüsü varken 200 partinin 92'sinde kilit sızdı (yük ~170); düşük
 * yükte (~180) aynı kalıbın 200 turunun 55'inde unlock başka backend'e düştü,
 * `false` döndü ve kilit, kilidi alan backend'de kaldı (55/55 birebir). Sızan
 * kilit boşta 330 sn yaşadı. Tam süitte `tme.cron` 3 testle bu yüzden
 * kırmızıydı. Nöbet: `tests/tme/tme-roll-kilit-sizintisi.test.ts`.
 *
 * Şimdi kilit `pg_try_advisory_xact_lock` ile TEK interactive transaction'ın
 * bağlantısında alınır; parti o transaction açıkken koşar ve commit/rollback
 * kilidi Postgres'in kendisi bırakır. Bırakan sorgu yok, yanlış bağlantıya
 * düşecek bir şey yok. Oyuncu devirleri kendi transaction'larında (başka
 * bağlantıda) koşar; kilit transaction'ı yalnız kilidi taşır, satır yazmaz.
 */
export async function rollTmeDays(
  now: Date = new Date(),
  chunkSize = 500,
  maxChunks = 50,
  budgetMs = TME_ROLL_TIME_BUDGET_MS,
): Promise<RollBatchResult> {
  return prisma.$transaction(
    async tx => {
      const lock = await tx.$queryRaw<Array<{ locked: boolean }>>`
        SELECT pg_try_advisory_xact_lock(${TME_ROLL_ADVISORY_LOCK_KEY}::bigint) AS locked`;
      if (!lock[0]?.locked) return { processed: 0, skipped: true };
      return { processed: await rollDueChunks(now, chunkSize, maxChunks, budgetMs), skipped: false };
    },
    // maxWait: oturum kilidinin `$queryRaw`u havuzu `pool_timeout` (10 sn) kadar
    // bekliyordu; transaction'ın 2 sn varsayılanı yük altında partiyi düşürürdü.
    { maxWait: 10_000, timeout: TME_ROLL_LOCK_TX_TIMEOUT_MS },
  );
}

/** Kilidin altında koşan parti; işlenen oyuncu sayısını döner. */
async function rollDueChunks(
  now: Date,
  chunkSize: number,
  maxChunks: number,
  budgetMs: number,
): Promise<number> {
  const startedAt = Date.now();
  let processed = 0;
  let cursor: string | undefined;
  for (let chunk = 0; chunk < maxChunks; chunk++) {
    // (Y4) DÜZ KEYSET — Prisma `cursor` + `skip: 1` BURADA KULLANILAMAZ:
    // işlenen her satır `nextRollAt` ilerlediği için WHERE'den DÜŞER, yani
    // imleç satırı bir sonraki sorgunun kümesinde artık yoktur; `skip: 1` o
    // zaman meşru bir satırı atlar (chunk sınırı başına 1 oyuncu kaybı —
    // testte 5 kullanıcı / chunk 2 ile 4 işleniyordu). `userId > cursor`
    // karşılaştırması kümeden bağımsızdır: ne atlar ne tekrarlar. Devrilemeyen
    // satır (ör. ertelenen oturuş) bu turda pas geçilir — sonsuz döngü yok.
    const rows: Array<{ userId: string }> = await prisma.tmeState.findMany({
      where: {
        nextRollAt: { lte: now },
        ...(cursor ? { userId: { gt: cursor } } : {}),
      },
      orderBy: { userId: 'asc' },
      take: chunkSize,
      select: { userId: true },
    });
    if (!rows.length) break;
    for (const row of rows) {
      if (Date.now() - startedAt >= budgetMs) {
        // Bütçe bitti: kilit transaction'ı tavanına varmadan commit edilsin.
        // Kalan oyuncular sonraki turda (ve lazy-roll ile) devredilir.
        logger.warn('tme.roll.budget_reached', { processed, budgetMs });
        return processed;
      }
      try {
        await rollUserIfDue(row.userId, now);
        processed += 1;
      } catch (err) {
        logger.warn('tme.roll_user_failed', { userId: row.userId, err: String(err) });
      }
    }
    cursor = rows[rows.length - 1].userId;
    if (rows.length < chunkSize) break;
  }
  return processed;
}

// ═══════════════════════════════════════════════════════════════════════════
// THE STANDING — "başaramazken denemeye DEVAM ettin" (TME_STREAK_DESIGN_V5 §6)
//
// DURUŞ KANITI = ARDIŞIK İKİNCİ SONUÇSUZ DENEME.
// Bir kez denemek "denedim"dir. İki kez üst üste, AYNI pair'de, sonuç
// alamadan denemek "kalkamamaya devam ediyorum"dur.
//
// 🔴 OYUNCU HİÇBİR ŞEY BEYAN ETMEZ. `POST /tme/hold` YOKTUR ve kalıcı olarak
// yasaktır: hiçbir yazma ucu, hiçbir istemci alanı, hiçbir "kanıtla" butonu.
// Her girdi sunucunun KENDİ yazdığı satırdır (`MarketDeployment` +
// `TechNetwork`) ve her süre sunucu saatinden okunur.
//
// ⚠ DURUŞ HİÇBİR PARA BİRİMİ VERMEZ (§6.5 sert liste): planMet'e etki YOK ·
// movements/planVolume'a etki YOK · borç azaltmaz · streakDays korumaz ·
// sittings'e sayılmaz · crest'e girmez · mindScore'a GİRMEZ · lig yürüyüşünü
// DURDURMAZ · leaderboard'a girmez · Gold/P1X/HXP/item/drop/reklam YOK.
// Verdiği tek şey seviyenin kendisidir: willDays · standLifetime · standPeak ·
// standRun. Lig duraklatması KASITLI OLARAK REDDEDİLDİ — her gün duran oyuncu
// hiç düşmezdi ve bu kılık değiştirmiş bir "repair" olurdu.
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Zincir penceresi — yeni büyülü sayı İCAT EDİLMEZ, landed çapa yeniden
 * kullanılır. Pencere bir gün penceresinden kısa, bir oturuş boşluğundan
 * (750 sn) çok uzundur: "aynı mücadele" ile "yeni bir gün" arasını ayırır.
 */
export const STAND_CHAIN_WINDOW_MS = ANCHOR_OFFSET_HOURS * 3_600_000;

/** KAPI 3 — EŞİK, birikim değil: 750 sn de 86.400 sn de TEK deneme üretir. */
export const STAND_MIN_HELD_MS = SITTING_GAP_MS;

/** KAPI 1 bandı — `abs(price − ref) × DEN <= ref` ⇒ ±%25. */
export const STAND_SANE_BAND_DEN = 4;

export const STAND_SOURCE_MARKET_ORDER = 'MARKET_ORDER';


/**
 * ÇİFT KARANLIK'ın ikinci anahtarı. `TME_ENABLED` dünyayı açar,
 * `TME_STAND_ENABLED` duruş defterini. İkisi ayrı çünkü duruş, TME canlıyken
 * bile ayrı bir dalgadır: defter tutmaya başlamak geri alınamaz bir olgudur.
 */
async function standEnabled(userId: string): Promise<boolean> {
  const flags = await evaluateFlagsForUser(userId);
  return flags.TME_STAND_ENABLED?.enabled === true;
}

export type StandOutcome = 'PENDING' | 'BARREN' | 'RESULTED' | 'VOID';

type StandAttemptRow = {
  id: string;
  userId: string;
  techNetworkId: string;
  sourceId: string;
  openedAt: Date;
  sane: boolean;
  outcome: string;
  resolvedAt: Date | null;
  chainIndex: number;
  creditedAt: Date | null;
};

/**
 * KAPI 1 · MAKULLÜK — piyasadan %90 uzaktaki emir duruş DEĞİLDİR.
 *
 * Bant iki koşullu: fiyat ya referansın çeyreğinde, ya da bugün gerçekten
 * görülmüş aralıkta olmalı. ±%25 tek başına dar bir piyasada haksız olurdu;
 * `low24h`–`high24h` ise piyasanın KENDİ tanıklığıdır.
 *
 * ⚠ FAIL-CLOSED: referans yoksa (hiç işlem görmemiş, boş defterli pair)
 * `sane = false`. Sessiz ölüm riski yok — vendor likiditesi 24 pair'de canlı.
 */
export function standSane(
  price: Prisma.Decimal | null | undefined,
  ref: Prisma.Decimal | null | undefined,
  low24h: Prisma.Decimal | null | undefined,
  high24h: Prisma.Decimal | null | undefined,
): boolean {
  if (!price || !ref) return false;
  const p = new Prisma.Decimal(price);
  const r = new Prisma.Decimal(ref);
  if (r.lte(0)) return false;
  if (p.minus(r).abs().times(STAND_SANE_BAND_DEN).lte(r)) return true;
  if (low24h && high24h) {
    const lo = new Prisma.Decimal(low24h);
    const hi = new Prisma.Decimal(high24h);
    if (p.gte(lo) && p.lte(hi)) return true;
  }
  return false;
}

/**
 * (a) TEMBEL ÇÖZÜM — ve yarışı YAPISAL olarak yok eder.
 *
 * Satır burada TERMINAL'dir: matcher yalnız `status IN (OPEN, PARTIAL)`
 * satırlarına dokunur, dolayısıyla CANCELLED/FILLED bir satırın
 * `filledQuantity`'si bir daha DEĞİŞEMEZ. Önceki tasarımın "iptal anında
 * elimizdeki `order` nesnesinden `filled` oku" deseni — ki o nesne
 * transaction'dan ÖNCE okunuyordu — tamamen terk edilmiştir. Fix, kod
 * eklemek yerine BAĞIMLILIĞI SİLMEKTİR.
 */
export async function resolveAttempt(attempt: StandAttemptRow): Promise<StandOutcome> {
  const row = await prisma.marketDeployment.findUnique({
    where: { id: attempt.sourceId },
    select: {
      status: true,
      filledQuantity: true,
      createdAt: true,
      cancelledAt: true,
      filledAt: true,
      updatedAt: true,
    },
  });
  if (!row) return 'PENDING';

  // Henüz terminal değil — dokunma. (Emir hâlâ açıksa süreklilik YOKTUR:
  // park edilmiş emir sonsuza dek PENDING kalır ve zincirin birinci halkası
  // bile doğmaz. B1 deliği burada kapanır.)
  if (row.status === 'OPEN' || row.status === 'PARTIAL') return 'PENDING';

  let outcome: StandOutcome;
  let heldMs = 0;

  if (row.status === 'FILLED' || row.filledQuantity > 0) {
    // Dolan emir bir SONUÇTUR, duruş değil — "başardın, kalktın".
    outcome = 'RESULTED';
  } else {
    heldMs = Math.max(0, (row.cancelledAt ?? row.updatedAt).getTime() - row.createdAt.getTime());
    outcome = !attempt.sane || heldMs < STAND_MIN_HELD_MS ? 'VOID' : 'BARREN';
  }

  const resolvedAt = row.cancelledAt ?? row.filledAt ?? row.updatedAt;
  await prisma.tmeStandAttempt.updateMany({
    // Yalnız hâlâ PENDING olan satır çözülür: iki eşzamanlı okuma aynı
    // sonucu yazsa bile ikincisi 0 satır günceller.
    where: { id: attempt.id, outcome: 'PENDING' },
    data: { outcome, heldMs, resolvedAt },
  });
  return outcome;
}

/**
 * (c) KANIT KREDİSİ — kendi küçük transaction'ı.
 *
 * Idempotency ÜÇ katman: `@@unique([sourceKind, sourceId])` (emir başına bir
 * deneme) + `creditedAt IS NULL` guard (deneme başına bir credit) +
 * `TmeState FOR UPDATE` (kilit sırası TmeState → TmeDay, deadlock imkânsız).
 *
 * TAVAN ÜSTÜ KANIT YANAR VE BU KASITLIDIR: gün tavanına ulaşmış oyuncunun
 * zincir adımı `chainedAt` ile KAYDEDİLİR (süreklilik olgusu ledger'da durur)
 * ama credit EDİLMEZ ve yarına DEVRETMEZ. Devretmek, "tek seferde
 * yapılabilen" ölçüsünü biriktirmeye çevirirdi.
 */
export async function creditStandProof(
  userId: string,
  attempt: StandAttemptRow,
  now: Date,
): Promise<boolean> {
  return prisma.$transaction(async tx => {
    // 🔴 T1 (R6 teknik RET'i) — `sessionTarget`/`extraTarget` de KİLİT
    // ALTINDA okunur. Gerekçesi aşağıdaki gün-doğumu bloğunda; T6'nın dersi
    // burada da geçerlidir: kilitten ÖNCE okunan bir alan bayat olabilir.
    const locked = await tx.$queryRaw<Array<{
      lastStandAt: Date | null;
      currentDayKeyUtc: Date | null;
      sessionTarget: number;
      extraTarget: number;
    }>>`
      SELECT "lastStandAt", "currentDayKeyUtc", "sessionTarget", "extraTarget"
      FROM "TmeState" WHERE "userId" = ${userId} FOR UPDATE`;
    if (!locked.length) return false;
    const st = locked[0];

    // ADIM TAVANI — 750 sn'de en fazla BİR kanıt. 10 pair'de paralel 10 iptal
    // tek basamak üretir.
    if (st.lastStandAt && now.getTime() - st.lastStandAt.getTime() < STAND_MIN_HELD_MS) {
      return false;
    }
    if (!st.currentDayKeyUtc) return false;
    const dayKey = st.currentDayKeyUtc;

    // ═══ T1 · GÜN SATIRI YOKSA BURADA DOĞAR ═════════════════════════════
    //
    // 🔴 MEKANİĞİN MANŞET VAKASI BUNA BAĞLIYDI VE ÖLÜYDÜ (R6 teknik RET'i,
    // T1; 2026-09-08'de ölçüldü ve kapatıldı).
    //
    // `TmeDay` satırını yalnız `tickTme` (hareket) ve `getTmeHome` (oyuncu
    // ekranı açtı) doğuruyordu. HAREKETSİZ bir günde satır YOKTU ⇒ burada
    // `day === null` ⇒ kanıt kredilenmiyor, yalnız `chainedAt` yazılıp
    // çıkılıyordu ⇒ `standProofs` 0 kalıyor ⇒ `closeWindowInto`'nun
    //     `if (movements >= 1 || standProofs >= 1) s.willDays += 1;`
    // satırı ASLA ikinci koşuluyla çalışmıyordu. Yani v5 §2.6'nın bütün
    // varlık sebebi — *"hareketsiz gün + kanıt → willDays+1"*, "başaramazken
    // denemeye DEVAM ettin" — ulaşılamaz bir daldı.
    //
    // ⚠ TEST YEŞİLDİ VE BU YÜZDEN KUSURU SAKLIYORDU: `the-standing.test.ts`in
    // ilgili senaryosu gün satırını `seedDay` ile ELLE kuruyor ve
    // `standProofs`u DOĞRUDAN yazıyordu — yani `closeWindowInto`'nun
    // ARİTMETİĞİNİ kanıtlıyordu, mekaniğin GERÇEK YOLDAN ulaşılabilirliğini
    // değil ([[feedback_var_olmak_anlamli_degil]]). Aynı dosyanın kendi
    // başlığı bu disiplini `openStandAttempt` kablosu için yazıyor: *"davranış
    // doğru ama kablo yoksa özellik ölüdür."*
    //
    // KAPALI FORM (RET'in şartı): satır `creditStandProof` İÇİNDE, KİLİDİN
    // ALTINDA doğar — `openStandAttempt`ta DEĞİL. İki sebep:
    //   (1) SICAK YOL: `openStandAttempt` emir yolundan fire-and-forget
    //       çağrılır; oraya bir upsert koymak HER emre bedel bindirirdi.
    //       Burası yalnız gerçekten kanıt kredilenirken koşar (nadir).
    //   (2) KİLİT SIRASI KORUNUR: `TmeState FOR UPDATE` zaten alınmış;
    //       satır aynı tx'te doğar (TmeState → TmeDay), yeni kilit yolu yok.
    //
    // EKONOMİK OLARAK NÖTRDÜR ve bu ÖLÇÜLDÜ, devralınmadı: `closeWindowInto`
    // `day == null` dalında `sessionsToday = sessionsForDayKey(dayKey)` ve
    // `planVolume = sessionsToday * s.sessionTarget` hesaplıyor — satır
    // doğduğunda `ensureTmeDay` ile BİREBİR aynı iki formül. Hareket 0,
    // `sittingsReached` 0, `gathered` false. Değişen TEK şey `standProofs`ın
    // artık okunabilir olması — ki mekaniğin amacı tam olarak budur.
    let day = await tx.tmeDay.findUnique({
      where: { userId_dayKeyUtc: { userId, dayKeyUtc: dayKey } },
      select: { standProofs: true, sessionsToday: true },
    });

    if (!day) {
      const sessionsToday = sessionsForDayKey(dayKey);
      await tx.tmeDay.createMany({
        data: [
          {
            userId,
            dayKeyUtc: dayKey,
            planVolume: sessionsToday * st.sessionTarget,
            sessionsToday,
            sessionTargetSnap: st.sessionTarget,
            extraTargetSnap: st.extraTarget,
          },
        ],
        skipDuplicates: true,
      });
      day = await tx.tmeDay.findUnique({
        where: { userId_dayKeyUtc: { userId, dayKeyUtc: dayKey } },
        select: { standProofs: true, sessionsToday: true },
      });
    }

    // GÜN TAVANI — `standProofs <= sessionsToday`: balina ile yeni oyuncunun
    // tavanı AYNI. Tavan üstünde süreklilik olgusu yine de yazılır.
    if (!day || day.standProofs >= day.sessionsToday) {
      await tx.tmeStandAttempt.updateMany({
        where: { id: attempt.id, chainedAt: null },
        data: { chainedAt: now },
      });
      return false;
    }

    // IDEMPOTENCY — kanıt başına TAM BİR KEZ. rowcount 0 ⇒ başka bir tur
    // aynı kanıtı zaten kredilemiş; sessizce çık.
    const claimed = await tx.tmeStandAttempt.updateMany({
      where: { id: attempt.id, creditedAt: null },
      data: { creditedAt: now, chainedAt: now, dayKeyUtc: dayKey },
    });
    if (claimed.count === 0) return false;

    // 🔴 BİT 2 (İLK DURUŞ, değer 4) — MAKRO ARKın SQL'den TÜREMEYEN tek biti.
    // §6b.3 bağlayıcı: *"bir boşluk asla bir duruş değildir."* 5 dakika
    // uzaklaşıp dönmek bir duruş değil; AÇIK BİR TAAHHÜDÜN ALTINDA kalmak,
    // sonuç alamamak ve AYNI YERDE tekrar denemek bir duruştur. O yüzden
    // bit'i yazan tek yer BURASI — tick'in SQL'i onu asla üretemez.
    await tx.$executeRaw`
      UPDATE "TmeDay"
         SET "standProofs" = "standProofs" + 1,
             "phaseMask"   = "phaseMask" | 4
       WHERE "userId" = ${userId} AND "dayKeyUtc" = ${ts(dayKey)}`;

    // standPeak GREATEST ile monoton tutulur; standRun'ın YENİ değeriyle
    // karşılaştırılır (eski değerle karşılaştırmak zirveyi bir eksik yazardı).
    // `standPhase` de aynı ifadede yükselir: duruş fazı (3) yaşandıysa günün
    // tepesi en az 3'tür — ark şeridi bunu bir daha kaybetmez.
    await tx.$executeRaw`
      UPDATE "TmeState"
         SET "standRun"      = "standRun" + 1,
             "standLifetime" = "standLifetime" + 1,
             "standPeak"     = GREATEST("standPeak", "standRun" + 1),
             "standPhase"    = GREATEST("standPhase", 3),
             "lastStandAt"   = ${ts(now)}
       WHERE "userId" = ${userId}`;
    return true;
  });
}

/**
 * TEK KABLO NOKTASI — `createMarketDeployment` post-commit.
 *
 * Fire-and-forget: hata YUTULUR. Duruş defteri bir emrin açılmasını ASLA
 * engelleyemez; TME kritik yol değildir. İptal yoluna, expiry job'a ve
 * matcher worker'a HİÇ dokunulmaz.
 */
export async function openStandAttempt(
  userId: string,
  order: {
    id: string;
    type: string;
    price: Prisma.Decimal | null;
    reservedAmount: Prisma.Decimal | null;
    reservedItemId: string | null;
    techNetworkId: string;
    createdAt: Date;
  },
  now: Date = new Date(),
): Promise<void> {
  try {
    // ÇİFT KARANLIK: TME kapalıysa ya da duruş bayrağı kapalıysa hiçbir satır
    // doğmaz — açılmamış sistem defter tutmaz.
    if (!(await tmeEnabled(userId))) return;
    if (!(await standEnabled(userId))) return;

    // KAPI 2 · TAAHHÜT — kıt kaynak kilitlenmemişse duruş yoktur.
    const committed =
      order.type === 'LIMIT' &&
      ((order.reservedAmount != null && new Prisma.Decimal(order.reservedAmount).gt(0)) ||
        order.reservedItemId != null);
    if (!committed) return;

    // F4a — ÇAPA ASLA EMİRDEN DOĞMAZ: TmeState yoksa sessizce çık. Duruş bir
    // gün penceresine yazılır ve o pencereyi bir emir açamaz.
    const state = await prisma.tmeState.findUnique({
      where: { userId },
      select: { userId: true },
    });
    if (!state) return;

    // F4b — kanıt DOĞRU pencereye düşsün.
    await rollUserIfDue(userId, now);

    // KAPI 1 · MAKULLÜK — verdict burada DONAR.
    //
    // Referans BURADA okunur, çağırandan geçirilmez: kablo tek satır kalsın
    // ve `createMarketDeployment`in dönüş şekli DEĞİŞMESİN diye. Bayrak
    // kapalıyken bu sorgu hiç koşmaz (yukarıdaki çift karanlık kapısı).
    const pair = await prisma.techNetwork.findUnique({
      where: { id: order.techNetworkId },
      select: { lastPrice: true, low24h: true, high24h: true },
    });
    const refPrice = pair?.lastPrice ?? null;
    const sane = standSane(order.price, refPrice, pair?.low24h ?? null, pair?.high24h ?? null);

    const prev = (await prisma.tmeStandAttempt.findFirst({
      where: { userId, techNetworkId: order.techNetworkId },
      orderBy: { openedAt: 'desc' },
      select: {
        id: true,
        userId: true,
        techNetworkId: true,
        sourceId: true,
        openedAt: true,
        sane: true,
        outcome: true,
        resolvedAt: true,
        chainIndex: true,
        creditedAt: true,
      },
    })) as StandAttemptRow | null;

    let prevOutcome = prev?.outcome as StandOutcome | undefined;
    let prevResolvedAt = prev?.resolvedAt ?? null;
    if (prev && prevOutcome === 'PENDING') {
      prevOutcome = await resolveAttempt(prev);
      if (prevOutcome !== 'PENDING') {
        const tazelenmis = await prisma.tmeStandAttempt.findUnique({
          where: { id: prev.id },
          select: { resolvedAt: true },
        });
        prevResolvedAt = tazelenmis?.resolvedAt ?? null;
      }
    }

    // KAPI 6 · SÜREKLİLİK — zincir yalnız KAPANMIŞ ve credit'siz bir BARREN
    // denemenin ardından ilerler. RESULTED (doldu) "başardın, kalktın"dır;
    // VOID sayılmadı; PENDING (park) süreklilik değildir; farklı pair başka
    // bir "yer"dir (sorgu zaten pair'e kapılı).
    const chainAlive =
      prev != null &&
      prevOutcome === 'BARREN' &&
      prev.creditedAt == null &&
      prevResolvedAt != null &&
      now.getTime() - prevResolvedAt.getTime() <= STAND_CHAIN_WINDOW_MS;

    // Aynı emir iki kez kablolanırsa (retry) ikinci çağrı HİÇBİR ŞEY
    // değiştirmez — idempotency katman 1. ON CONFLICT DO NOTHING (tekil
    // `sourceKind_sourceId`): boş update'li upsert SELECT + INSERT koşar,
    // iki çağrı aynı anda gelirse ikincisi P2002 atardı.
    await prisma.tmeStandAttempt.createMany({
      data: {
        userId,
        techNetworkId: order.techNetworkId,
        sourceKind: STAND_SOURCE_MARKET_ORDER,
        sourceId: order.id,
        openedAt: order.createdAt,
        price: order.price,
        refPrice,
        sane,
        chainIndex: chainAlive ? prev!.chainIndex + 1 : 1,
      },
      skipDuplicates: true,
    });

    if (chainAlive && prev) {
      const credited = await creditStandProof(userId, prev, now);
      if (credited) {
        logger.info('tme.stand.credited', {
          userId,
          techNetworkId: order.techNetworkId,
          chainIndex: prev.chainIndex + 1,
        });
      }
    }
  } catch (error) {
    // Duruş defteri bir emrin açılmasını ASLA engelleyemez.
    logger.warn('tme.stand.failed', { userId, orderId: order.id, error });
  }
}
