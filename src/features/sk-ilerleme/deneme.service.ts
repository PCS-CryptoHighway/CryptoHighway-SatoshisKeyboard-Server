/**
 * SK trial klavyeleri — ilk 30 dakika + rehberden replay (M2 · S2-d, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `M2-MIMARI-NOTU.md` §2.9 · §4.4 · §9 D6. Kararlar saf `deneme.rules.ts`te;
 * burası yalnız okur-yazar.
 *
 * ═══ NE ZAMAN BAŞLAR ═════════════════════════════════════════════════════
 * Trial, BAĞLI bir hesabın uyanışı bittiği an başlar ("Open the terminal",
 * `onboardingTamamla`); uyanışı "Not now" ile bitirip SONRA bağlanan oyuncu
 * için bağlama anında (`cuzdanBagla`). İki kanca da `trialBaslat`ı çağırır,
 * ikisi de koşulların İKİSİ doğru olduğunda başlatır, ikinci çağrı no-op.
 * KARAR 16 · D6 (AI `3. Selling The Future/The Decision Call/Hello, Decision
 * Maker/Quantity/00-ALTYAZI-en.vtt` [00:00:15–00:00:40] · SM `…/POWER UP
 * #1131 …/02-ALTYAZI.md` [2490–2580 sn] "yalnız gerçek sınır"): 30 dakika
 * GERÇEK bir sınırdır; klavyeler kullanılamazken (uyanışın ortası) işleyen
 * bir saat üretilmiş kıtlık olurdu. Bayrak `SK_TRIAL_ENABLED` kapalıyken
 * başlamaz.
 *
 * ═══ SATIRLAR ════════════════════════════════════════════════════════════
 * Başlangıçta deneme Paragon +30 (kuşanılır — prototip `grantTrial`). Ancient
 * +150 (10. dk) ve Legendary +250 (20. dk) açılım anı GELİNCE doğar —
 * sunucu anı `trialStartedAt`tan hesaplar, istemci saat sormaz. Hepsinin
 * bitişi başlangıç + 30 dk. Bitince satır `EMBER` olur, SİLİNMEZ; kuşanılmış
 * olan düşünce oyuncunun kendi klavyesi (seri no'su en küçük kalıcı klavye)
 * kuşanılır. İşleme tembeldir (`trialIsle`): bu modülün her okuması ve
 * yazması önce işler; klavyeyi okuyan başka yol (M1-D terminali) `trialIsle`
 * çağırır ya da `trialEndsAt`e kendisi bakar.
 *
 * Klavyeler tek yaratma yolundan (`klavyeYarat`) doğar: `UserItem` (seri
 * no'lu) + `SkKeyboard.trialEndsAt`. Geçit kaydı `SK_TRIAL`
 * (`sk-trial:<uid>` · `sk-trial-replay:<uid>:<gün>`) denetim içindir;
 * para/eşya taşımaz.
 */
import { SkTier } from '@prisma/client';

import prisma, { type TxOnly } from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { applyMutationTx } from '../memoryCore/economy.service';
import { recordActivity } from '../mission/mission.progress.service';
import { skModulAcikMi } from '../sk/sk.service';
import { skCuzdanDurt } from '../sk-cuzdan/cuzdan.socket';
import { DEMO } from '../sk-cekirdek/sk.config';
import type { Tier } from '../sk-klavye/keyboard.rules';
import { ENUM_TIER, TIER_ENUM, klavyeDTO, klavyeYarat, type SkKeyboardDTO } from '../sk-klavye/klavye.service';
import { acilimOf, acilmasiGerekenler, replayBitisi, replayKarari, utcGun, utcGunAnahtari } from './deneme.rules';
import { BAGLI_KOSULU, BAGLI_SECIMI, bagliSatir, hesapGerekli } from './hesap';
import { trialPhase, visiblePath } from './trial.rules';

export const SK_DENEME_BAYRAGI = 'SK_TRIAL_ENABLED';
export const DENEME_ANAHTARI = (uid: string) => `sk-trial:${uid}`;
export const REPLAY_ANAHTARI = (uid: string, gun: number) => `sk-trial-replay:${uid}:${gun}`;

const ETIKET = 'Trial keyboard';

async function kilitle(tx: TxOnly, uid: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`sk-trial:${uid}`}::text))`;
}

function denemeKlavyesi(tx: TxOnly, uid: string, tier: Tier, plus: number, bitis: Date, kusan: boolean) {
  return klavyeYarat(tx, uid, {
    kind: 'KEYBOARD',
    tier,
    plus,
    equipped: kusan,
    trialEndsAt: bitis,
    origin: 'EARNED',
    acquisition: 'UNKNOWN',
    sourceLabel: ETIKET,
  });
}

/**
 * İlk 30 dakikayı başlat — bağlı hesap + uyanış bitti + bayrak açık + henüz
 * başlamadı. Başladıysa `true`. İdempotent (koşullu yazım + geçit anahtarı).
 */
export async function trialBaslat(uid: string, now: Date = new Date()): Promise<boolean> {
  if (!(await skModulAcikMi(uid, SK_DENEME_BAYRAGI))) return false;
  const [w, o] = await Promise.all([
    prisma.skWallet.findUnique({ where: { userId: uid }, select: { ...BAGLI_SECIMI, trialStartedAt: true } }),
    prisma.skOnboarding.findUnique({ where: { userId: uid }, select: { completedAt: true } }),
  ]);
  if (!bagliSatir(w) || w!.trialStartedAt || !o?.completedAt) return false;

  const basladi = await prisma.$transaction(async (tx) => {
    await kilitle(tx, uid);
    const r = await tx.skWallet.updateMany({
      where: { userId: uid, trialStartedAt: null, ...BAGLI_KOSULU },
      data: { trialStartedAt: now },
    });
    if (r.count === 0) return false;
    const { replayed } = await applyMutationTx(tx, {
      userId: uid,
      kind: 'SK_TRIAL',
      source: 'SYSTEM',
      idempotencyKey: DENEME_ANAHTARI(uid),
      description: 'SK trial keyboards: the first 30 minutes',
    });
    if (replayed) throw new HttpError(409, 'Trial already started', undefined, 'TRIAL_ALREADY_STARTED');
    const bitis = new Date(now.getTime() + DEMO.trial.durationMs);
    for (const u of acilmasiGerekenler(now.getTime(), now.getTime())) {
      await denemeKlavyesi(tx, uid, u.tier, u.plus, bitis, u.tier === 'paragon');
    }
    return true;
  });
  if (basladi) {
    logger.info('sk.trial.started', { userId: uid });
    skCuzdanDurt(uid, 'trial');
    // §2.4: trial başlangıcı seriyi sürdüren eylemlerden biri. Ateşle-unut:
    // seri hatası trial'ı bozmaz.
    recordActivity(uid, 'EXECUTE').catch((e) => logger.warn('sk.trial.streak_failed', { userId: uid, err: String(e) }));
  }
  return basladi;
}

/**
 * Tembel işleme: açılım anı gelen deneme klavyelerini doğur, bitişi geçenleri
 * EMBER yap, kuşanılmış olan düştüyse kendi klavyesini kuş. Oyuncuya özel
 * kilit altında; aynı anda iki okuma iki satır doğurmaz.
 */
export async function trialIsle(uid: string, now: Date = new Date()): Promise<void> {
  const w = await prisma.skWallet.findUnique({ where: { userId: uid }, select: { trialStartedAt: true } });
  if (!w?.trialStartedAt) return;
  const baslangic = w.trialStartedAt.getTime();
  const gereken = acilmasiGerekenler(baslangic, now.getTime());
  const [bekleyen, dogan] = await Promise.all([
    prisma.skKeyboard.count({ where: { userId: uid, status: 'ACTIVE', trialEndsAt: { lte: now } } }),
    prisma.skKeyboard.count({ where: { userId: uid, trialEndsAt: new Date(baslangic + DEMO.trial.durationMs) } }),
  ]);
  if (bekleyen === 0 && dogan >= gereken.length) return;

  const emberOldu = await prisma.$transaction(async (tx) => {
    await kilitle(tx, uid);
    const bitis = new Date(baslangic + DEMO.trial.durationMs);
    const ilkOtuz = await tx.skKeyboard.findMany({ where: { userId: uid, trialEndsAt: bitis }, select: { tier: true } });
    const var_ = new Set(ilkOtuz.map((k) => k.tier));
    for (const u of gereken) {
      if (!var_.has(TIER_ENUM[u.tier])) await denemeKlavyesi(tx, uid, u.tier, u.plus, bitis, false);
    }

    const bitenler = await tx.skKeyboard.findMany({
      where: { userId: uid, status: 'ACTIVE', trialEndsAt: { lte: now } },
      select: { id: true, equipped: true },
    });
    if (bitenler.length === 0) return false;
    await tx.skKeyboard.updateMany({
      where: { id: { in: bitenler.map((k) => k.id) } },
      data: { status: 'EMBER', equipped: false },
    });
    if (bitenler.some((k) => k.equipped)) {
      const kendi = await tx.skKeyboard.findFirst({
        where: { userId: uid, kind: 'KEYBOARD', trialEndsAt: null, status: 'ACTIVE' },
        orderBy: { serial: 'asc' },
        select: { id: true },
      });
      if (kendi) await tx.skKeyboard.update({ where: { id: kendi.id }, data: { equipped: true } });
    }
    logger.info('sk.trial.embers', { userId: uid, count: bitenler.length });
    return true;
  });
  if (emberOldu) {
    skCuzdanDurt(uid, 'trial');
    // S2-b' (2026-10-01): EMBER anında o klavyelerdeki açık terminal pozisyonu
    // `trial-ended` ile kapanır ve imzalanır (Server DURUM :888; prototip
    // `engine.ts:203-230`). Fiyat bitiş anının tiki (`terminal.deneme`). Modül
    // çağrı anında yüklenir: terminal → kuşanma → deneme ithal döngüsü kurulmaz.
    // Kapanış hatası EMBER'i geri almaz; gözcünün nabzı aynı işi yeniden dener.
    try {
      const { denemesiBitenleriKapat } = await import('../sk-terminal/terminal.deneme');
      await denemesiBitenleriKapat(now, { uid });
    } catch (e) {
      logger.error('sk.trial.position_close_failed', { userId: uid, err: String(e) });
    }
    // KARAR 75 (b): deneme klavyesiyle açılmış manipülasyon pozisyonu da
    // `trial-ended` ile kapanır (eğriye gerçek satış; `sk-piyasa/manip.deneme`).
    // Aynı ilke: çağrı anında yüklenir, hata EMBER'i geri almaz, gözcü yeniden dener.
    try {
      const { denemesiBitenManipleriKapat } = await import('../sk-piyasa/manip.deneme');
      await denemesiBitenManipleriKapat(now, { uid });
    } catch (e) {
      logger.error('sk.trial.manip_close_failed', { userId: uid, err: String(e) });
    }
  }
}

export interface DenemeDurumu {
  startedAt: string;
  endsAt: string;
  remainingMs: number;
  ending: boolean;
  ended: boolean;
  unlocked: Array<{ tier: Tier; plus: number; atMs: number }>;
  next: { tier: Tier; plus: number; atMs: number } | null;
  /** Hâlâ elde olan deneme klavyeleri (ilk 30 dk ya da replay). */
  keyboards: SkKeyboardDTO[];
  replay: { allowedToday: boolean; tier: Tier | null; tiers: Tier[] };
}

/** `/sk/path`in trial bölümü; trial hiç başlamadıysa null. Önce işler. */
export async function denemeDurumu(uid: string, now: Date = new Date()): Promise<DenemeDurumu | null> {
  await trialIsle(uid, now);
  const w = await prisma.skWallet.findUnique({
    where: { userId: uid },
    select: { ...BAGLI_SECIMI, trialStartedAt: true, trialReplayDay: true, trialReplayTier: true },
  });
  if (!w?.trialStartedAt) return null;
  const faz = trialPhase(w.trialStartedAt.getTime(), now.getTime())!;
  const eldeki = await prisma.skKeyboard.findMany({
    where: { userId: uid, status: 'ACTIVE', trialEndsAt: { gt: now } },
    orderBy: { serial: 'asc' },
  });
  const tiers = visiblePath().flatMap((s) => (s.replay ? [s.replay] : []));
  const bugun = utcGun(now.getTime());
  const karar = replayKarari(
    { bagli: bagliSatir(w), trialStartedAt: w.trialStartedAt.getTime(), canliDenemeVar: eldeki.length > 0, trialReplayDay: w.trialReplayDay },
    tiers[0] ?? 'paragon',
    now.getTime(),
  );
  return {
    startedAt: w.trialStartedAt.toISOString(),
    endsAt: new Date(w.trialStartedAt.getTime() + DEMO.trial.durationMs).toISOString(),
    remainingMs: faz.remaining,
    ending: faz.ending,
    ended: faz.ended,
    unlocked: faz.unlocked.map((u) => ({ tier: u.tier, plus: u.plus, atMs: u.atMs })),
    next: faz.next ? { tier: faz.next.tier, plus: faz.next.plus, atMs: faz.next.atMs } : null,
    keyboards: eldeki.map((k) => klavyeDTO(k)),
    replay: {
      allowedToday: karar === 'ok',
      tier: w.trialReplayDay === bugun && w.trialReplayTier ? ENUM_TIER[w.trialReplayTier] : null,
      tiers,
    },
  };
}

export interface ReplaySonucu {
  keyboard: SkKeyboardDTO;
  replayDay: string;
}

const REPLAY_HATASI = {
  'unknown-tier': () => new HttpError(400, 'Only paragon, ancient or legendary', undefined, 'UNKNOWN_TIER'),
  'no-wallet': hesapGerekli,
  'not-started': () => new HttpError(409, 'The trial has not started', undefined, 'TRIAL_NOT_STARTED'),
  busy: () => new HttpError(409, 'A trial keyboard is still out', undefined, 'TRIAL_BUSY'),
  used: () => new HttpError(409, "Today's replay is used", undefined, 'REPLAY_USED'),
} as const;

/** Rehberden replay: günde bir (toplam), 5 dk, kuşanılı. */
export async function denemeReplay(uid: string, tier: string, now: Date = new Date()): Promise<ReplaySonucu> {
  await trialIsle(uid, now);
  const w = await prisma.skWallet.findUnique({
    where: { userId: uid },
    select: { ...BAGLI_SECIMI, trialStartedAt: true, trialReplayDay: true },
  });
  const canli = await prisma.skKeyboard.count({ where: { userId: uid, status: 'ACTIVE', trialEndsAt: { gt: now } } });
  const karar = replayKarari(
    { bagli: bagliSatir(w), trialStartedAt: w?.trialStartedAt?.getTime() ?? null, canliDenemeVar: canli > 0, trialReplayDay: w?.trialReplayDay ?? null },
    tier,
    now.getTime(),
  );
  if (karar !== 'ok') throw REPLAY_HATASI[karar]();
  const t = tier as Tier;
  const u = acilimOf(t)!;
  const gun = utcGun(now.getTime());

  const kb = await prisma.$transaction(async (tx) => {
    await kilitle(tx, uid);
    // Kilit altında yeniden: aynı anda iki replay biri 'busy' ya da 'used' görür.
    const r = await tx.skWallet.updateMany({
      where: { userId: uid, OR: [{ trialReplayDay: null }, { trialReplayDay: { not: gun } }] },
      data: { trialReplayDay: gun, trialReplayTier: TIER_ENUM[t] as SkTier },
    });
    if (r.count === 0) throw REPLAY_HATASI.used();
    if ((await tx.skKeyboard.count({ where: { userId: uid, status: 'ACTIVE', trialEndsAt: { gt: now } } })) > 0) {
      throw REPLAY_HATASI.busy();
    }
    const { replayed } = await applyMutationTx(tx, {
      userId: uid,
      kind: 'SK_TRIAL',
      source: 'GAMEPLAY',
      idempotencyKey: REPLAY_ANAHTARI(uid, gun),
      description: `SK trial replay: ${t} +${u.plus} for ${DEMO.trial.replayMs / 60_000} minutes`,
    });
    if (replayed) throw REPLAY_HATASI.used();
    return denemeKlavyesi(tx, uid, t, u.plus, new Date(replayBitisi(now.getTime())), true);
  });
  logger.info('sk.trial.replay', { userId: uid, tier: t });
  skCuzdanDurt(uid, 'trial');
  return { keyboard: klavyeDTO(kb), replayDay: utcGunAnahtari(now.getTime()) };
}

