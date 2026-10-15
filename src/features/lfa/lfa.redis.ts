import redisClient from "../../core/config/redis";
import { LFARedisState } from "./lfa.types";
import logger from "../../core/config/logger";
import { FLAG_SEBEP_KEY, FLAG_SEBEP_TTL_SN } from "./lfa.flag-sebep";
import { WatchError } from "redis";

const getKey = (userId: string) => `lfa:state:${userId}`;

export const getLFAState = async (userId: string): Promise<LFARedisState | null> => {
  const data = await redisClient.hGetAll(getKey(userId));
  if (!data || Object.keys(data).length === 0) return null;
  return data as unknown as LFARedisState;
};

/**
 * HESAP SİLME — LFA'nın DB dışı izi (F18.2, 2026-09-04).
 *
 * `lfa:state:{uid}` HASH süresizdir (TTL yok) ve `lfa:flagged_users` SET
 * üyeliği yalnız oyun akışında düşer; hesap silme yolu (deleteUser ·
 * pruneGuestUser) ikisine de dokunmuyordu — sıralama izi 08-22'de temizlenmiş,
 * durum izi kalmıştı. Ad taşımaz, sıralamadan okunmaz; ama "hesabın kalıcı
 * olarak silinir" sözü karşısında süresiz bir kimlik anahtarı YALANDIR.
 * Non-fatal: Redis düşse bile silme başarılı sayılır (DB satırı zaten gitti);
 * hata `logger.warn` ile görünür kalır. LFA MEKANİĞİ DEĞİL, veri hijyeni.
 * Flag SEBEP anahtarı (FLAG_SEBEP_KEY) BİLEREK silinmez: TTL'li (FLAG_SEBEP_TTL_SN, 7 gün)
 * ve `tests/lfa/flag-sebebi.test.ts` sebep anahtarının yalnız İKİ ceza
 * kapısında yazıldığını çiviler — üçüncü bir dokunuş o sözleşmeyi bozar.
 */
export const purgeLfaState = async (userId: string): Promise<void> => {
    try {
        await redisClient.del(getKey(userId));
        await redisClient.sRem("lfa:flagged_users", userId);
    } catch (error) {
        logger.warn("lfa.state.purge_failed", {
            userId,
            error: String((error as Error)?.message ?? error),
        });
    }
};

// Initializes the user if not exists
export const initLFAState = async (userId: string): Promise<void> => {
    const key = getKey(userId);
    const exists = await redisClient.exists(key);
    if (!exists) {
        await redisClient.hSet(key, {
            combo: "0",
            score: "0",
            last_damage_ts: Date.now().toString(),
            omegatsu_end_ts: "0",
            peak_aps: "0",
            peak_combo: "0",
            dash_streak: "0",
            aps_history: "[]",
            consumed_combo: "0",
            flatline_streak: "0",
            last_aps: "0",
            fire_stacks: "0",
            fire_last_stack_ts: "0",
            fire_aps_accumulator: "0",
            omegatsu_streak_mul: "1", // default = baseline (no streak amplification)
        });
    }
}

/**
 * Atomically processes a biological input using BigInt for infinite scaling.
 * Uses a duplicated Redis client with WATCH/MULTI for optimistic locking,
 * since node-redis v5 createClient() does not support executeIsolated().
 */
// ═══ İZOLE BAĞLANTI HAVUZU (20.41, 2026-09-08 · İKİNCİ DENEME) ═══════════
//
// 🔴 KUSUR: `processBiologicalInput` HER TAP'te `redisClient.duplicate()` +
// `connect()` çağırıyordu — her dokunuşta yeni TCP + el sıkışması. LFA 30+
// APS'te koşuyor; saniyede ~30 bağlantı. Prod ölçümünde tek tap tabanı 9 ms.
//
// ⚠ İZOLASYON KALDIRILAMAZ, AMORTİ EDİLİR. Paylaşılan TEK bağlantı OLMAZ:
// `WATCH` bağlantı başınadır; eşzamanlı iki tap aynı bağlantıda birbirinin
// WATCH'unu ezer ve 2026-04-11'deki "4 tap → 1 kaydedildi" kusuru geri gelir.
//
// 🔴 İLK DENEME GERİ ALINDI (aynı gün) — SEBEBİ BURAYA YAZILIYOR:
// havuz kuruldu, `tsc` temiz geçti, ama test koşumu **6,5 s → 600 s+** oldu.
// Sebep: boşaltma fonksiyonunu yazmıştım ama HİÇBİR YERDEN ÇAĞIRMIYORDUM.
// `tests/setup/test-teardown.ts`in kendi başlığı bu dersi zaten yazıyordu:
// *"kapatılmayan her soket jest sürecini sonsuza dek ayakta tutar."*
// Bu turda boşaltma İKİ yere bağlandı: jest teardown + süreç kapanışı.
//
// 🔴 İADE ŞARTI — KİRLİ BAĞLANTI HAVUZA GİRMEZ. Bir tap `WATCH` bırakıp
// çıkarsa sonraki kiracı BAYAT bir WATCH devralır ve `exec()` sebepsiz düşer.
// İade önce `unwatch()` dener; başarısızsa bağlantı havuza DEĞİL çöpe gider.
const IZOLE_HAVUZ_TAVANI = 8;
const izoleHavuz: Array<ReturnType<typeof redisClient.duplicate>> = [];

async function izoleKirala() {
  while (izoleHavuz.length > 0) {
    const c = izoleHavuz.pop()!;
    if (c.isOpen) return c;
  }
  const yeni = redisClient.duplicate();
  await yeni.connect();
  return yeni;
}

async function izoleIade(c: ReturnType<typeof redisClient.duplicate>) {
  if (!c.isOpen) return;
  try {
    await c.unwatch();
  } catch {
    try { await c.disconnect(); } catch { /* yut */ }
    return;
  }
  if (izoleHavuz.length >= IZOLE_HAVUZ_TAVANI) {
    try { await c.disconnect(); } catch { /* yut */ }
    return;
  }
  izoleHavuz.push(c);
}

/** Ölçüm/nöbet için: havuzdaki boşta bağlantı sayısı. */
export const izoleHavuzBoyu = () => izoleHavuz.length;

/**
 * HAVUZU BOŞALT — kapanışta ve test teardown'unda ÇAĞRILIR.
 * ⚠ Çağrılmadığı sürece havuz süreci ayakta tutar; ilk deneme tam olarak
 * bundan geri alındı.
 */
export const izoleHavuzuBosalt = async () => {
  while (izoleHavuz.length > 0) {
    const c = izoleHavuz.pop()!;
    try { await c.disconnect(); } catch { /* yut */ }
  }
};

export const processBiologicalInput = async (
  userId: string,
  addedCombo: string,
  addedAps: string,
  isOmegatsuActive: boolean,
  hasFireItem: boolean,
  actionType: string,
  /// Omegatsu trigger anında caller tarafından fetch edilip pasle edilir (per-tap DB hit yok).
  /// Sadece actionType === "Omegatsu" iken kullanılır; phase boyunca Redis'ten okunur.
  streakDaysAtOmegatsuTrigger: number = 0,
  /// 2026-05-05 — PRISM_REFRACTOR equipped item bonus. Phase multiplier base
  /// 10 üzerine eklenir (10 + N × streakMul). User direktifi: literal her +1
  /// level = +1 multiplier, NO cap. L11010 PRISM_REFRACTOR → +11010 → 11020×.
  phaseMultiplierBonus: number = 0,
  /// 2026-05-05 — FIRE_MASTER stack cap. Item level (ya da badge passive
  /// paragon) = max stack count. Eski kod cap'i ignore ediyordu (unbounded).
  /// 0 ise FIRE_MASTER yok demek; hasFireItem zaten false döner.
  fireStackLimit: number = 0,
  /// 2026-05-05 — OMEGATSU_MASTER multiplicative item çarpanı.
  /// Blueprint intent: "Omegatsu'da level kadar çarpan (10x × level)."
  /// Phase'de comboMultiplier = phaseBaseMul × streakMul × max(1, omegatsuItemMul).
  /// 0 ise no-op (1× çarpıştır), >0 ise level kadar amplify eder.
  omegatsuItemMul: number = 0,
): Promise<LFARedisState> => {
  const key = getKey(userId);
  // Plan §60 PASS 31 — retry max 20 → 50 defensive. Rapid tap (35+ APS)
  // race exhaustion'da "Dropped packet" exception tetiklenmesin.
  // ⚠ 2026-09-06 (20.38): "Per-userId queue zaten serialize ediyor" cümlesi
  // BAYATTI — kuyruk 2026-05-05'te (a052160) kaldırıldı; soket başına tap'ler
  // EŞZAMANLI işlenir. Ve bu sayaç 2026-04-11'den (a30a24c) beri ÖLÜ bir
  // düğmeydi: node-redis v5 `multi.exec()` WATCH çakışmasında `null` DÖNMEZ,
  // `WatchError` FIRLATIR — aşağıdaki catch onu "RETRY" saymıyor, hata diye
  // fırlatıyordu → eşzamanlı ikinci tap İLK çarpışmada düşüyordu (prod 26 saat:
  // 33 düşüş, iki patlamada %12–30; oyuncuya hiçbir şey söylenmeden).
  const maxRetries = 50;

  // Open a single isolated connection per tap invocation.
  // Previously a new TCP connection was opened on EVERY retry attempt (up to 20×),
  // causing concurrent taps to constantly invalidate each other's WATCH keys
  // → most retries failed → inputs silently dropped ("4 taps → 1 registered" bug).
  // Havuzdan kirala — boşta bağlantı varsa TCP el sıkışması YOK.
  let isolatedClient: ReturnType<typeof redisClient.duplicate>;
  try {
    isolatedClient = await izoleKirala();
  } catch (connErr) {
    logger.error(`LFA Redis isolated connect failed for ${userId}:`, connErr);
    throw connErr;
  }

  try {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      await isolatedClient.watch(key);
      const data = await isolatedClient.hGetAll(key);
      
      if (!data || Object.keys(data).length === 0) {
          await isolatedClient.unwatch();
          await initLFAState(userId);
          throw new Error("RETRY"); 
      }

      // Omegatsu Phase: 10x Combo Multiplier × OmegatsuMaster-style streak multiplier.
      // Streak günü = Redis'te phase başında cache'lenmiş omegatsu_streak_mul (max(1, streakDays)).
      // Per-tap: comboMultiplier = 10 × streakMul (Normal +1 → +10×N, Dash +3 → +30×N).
      //
      // Plan §60 PASS 27 — PASS 22 guard REVERT. User: "Omegatsu sırasında 10× buf
      // aktif ve Onegetsu atarsa direkt 100× vurmuş olacak". Phase'de Onegetsu DA
      // 10× alır → base 10 × multiplier 10 = +100 combo. PASS 22'de Onegetsu'yu
      // hariç tutmuştum, yanlış yorumdu. UI overlay zaten phase'de Onegetsu'yu
      // bloklar (recordOmegatsuTap → Normal); kaçak gelirse multiplier doğru.
      let omegatsuStreakMul = 1n;
      if (isOmegatsuActive && actionType !== "Ultimate" && actionType !== "Omegatsu") {
          const cachedMul = data.omegatsu_streak_mul ?? "1";
          const parsed = BigInt(cachedMul);
          omegatsuStreakMul = parsed > 0n ? parsed : 1n;
      }
      // 2026-05-05 — Phase multiplier formula:
      //   comboMul = phaseBaseMul × streakMul × omegatsuItemMul
      //
      //   phaseBaseMul   = 10 + PRISM_REFRACTOR level    (additive, no cap)
      //   streakMul      = max(1, currentStreakDays)     (cached at trigger)
      //   omegatsuItemMul = max(1, OMEGATSU_MASTER level) (multiplicative)
      //
      // OMEGATSU_MASTER blueprint intent: "Omegatsu'da level kadar çarpan
      // (10x × level)". Multiplicative — PRISM ile çarpışmaz, ayrı boyutta
      // amplify eder. 0 (no item) → 1× no-op.
      const phaseBaseMul = 10n + BigInt(Math.max(0, phaseMultiplierBonus));
      const omegatsuItemMulBN = BigInt(Math.max(1, omegatsuItemMul));
      const comboMultiplier = isOmegatsuActive && actionType !== "Ultimate" && actionType !== "Omegatsu"
          ? phaseBaseMul * omegatsuStreakMul * omegatsuItemMulBN
          : 1n;
      let modifiedComboBN = BigInt(data.combo) + (BigInt(addedCombo) * comboMultiplier);
      let scoreBN = BigInt(data.score ?? "0");
      let consumedComboTracker = BigInt(data.consumed_combo ?? "0");
      let omegatsuEndTs = data.omegatsu_end_ts ?? "0";
      let newDashStreak = actionType === "Dash" ? parseInt(data.dash_streak ?? "0", 10) + 1 : 0;
      
      // 24/7 APS Tracking (Anti-Cheat & Peak APS)
      const nowMs = Date.now();
      let apsHistory: number[] = JSON.parse(data.aps_history ?? "[]");
      apsHistory = apsHistory.filter(ts => ts > nowMs - 1000); // Only keep last 1000ms
      apsHistory.push(nowMs);
      const currentAps = apsHistory.length;
      
      let peakAps = parseInt(data.peak_aps ?? "0", 10);
      // 20.46 — koşu içi COMBO zirvesi. `peak_aps` ile BİREBİR aynı desen:
      // gözlem alanı, mekaniğe girmez (formül/eşik/sıralama/anti-hile okumaz).
      // Kalıcı tüm-zamanlar rekoru koşu sonunda Postgres'e (UserRecord) yazılır.
      let peakComboBN = BigInt(data.peak_combo ?? "0");
      if (isOmegatsuActive && currentAps > peakAps) {
          peakAps = currentAps;
      }

      // ══ ANTI-CHEAT: MAKRO TESPİTİ ═══════════════════════════════════════
      //
      // 🔴 ESKİ ÖLÇÜ SABİT TEMPOYU MAKRO SANIYORDU — VE OYUNUN ÖĞRETTİĞİ
      // ŞEYİ CEZALANDIRIYORDU (2026-08-31, canlı şikâyetle bulundu).
      //
      // Eski kural: `currentAps === lastAps` ise sayaç +1, >100 ise FLAG.
      // Ama `currentAps` son 1000 ms'deki tap SAYISIDIR — bir tam sayı.
      // Saniyede 3 tap atan biri için o sayı hep 3'tür ⇒ sayaç HER
      // aksiyonda artar ⇒ ~100 aksiyonda (dört Omegatsu fazı) FLAG.
      //
      // Sonuç iki kat ters:
      //  · **Sabit tempoda oynayan HERKES** flaglenirdi — oysa sabit tempo
      //    bu oyunun ÖĞRETTİĞİ şeydir (*"disiplin"*, *"ritim"*).
      //  · **Yavaş oyuncu daha kolay** flaglenirdi: küçük sayılarda varyans
      //    azdır. Hızlı oyuncu daha çok dalgalanma üretip kurtulurdu.
      // Canlı kanıt: The Reader'ın İKİ hesabı da flagliydi (`peak_aps` 6 ve
      // 11 — biyolojik sınırın çok altında) ve ödül/streak akışları kesikti.
      //
      // ⇒ YENİ ÖLÇÜ: **ARALIK JİTTER'I**. `apsHistory` zaten milisaniye
      // damgası tutuyor; makronun ele veren imzası APS'in eşitliği değil,
      // **vuruşlar arası aralığın oynamaması**dır. Bir insan sabit tempoda
      // bile onlarca ms oynatır; bir makro ~0 oynatır.
      //
      // ⚠ ANTI-CHEAT ZAYIFLAMADI, DARALDI: eski ölçü davranışın KABA bir
      // temsiline (saniyelik sayı) bakıyordu, yenisi makronun KENDİ imzasına
      // bakıyor. Yanlış suçlamayı keser, gerçek makroyu daha iyi görür.
      let flatlineStreak = parseInt(data.flatline_streak ?? "0", 10);
      let lastAps = parseInt(data.last_aps ?? "0", 10);

      // Aralıkların ortalama mutlak sapması (ms). En az 4 vuruş ister —
      // üç aralıktan az örnekle "makro" demek, boş kümeye hüküm vermektir.
      const MIN_ORNEK = 4;
      const JITTER_ESIGI_MS = 8; // altı = insan-dışı düzenlilik
      let jitterMs = -1; // -1 = ölçülemedi (hüküm YOK)
      if (apsHistory.length >= MIN_ORNEK) {
          const araliklar: number[] = [];
          for (let i = 1; i < apsHistory.length; i++) {
              araliklar.push(apsHistory[i] - apsHistory[i - 1]);
          }
          const ort = araliklar.reduce((a, b) => a + b, 0) / araliklar.length;
          jitterMs =
              araliklar.reduce((a, b) => a + Math.abs(b - ort), 0) / araliklar.length;
      }

      // ⚠ ÖLÇÜLEMEDİĞİNDE SAYAÇ ARTMAZ. "Bakamadım" ile "temiz" aynı şey
      // değildir ama "bakamadım" da SUÇLAMA sebebi değildir
      // ([[feedback_vakum_basari]]).
      if (jitterMs >= 0 && jitterMs < JITTER_ESIGI_MS) {
          flatlineStreak += 1;
      } else if (jitterMs >= 0) {
          flatlineStreak = 0;
      }
      lastAps = currentAps;

      // ══ BİYOLOJİK SINIR: 35 → 140 (The Reader, 2026-08-31) ═════════════
      //
      // 🔴 ESKİ SINIR TEK PARMAĞIN SINIRIYDI — AMA OYUN DÖRT PARMAK KABUL
      // EDİYOR. `LFAMultiTouchSurface`ın kendi başlığı bunu yazıyor:
      // *"4 parmak aynı anda tap atarsa 4 ayrı onTap callback"*. Yani
      // `isMultipleTouchEnabled` ile açıkça desteklenen bir oynayış,
      // anti-cheat tarafından **insan-dışı** sayılıyordu.
      //
      // The Reader: *"onu 35×4 yap artık, 4 multiple touch kabul ediyoruz
      // biliyorsun. 140 olmalı."* — matematik doğru ve sınır ondan geliyor:
      // BİR parmağın biyolojik tavanı × DESTEKLENEN parmak sayısı.
      //
      // 🪞 VE BU BENİM TEŞHİSİMİ DE DÜZELTTİ. *"peak_aps 11, sınır 35, demek
      // ki APS kapısı değil"* demiştim — **kör bir çıkarımdı**: `peak_aps`
      // YALNIZ Omegatsu fazında güncelleniyor (yukarıda, `isOmegatsuActive`
      // koşulu), bu kapı ise KOŞULSUZ çalışıyor. Faz DIŞINDA 35'i aşan bir
      // oyuncu flaglenir ve `peak_aps` düşük kalır. Yani o sayı, kapının
      // tetiklenmediğini KANITLAMIYORDU.
      const BIYOLOJIK_TAVAN_TEK_PARMAK = 35;
      const DESTEKLENEN_PARMAK = 4; // LFAMultiTouchSurface: isMultipleTouchEnabled
      const APS_TAVANI = BIYOLOJIK_TAVAN_TEK_PARMAK * DESTEKLENEN_PARMAK; // 140

      // 🔴 VE SEBEP ARTIK KAYDEDİLİYOR — bu bir kusurun kapanışı.
      // Eski hâlde iki kapı da SESSİZCE `sAdd` çağırıyordu: bir oyuncu
      // cezalandırılıyor ve HANGİ KURALIN tetiklediği hiçbir yere
      // yazılmıyordu. Sonuç: The Reader *"neden did not count?"* diye
      // sorduğunda ben SEBEBİ ÖLÇEMEDİM, bir hipotez kurup onu cevap diye
      // sundum ([[feedback_vakum_basari]]: ölçülemeyen şey hakkında hüküm
      // verilmez). Ceza uygulanıyorsa gerekçesi de yazılmalıdır.
      //
      // 🔴 VE SEBEP ARTIK LOGDAN ÇIKIP SÖZLEŞMEYE GİRİYOR (AC-1).
      // Log operatörün, oyuncunun DEĞİL. The Reader'ın sorusu ekranda
      // cevaplanmalı ⇒ sebep Redis'e de yazılır ve koşu sonu yükünde
      // oyuncuya taşınır. ⚠ Anahtar İNSAN-OKUR bir kod taşır, ölçünün
      // KENDİSİNİ değil: eşik/varyans/pencere hiçbir zaman istemciye
      // gitmez, yoksa kapı atlatılabilir hâle gelir.
      if (currentAps > APS_TAVANI) {
          redisClient.sAdd("lfa:flagged_users", userId).catch(() => {});
          redisClient.set(FLAG_SEBEP_KEY(userId), "PACE", { EX: FLAG_SEBEP_TTL_SN }).catch(() => {});
          logger.warn("lfa.flag.kondu", {
              userId,
              kapi: "APS_TAVANI",
              currentAps,
              tavan: APS_TAVANI,
              isOmegatsuActive,
          });
      }

      // İnsan-dışı düzenlilik ÜST ÜSTE 100 pencerede sürerse → işaretle.
      // ⚠ Eşik 100'de KALDI ama artık ÖLÇTÜĞÜ ŞEY BAŞKA: sabit tempo değil,
      // sabit ARALIK. Bir insanın 100 vuruş boyunca 8 ms'nin altında jitter
      // tutması pratikte imkânsızdır.
      if (flatlineStreak > 100) {
          redisClient.sAdd("lfa:flagged_users", userId).catch(() => {});
          redisClient.set(FLAG_SEBEP_KEY(userId), "CADENCE", { EX: FLAG_SEBEP_TTL_SN }).catch(() => {});
          logger.warn("lfa.flag.kondu", {
              userId,
              kapi: "JITTER",
              jitterMs,
              flatlineStreak,
              esikMs: JITTER_ESIGI_MS,
          });
      }

      // Mechanics Routing
      if (actionType === "Ultimate") {
          // Burn combo, turn into bonus
          consumedComboTracker = BigInt(data.combo);
          modifiedComboBN = 2n; // Leaves exactly 2 combo behind based on config
      } else if (actionType === "Omegatsu") {
          // Boss Spawned — phase başında streak günü Redis'e cache'lenir.
          // OmegatsuMaster-style multiplier: comboMultiplier = 10 × max(1, streakDays).
          omegatsuEndTs = (nowMs + 3700).toString();
          scoreBN = 0n; // Reset score for the new phase
          peakAps = 0; // Reset peak APS for new trace
      } else if (actionType === "Passive" || newDashStreak === 3) {
          // Plan §60 PASS 23 — Pasif skill phase'de 10x.
          // Spec: 🟤 Pasif Skill | Income `+1 combo (10x in omegatsu)`.
          // Phase'de pasif tetiklenirse +10 combo (sabit, streakMul'dan bağımsız —
          // bu pasif bonus, ana action'ın multiplier'ı zaten ana formula'da).
          const passiveBonus = isOmegatsuActive ? 10n : 1n;
          modifiedComboBN += passiveBonus;
          addedAps = (BigInt(addedAps) + 1n).toString();
          newDashStreak = 0;
      }

      if (modifiedComboBN < 0n) modifiedComboBN = 0n;

      // Leaderboard skoru = Omegatsu fazında (3.7s) kullanıcının parmakla yaptığı RAW tap sayısı.
      // Combo/damage çarpanı YOK: Dash bir tap (combo +3 ama skor +1), Onegetsu bir tap.
      // Excluded: Ultimate (Omegatsu öncesi), Omegatsu (faz tetikleyici), Passive (otomatik).
      if (
          isOmegatsuActive
          && actionType !== "Ultimate"
          && actionType !== "Omegatsu"
          && actionType !== "Passive"
      ) {
          scoreBN += 1n;
      }

      // ── FIRE ITEM: Stack accumulation (SADECE FireMaster equipped/badge ise) ──
      let fireStacks = parseInt(data.fire_stacks ?? "0", 10);
      let fireLastStackTs = parseInt(data.fire_last_stack_ts ?? "0", 10);
      let fireApsAccumulator = parseInt(data.fire_aps_accumulator ?? "0", 10);

      // 2026-05-05 — Ultimate hem combo hem ateş yüklerini consume eder.
      // User direktifi: "ultimate patlatınca hem combo hem yükler tüketilmeli."
      // Combo zaten yukarıda Ultimate path'inde 2'ye düşürülüyor; fire stacks
      // burada zeroed. fire_active_users set'inden de çıkarılır.
      if (actionType === "Ultimate") {
          fireStacks = 0;
          fireApsAccumulator = 0;
          fireLastStackTs = 0;
          redisClient.sRem("lfa:fire_active_users", userId).catch(() => {});
      } else if (hasFireItem) {
          // 100s expiry check — DERSLER KARAR 108 (Blok 311): ömür döngünün İLK
          // yığınından 100 sn; süre dolunca damga da SIFIRLANIR, sonraki ilk yığın
          // yeni pencere açar. Önceden damga kalıyordu → pencere sonrası yığın eski
          // damgayla doğup anında sönüyor, hiç kombo eklemiyordu. Koşul yığın
          // sayısına bakmaz: kuşanma çıkarılıp pencere dışında geri takılınca kalan
          // eski damga da burada temizlenir. Aynı kural: decay Lua · fire worker ·
          // wssOnline.
          if (fireLastStackTs > 0 && (nowMs - fireLastStackTs) >= 100000) {
              fireStacks = 0;
              fireApsAccumulator = 0;
              fireLastStackTs = 0;
          }

          // Her action'da APS accumulator artır
          const apsValue = parseInt(addedAps, 10) || 0;
          fireApsAccumulator += apsValue;

          // 2026-05-05 — fireStackLimit cap enforcement. Önceden cap yoktu;
          // şimdi item level = max stack. Cap'e ulaşınca accumulator artmaya
          // devam etmez (overflow drop).
          while (fireApsAccumulator >= 10 && fireStacks < fireStackLimit) {
              fireStacks += 1;
              fireApsAccumulator -= 10;
              // Only set timestamp on the FIRST stack so the 100s timer is consistent
              // (window opens here; expiry above resets it to 0 — KARAR 108)
              if (fireLastStackTs === 0) {
                  fireLastStackTs = nowMs;
              }
          }
          // Cap'e ulaştıysa accumulator'ı daha fazla biriktirme (sızıntı önle).
          if (fireStacks >= fireStackLimit) {
              fireApsAccumulator = 0;
          }

          // Fire stack aktif → active set'e ekle (worker tarar)
          if (fireStacks > 0) {
              redisClient.sAdd("lfa:fire_active_users", userId).catch(() => {});
          }
      } else if (fireStacks > 0) {
          // FireMaster equipped değilse mevcut stack'leri sıfırla
          fireStacks = 0;
          fireApsAccumulator = 0;
          redisClient.sRem("lfa:fire_active_users", userId).catch(() => {});
      }

      // Omegatsu trigger anında streak günü Redis'e cache'lenir → phase boyunca per-tap okunur.
      // Phase dışı action'larda mevcut değer korunur (hSet yapılmaz).
      let nextOmegatsuStreakMul = data.omegatsu_streak_mul ?? "1";
      if (actionType === "Omegatsu") {
          nextOmegatsuStreakMul = Math.max(1, streakDaysAtOmegatsuTrigger).toString();
      }

      const multi = isolatedClient.multi();
      multi.hSet(key, "combo", modifiedComboBN.toString());
      multi.hSet(key, "score", scoreBN.toString());
      multi.hSet(key, "last_damage_ts", nowMs.toString());
      multi.hSet(key, "dash_streak", newDashStreak.toString());
      multi.hSet(key, "aps_history", JSON.stringify(apsHistory));
      if (modifiedComboBN > peakComboBN) { peakComboBN = modifiedComboBN; }
      multi.hSet(key, "peak_aps", peakAps.toString());
      multi.hSet(key, "peak_combo", peakComboBN.toString());
      multi.hSet(key, "omegatsu_end_ts", omegatsuEndTs);
      multi.hSet(key, "consumed_combo", consumedComboTracker.toString());
      multi.hSet(key, "flatline_streak", flatlineStreak.toString());
      multi.hSet(key, "last_aps", lastAps.toString());
      multi.hSet(key, "fire_stacks", fireStacks.toString());
      multi.hSet(key, "fire_last_stack_ts", fireLastStackTs.toString());
      multi.hSet(key, "fire_aps_accumulator", fireApsAccumulator.toString());
      multi.hSet(key, "omegatsu_streak_mul", nextOmegatsuStreakMul);

      // Execute Transaction
      const results = await multi.exec();
      
      if (results === null) {
           // Transaction aborted due to concurrent biological click, retry the operation
           throw new Error("RETRY");
      }

      // Plan §60 PASS 18 — temporary Onegetsu Omegatsu math telemetry.
      // User raporu (40-60 anomalisi) için multiplier + delta doğrulama.
      // Bug netleşince log kaldırılır.
      if (actionType === "Onegetsu" && isOmegatsuActive) {
          logger.info('lfa.onegetsu.omegatsu.redis', {
              userId,
              addedCombo,
              comboMultiplier: comboMultiplier.toString(),
              omegatsuStreakMul: omegatsuStreakMul.toString(),
              comboBefore: data.combo,
              comboAfter: modifiedComboBN.toString(),
              delta: (modifiedComboBN - BigInt(data.combo)).toString(),
          });
      }

      // 20.39 (2026-09-06) — ÖLÇÜM: kaç WATCH yeniden-denemesi gerekti (eşzamanlı
      // dört-parmak yükü altında per-user seri kuyruk gerekir mi sorusunun girdisi)
      // ve işlem süresi. Operatör logu.
      logger.info("lfa.tap.tx", { userId, attempts: attempt + 1, txMs: Date.now() - nowMs });

      // Transaction başarılı — yazılan değerleri direkt dön (race-free)
      return {
        combo: modifiedComboBN.toString(),
        score: scoreBN.toString(),
        last_damage_ts: nowMs.toString(),
        dash_streak: newDashStreak.toString(),
        aps_history: JSON.stringify(apsHistory),
        peak_aps: peakAps.toString(),
        peak_combo: peakComboBN.toString(),
        omegatsu_end_ts: omegatsuEndTs,
        consumed_combo: consumedComboTracker.toString(),
        flatline_streak: flatlineStreak.toString(),
        last_aps: lastAps.toString(),
        fire_stacks: fireStacks.toString(),
        fire_last_stack_ts: fireLastStackTs.toString(),
        fire_aps_accumulator: fireApsAccumulator.toString(),
        omegatsu_streak_mul: nextOmegatsuStreakMul,
      } as LFARedisState;
      
    } catch (e: any) {
      // 20.38 — WATCH çakışması node-redis v5'te `WatchError` olarak FIRLAR
      // (`multi.exec()` null döndürmez). Dosyanın kendi niyeti: "retry
      // immediately to prevent discarded inputs". Aynı kullanıcının eşzamanlı
      // tap'i bir hata değil, sıraya girmesi gereken bir vuruştur.
      if (e.message === "RETRY" || e instanceof WatchError) {
          continue; // network collision, retry immediately to prevent discarded inputs
      }
      logger.error(`LFA Race Condition Tx Error for ${userId}:`, e);
      throw e;
    }
  }

  throw new Error("LFA Input processing failed due to sustained biological concurrency. Dropped packet.");
  } finally {
    // Disconnect isolated client once — after all retries succeed or exhaust.
    // Previously this was inside the retry loop, disconnecting after the first
    // attempt and leaving subsequent retries without a connection.
    // Kapatma DEĞİL İADE: temizse havuza döner, değilse ölür.
    try { await izoleIade(isolatedClient); } catch { /* yut */ }
  }
};
