/**
 * MİSAFİR S2 — KAPILAR (MISAFIR_GIRIS_TASARIM §2.5 + REVİZYON B1/B2/B4).
 *
 * DEMİR SIRA KURALI: bu kapılar misafir YARATILIŞINDAN ÖNCE canlıya çıkar.
 * Bugün hiçbir satırda `isGuest=true` yok → her kapı TAM NO-OP; davranış
 * değişmez. Ters sıra (önce misafir, sonra kapı) kapısız bir pencere
 * bırakırdı: ödül kontenjanı misafirlerce yanardı.
 *
 * B1 SINIRI — PARA UÇLARINA KONMAZ: purchase/subscription-purchase/restore
 * uçları aynı zamanda TESLİM yoludur (IAPManager.handleIncoming →
 * notifyBackend → aynı uçlar; para ÇOKTAN alınmış). Satın alma kapısı
 * İSTEMCİDE, StoreKit akışı başlamadan durur (S7). Geçerli bir Apple
 * işlemi sunucuda ASLA 403 yemez.
 *
 * KAPI SINIFLARI:
 *  - assertLinkedAccount: ÇEKEN ödül yolları (daily/season/quest claim) +
 *    marketplace emri (B4: misafir emir açamaz → karşı taraf da OLAMAZ,
 *    çünkü eşleşme yalnız emirler arasında olur). Misafir 403
 *    ACCOUNT_LINK_REQUIRED alır; istemci "önce hesabını bağla" köprüsüne
 *    çevirir. Rol tabanlı KURULAMAZ (misafir de USER rolü alır); route'a
 *    KONMAZ (iş mantığı serviste).
 *    B2 sertleştirmesi: misafirlikten bağlanmış ama doğrulanmamış hesap da
 *    kapıyı açamaz — link ucu kanıt istediği için bu durum yapısal olarak
 *    imkânsızdır; kapı yine de gerçeği söyler (savunma katmanı).
 *  - getExcludedRewardUserIds: İTEN yollar (leaderboard/etkinlik dağıtımı) —
 *    bot kümesi ∪ misafir kümesi. Üç dağıtım noktası da bunu kullanır;
 *    biri unutulursa misafir ödül alır ve GERÇEK oyuncunun rank'ini iter.
 */
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { getBotUserIds } from '../bots/bot.identity';

/** `assertLinkedAccount` / `isRewardEligible` ortak girdisi. */
export type LinkClaimant = {
  isGuest: boolean | null;
  linkedAt: Date | null;
  isVerified: boolean | null;
};

/**
 * ÖDÜL UYGUNLUĞU — TEK PREDİKAT (2026-08-23'te tekilleştirildi).
 *
 * 🔴 BU KURAL İKİ YERDE AYRI AYRI YAZILIYDI: burada `assertLinkedAccount`
 * içinde ve `mission.progress.service.ts`teki `isDailyStreakRewardEligible`
 * içinde — aynı üç alan, aynı mantık, iki kopya. Biri sertleşse öteki
 * sessizce eski kuralı uygulamaya devam ederdi ([[feedback-ikiz-ekran]]).
 *
 * Predikat SAFTIR (I/O yok) — böylece hem fırlatan kapı hem *"önceden
 * söyleyen"* okuma yüzeyi aynı kaynaktan besleniyor. Kural bir yerde
 * değişince ikisi birden değişir.
 *
 * B2: misafirlikten bağlanmış ama doğrulanmamış hesap misafir hükmündedir.
 * Eski (linkedAt=null) kullanıcılar bu daldan ETKİLENMEZ — regresyon yok.
 */
export function isRewardEligible(claimant: LinkClaimant | null): boolean {
  if (!claimant) return true; // satır yoksa SUSAR (aşağıdaki nota bak)
  return !(
    claimant.isGuest === true ||
    (claimant.linkedAt != null && claimant.isVerified !== true)
  );
}

/**
 * Kalıcı kimliğe bağlanmamış (misafir) hesap parayla/ödülle temas edemez.
 * Kullanıcı satırı yoksa SUSAR — eksik kullanıcıyı mevcut akışların kendi
 * hataları raporlar; bu kapı yalnız "misafir mi" sorusuna cevap verir.
 */
export async function assertLinkedAccount(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isGuest: true, linkedAt: true, isVerified: true },
  });
  if (!isRewardEligible(user)) {
    throw new HttpError(
      403,
      'Link your account to continue',
      undefined,
      'ACCOUNT_LINK_REQUIRED',
    );
  }
}

/**
 * ÖNCEDEN SÖYLEMEK İÇİN — fırlatmaz, yalnız cevap verir.
 *
 * GEREK-1076: *"Dönem ödülleri misafir hesaplarını atlar ve bu misafire
 * ÖNCEDEN SÖYLENMELİ."* Kuralın ilk yarısı zaten kapalıydı
 * (`assertLinkedAccount` claim anında 403 verir); eksik olan İKİNCİ
 * yarıydı — ve eksikliği sessizdi.
 *
 * Ölçülen hâl: misafir sezon şeridini görüyor, HXP kazanıyor, kademe
 * ilerliyor ve **ancak claim'e bastığında** duvara çarpıyordu. Emek
 * harcandıktan SONRA söylemek, hiç söylememenin pahalı biçimidir; oyuncunun
 * kaybettiği şey ödül değil, o ödüle harcadığı zamandır.
 *
 * İstemci bu kararı KENDİ TÜRETEMEZ: `linkedAt` istemci modelinde yok ve
 * olsaydı bile kural iki yerde yazılmış olurdu. Karar sunucunun.
 */
export async function isRewardEligibleUser(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isGuest: true, linkedAt: true, isVerified: true },
  });
  return isRewardEligible(user);
}

/**
 * Ödül dağıtımından dışlanacak kullanıcı kümesi: botlar ∪ misafirler.
 *
 * NULL SEMANTİĞİ AYNEN KORUNUR (bot.identity dersi): herhangi bir kaynak
 * BİLİNMİYORSA boş küme DEĞİL `null` döner — çağıran kendi mevcut
 * null-dalını işletir. Bilinmeyeni "temiz" saymak bu sistemde en pahalı
 * hatadır.
 */
export async function getExcludedRewardUserIds(): Promise<Set<string> | null> {
  const bots = await getBotUserIds();
  if (bots === null) return null;

  try {
    const guests = await prisma.user.findMany({
      where: { isGuest: true },
      select: { id: true },
    });
    const combined = new Set(bots);
    for (const g of guests) combined.add(g.id);
    return combined;
  } catch (error) {
    logger.error('accountLink.excluded.guest_query_failed', {
      error: String((error as Error)?.message ?? error),
    });
    return null;
  }
}
