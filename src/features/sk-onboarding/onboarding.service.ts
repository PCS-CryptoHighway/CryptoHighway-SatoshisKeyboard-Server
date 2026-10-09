/**
 * SK uyanış ilerlemesi (M1-C · S1, 2026-09-24)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Uyanış (13 beat) istemcide oynar; sunucu yalnız ULAŞILAN en ileri beat'i
 * ve "Open the terminal" anını tutar. Neden sunucuda: misafir hesabını
 * Apple/Google'a bağlayıp yeni cihazda açan oyuncu uyanışı baştan izlemeye
 * zorlanmamalı — cihaz bayrağı (prototipin `onboardingDone`u localStorage'dı)
 * o yolda kaybolur.
 *
 * ⚠ ÖDÜL YOK: first strike ödülü, trial klavyesi, başlangıç paketi bu
 *   modülde DEĞİL. Hepsi ekonomi yazar ve sayıları açık hükümlere bağlı
 *   (h.34); sonuçları da sunucunun canlı fiyatla hesaplaması gerekir —
 *   istemcinin "kazandım" demesiyle gold verilmez. Burada yalnız ilerleme var.
 *
 * İLK STRIKE GOLD'U (Blok 166): bu modül ödül YAZMAZ, ama ödendiğini OKUR —
 *   `firstStrikeRewarded` / `firstStrikeGold` tek kaynaktan, strike kapanışının
 *   yazdığı ekonomi defteri satırından (`EconomyMutation`, anahtar
 *   `ilkStrikeAltinAnahtari`). İstemci (web 151) yerel bayrağı yerine bunu okur:
 *   cihaz değişince ya da yerel kayıt silinince "gold'u aldın" bilgisi kaybolmaz.
 *
 * Saat: her yazma sunucu saatidir; testler `now` enjekte eder.
 */
import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { advanceBeat, isSkBeat, SK_BEATS, type SkBeat } from './onboarding.rules';
import { kitVer } from '../sk-cuzdan/cuzdan.service';
import { trialBaslat } from '../sk-ilerleme/deneme.service';
import { bagliMi } from '../sk-ilerleme/hesap';
import { ilkStrikeAltinAnahtari } from './strike.rules';

export interface OnboardingDurumu {
  /** Beat sırası — istemci kendi listesini buna karşı doğrulayabilir. */
  beats: readonly SkBeat[];
  lastBeat: SkBeat | null;
  startedAt: string | null;
  completedAt: string | null;
  completed: boolean;
  /** İlk strike gold'u ödendi mi (ekonomi defterinde satır var mı). */
  firstStrikeRewarded: boolean;
  /** Ödenen gold (defter satırının `deltaGold`'u); ödenmediyse null. */
  firstStrikeGold: number | null;
}

type IlkStrike = Pick<OnboardingDurumu, 'firstStrikeRewarded' | 'firstStrikeGold'>;

async function ilkStrike(uid: string): Promise<IlkStrike> {
  const m = await prisma.economyMutation.findUnique({
    where: { idempotencyKey: ilkStrikeAltinAnahtari(uid) },
    select: { deltaGold: true },
  });
  return { firstStrikeRewarded: m != null, firstStrikeGold: m?.deltaGold ?? null };
}

type Satir = { lastBeat: string; startedAt: Date; completedAt: Date | null } | null;

function durum(satir: Satir, ilk: IlkStrike): OnboardingDurumu {
  // DB'de tanınmayan bir beat varsa (liste gelecekte değişirse) uydurulmaz:
  // `null` döner, kayıt ise olduğu gibi kalır.
  const last = satir && isSkBeat(satir.lastBeat) ? satir.lastBeat : null;
  return {
    beats: SK_BEATS,
    lastBeat: last,
    startedAt: satir?.startedAt.toISOString() ?? null,
    completedAt: satir?.completedAt?.toISOString() ?? null,
    completed: satir?.completedAt != null,
    ...ilk,
  };
}

const SECIM = { lastBeat: true, startedAt: true, completedAt: true } as const;

async function hesapVarMi(uid: string): Promise<void> {
  const u = await prisma.user.findUnique({ where: { id: uid }, select: { id: true } });
  if (!u) {
    throw new HttpError(409, 'Create the account before the awakening', undefined, 'ACCOUNT_REQUIRED');
  }
}

export async function onboardingDurumu(uid: string): Promise<OnboardingDurumu> {
  await hesapVarMi(uid);
  return durum(await prisma.skOnboarding.findUnique({ where: { userId: uid }, select: SECIM }), await ilkStrike(uid));
}

/**
 * Beat kaydı — MONOTON (`advanceBeat`). İlk kayıt `startedAt`ı yazar.
 * Yarış: iki eşzamanlı ileri kayıt, `lastBeat` koşullu `updateMany` ile
 * yalnız GERÇEKTEN ileri olanı yazar; geride kalan kayıt düşürmez.
 */
export async function beatKaydet(
  uid: string,
  beat: SkBeat,
  now: Date = new Date(),
): Promise<OnboardingDurumu & { advanced: boolean }> {
  await hesapVarMi(uid);

  const once = await prisma.skOnboarding.findUnique({ where: { userId: uid }, select: SECIM });
  if (!once) {
    // Yarışsız "yoksa doğar" (ON CONFLICT DO NOTHING): boş update'li upsert
    // SELECT + INSERT koşar, eşzamanlı ilk kayıtta P2002 (500) verirdi.
    await prisma.skOnboarding.createMany({ data: { userId: uid, lastBeat: beat, startedAt: now }, skipDuplicates: true });
    const yeni = await prisma.skOnboarding.findUniqueOrThrow({ where: { userId: uid }, select: SECIM });
    // İlk kaydı başka bir istek kazandıysa, bu beat onun üstüne ileri mi?
    if (yeni.lastBeat === beat) return { ...durum(yeni, await ilkStrike(uid)), advanced: true };
    return beatKaydet(uid, beat, now);
  }

  const mevcut = isSkBeat(once.lastBeat) ? once.lastBeat : null;
  const { advanced } = advanceBeat(mevcut, beat);
  if (!advanced) return { ...durum(once, await ilkStrike(uid)), advanced: false };

  // Koşullu yazma: satır hâlâ okuduğumuz beat'te ise ilerlet.
  const r = await prisma.skOnboarding.updateMany({
    where: { userId: uid, lastBeat: once.lastBeat },
    data: { lastBeat: beat },
  });
  if (r.count === 0) return beatKaydet(uid, beat, now); // araya biri girdi: yeniden ölç
  const son = await prisma.skOnboarding.findUnique({ where: { userId: uid }, select: SECIM });
  return { ...durum(son, await ilkStrike(uid)), advanced: true };
}

/**
 * "Open the terminal" — uyanış bitti. Bir kez yazılır; tekrar çağrı anı
 * değiştirmez. Hiç beat kaydı yoksa 409 `ONBOARDING_NOT_STARTED`:
 * başlamamış bir uyanış "bitti" diye kaydedilmez.
 */
export async function onboardingTamamla(
  uid: string,
  now: Date = new Date(),
): Promise<OnboardingDurumu & { created: boolean }> {
  await hesapVarMi(uid);
  const r = await prisma.skOnboarding.updateMany({
    where: { userId: uid, completedAt: null },
    data: { completedAt: now },
  });
  const satir = await prisma.skOnboarding.findUnique({ where: { userId: uid }, select: SECIM });
  if (!satir) {
    throw new HttpError(409, 'The awakening has not started', undefined, 'ONBOARDING_NOT_STARTED');
  }
  // M2 · S2-d (§4.4): bağlı hesapta uyanışın sonu G4 kitini ve trial'ı
  // getirir — ikisi de idempotent; bağlanmamışsa bağlama anı getirir.
  if (await bagliMi(uid)) await kitVer(uid, now);
  await trialBaslat(uid, now);
  return { ...durum(satir, await ilkStrike(uid)), created: r.count === 1 };
}
