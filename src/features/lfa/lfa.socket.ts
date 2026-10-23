import { LFAService, formatHugeNumber, kusanimCiplakMi } from './lfa.service';
import { ciplakMiKapandi, tanigiSil, zinciriTanikla } from './lfa.ciplak-zincir';
import { LFActionPayloadSchema } from './lfa.types';
import { getLFAState } from './lfa.redis';
import { FLAG_SEBEP_KEY, sebepKodunuCoz, type FlagSebepKodu } from './lfa.flag-sebep';
import { LFAWaterfallService } from './lfa.waterfall';
import { LFALeaderboardService } from './lfa.leaderboard';
import { resolveDrop } from './lfa.drop';
import { LFA_CONFIG } from './lfa.config';
import { leaderboardQueue } from '../leaderboard/leaderboard.queue';
import { recordActivity } from '../mission/mission.progress.service';
import redisClient from '../../core/config/redis';
import logger from '../../core/config/logger';
import { registerIdentityMasteryTick } from '../user/item/identity-mastery.service';
import { tickQuest } from '../quest/quest.service';
import { tickSeasonXp } from '../season/season.service';
import { tickEventScore } from '../events/events.service';
import { tickOrderContribution, recordOrderFeedEvent } from '../orders/orders.service';
import { tickTme } from '../tme/tme.service';
import { yuksekSuIsaretiYaz } from '../user/user-record.service';

const PENDING_DROP_KEY = (userId: string) => `lfa:pending_drop:${userId}`;

/**
 * 2026-05-05 — Per-user serialization queue REMOVED. processBiologicalInput
 * (lfa.redis.ts) Redis WATCH/MULTI retry-loop ile concurrent tap'leri zaten
 * atomic handle ediyor; kuyruk her tap'i 40-70ms serial bekletiyordu (10 tap
 * burst → 400-700ms backpressure → "tap kayıp" perception). Doğrudan dispatch
 * → tap latency 3-5ms, gerçek 120Hz hissi.
 */
export const handleLFAAction = async (
    userId: string,
    payload: any,
    sendToClient: (userId: string, message: object) => boolean
) => {
    try {
        // 1. Validate payload schema strictly
        const parsedAction = LFActionPayloadSchema.parse(payload);

        // FIX (audit MEDIUM): her tap'te tetiklenen TEMP tap-drop diagnostic log'u
        // (lfa.tap.in) kaldırıldı — prod log spam + no-defer kuralı (TEMP bırakılmaz).

        // 2. Timestamp validation — reject stale/future actions (replay attack protection)
        const serverNow = Date.now();
        const clientTs = parsedAction.timestamp;
        // 20.39 (2026-09-06) — ÖLÇÜM: `lagMs` = tap'in cihazda atıldığı andan varışa geçen süre
        // (>1000 = kopuklukta birikip replay'le gelen vuruş), `procMs` = sunucu işleme süresi
        // (W). Operatör logu; oyuncu telemetrisi değil, istemciye gitmez.
        const lagMs = serverNow - clientTs;
        if (Math.abs(serverNow - clientTs) > 30000) {
            logger.warn(`LFA timestamp rejected: ${userId} diff=${serverNow - clientTs}ms`);
            return;
        }

        // 3. Delegate to the LFA Core Service Modulator
        const response = await LFAService.handleAction(userId, parsedAction);

        if (!response) {
            logger.warn('lfa.tap.noResponse', { userId, action: parsedAction.action });
            return;
        }

        // 3. Handle action rejection (e.g. insufficient P1X for Onegetsu)
        if (response.actionRejected) {
            sendToClient(userId, {
                type: 'lfa:action_rejected',
                payload: {
                    reason: response.rejectionReason,
                }
            });
            return;
        }

        // 4. Flush the display state back to the user's socket
        sendToClient(userId, {
            type: 'lfa:state_update',
            payload: response
        });
        // ÇIPLAK ZİNCİR TANIĞI — yemin zincirin TAMAMI için verilir, o yüzden
        // her tap görülür. `kusanimCiplakMi` kuşanım önbelleğinden okur (30 sn,
        // equip/unequip/rozet değişiminde zaten geçersizleniyor) — ek DB turu
        // yok. Tanık hiçbir çarpanı beslemez; LFA mekaniği DONUK kalır.
        //
        // ⚠ DÜŞERSE SESSİZ DEĞİL: tanıklık kurulamazsa kapı KAPALI tarafa
        //   düşer (çentik yazılmaz) ve sebep loglanır. Bir kayıt kaybetmek,
        //   olmayan bir kayıt uydurmaktan iyidir.
        try {
            zinciriTanikla(userId, response.rawCombo, await kusanimCiplakMi(userId));
        } catch (err) {
            tanigiSil(userId);
            logger.warn('vow.bareChain.tanik_dustu', {
                userId,
                error: String((err as Error)?.message ?? err),
            });
        }

        logger.info('lfa.tap.out', {
            userId,
            action: parsedAction.action,
            combo: response.rawCombo,
            isOmegatsuActive: response.isOmegatsuActive,
            procMs: Date.now() - serverNow,
            lagMs,
        });

        // 5. If Omegatsu was triggered, schedule the Drop Waterfall result delivery
        if (response.isOmegatsuTriggered) {
            setTimeout(async () => {
                try {
                    const finalState = await getLFAState(userId);
                    if (!finalState) return;

                    // 2026-05-05 — Faz 3.1: consumed_combo defensive guard.
                    // Redis snapshot loss durumu (server crash + persistence
                    // gecikme) consumed_combo "0" döndürebilir → user "boss
                    // yendim drop yok" görür. response.rawCombo (Omegatsu
                    // tetikleyen state'teki combo) fallback olarak kullanılır;
                    // pending drop key zaten 5dk TTL recovery için var.
                    let consumedCombo = finalState.consumed_combo ?? "0";
                    if (consumedCombo === "0" || !consumedCombo) {
                        consumedCombo = response.rawCombo ?? "0";
                        logger.warn('lfa.consumed_combo.fallback', {
                            userId,
                            redisValue: finalState.consumed_combo,
                            fallbackTo: consumedCombo,
                        });
                    }

                    // Drop tier sadece consumed_combo'ya göre hesaplanır.
                    // Streak'in etkisi: Omegatsu fazı sırasında combo çarpanı zaten
                    // streakDays ile çarpılmıştı (lfa.redis.ts), yani consumed_combo'ya
                    // streak amplification yansımış halde. Burada ek streak parametresi yok.
                    const dropTier = LFAWaterfallService.calculateDrop(consumedCombo);

                    logger.info(`🔥 LFA Boss Slain for ${userId}! \nPeak APS: ${finalState.peak_aps} \nBiological Score: ${finalState.score} \nDROP ROLLED: ${dropTier}`);

                    // Biyolojik doğrulama: APS>35 veya sürekli flatline tespitiyle anti-cheat
                    // flagladıysa (lfa.redis.ts), sıralamaya skor eklenmez + streak ilerlemez.
                    // Drop ve gameplay sonucu devam eder — oyuncu ödülünü alır,
                    // sadece ranking/streak kesilir.
                    let isFlagged: boolean = Boolean(
                        await redisClient.sIsMember('lfa:flagged_users', userId),
                    );

                    // ══ CEZA KALICI OLAMAZ — TEMİZ KOŞU FLAG'İ DÜŞÜRÜR ═══════
                    //
                    // 🔴 KUSUR (2026-08-31, canlı şikâyetle): flag `sAdd` ile
                    // konuyordu ve kodun HİÇBİR yerinde `sRem` YOKTU. Yani bir
                    // kez işaretlenen oyuncu **sonsuza dek** sıralamadan ve
                    // streak'ten dışlanıyordu; tek çıkış elle koşulan bir
                    // script'ti (`unflag-lfa-user.ts` — varlığı bu kusurun
                    // daha önce de yaşandığının kanıtı).
                    //
                    // Canlı kanıt: The Reader'ın İKİ hesabı da flagliydi,
                    // `peak_aps` 6 ve 11 (biyolojik sınır 35) — yani ölçüler
                    // temizdi ama ceza duruyordu. Chain tamamlıyor, Omegatsu
                    // atıyor, sıralamada GÖRÜNMÜYORDU.
                    //
                    // ⚠ BU BİR AF DEĞİL BİR ÖLÇÜM: koşu GERÇEKTEN temizse
                    // (jitter sayacı sıfırlanmışsa) suçlama düşer. Gerçek bir
                    // makro temiz koşu ÜRETEMEZ — jitter imzası her pencerede
                    // yeniden yakalanır ve sayaç anında geri dolar.
                    //
                    // ⚠ Ve düşen flag'le birlikte BU KOŞU DA SAYILIR: koşu
                    // temizdi, cezayı bir tur daha taşıtmak yeni bir haksızlık
                    // olurdu.
                    // AC-1 · SEBEP OYUNCUYA GİDER. Kapı sebebi Redis'e yazdı
                    // (`lfa.redis.ts`); burada okunur ve koşu sonu yüküne
                    // konur. ⚠ Ham değer `sebepKodunuCoz` ile DARALTILIR —
                    // beklenmeyen bir değer uydurma bir kod olarak istemciye
                    // geçemez ([[feedback_cast_iddiadir]]).
                    let flagSebebi: FlagSebepKodu | null = null;
                    if (isFlagged) {
                        flagSebebi = sebepKodunuCoz(
                            await redisClient.get(FLAG_SEBEP_KEY(userId)).catch(() => null),
                        );
                    }

                    if (isFlagged) {
                        const flatline = parseInt(finalState.flatline_streak ?? '0', 10);
                        if (flatline === 0) {
                            await redisClient.sRem('lfa:flagged_users', userId).catch(() => {});
                            // ⚠ SEBEP DE DÜŞER. Flag kalkıp sebep kalsaydı,
                            // bir sonraki flag'de kapı sebebi yazamadığı an
                            // (Redis hatası) **eski sebep** okunur ve oyuncuya
                            // artık geçerli olmayan bir gerekçe gösterilirdi —
                            // yanlış bilgi, bilgisizlikten kötüdür.
                            await redisClient.del(FLAG_SEBEP_KEY(userId)).catch(() => {});
                            isFlagged = false;
                            flagSebebi = null;
                            logger.info('lfa.flag.temiz_kosuyla_dustu', {
                                userId,
                                peakAps: finalState.peak_aps,
                                score: finalState.score,
                            });
                        }
                    }

                    // Streak/chain outcome — recordActivity sonrası set edilir, flagged kullanıcılar için undefined kalır.
                    let recordActivityOutcome: {
                        currentStreak: number;
                        currentChainCount: number;
                        dailyP1xReward: string;
                        isFirstChainOfDay: boolean;
                    } | undefined;

                    if (isFlagged) {
                        logger.warn('lfa.leaderboard.skipped.nonBiological', {
                            userId,
                            score: finalState.score,
                            peakAps: finalState.peak_aps,
                        });
                    } else {
                        // Push biological performance to the Redis Leaderboard
                        await LFALeaderboardService.updateRank(userId, finalState.score, finalState.peak_aps);

                        // Also push to PostgreSQL leaderboard via BullMQ queue (iOS reads from here)
                        const scoreNum = parseInt(finalState.score, 10) || 0;
                        const mrNum = parseFloat(finalState.peak_aps) || 0;
                        await leaderboardQueue.add('lfa-score', {
                            kind: 'LFA' as const,
                            userId,
                            score: scoreNum,
                            mr: mrNum,
                            scoredAt: new Date().toISOString(),
                            // 20.46 — koşunun combo zirvesi; kalıcı rekor defterine
                            // (UserRecord) buradan gider. BAYRAKLI koşu bu dala HİÇ
                            // girmez, yani hileli koşu rekor yazamaz.
                            peakCombo: finalState.peak_combo ?? '0',
                        });

                        // ÇIPLAK ZİNCİR ÇENTİĞİ — eşiğe hiçbir şey kuşanmadan
                        // ulaşıldıysa. Bilerek BU dalda (temiz koşu kolu):
                        // bayraklı koşu sıralamaya yazamadığı gibi yemine de
                        // yazamaz. Çentik ödül üretmez, yalnız kaydeder.
                        if (ciplakMiKapandi(userId)) {
                            try {
                                await yuksekSuIsaretiYaz(userId, 'vow.bareChain', '1', 'server');
                                logger.info('vow.bareChain.centik', {
                                    userId,
                                    peakCombo: finalState.peak_combo ?? '0',
                                });
                            } catch (err) {
                                // Çentik düşerse koşu sonu AKIŞI DURMAZ — ama
                                // düşüş SAYILIR: sessiz yutulan bir yazım,
                                // yazılmış sanılan bir yazımdır.
                                logger.error('vow.bareChain.centik_dustu', {
                                    userId,
                                    error: String((err as Error)?.message ?? err),
                                });
                            }
                        }
                        // Zincir kapandı: tanıklık her hâlükârda düşer ki
                        // sıradaki zincir sıfırdan kurulsun.
                        tanigiSil(userId);

                        // Streak tetikleyicisi: günde en az 1 kez biyolojik LFA leaderboard katkısı
                        // = 1 streak. recordActivity idempotent (aynı gün tekrar çağırılırsa noop),
                        // ardışık gün +1, atlanan günde 1'e reset.
                        // İlk chain'de günlük P1X bonusu da grant eder (streak × 1000).
                        // peakAps geçilir → effort metric (bestPeakAps) güncellenir.
                        try {
                            const peakApsValue = parseFloat(finalState.peak_aps ?? "0") || 0;
                            // KARAR 129: zinciri YALNIZ bu dal sayar (`zincir: true`).
                            const activityResult = await recordActivity(userId, 'EXECUTE', peakApsValue, undefined, { zincir: true });
                            recordActivityOutcome = {
                                currentStreak: activityResult.progress.currentStreak,
                                currentChainCount: activityResult.progress.currentChainCount,
                                dailyP1xReward: activityResult.dailyP1xReward,
                                isFirstChainOfDay: activityResult.isFirstChainOfDay,
                            };
                        } catch (err) {
                            logger.error('streak.recordActivity.failed', { userId, err });
                        }

                        // TRUE MIND (TME) — MOVEMENT. Kasıtlı olarak BİYOLOJİK
                        // dalın İÇİNDE: anti-cheat flag'li koşu LFA board'una
                        // giremediği gibi Mind League'e de giremez (aynı kapı,
                        // tek gerçek kaynak). Kardeş tick'lerden farklı yerde
                        // durmasının sebebi budur. Fire-and-forget; flag
                        // kapalıyken servis içinde no-op, hata asla taşmaz.
                        // LFA sayısal mekaniğine SIFIR temas.
                        void tickTme(userId, 'OMEGATSU_COMPLETE');
                    }

                    // Resolve the drop tier into an actual item and grant it
                    const dropResult = await resolveDrop(userId, dropTier);

                    const omegatsuPayload = {
                        score: finalState.score,
                        displayScore: formatHugeNumber(finalState.score),
                        peakAPS: finalState.peak_aps,
                        dropTier,
                        drop: dropResult,
                        // Streak/chain context (flagged user'lar için undefined kalır)
                        currentStreak: recordActivityOutcome?.currentStreak,
                        currentChainCount: recordActivityOutcome?.currentChainCount,
                        dailyP1xReward: recordActivityOutcome?.dailyP1xReward ?? '0',
                        isFirstChainOfDay: recordActivityOutcome?.isFirstChainOfDay ?? false,
                        // 🔴 SESSİZ CEZA BİTTİ (2026-08-21).
                        //
                        // Flagli oyuncu koşusunu bitiriyor, drop'unu ve
                        // gameplay ödülünü ALIYOR — ama skoru sıralamaya
                        // girmiyor ve streak'i ilerlemiyor. Bugüne dek bu
                        // hiçbir yere yazılmıyordu: `sIsMember` sonucu yalnız
                        // `logger.warn`a gidiyordu, oyuncuya TEK BİR işaret
                        // ulaşmıyordu.
                        //
                        // PROD ÖLÇÜMÜ: `lfa:flagged_users` üye sayısı **1** —
                        // yani bu ceza CANLI ve şu an bir oyuncu, koşusunun
                        // sayılmadığını bilmeden oynuyor.
                        //
                        // Turnusol T4 DÜRÜST: oyuncunun YANLIŞ BİLMEKTEN zarar
                        // göreceği bir durum gizlenemez. "Sıralamada neden
                        // yokum" sorusunun cevabı ekranda olmalı.
                        //
                        // ⚠ ANTI-CHEAT KALDIRILMIYOR, DÜRÜSTLEŞİYOR: flag
                        // mekanizması aynen çalışır; değişen tek şey oyuncunun
                        // durumu ÖĞRENEBİLMESİ. Bir cezanın caydırıcı olması
                        // için görünmesi gerekir; görünmeyen ceza yalnız
                        // güveni aşındırır.
                        ranked: !isFlagged,

                        // 🔴 AC-1 · "SEBEBİNİ AÇIKLA BANA" — The Reader'ın
                        // sorusunun kalan yarısı.
                        //
                        // `ranked: false` NE olduğunu söylüyordu, NEDEN'i
                        // değil. Oyuncu chain tamamlıyor, Omegatsu atıyor ve
                        // ekranda yalnız *"did not count for ranking"*
                        // görüyor — düzeltebileceği bir şey olup olmadığını
                        // bilmeden. Bir cezanın caydırıcı olması için
                        // görünmesi gerekir; ADİL olması için de
                        // ANLAŞILABİLİR olması gerekir.
                        //
                        // ⚠ ÖLÇÜ DEĞİL KOD gider: eşik (140), varyans
                        // penceresi (8 ms) ve üst üste sayaç (100) hiçbir
                        // zaman istemciye ulaşmaz. Metin istemcinin
                        // (EN+TR lock-step); sunucu düz cümle GÖNDERMEZ.
                        //
                        // `ranked: true` iken alan **yoktur** (null değil,
                        // yok) — sayılan bir koşuda bir "sebep" alanının
                        // varlığı bile yanlış soru sordurur.
                        ...(flagSebebi ? { rankedReason: flagSebebi } : {}),
                    };

                    // Store pending drop in Redis before sending (survives disconnects)
                    await redisClient.set(
                        PENDING_DROP_KEY(userId),
                        JSON.stringify(omegatsuPayload),
                        { EX: 300 } // 5 minute TTL
                    );

                    // Deliver the result to the client
                    const teslim = sendToClient(userId, {
                        type: 'lfa:omegatsu_result',
                        payload: omegatsuPayload,
                    });

                    // 🔴 GÜVENLİK AĞI YALNIZ TESLİM EDİLDİYSE KALDIRILIR (2026-08-22).
                    //
                    // Buradaki `del` KOŞULSUZDU ve yorumu "delivered successfully"
                    // diyordu — oysa `sendToClient` soket kapalıysa sessizce
                    // dönüyordu (void). Yani oyuncu Omegatsu fazının son
                    // saniyesinde bağlantısını kaybederse (arka plana alma, ekran
                    // kilidi, hücresel↔WiFi geçişi) ağ, işe yaraması gereken tam
                    // anda kaldırılıyordu ve yeniden bağlanınca gönderilecek bir
                    // şey kalmıyordu.
                    //
                    // ⚠ ITEM KAYBOLMUYOR — `lfa.drop.ts` onu `userItem.upsert` ile
                    // ZATEN yazdı. Kaybolan şey KAZANILAN AN: oyuncu ne düştüğünü
                    // hiç öğrenmiyordu. B1 dalgasının bütün konusu buydu
                    // ("drop → envanterde gör").
                    if (teslim) {
                        await redisClient.del(PENDING_DROP_KEY(userId));
                    } else {
                        // Anahtar TTL'iyle (5 dk) bekler; `resendPendingDrop`
                        // yeniden bağlanmada teslim eder. Sayılabilir olsun diye
                        // GÜRÜLTÜLÜ loglanır — sessiz bir kaçırma ölçülemez.
                        logger.warn('lfa.drop.deliver.deferred', {
                            userId,
                            not: 'soket kapalı — bekleyen drop korundu, yeniden bağlanmada gönderilecek',
                        });
                    }

                    // Veteran yaldızlama sayacı — kozmetik, fire-and-forget;
                    // drop yolu TAMAMLANDIKTAN sonra, hatası asla taşmaz
                    // (LFA mekaniğine sıfır temas).
                    void registerIdentityMasteryTick(userId);

                    // Dalga 11 (FAZ-2 quest) — aynı fire-and-forget desen:
                    // Omegatsu tamamlama + (varsa) drop tick'leri. Flag
                    // kapalıyken servis içinde no-op.
                    void tickQuest(userId, 'OMEGATSU_COMPLETE');
                    if (omegatsuPayload?.drop) {
                        void tickQuest(userId, 'LFA_DROP');
                    }

                    // FAZ-3 (Highway Pass) — aynı fire-and-forget desen: HXP
                    // birikimi (flag kapalıyken no-op; hata asla taşmaz).
                    void tickSeasonXp(userId, 'OMEGATSU_COMPLETE');
                    if (omegatsuPayload?.drop) {
                        void tickSeasonXp(userId, 'LFA_DROP');
                    }

                    // FAZ-4 (Live Events) — LFA_TOURNAMENT skoru (yalnız enroll
                    // edilmiş kullanıcıya; flag kapalıyken no-op; hata taşmaz).
                    void tickEventScore(userId, 'OMEGATSU_COMPLETE');
                    if (omegatsuPayload?.drop) {
                        void tickEventScore(userId, 'LFA_DROP');
                    }

                    // COMMUNITY (Doctrine Orders) — kolektif haftalık katkı
                    // (Order sahip olunan hattan; flag kapalıyken no-op).
                    void tickOrderContribution(userId, 'OMEGATSU_COMPLETE');
                    if (omegatsuPayload?.drop) {
                        void tickOrderContribution(userId, 'LFA_DROP');
                    }

                    // Order Feed (Faz 2) — rezonanslı anlar (LFA-freeze'e temas
                    // YOK; yalnız zaten elde olan payload OKUNUR). Büyük chain +
                    // nadir drop → "yalnız değilsin" sosyal-kanıtı.
                    const feedChain = omegatsuPayload.currentChainCount;
                    if (typeof feedChain === 'number' && feedChain >= 100) {
                        void recordOrderFeedEvent(userId, 'CHAIN', `${feedChain}-chain`);
                    }
                    const feedTier = omegatsuPayload.dropTier;
                    if (feedTier === 'Primal' || feedTier === 'Ancient') {
                        void recordOrderFeedEvent(userId, 'DROP', `${feedTier} drop`);
                    }
                } catch (err) {
                    logger.error(`Omegatsu Drop Waterfall calculation failed for ${userId}`, err);
                }
            }, LFA_CONFIG.OMEGATSU_PHASE_MS);
        }
    } catch (error: any) {
        // Malformed clicks or rapid race aborts drop payload safely
        logger.warn(`LFA Action Dropped / Invalid payload for user ${userId}: ${error.message}`);
    }
}

/**
 * Check for pending Omegatsu drops on reconnect and re-deliver them.
 * Called from wssOnline.ts pushCurrentLFAState.
 */
export const resendPendingDrop = async (
    userId: string,
    sendToClient: (userId: string, message: object) => boolean
) => {
    try {
        const pending = await redisClient.get(PENDING_DROP_KEY(userId));
        if (!pending) return;

        const payload = JSON.parse(pending);
        // AYNI KURAL BURADA DA: yeniden gönderim de sessizce düşebilir.
        // Silme yalnız teslim edildiyse yapılır; aksi hâlde anahtar TTL'i
        // boyunca bekler ve bir sonraki bağlanmada yeniden denenir.
        const teslim = sendToClient(userId, {
            type: 'lfa:omegatsu_result',
            payload,
        });
        if (!teslim) {
            logger.warn('lfa.drop.resend.deferred', { userId });
            return;
        }

        // Successfully re-delivered — remove pending key
        await redisClient.del(PENDING_DROP_KEY(userId));
        logger.info(`[LFA] Resent pending Omegatsu drop to ${userId} on reconnect`);
    } catch (err) {
        logger.error(`[LFA] Failed to resend pending drop for ${userId}`, err);
    }
};

