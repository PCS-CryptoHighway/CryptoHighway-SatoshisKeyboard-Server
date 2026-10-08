/**
 * SK'de "BAĞLI" — TEK TANIM (DERSLER KARAR 36; Reader 2026-10-02 "olur" —
 * plan §0.4 h.34 okuması: "bağlanınca" = Apple/Google token kanıtı).
 *
 * Bağlı = Firebase token'ı Apple ya da Google'ı KANITLAMIŞ hesap. Kaydı tek:
 * `SkWallet.connectedAt` + `provider` (APPLE|GOOGLE). Yazan tek fonksiyon
 * `sk-cuzdan` `baglamayiYaz` — üç yol (sheet `/sk/wallet/link`, CH
 * `/users/me/link`, Apple/Google ile `POST /users`) kanıtı kendi kapısında
 * okur ve onu çağırır.
 *
 * E-posta (OTP kanıtlı bile) bağlı DEĞİLDİR: posta kutusu kanıtı bedava
 * çoğalır. CH'nin `isRewardEligible`ı (misafir mi / doğrulanmış mı) bu
 * soruya cevap VERMEZ; SK'de para basan her kapı — görev, seri, forge,
 * efsane, trial, paket açma, davet altını, başlangıç paketi + kit — yalnız
 * buradaki yükleme bakar. Bağlanmamış hesap 409 `ACCOUNT_REQUIRED` alır,
 * metin tek ve gerekeni adıyla söyler.
 *
 * Ayrı dosya: `sk-cuzdan` → `deneme.service` ithali ile `seri.service` →
 * `sk-cuzdan` ithali bir döngü kurmasın.
 */
import type { Prisma, SkWalletProvider } from '@prisma/client';

import prisma, { type Tx } from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { skAcikMi, skModulAcikMi } from '../sk/sk.service';
import { isRewardEligible, type LinkClaimant } from '../user/account-link.guard';

/** CH 1.3 yükleminin okuduğu üç alan (`account-link.guard` ile aynı seçim). */
const LINK_SECIMI = { isGuest: true, linkedAt: true, isVerified: true } as const;

/** Yüklemin okuduğu iki alan — satırı zaten okuyan kapı bunu seçer. */
export const BAGLI_SECIMI = { connectedAt: true, provider: true } as const;

/** Koşullu yazımların (ör. trial) aynı tanımla süzmesi için. */
export const BAGLI_KOSULU = {
  connectedAt: { not: null },
  provider: { not: null },
} satisfies Prisma.SkWalletWhereInput;

export type BagliSatiri = { connectedAt: Date | null; provider: SkWalletProvider | null } | null | undefined;

/** Saf yüklem: satır Apple/Google bağlamasını taşıyor mu. */
export function bagliSatir(w: BagliSatiri): boolean {
  return w?.connectedAt != null && w.provider != null;
}

export async function bagliMi(uid: string, db: Tx = prisma): Promise<boolean> {
  return bagliSatir(await db.skWallet.findUnique({ where: { userId: uid }, select: BAGLI_SECIMI }));
}

/** `ACCOUNT_REQUIRED`ın tek metni (EN; TR istemcide, beklemede). */
export const HESAP_GEREKLI_METNI = 'Connect your account with Apple or Google first';
/** TR karşılığı = i18n `paket:hata.hesap` TR (tek cümle; `sk-tr-paket-forge` E3). */
export const HESAP_GEREKLI_METNI_TR = 'Önce hesabını Apple ya da Google ile bağla.';

export function hesapGerekli(): HttpError {
  return new HttpError(409, HESAP_GEREKLI_METNI, undefined, 'ACCOUNT_REQUIRED');
}

/* ═══ CLASSIC ÖDÜL KAPILARI (DERSLER KARAR 53 · 2026-10-02) ══════════════════
 *
 * KARAR 36 Classic'i de kapsar: ekonomi tek (Classic P1X = SK sanal $, Gold
 * aynı Gold), e-posta çiftliği Classic'ten açık kalmasın. Para basan altı
 * Classic kapısı — günlük meydan okuma · seri bonusu · görev · günlük dönüş ·
 * sezon FREE şerit (claim + claimAll) · defter basamağı — BU yükleme bakar.
 * Dışarıda (`isRewardEligible` yaşar): sezon PREMIUM şerit (parası ödenmiş,
 * kalıcı hesap yeter — B1) · satın alma · pazar emri (B4) · oyunun ürettiği
 * bakiye.
 *
 * BAYRAK KAPISI: "bağlı" kaydını yazan üç yol (`sk-cuzdan` kancaları dahil)
 * `SK_WALLET_ENABLED` (şemsiye + kullanıcı-bazlı) kapalıyken HİÇBİR ŞEY
 * yazmaz — "1.3 sözleşmesi bayrak açılana dek birebir aynı". Kapalı bayrakta
 * kimse bağlı olamayacağı için Classic kapısı da aynı bayrağın arkasındadır:
 * kapalıyken 1.3 kuralı (misafir/doğrulanmamış değil), açıkken yalnız
 * `bagliSatir`. İki kural değil, tek kural + kapalı doğan bayrak: bayrak
 * açık olan her hesapta Classic ile SK aynı yüklemi okur.
 */

/** `sk-cuzdan` `CUZDAN_MODUL_BAYRAGI` ile aynı (nöbet eşitliği sınar; ithal döngü kurardı). */
export const CLASSIC_KURAL_BAYRAGI = 'SK_WALLET_ENABLED';

/** KARAR 53 kuralı bu kullanıcıda işliyor mu (bağlama kancasıyla AYNI kapı). */
export async function classicKuraliAcikMi(uid: string): Promise<boolean> {
  return (await skAcikMi()) && (await skModulAcikMi(uid, CLASSIC_KURAL_BAYRAGI));
}

/** Saf yüklem — fırlatan kapı ile "önceden söyleyen" okuma yüzeyi bunu paylaşır. */
export function classicOdulUygun(girdi: {
  kuralAcik: boolean;
  hesap: LinkClaimant | null;
  cuzdan: BagliSatiri;
}): boolean {
  return girdi.kuralAcik ? bagliSatir(girdi.cuzdan) : isRewardEligible(girdi.hesap);
}

export async function classicOdulUygunMu(uid: string, db: Tx = prisma): Promise<boolean> {
  const kuralAcik = await classicKuraliAcikMi(uid);
  const [hesap, cuzdan] = await Promise.all([
    kuralAcik ? null : db.user.findUnique({ where: { id: uid }, select: LINK_SECIMI }),
    kuralAcik ? db.skWallet.findUnique({ where: { userId: uid }, select: BAGLI_SECIMI }) : null,
  ]);
  return classicOdulUygun({ kuralAcik, hesap, cuzdan });
}

/**
 * PASİF HASAT (DERSLER KARAR 54 · 2026-10-02). Değer yalnız kayıt ve zamandan
 * doğar — eylem, risk, konan varlık yok ⇒ ödül kapısı. Bayrak açıkken yalnız
 * Apple/Google bağlı hesap toplar. Bayrak kapalıyken 1.3 sözleşmesi birebir:
 * 1.3'te bu uç KAPISIZDI (misafir dahil), o yüzden kapalı dalda 1.3 yüklemi
 * değil "kapı yok" geçerlidir — kimse bağlanamazken kimse kilitlenmez.
 * Oran, tavan, eşik ve formül bu kapıdan bağımsızdır (KARAR 43 · ÷6 nöbeti).
 */
export async function pasifHasatUygunMu(uid: string): Promise<boolean> {
  return !(await classicKuraliAcikMi(uid)) || (await bagliMi(uid));
}

/** 1.3 metni — bayrak kapalıyken değişmez. */
export const CLASSIC_ESKI_METIN = 'Link your account to continue';

/**
 * Fırlatan Classic kapısı. Kod `403 ACCOUNT_LINK_REQUIRED` KALIR (iOS/RN
 * haritaları onu tanıyor); bayrak açıkken metin KARAR 36'nın tek metnidir.
 */
export async function classicOdulKapisi(uid: string): Promise<void> {
  const kuralAcik = await classicKuraliAcikMi(uid);
  const hesap = kuralAcik ? null : await prisma.user.findUnique({ where: { id: uid }, select: LINK_SECIMI });
  const cuzdan = kuralAcik
    ? await prisma.skWallet.findUnique({ where: { userId: uid }, select: BAGLI_SECIMI })
    : null;
  if (classicOdulUygun({ kuralAcik, hesap, cuzdan })) return;
  throw new HttpError(
    403,
    kuralAcik ? HESAP_GEREKLI_METNI : CLASSIC_ESKI_METIN,
    undefined,
    'ACCOUNT_LINK_REQUIRED',
  );
}
