import redisClient from "../core/config/redis";
import logger from "../core/config/logger";
import { createLFAWatchLease } from "./lfa-watch-lease";
import { ucustakiIs } from '../core/process/surec-kapanisi';

const FIRE_TICK_MS = 100; // 0.1 saniyede bir
const FIRE_EXPIRY_MS = 100_000; // 100s ömür
const FIRE_ACTIVE_SET = "lfa:fire_active_users";

/**
 * WATCH/MULTI için ÖMÜRLÜK tek bağlantı (bkz. lfa-watch-lease.ts).
 *
 * ÖNCEKİ HÂL — ÖLÇÜLDÜ: `processFireTick` her çağrısında
 * `redisClient.duplicate()` + `connect()` yapıyordu ve bu fonksiyon AKTİF ATEŞ
 * YÜKÜ OLAN KULLANICI BAŞINA, 100 ms'de bir çağrılıyor. N oyuncu → saniyede
 * 10×N TCP connect/disconnect (N=100 → 1.000/sn). Kapanan soketler TIME_WAIT'te
 * 60 sn bekler → efemeral port havuzu tükenir. Belirti "Redis yavaşladı",
 * sebep görünmez.
 *
 * Decay worker'ı da AYNI kirayı kendi etiketiyle kurar; iki worker AYNI
 * süreçte koştuğu için (run-worker.ts) bağlantıyı PAYLAŞAMAZLAR — WATCH kümesi
 * bağlantı başınadır ve birbirlerinin EXEC'ini iptal ettirirlerdi.
 */
const fireWatch = createLFAWatchLease("lfa-fire");

/**
 * #182: tur BİNMEZ (sk-arcade / sk-train `mesgul` emsali) — 100 ms'de kullanıcı
 * başına sıralı Redis çağrısı yük altında tick'i aşarsa yeni tur öncekinin üstüne
 * biniyordu. Bayrak `finally` ile bırakılır; atlanan tur sayılır. Combo
 * aritmetiği DONUK.
 */
let fireMesgul = false;
let fireAtlanan = 0;
export const lfaFireAtlananTur = () => fireAtlanan;

/** #182: eskiden `// Silent` — hata görünmezdi. Sel olmasın: olay başına dakikada en çok 1 satır. */
const SESSIZ_UYARI_ARALIGI_MS = 60_000;
const sonUyari = new Map<string, number>();
export function lfaFireUyar(olay: string, userId: string | null, err: unknown, simdi: number = Date.now()): void {
    const son = sonUyari.get(olay) ?? -Infinity;
    if (simdi - son < SESSIZ_UYARI_ARALIGI_MS) return;
    sonUyari.set(olay, simdi);
    logger.warn(olay, { userId, error: String((err as Error)?.message ?? err) });
}
/** Yalnız test. */
export function __lfaFireSifirla(): void {
    fireMesgul = false;
    fireAtlanan = 0;
    sonUyari.clear();
}

/**
 * Fire Worker — Sadece aktif fire stack'i olan kullanıcıları tarar.
 * Her 100ms'de fire_stacks kadar combo ekler.
 * Sunucu yükü: sadece fire_stacks > 0 olan oyuncular işlenir.
 */
export const startLFAFireWorker = () => {
    logger.info("🔥 LFA Fire Worker Started (100ms, active-only)");

    // X207: tur `ucustakiIs` ile kayıtlı — kapanış yarıda kesmez; dönen durdurucu yeni turu keser.
    const zamanlayici = setInterval(() => ucustakiIs((async () => {
        if (fireMesgul) {
            fireAtlanan++;
            logger.debug('lfa.fire.tur_atlandi', { atlanan: fireAtlanan });
            return;
        }
        fireMesgul = true;
        try {
            const activeUsers = await redisClient.sMembers(FIRE_ACTIVE_SET);
            if (!activeUsers || activeUsers.length === 0) return;

            const nowMs = Date.now();

            for (const userId of activeUsers) {
                await processFireTick(userId, nowMs);
            }
        } catch (err) {
            // Worker crash etmemeli — ama sessiz de değil (#182).
            lfaFireUyar('lfa.fire.tur_hatasi', null, err);
        } finally {
            fireMesgul = false;
        }
    })()), FIRE_TICK_MS);
    return () => clearInterval(zamanlayici);
};

/**
 * Plan §60 PASS 19 — atomic combo += fireStacks via WATCH/MULTI.
 *
 * KÖK BUG: Eski sürüm read-then-write non-atomic'ti:
 *   const data = await hmGet(...)        // [1] snapshot combo=X
 *   comboBN = BigInt(data.combo) + N     // [2] math on snapshot
 *   await hSet(combo: comboBN)           // [3] write — concurrent biological
 *                                        //     tap arasındaysa user'ın +100'ü
 *                                        //     EZİLİR, sadece +N kalır.
 *
 * User raporu: "Omegatsu fazında Onegetsu +100 yerine 40-60 görünüyor."
 * Hipotez: 100ms tick race'inde Onegetsu'nun yazımı fire worker write'ı
 * tarafından overwrite ediliyor → delta = fireStacks (4-60 range).
 *
 * FIX: WATCH/MULTI optimistic locking. Concurrent biological tap olursa
 * multi.exec() null döner → bu tick'i atla (100ms sonra retry tick gelir).
 */
async function processFireTick(userId: string, nowMs: number) {
    const key = `lfa:state:${userId}`;
    const maxRetries = 5;

    // Pre-check expiry/empty stacks WITHOUT holding a watch — eğer söndüyse
    // expiry path atomik gerekmez (combo'yu değiştirmiyoruz).
    let snapshotStacks: number;
    let snapshotLastTs: number;
    try {
        const snapshot = await redisClient.hmGet(key, ['fire_stacks', 'fire_last_stack_ts']);
        snapshotStacks = parseInt(snapshot[0] ?? "0", 10);
        snapshotLastTs = parseInt(snapshot[1] ?? "0", 10);
    } catch {
        return;
    }

    // Stack yok veya süresi dolmuş → set'ten çıkar (combo'ya dokunmuyoruz).
    // DERSLER KARAR 108 (Blok 311): süre dolduysa damga da SIFIRLANIR — sonraki
    // ilk yığın yeni 100 sn pencere açar ve kombo ekler. Aynı kural: lfa.redis ·
    // decay Lua · wssOnline. Yığın yok ama süre dolmamışsa damgaya dokunulmaz.
    const suresiDoldu = snapshotLastTs > 0 && (nowMs - snapshotLastTs) >= FIRE_EXPIRY_MS;
    if (snapshotStacks <= 0 || suresiDoldu) {
        try {
            await redisClient.hSet(key, suresiDoldu
                ? { fire_stacks: "0", fire_aps_accumulator: "0", fire_last_stack_ts: "0" }
                : { fire_stacks: "0", fire_aps_accumulator: "0" });
            await redisClient.sRem(FIRE_ACTIVE_SET, userId);

            // Stale combo/score okuma kabul — yalnız "söndü" sinyali için
            const stale = await redisClient.hmGet(key, ['combo', 'score']);
            redisClient.publish('lfa:decay_update', JSON.stringify({
                userId,
                combo: stale[0] ?? "0",
                score: stale[1] ?? "0",
                fireStacks: 0,
            })).catch(() => {});
        } catch (err) {
            // #182: eskiden `// Silent`.
            lfaFireUyar('lfa.fire.sonme_hatasi', userId, err);
        }
        return;
    }

    // Atomic combo += fireStacks via WATCH/MULTI. Bağlantı artık ÇAĞRI BAŞINA
    // açılmaz; ömürlük kiradan alınır (yukarıdaki gerekçe). Kira meşgulse — yani
    // önceki tick hâlâ sürüyorsa — bu tur ATLANIR; 100 ms sonra yeni tick gelir.
    // Aritmetik, sıra ve yayınlanan olay AYNEN korunmuştur.
    await fireWatch.run(async (isolatedClient) => {
        for (let i = 0; i < maxRetries; i++) {
            try {
                await isolatedClient.watch(key);
                const data = await isolatedClient.hGetAll(key);

                const currentStacks = parseInt(data.fire_stacks ?? "0", 10);
                if (currentStacks <= 0) {
                    // Sönmüş — bu tick'te bir şey yapma
                    await isolatedClient.unwatch();
                    return;
                }

                let comboBN = BigInt(data.combo ?? "0");
                comboBN += BigInt(currentStacks);

                const multi = isolatedClient.multi();
                multi.hSet(key, "combo", comboBN.toString());
                // Plan §60 PASS 24 — Damage decay reset.
                // Spec: "Damage vermek combo biriktirir... 1.9 saniye içerisinde
                // tekrar Damage vermelidir... Damage vermenin tek yolu biyolojik
                // actionlar değildir." Fire damage da DAMAGE → decay'i resetler.
                // Önceki tasarım yanlıştı (only biological prevents decay).
                multi.hSet(key, "last_damage_ts", nowMs.toString());
                const result = await multi.exec();

                // ⚠ ÖLÇÜLDÜ (node-redis 5.9.0): `exec()` iptal olan transaction'da
                // null DÖNMEZ, `WatchError` FIRLATIR (`_executeMulti`:
                // `if (execResult === null) throw new WatchError()`). Yani bu dal
                // ULAŞILMAZDIR ve gerçek iptal yolu aşağıdaki `catch`tir: uyarı
                // loglanır ve bu tick ATLANIR (dosya başındaki yorumun anlattığı
                // davranış). Dal, davranışı değiştirmemek için OLDUĞU GİBİ
                // bırakıldı — combo mekaniği DONUK.
                if (!result) {
                    // Concurrent biological tap aborted tx — retry inner loop
                    continue;
                }

                // Client'a güncel combo + güncel fire stack sayısı push et.
                redisClient.publish('lfa:decay_update', JSON.stringify({
                    userId,
                    combo: comboBN.toString(),
                    score: data.score ?? "0",
                    fireStacks: currentStacks,
                })).catch(() => {});

                return; // Success
            } catch (e: any) {
                // Beklenmeyen hata — abort, bir sonraki tick (100ms) yeniden dener
                logger.warn(`LFA Fire tx error for ${userId}:`, e?.message ?? e);
                return;
            }
        }
        // Retry exhausted — bir sonraki tick (100ms) tekrar dener
        logger.debug(`LFA Fire exhausted ${maxRetries} retries for ${userId}`);
    }, undefined);
}
