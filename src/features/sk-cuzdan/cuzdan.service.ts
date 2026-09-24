/**
 * SK cüzdan sheet'i — Apple/Google bağlama ve "Not now" (M1-C · S1, 2026-09-24)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Plan §0.3: *"kapıdan itibaren CH anonim misafir; SK sheet'i strike sonunda
 * Apple/Google bağlamayı önerir, 'Not now' var."* Sheet'teki Passkey =
 * Sign in with Apple, Social = Google.
 *
 * ═══ BAĞLAMA İKİ ADIMDIR, İKİNCİSİ BURADA ════════════════════════════════
 * (1) İstemci Firebase'de anonim hesabı Apple/Google kimliğiyle birleştirir
 *     (`linkWithCredential`) ve TAZE token alır. (2) Bu uç o token'ı okur.
 *     Sunucu hiçbir Apple/Google kimlik bilgisi GÖRMEZ, yalnız Firebase'in
 *     imzaladığı token'daki sonucu.
 *
 * ═══ KANIT: İDDİA DEĞİL, TOKEN ═══════════════════════════════════════════
 * Gövdedeki `provider` bir İDDİADIR. Kabul edilmesi için token'ın
 * `firebase.identities` alanında o sağlayıcının anahtarı (`apple.com` /
 * `google.com`) bulunmalı ya da `sign_in_provider` onu söylemeli. Yoksa
 * 403 `PROVIDER_PROOF_REQUIRED` — "Apple'a bağladım" diyen bir istek
 * Apple'a bağlamış olmaz.
 *
 * ═══ MİSAFİR GEÇİŞİ TEK YOLDAN ═══════════════════════════════════════════
 * Oyuncu misafirse geçiş CH'nin KENDİ `linkGuestAccount`ıyla yapılır
 * (`/users/me/link`in arkasındaki fonksiyon): aynı B2 e-posta kanıtı, aynı
 * atomik `isGuest → false`, aynı kontenjan/kampanya kancası
 * (`handleGuestLinked`). İkinci bir geçiş yolu açılmadı; açılsaydı bir gün
 * biri sertleşir, öteki eski kuralla çalışmaya devam ederdi.
 *
 * ═══ SK PAKETİ VERİLMEZ (bugün) ══════════════════════════════════════════
 * Prototipte `connectWallet` başlangıç paketi (sanal $ · gold · H2O) +
 * Standard klavye + Master veriyordu. Sanal $ başlangıç bakiyesi **h.34**
 * (açık hüküm) ve klavye tabloları henüz yok. Karar gelmeden sayı yazmak
 * uydurmak olurdu → bu uç SK adına yalnız kimliği ve anı kaydeder.
 * ⚠ Ayrım: misafir geçişinde CH'nin KENDİ bağlama kancası
 *   (`handleGuestLinked` — kontenjan/kampanya) `/users/me/link`teki gibi
 *   AYNEN koşar; o 1.3'ün kuralıdır, SK'nin paketi değildir.
 *
 * ⚠ SAHTE ADRES YOK: prototipin `demoAddress`/`makeHandle` üretimi taşınmadı
 *   (`sk_saf_kural_guard` K4). Oyuncunun görünen adı CH kullanıcı adıdır.
 */
import { Prisma, SkWalletProvider } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { isRewardEligible } from '../user/account-link.guard';
import { linkGuestAccount } from '../user/guest.service';

/** Sheet seçeneği → Firebase sağlayıcı kimliği. */
export const FIREBASE_SAGLAYICI: Record<SkWalletProvider, string> = {
  APPLE: 'apple.com',
  GOOGLE: 'google.com',
};

/** Token'dan okunan, bağlamanın kanıtı olan alanlar. */
export interface BaglamaTokeni {
  uid: string;
  email?: string | null;
  emailVerified: boolean;
  signInProvider?: string | null;
  identities?: Record<string, unknown> | null;
}

export interface CuzdanDurumu {
  connected: boolean;
  provider: SkWalletProvider | null;
  connectedAt: string | null;
  deferCount: number;
  lastDeferredAt: string | null;
  /** CH hesabının gerçeği — sheet'in "zaten bağlı" dalı buna bakar. */
  account: { guest: boolean; linked: boolean };
}

type CuzdanSatiri = {
  provider: SkWalletProvider | null;
  connectedAt: Date | null;
  deferCount: number;
  lastDeferredAt: Date | null;
} | null;

type HesapSatiri = { isGuest: boolean; linkedAt: Date | null; isVerified: boolean };

function durum(satir: CuzdanSatiri, hesap: HesapSatiri): CuzdanDurumu {
  return {
    connected: satir?.connectedAt != null,
    provider: satir?.provider ?? null,
    connectedAt: satir?.connectedAt?.toISOString() ?? null,
    deferCount: satir?.deferCount ?? 0,
    lastDeferredAt: satir?.lastDeferredAt?.toISOString() ?? null,
    account: { guest: hesap.isGuest, linked: isRewardEligible(hesap) },
  };
}

const HESAP_SECIMI = { isGuest: true, linkedAt: true, isVerified: true } as const;
const CUZDAN_SECIMI = { provider: true, connectedAt: true, deferCount: true, lastDeferredAt: true } as const;

/**
 * CH hesabı yoksa 409 `ACCOUNT_REQUIRED`. 404 DEĞİL: kapalı yüzeyin 404'üyle
 * karışırdı. Uyanış kapıdan (Guest SET OUT) sonra başlar; satır yoksa
 * istemci önce `POST /users/guest`i tamamlamalıdır.
 */
async function hesabiOku(uid: string): Promise<HesapSatiri> {
  const hesap = await prisma.user.findUnique({ where: { id: uid }, select: HESAP_SECIMI });
  if (!hesap) {
    throw new HttpError(409, 'Create the account before the wallet sheet', undefined, 'ACCOUNT_REQUIRED');
  }
  return hesap;
}

export async function cuzdanDurumu(uid: string): Promise<CuzdanDurumu> {
  const hesap = await hesabiOku(uid);
  const satir = await prisma.skWallet.findUnique({ where: { userId: uid }, select: CUZDAN_SECIMI });
  return durum(satir, hesap);
}

/** Token, iddia edilen sağlayıcıyı GERÇEKTEN taşıyor mu. */
export function saglayiciKanitli(token: BaglamaTokeni, provider: SkWalletProvider): boolean {
  const kimlik = FIREBASE_SAGLAYICI[provider];
  const ids = token.identities ?? {};
  const kayit = (ids as Record<string, unknown>)[kimlik];
  if (Array.isArray(kayit) && kayit.length > 0) return true;
  return token.signInProvider === kimlik;
}

export async function cuzdanBagla(
  token: BaglamaTokeni,
  provider: SkWalletProvider,
  now: Date = new Date(),
): Promise<CuzdanDurumu & { created: boolean }> {
  if (!saglayiciKanitli(token, provider)) {
    throw new HttpError(
      403,
      `Link ${provider === 'APPLE' ? 'Apple' : 'Google'} in Firebase before connecting`,
      undefined,
      'PROVIDER_PROOF_REQUIRED',
    );
  }

  let hesap = await hesabiOku(token.uid);

  if (hesap.isGuest) {
    // Tek geçiş yolu: CH'nin kendi bağlama fonksiyonu (dosya başlığı).
    // EMAIL_PROOF_REQUIRED (403) / EMAIL_TAKEN (409) olduğu gibi yükselir.
    await linkGuestAccount({
      uid: token.uid,
      tokenEmail: token.email ?? null,
      emailVerified: token.emailVerified,
      provider: FIREBASE_SAGLAYICI[provider],
      identities: (token.identities as Record<string, string[]> | null) ?? null,
    });
    hesap = await hesabiOku(token.uid);
  }

  // Bağlanmış ama doğrulanmamış hesap cüzdan açamaz (B2 ile aynı predikat).
  if (!isRewardEligible(hesap)) {
    throw new HttpError(403, 'Link your account to continue', undefined, 'ACCOUNT_LINK_REQUIRED');
  }

  // İLK YAZAN KAZANIR: `connectedAt` doluysa satıra dokunulmaz.
  const once = await prisma.skWallet.findUnique({ where: { userId: token.uid }, select: CUZDAN_SECIMI });
  if (once?.connectedAt) {
    return { ...durum(once, hesap), created: false };
  }

  // Yarış: satır yoksa `create`, varsa (yalnız "Not now" satırı) koşullu
  // `updateMany` — `connectedAt: null` koşulu iki eşzamanlı istekten yalnız
  // birine yazdırır. ⚠ Transaction İÇİNDE değil: P2002 bir Postgres
  // transaction'ını düşürür ve ardından gelen sorgu da ölürdü.
  let yazilan: boolean;
  try {
    await prisma.skWallet.create({ data: { userId: token.uid, provider, connectedAt: now } });
    yazilan = true;
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error;
    const r = await prisma.skWallet.updateMany({
      where: { userId: token.uid, connectedAt: null },
      data: { provider, connectedAt: now },
    });
    yazilan = r.count === 1;
  }

  const satir = await prisma.skWallet.findUnique({ where: { userId: token.uid }, select: CUZDAN_SECIMI });
  if (yazilan) logger.info('sk.wallet.connected', { userId: token.uid, provider });
  return { ...durum(satir, hesap), created: yazilan };
}

/**
 * "Not now". Sayı ve an kaydedilir; ne zaman yeniden sorulacağına istemci
 * karar verir (plan §0.3 önerisi: trial biterken bir kez daha). Bağlanmış
 * cüzdanda sayılmaz — "bağlıyken ertelemek" diye bir hâl yok.
 */
export async function cuzdanErtele(uid: string, now: Date = new Date()): Promise<CuzdanDurumu> {
  const hesap = await hesabiOku(uid);
  const once = await prisma.skWallet.findUnique({ where: { userId: uid }, select: CUZDAN_SECIMI });
  if (once?.connectedAt) return durum(once, hesap);

  const satir = await prisma.skWallet.upsert({
    where: { userId: uid },
    create: { userId: uid, deferCount: 1, lastDeferredAt: now },
    update: { deferCount: { increment: 1 }, lastDeferredAt: now },
    select: CUZDAN_SECIMI,
  });
  return durum(satir, hesap);
}
