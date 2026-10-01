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

export function hesapGerekli(): HttpError {
  return new HttpError(409, HESAP_GEREKLI_METNI, undefined, 'ACCOUNT_REQUIRED');
}
