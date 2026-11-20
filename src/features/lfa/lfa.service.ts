import { LFA_CONFIG } from "./lfa.config";
import { LFARedisState, LFAActionType, LFActionPayload } from "./lfa.types";
import { processBiologicalInput, getLFAState } from "./lfa.redis";
import { LFAWaterfallService } from "./lfa.waterfall";
import { LFALeaderboardService } from "./lfa.leaderboard";
import { calculateItemStats } from "../items/item.blueprint";
import { depositFunds, withDrawFunds } from "../memoryCore/memoryCore.service";
import { applyMutationTx } from "../memoryCore/economy.service";
import { pasifUykuDurumunuIsle, sahipOlunanEnYuksekSeviye } from "../v3-badge/pasif.sahiplik";
import prisma from "../../core/config/db";
import logger from "../../core/config/logger";
import { Decimal } from "@prisma/client/runtime/library";
import { randomUUID } from "crypto";

/**
 * KARAR 66 (2026-10-07) — ULTIMATE_MASTER bonusu sanal $ yerine GOLD.
 *
 * Satın alınan ya da abonelikle gelen hiçbir şey sanal $ ödemesini doğrudan
 * çarpmaz; Ultimate aboneliğinin verdiği ULTIMATE_MASTER (lvl 10 = %70) aynı
 * yüzdeyle Gold öder: `floor(hamOdul × yüzde / 100 × ULTIMATE_GOLD_ORAN)`.
 * `hamOdul` P1X birimidir (1 combo = 1 P1X). Oran TEK SABİTTİR: ölçek kararı
 * (ayrı dilim) gelirse yalnız bu satır değişir; testler sabitten okur.
 */
export const ULTIMATE_GOLD_ORAN = 1;
/**
 * KARAR 68 (2026-10-08) — oyuncu başına UTC GÜNLÜK TAVAN. Kuşanılı eşya ve
 * rozet pasifi AYNI tavanı paylaşır (tek defter: `EconomyMutation`
 * `kind = 'LFA_ULTIMATE_GOLD'`, UTC gün penceresi). Tavan dolunca kalan
 * SESSİZ DÜŞMEZ: yanıtta `goldBonusTavan: true` ("Bugünün Gold bonusu
 * doldu"). Yeniden bakış: üretim `hamOdul` dağılımı ölçülünce yeni KARAR.
 */
export const ULTIMATE_GOLD_GUNLUK_TAVAN = 1_000;

/** UTC gününün başlangıcı — tavan penceresi. */
export function utcGunBaslangici(now: Date = new Date()): Date {
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * Onegetsu cost — Plan §60 PASS 22 REVERT (2026-04-28).
 * User'ın LFACore Core Mechanics spec'i (markdown table) Onegetsu Cost = `1M P1X`
 * sabit gerektiriyor — Plan §60 PASS 17'de cost 1M→0 yaptığım yanlış bir
 * varsayımdı (new user 0 P1X reject'i bug sandım, aslında Onegetsu = "burst
 * skill costs P1X" core economy gereği). Tutorial copy'sinde "anytime" yanıltıcı
 * idi → LFATutorialView'da "outside boss phase, costs 1M P1X" olarak güncellendi.
 *
 * Spec referansı:
 *   | 🟣 Onegetsu | Right Tap + 1M P1X | +1 APS | 10 Damage | +10 Combo |
 */
const ONEGETSU_P1X_COST = 1_000_000;

/**
 * Transforms string BigInt representations into the LFA Formatting UI abbreviation scale natively.
 * Uses string length mapping to determine suffixes seamlessly up to 33+ digits (Dc).
 */
export const formatHugeNumber = (rawStringNumber: string): string => {
    if (rawStringNumber.length <= 3) {
        return rawStringNumber;
    }

    for (const abv of LFA_CONFIG.ABBREVIATIONS) {
        const magnitude = parseInt(abv.value.split("e")[1], 10);
        if (rawStringNumber.length > magnitude) {
            const integerPartLength = rawStringNumber.length - magnitude;
            const integerPart = rawStringNumber.slice(0, integerPartLength);
            const decimalPart = rawStringNumber.slice(integerPartLength, integerPartLength + 1);

            let displayVal = integerPart;
            if (decimalPart !== "0") {
                displayVal += "." + decimalPart;
            }
            return `${displayVal}${abv.symbol}`;
        }
    }

    return rawStringNumber;
};

// Represents the output returned back to UI via Socket
export interface LFAPendingStateResponse {
    rawCombo: string;
    displayCombo: string;
    rawScore: string;
    displayScore: string;
    isOmegatsuActive: boolean;
    isOmegatsuTriggered: boolean;
    p1xEarned: string;
    /// KARAR 66 — Ultimate bonusu Gold (tamsayı dize). Bonus yoksa "0".
    goldEarned: string;
    /// KARAR 68 — bu ödemede günlük tavan (1.000 Gold/UTC gün) kesti mi.
    /// true ⇒ ekran "Bugünün Gold bonusu doldu"; `goldEarned` kesilmiş tutar.
    goldBonusTavan: boolean;
    fireStacks: number;
    actionRejected?: boolean;
    rejectionReason?: string;
}

/**
 * Item efekt sistemi — equipped item'lardan tüm bonusları hesaplar.
 */
interface EquippedItemEffects {
    comboDamageBonus: number;
    cpsMasterLimit: number;
    mugetsuMultiplier: number;
    hasFireItem: boolean;
    /// 2026-05-05 — FIRE_MASTER stack cap. Blueprint stat'ı `fireStackLimit`
    /// kodda hiçbir yerde okunmuyordu → user paragon 34030 selectedPassive
    /// olsa bile cap'siz davranıyordu (random benefit). Şimdi item level =
    /// max stack count (APS_MASTER pattern'i ile aynı).
    fireStackLimit: number;
    /// 2026-05-05 — PRISM_REFRACTOR. Equipped item level'ı literal olarak
    /// Omegatsu phase multiplier'a eklenir (base 10 → 10+N). Stack'ler
    /// (multi-slot) defensive olarak += ile toplanır.
    phaseMultiplierBonus: number;
    /**
     * ÇIPLAK ZİNCİR TANIĞI — üç LFA slotu BOŞ **ve** rozet pasifi YOK.
     *
     * ⚠ BU ALAN BİR MEKANİK DEĞİL BİR GÖZLEMDİR. Hiçbir çarpan, hiçbir eşik,
     *   hiçbir düşüş/kademe/sıralama hesabı onu OKUMAZ — LFA mekaniği DONUK ve
     *   öyle kalıyor. Tek tüketicisi `lfa.ciplak-zincir.ts` tanığıdır ve o da
     *   yalnız bir REKOR yazar (ödül değil, kayıt).
     *
     * ⚠ NEDEN EFEKT SAYILARINDAN TÜRETİLMİYOR: sıfır efektli bir kuşanım
     *   (level 0 item) bütün çarpanları 0 bırakır ama kuşanım BOŞ DEĞİLDİR.
     *   "Etkisi yok" ile "yok" aynı şey değildir; bu yüzden alan sorgunun
     *   KENDİSİNDEN doğar (satır sayısı + rozet), efektlerden değil.
     *
     * ⚠ HATA DALINDA `false` KALIR: sorgu düşerse çentik BASILMAZ. Aracın
     *   başarısızlığı başarısıyla aynı şekle sahip olamaz.
     */
    ciplak: boolean;
    /// ULTIMATE_MASTER — Ultimate ödülünün ÜSTÜNE ödenen GOLD bonusu, YÜZDE
    /// olarak (KARAR 66). Sanal $ ödemesi HAM kalır; bu alan onu çarpmaz.
    /// (Reader kararı 2026-08-22 "işlensin, gösterimden kalkmasın" korunur:
    /// stat işlenir, yalnız ödediği para birimi Gold'dur.)
    goldBonusPercent: number;
}

async function getEquippedItemEffects(userId: string): Promise<EquippedItemEffects> {
    const effects: EquippedItemEffects = {
        comboDamageBonus: 0,
        cpsMasterLimit: 0,
        mugetsuMultiplier: 0,
        hasFireItem: false,
        fireStackLimit: 0,
        phaseMultiplierBonus: 0,
        goldBonusPercent: 0,
        // Varsayılan KAPALI: aşağıdaki sorgu düşerse (catch) çentik doğmaz.
        ciplak: false,
    };

    try {
        // 1. Equipped item'lardan efektleri topla
        const equipped = await prisma.userItemEquipment.findMany({
            where: { userId, gameSlug: 'lfa' },
            include: { userItem: { include: { item: true } } },
        });

        for (const eq of equipped) {
            applyItemEffect(effects, eq.userItem.item.itemCode, eq.userItem.level ?? 0);
        }

        // 2. Badge passive — equipped olmasa bile rozet olarak aktifse efekt uygula
        const badge = await prisma.userBadge.findUnique({
            where: { userId_slot: { userId, slot: 1 } }, // Slot 1 = LFA
        });

        if (badge?.selectedPassive) {
            const isAlreadyEquipped = equipped.some(
                eq => eq.userItem.item.itemCode === badge.selectedPassive
            );
            // KARAR 67 (2026-10-07): pasif, SAHİP OLUNAN en yüksek kopyanın
            // seviyesinde çalışır — paragon (1000 + kuşanılı seviyeler) eşya
            // seviyesi yerine geçmez. Eski kural Omegatsu'yu ×1000, Prism'i
            // ×1010, Ultimate'ı %1060 yapıyordu; sahip lvl 10 ×10 / ×20 / %70.
            // Kopya yoksa pasif UYUR: `selectedPassive` durur, etki 0.
            // Paragon rozetin rütbesi ve çerçevesi olarak aynen kalır.
            if (!isAlreadyEquipped) {
                const seviye = await sahipOlunanEnYuksekSeviye(userId, badge.selectedPassive);
                if (seviye !== null) {
                    applyItemEffect(effects, badge.selectedPassive, seviye);
                }
                // Uyuyorsa BİR KEZ zil; uyanınca işaret silinir. Hata yutulur,
                // tap düşmez. 30 sn önbellek: tap başına değil, yenilemede koşar.
                await pasifUykuDurumunuIsle(userId, badge.slot, badge.selectedPassive, seviye);
            }
        }

        // ÇIPLAK: hiçbir slot dolu DEĞİL ve rozet pasifi YOK. İki sorgu da
        // yukarıda zaten koşmuştu — ek DB turu yok, aynı 30 sn önbelleğe biner.
        effects.ciplak = equipped.length === 0 && !badge?.selectedPassive;
    } catch (err) {
        logger.error(`Failed to fetch equipped item effects for ${userId}`, err);
    }

    return effects;
}

/**
 * Plan §60 PASS 31 — Equipped effects cache.
 *
 * Tap loss root-cause audit'i: handleAction her tap için DB hit yapıyordu
 * (userItemEquipment.findMany + userBadge.findUnique ~30-60ms). Per-userId
 * promise queue strict serial → rapid 10 tap = 400-700ms kuyruk lag → user
 * perception "tap kayıp".
 *
 * Equipment 7/24 değişmez (user gameplay sırasında equip değiştirmez —
 * Profile/Inventory ayrı ekran). 30s TTL safe; equipment update sonrası user
 * gameplay'e dönerken cache zaten expire olur. Cache invalidation gerekirse
 * `invalidateEquippedEffectsCache(userId)` export'u kullanılır.
 *
 * Net win: per tap DB hit 30-60ms → 0ms (cached). Throughput 200-400 tap/s.
 */
const equippedEffectsCache = new Map<
    string,
    { effects: EquippedItemEffects; expiresAt: number }
>();
const EQUIPPED_CACHE_TTL_MS = 30_000;
// #182: girişi silen süpürme yoktu (anahtar = userId, süreç ömrünce büyür; pm2 max_memory_restart bütün WS'leri koparır). Dakikalık süpürme (unref) + 50.000 tavanı (en eski giriş atılır).
export const EQUIPPED_CACHE_TAVANI = 50_000;
/** `expiresAt <= now` olan girişleri siler. */
export function __equippedOnbellekSupur(now: number = Date.now()): void {
    for (const [k, v] of equippedEffectsCache) if (v.expiresAt <= now) equippedEffectsCache.delete(k);
}
export const __equippedOnbellekBoyutu = () => equippedEffectsCache.size;
function equippedOnbellekYaz(userId: string, kayit: { effects: EquippedItemEffects; expiresAt: number }): void {
    if (!equippedEffectsCache.has(userId) && equippedEffectsCache.size >= EQUIPPED_CACHE_TAVANI) {
        const enEski = equippedEffectsCache.keys().next().value;
        if (enEski !== undefined) equippedEffectsCache.delete(enEski);
    }
    equippedEffectsCache.set(userId, kayit);
}
/** Yalnız test: doğrudan giriş yazar (süpürme/tavan sınaması). */
export const __equippedOnbellekYaz = equippedOnbellekYaz as (userId: string, kayit: { effects: unknown; expiresAt: number }) => void;
setInterval(() => __equippedOnbellekSupur(), 60_000).unref?.();

async function getEquippedItemEffectsCached(userId: string): Promise<EquippedItemEffects> {
    const now = Date.now();
    const cached = equippedEffectsCache.get(userId);
    if (cached && cached.expiresAt > now) {
        return cached.effects;
    }

    const effects = await getEquippedItemEffects(userId);
    equippedOnbellekYaz(userId, { effects, expiresAt: now + EQUIPPED_CACHE_TTL_MS });
    return effects;
}

/**
 * Equipment update endpoint'leri (equip/unequip/badge) bu fonksiyonu çağırarak
 * cache'i invalidate eder. Çağrılmazsa max 30s gecikme — kullanıcı equipment
 * değişikliğini gameplay'de farkına varır (acceptable).
 */
export function invalidateEquippedEffectsCache(userId: string) {
    equippedEffectsCache.delete(userId);
}

/**
 * Kuşanım şu AN boş mu — ÇIPLAK ZİNCİR tanığının tek girdisi.
 *
 * Aynı 30 sn'lik önbellekten okur; önbellek `equip`/`unequip`/rozet
 * değişiminde ZATEN geçersizleniyor (`user.item.service.ts` ·
 * `badge.service.ts`), yani "bayat çıplak" okuması yapısal olarak imkânsız:
 * kuşanan oyuncu bir sonraki tap'te kuşanılı görünür.
 *
 * ⚠ Bu fonksiyon hiçbir mekaniği beslemez; yalnız bir kaydın koşulunu söyler.
 */
export async function kusanimCiplakMi(userId: string): Promise<boolean> {
    const effects = await getEquippedItemEffectsCached(userId);
    return effects.ciplak;
}

/** Tek bir item'ın efektini effects struct'ına uygular */
function applyItemEffect(effects: EquippedItemEffects, itemCode: string, level: number) {
    const stats = calculateItemStats(itemCode, level);

    if (itemCode === 'ATACK_MASTER' && stats?.comboDamageBonus) {
        effects.comboDamageBonus += stats.comboDamageBonus;
    }

    if (itemCode === 'APS_MASTER') {
        effects.cpsMasterLimit = Math.max(effects.cpsMasterLimit, level);
    }

    if (itemCode === 'OMEGATSU_MASTER') {
        effects.mugetsuMultiplier = Math.max(effects.mugetsuMultiplier, level);
    }

    if (itemCode === 'FIRE_MASTER') {
        effects.hasFireItem = true;
        // 2026-05-05 — Item level = max stack cap (APS_MASTER pattern). Badge
        // passive olarak da çalışır (paragon level olarak gelir). Eski kod
        // sadece boolean true ediyor, level/paragon görmezden geliniyordu.
        effects.fireStackLimit = Math.max(effects.fireStackLimit, level);
    }

    // 2026-05-05 — PRISM_REFRACTOR. User direktifi: her +1 level = +1 multiplier
    // (literal, NO cap). Multi-slot equipped olamaz ama defensive += kullanılır.
    if (itemCode === 'PRISM_REFRACTOR') {
        effects.phaseMultiplierBonus += level;
    }

    // 🔴 ULTIMATE_MASTER — statı ARTIK İŞLENİYOR (Reader kararı 2026-08-22:
    // *"işlensin, gösterimden kalkmasın"*) ve KARAR 66 (2026-10-07) ile
    // ödediği para birimi GOLD'dur, sanal $ değil. Gerekçe: oyuncuya yedi
    // yüzeyde "sanal $ satılmaz, aboneliğe dahil değil" sözü verilmişken
    // $44.99'luk Ultimate aboneliğinin masterı sanal $ kazancını %70
    // hızlandırıyordu — söz harfiyen tutuluyor, anlamca tutulmuyordu.
    // Satın alınan ya da abonelikle gelen hiçbir şey sanal $ ödemesini
    // doğrudan çarpmaz; eşya kalır, statı çalışır ve görünür.
    //
    // ⚖ ÖLÇEK (2026-08-22 ölçümü, aynen geçerli). `calculateItemStats`:
    //     usdMultiplier = 20 + min(lvl,10)×5 + max(0,lvl−10)×1
    //     level 0 → 20 · level 10 → 70
    // İki okuma vardı:
    //   (a) DÜZ ÇARPAN → level 0'da bile **20×**. Bir çarpanın tabanı 1
    //       olmalıdır; 20 nötr değildir.
    //   (b) YÜZDE BONUSU → level 0 %20 · level 10 %70. Kademeli ve tabanla
    //       tutarlı. Deponun kendi emsali de bunu destekler —
    //       `phaseMultiplierBonus` adı "multiplier" olduğu hâlde EKLENEN bir
    //       değerdir (10 tabanına).
    // (b) seçildi ve KARAR 66 yüzdeyi Gold'a taşıdı: `floor(ham × p / 100)`.
    // Pasif olarak çalışırken seviye artık paragon değil, sahip olunan en
    // yüksek kopyanın seviyesidir (KARAR 67; `getEquippedItemEffects`).
    //
    // ⚖ Reader'ın VETO hakkı saklıdır: ölçek tek satırdır
    //   (`ULTIMATE_GOLD_ORAN`, dosyanın başında).
    if (itemCode === 'ULTIMATE_MASTER' && stats?.usdMultiplier) {
        effects.goldBonusPercent += stats.usdMultiplier;
    }
}

export class LFAService {
    
    /**
     * Executes the Core Modulator Pipeline / Middleware path.
     * Takes biological input, applies item modifiers, handles P1X economy, and commutes to Redis.
     */
    /**
     * ÜCRET TELAFİ SARMALAYICISI.
     *
     * 🔴 İLK DÜZELTMEM EKSİKTİ VE TEST İFŞA ETTİ (2026-08-22): telafiyi
     * dosyadaki mevcut dış `catch`e bağlamıştım, ama o `try` çok GEÇ
     * başlıyor — `Promise.all([getLFAState, getEquippedItemEffects])` onun
     * DIŞINDA kalıyordu. Yani kusurun tam olarak gerçekleştiği aralık
     * (ücret commit edildi, tuş henüz işlenmedi) telafinin kapsamı dışındaydı.
     * "Bir catch'in VAR OLMASI, doğru aralığı sardığı anlamına gelmez."
     *
     * Bu yüzden telafi en dışa alındı: ücret düşüldükten sonra HANGİ adım
     * patlarsa patlasın iade çalışır.
     */
    static async handleAction(userId: string, payload: LFActionPayload): Promise<LFAPendingStateResponse | null> {
        const ucret = { dusuldu: false };
        try {
            return await LFAService.handleActionInner(userId, payload, ucret);
        } catch (error) {
            // 🔴 TELAFİ: ücret düşüldü ama tuş işlenemedi ⇒ 1M P1X iade edilir.
            // Bu dal olmadan oyuncu ödediği hâlde hiçbir şey almıyordu.
            if (ucret.dusuldu) {
                try {
                    await prisma.$transaction(async tx => {
                        await depositFunds(tx,
                            { userId, amount: new Decimal(ONEGETSU_P1X_COST), source: 'BALANCE', pool: 'ACTIVITY' },
                            {
                                type: 'DEPOSIT',
                                description: `LFA Onegetsu Refund (action failed): ${ONEGETSU_P1X_COST.toLocaleString()} P1X`,
                                referenceType: 'LFA_ONEGETSU_REFUND',
                            }
                        );
                    });
                    logger.warn('lfa.onegetsu.refunded', { userId, amount: ONEGETSU_P1X_COST });
                } catch (iadeHatasi) {
                    // İade de düştü — kayıp artık SESSİZ DEĞİL, sayılabilir.
                    // Bu satır bir alarmın çapasıdır: elle telafi gerekir.
                    logger.error('lfa.onegetsu.refund_failed', {
                        userId,
                        amount: ONEGETSU_P1X_COST,
                        iadeHatasi: String(iadeHatasi),
                        not: 'OYUNCU ÖDEDİ, ALMADI, İADE EDİLEMEDİ — elle telafi',
                    });
                }
            }
            throw error;
        }
    }

    private static async handleActionInner(userId: string, payload: LFActionPayload, ucret: { dusuldu: boolean }): Promise<LFAPendingStateResponse | null> {
        // 1. Base Stat Extraction (The Naked Truth)
        const baseStats = LFA_CONFIG.ACTIONS[payload.action];
        if (!baseStats) {
            logger.warn(`LFA Action ${payload.action} not found in Config for ${userId}`);
            return null;
        }

        // 🔴 ÜCRET COMMIT EDİLİYOR, TUŞ SONRA İŞLENİYOR — ARADA İADE YOKTU
        // (2026-08-22)
        //
        // Aşağıdaki `withDrawFunds` KENDİ `$transaction`'ında commit ediliyor:
        // dönüşte 1.000.000 P1X kalıcı olarak gitmiş oluyor. Tuşun kendisi
        // (Redis combo yazımı) ondan SONRA işleniyor ve arada iki dış bağımlılık
        // var — `getLFAState` (Redis) ve `getEquippedItemEffects` (DB). Redis
        // kesintisi, DB hatası ya da **deploy anındaki yeniden başlatma** tam
        // oraya denk gelirse oyuncu 1M P1X öder ve HİÇBİR ŞEY almaz. Hiçbir
        // telafi yolu yoktu; kayıp sessizdi.
        //
        // ⚠ LFA MEKANİĞİNE SIFIR TEMAS: combo/drop/tier/quantum/pasif değerleri
        // değişmedi. Değişen tek şey ÜCRET MUHASEBESİ — drop teslimat
        // düzeltmesiyle aynı sınıf.
        //
        // ⚠ NEDEN "ÖNCE İŞLE, SONRA DÜŞ" DEĞİL: o sıra bir yarış açardı — iki
        // eşzamanlı Onegetsu ikisi de yeterli bakiye görür, ikisi de işlenir,
        // ikinci düşüş reddedilince biri BEDAVA olurdu. Doğru çözüm sırayı
        // değiştirmek değil, başarısızlıkta TELAFİ etmek.
        // 2. Onegetsu P1X Cost Gate — Plan §60 PASS 17: cost 0, skip withdrawal
        // entirely (zero-amount withdrawal hits internal validation rule
        // "amount > 0" or "balance > 0" → false-positive INSUFFICIENT_P1X).
        if (payload.action === "Onegetsu" && ONEGETSU_P1X_COST > 0) {
            try {
                await prisma.$transaction(async tx => {
                    await withDrawFunds(tx,
                        { userId, amount: new Decimal(ONEGETSU_P1X_COST), source: 'BALANCE', pool: 'ACTIVITY' },
                        {
                            type: 'WITHDRAW',
                            description: `LFA Onegetsu Activation Cost: ${ONEGETSU_P1X_COST.toLocaleString()} P1X`,
                            referenceType: 'LFA_ONEGETSU',
                        }
                    );
                });
                ucret.dusuldu = true;
            } catch (err) {
                logger.warn(`LFA Onegetsu rejected for ${userId}: insufficient P1X`);
                return {
                    rawCombo: "0", displayCombo: "0", rawScore: "0", displayScore: "0",
                    isOmegatsuActive: false, isOmegatsuTriggered: false, p1xEarned: "0", goldEarned: "0", goldBonusTavan: false, fireStacks: 0,
                    actionRejected: true, rejectionReason: "INSUFFICIENT_P1X_FOR_ONEGETSU",
                };
            }
        }

        let appliedCombo = baseStats.combo;
        let appliedAps = baseStats.aps.toString();

        // Plan §60 PASS 31 — Tap loss root-cause fix.
        // Eski sürüm sequential await: getLFAState (Redis ~3ms) +
        // getEquippedItemEffects (DB ~30-60ms) = 40-70ms per tap. Per-userId
        // queue serial → rapid 10 tap 400-700ms kuyruk → user "tap kayıp" perception.
        //
        // Yeni: Promise.all parallel (Redis + cached effects) → ~3ms per tap.
        // Throughput 200-400 tap/s. Equipment effects 30s TTL cache.
        const [currentState, effects] = await Promise.all([
            getLFAState(userId),
            getEquippedItemEffectsCached(userId),
        ]);

        const now = Date.now();
        let isOmegatsuActive = false;

        if (currentState && currentState.omegatsu_end_ts !== "0") {
            const bossEndsAt = parseInt(currentState.omegatsu_end_ts, 10);
            if (now <= bossEndsAt) {
                isOmegatsuActive = true;
            }
        }

        // 2026-05-11 — Spec NOTE re-interpretation (user direktifi):
        // "Phase'de sadece Normal/Dash" kuralı LEADERBOARD/APS sayımı
        // kuralı — biyolojik action adaleti için. Onegetsu phase'de
        // ATILABİLİR; APS 1 sayılır (Normal gibi). Combo/damage
        // multiplier (phase 10× × streak × item) lfa.redis.ts'te zaten
        // Onegetsu için uygulanıyor (Ultimate/Omegatsu hariç).
        //
        // Eski guard (2026-05-05) kaldırıldı. Cost 1M P1X her atışta
        // uygulanır (spec değişmedi).

        // ATACK_MASTER: +comboDamageBonus per action
        if (effects.comboDamageBonus > 0 && appliedCombo > 0) {
            appliedCombo += effects.comboDamageBonus;
        }

        // APS_MASTER: each APS adds +100% of the strike's combo, ceiling = item level (Blok 318)
        if (effects.cpsMasterLimit > 0 && currentState) {
            const apsHistory: number[] = JSON.parse(currentState.aps_history ?? "[]");
            const recentAps = apsHistory.filter(ts => ts > now - 1000).length;
            const cpsMasterBonus = Math.min(recentAps, effects.cpsMasterLimit);
            if (cpsMasterBonus > 0 && appliedCombo > 0) {
                // Her 1 APS için kombonun %100'ü eklenir (örneğin 25 APS = +%2500 → kombo 26 katı)
                appliedCombo += (appliedCombo * cpsMasterBonus);
            }
        }

        // OMEGATSU_MASTER çarpanı Redis'teki comboMultiplier'da uygulanıyor.
        // Burada tekrar çarpmıyoruz — çift çarpım olur.

        // Omegatsu trigger anında streak günü fetch edilip Redis'e cache'lenir.
        // Per-tap during phase: Redis'ten okunur, DB hit yok.
        let streakDaysAtOmegatsu = 0;
        if (payload.action === "Omegatsu") {
            try {
                const progress = await prisma.userMissionProgress.findUnique({
                    where: { userId },
                    select: { currentStreak: true },
                });
                streakDaysAtOmegatsu = progress?.currentStreak ?? 0;
            } catch (err) {
                logger.warn(`Failed to fetch streak for Omegatsu trigger: ${userId}`, err);
            }
        }

        try {
            const updatedState = await processBiologicalInput(
                userId,
                appliedCombo.toString(),
                appliedAps,
                isOmegatsuActive,
                effects.hasFireItem,
                payload.action,
                streakDaysAtOmegatsu,
                effects.phaseMultiplierBonus,
                effects.fireStackLimit,
                effects.mugetsuMultiplier,
            );

            // 5. Ultimate P1X Reward — deposit consumed_combo x 1 P1X instantly
            let p1xEarned = "0";
            let goldEarned = "0";
            let goldBonusTavan = false;
            if (payload.action === "Ultimate" && updatedState.consumed_combo && updatedState.consumed_combo !== "0") {
                // 🔴 COMBO YANDI AMA ÖDEME DÜŞERSE SESSİZCE 0 ÖDENİYORDU
                // (2026-08-22)
                //
                // `processBiologicalInput` combo'yu Redis'te ZATEN tüketti —
                // dönüşte `consumed_combo` elimizde ve o combo GERİ ALINAMAZ.
                // Ödeme buradan sonra yapılıyor ve tek `catch` hatayı YUTUYORDU:
                // `p1xEarned` "0" kalıyor, istemci "kazanç yok" gösteriyor,
                // oyuncu combo'sunu kaybettiğini ama karşılığını almadığını
                // ÖĞRENEMİYOR.
                //
                // ⚠ Bu, aynı dosyada kapatılan Onegetsu kusurunun TERS YÖNÜ:
                // orada PARA gitti mal gelmedi, burada MAL (combo) gitti para
                // gelmedi. İkiz kuralı: biri kapanınca diğeri aranır.
                //
                // ⚠ NEDEN "ÖNCE ÖDE, SONRA YAK" DEĞİL: combo yanmazsa ödeme
                // bedava para olurdu. Ve Redis ile Postgres aynı transaction'a
                // giremez — atomiklik bu yolda mümkün değil. O yüzden çözüm
                // sıra değil DAYANIKLILIK: ödeme bir kez YENİDEN denenir,
                // yine düşerse kayıt ELLE TELAFİ edilebilecek kadar zengin olur.
                //
                // ⚠ LFA MEKANİĞİNE SIFIR TEMAS: combo/drop/tier değerleri
                // değişmedi; yalnız ödeme dayanıklılığı eklendi.
                // KARAR 66 — sanal $ ödemesi HAM: tüketilen combo kadar P1X,
                // hiçbir çarpan yok. ULTIMATE_MASTER bonusu aynı yüzdeyle GOLD
                // olarak, AYNI transaction'da ödenir: `floor(ham × p / 100)`.
                // Aşağı yuvarlama: yuvarlama YUKARI olsaydı her ödemede bir
                // birim yoktan para basılırdı. P1X ve Gold birlikte düşer ya da
                // birlikte kalır — yarım ödeme yok.
                const hamOdul = new Decimal(updatedState.consumed_combo);
                const earnedAmount = hamOdul.toFixed(0);
                const goldBonus = effects.goldBonusPercent > 0
                    ? hamOdul.mul(effects.goldBonusPercent).div(100).mul(ULTIMATE_GOLD_ORAN).floor().toNumber()
                    : 0;
                // Replay anahtarı iki denemede de AYNI: ilk deneme commit edip
                // hata döndüyse ikinci deneme Gold'u iki kez basmaz.
                const goldAnahtari = `lfa-ultimate-gold:${userId}:${randomUUID()}`;
                // KARAR 68 — günlük tavan: bu UTC gününde ödenmiş bonus Gold aynı
                // transaction içinde defterden okunur; kalan hak kadar ödenir.
                // Kuşanılı + rozet pasifi aynı defteri paylaşır. Eşzamanlı iki
                // Ultimate per-userId kuyrukta seri koşar (handleAction).
                let odenenGold = 0;
                let tavanKesti = false;
                const odemeyiDene = async () => {
                    await prisma.$transaction(async tx => {
                        await depositFunds(tx,
                            { userId, amount: new Decimal(earnedAmount), source: 'BALANCE', pool: 'ACTIVITY' },
                            {
                                type: 'REWARD',
                                description: `LFA Ultimate Reward: ${formatHugeNumber(earnedAmount)} P1X (${earnedAmount} combo consumed)`,
                                referenceType: 'LFA_ULTIMATE',
                            }
                        );
                        odenenGold = 0;
                        tavanKesti = false;
                        if (goldBonus > 0) {
                            const bugun = await tx.economyMutation.aggregate({
                                where: { userId, kind: 'LFA_ULTIMATE_GOLD', createdAt: { gte: utcGunBaslangici() } },
                                _sum: { deltaGold: true },
                            });
                            const kalanHak = Math.max(0, ULTIMATE_GOLD_GUNLUK_TAVAN - (bugun._sum.deltaGold ?? 0));
                            odenenGold = Math.min(goldBonus, kalanHak);
                            tavanKesti = odenenGold < goldBonus;
                            if (odenenGold > 0) {
                                await applyMutationTx(tx, {
                                    userId,
                                    kind: 'LFA_ULTIMATE_GOLD',
                                    source: 'GAMEPLAY',
                                    deltaGold: odenenGold,
                                    idempotencyKey: goldAnahtari,
                                    description: `LFA Ultimate Gold bonus +${effects.goldBonusPercent}%: ${odenenGold} Gold on ${earnedAmount} P1X${tavanKesti ? ` (daily cap ${ULTIMATE_GOLD_GUNLUK_TAVAN}, ${goldBonus - odenenGold} withheld)` : ''}`,
                                });
                            }
                        }
                    });
                };

                try {
                    await odemeyiDene();
                    p1xEarned = earnedAmount;
                    goldEarned = String(odenenGold);
                    goldBonusTavan = tavanKesti;
                    logger.info(`💰 LFA Ultimate Reward: ${earnedAmount} P1X + ${odenenGold} Gold for ${userId}${tavanKesti ? ' (daily Gold cap)' : ''}`);
                } catch (ilkHata) {
                    logger.warn('lfa.ultimate.deposit.retry', {
                        userId,
                        amount: earnedAmount,
                        goldBonus,
                        ilkHata: String(ilkHata),
                    });
                    try {
                        await odemeyiDene();
                        p1xEarned = earnedAmount;
                        goldEarned = String(odenenGold);
                        goldBonusTavan = tavanKesti;
                        logger.info(`💰 LFA Ultimate Reward (retry): ${earnedAmount} P1X + ${goldBonus} Gold for ${userId}`);
                    } catch (ikinciHata) {
                        // Combo GERİ ALINAMAZ (Redis'te tüketildi) ⇒ telafi
                        // otomatik yapılamaz. Kayıp artık SESSİZ DEĞİL: elle
                        // telafi için gereken HER alan burada.
                        logger.error('lfa.ultimate.deposit.failed', {
                            userId,
                            amount: earnedAmount,
                            goldBonus,
                            goldAnahtari,
                            ikinciHata: String(ikinciHata),
                            not: 'COMBO YANDI, P1X ve GOLD ÖDENMEDİ — combo geri alınamaz, ELLE TELAFİ gerekir',
                        });
                    }
                }
            }

            // 6. Build presentation packet for the Client
            const fireStacks = parseInt(updatedState.fire_stacks ?? "0", 10);
            return {
                rawCombo: updatedState.combo,
                displayCombo: updatedState.combo,
                rawScore: updatedState.score,
                displayScore: `${formatHugeNumber(updatedState.score)}`,
                isOmegatsuActive,
                isOmegatsuTriggered: payload.action === "Omegatsu",
                p1xEarned,
                goldEarned,
                goldBonusTavan,
                fireStacks,
            };
        } catch (error) {
            logger.error(`Error processing LFA action for ${userId}:`, error);
            throw error;
        }
    }
}
