/**
 * SK seri — günlük gold + 7/30/100 taşları (M2 · S2-d, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `M2-MIMARI-NOTU.md` §2.4 · §3.4 · §4.4 · §9 D3.
 *
 * ═══ TEK SAYAÇ ═══════════════════════════════════════════════════════════
 * Seri CH'nin `UserMissionProgress.currentStreak`idir (UTC gün,
 * `recordActivity`); `SkStreak` DOĞMAZ. Bu modül sayacı YAZMAZ —
 * `mission.progress.service.ts` dokunulmaz, yalnız okunur. Sayaç tembel
 * kırılır (son aktif gün dünden eskiyse `currentStreak` bayattır): burada
 * okurken aynı kural uygulanır, satır yazılmaz.
 *
 * ═══ İKİ ÖDÜL BİRLİKTE (D3) ══════════════════════════════════════════════
 * CH'nin günlük P1X'i `recordActivity` içinde aynen iner; SK gold'u EKLENİR
 * — ama otomatik değil: oyuncu o gün OYNADIKTAN sonra CLAIM eder (D3 ·
 * SM MORNING POWER UP #146 [210–270 sn]: ödül emekten sonra). Günde bir,
 * `skGoldClaimedDay` koşullu yazımı + geçit anahtarı `sk-streak:<uid>:<gün>`.
 *
 * ═══ TAŞLAR ══════════════════════════════════════════════════════════════
 * 7 · 30 · 100: kozmetik (`SK_COSMETIC`, `cosmeticVariant` = kozmetik kimliği,
 * `level` = hesap içi seri no — `sk-klavye/klavye.service.ts` kalıbı) +
 * rozet (`badgeId`, an `skMilestone<N>At`). Taş, o güne erişilmiş bir
 * CLAIM'le iner (kutlama yalnız burada; günlük işaret sessiz — D3).
 *
 * Bağlanmamış hesap gold ALMAZ: 409 `ACCOUNT_REQUIRED` (h.34 bağlama şartı;
 * CH'nin misafir kuralı da seriyi ilerletir, parayı ödemez).
 */
import prisma, { type TxOnly } from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { applyMutationTx } from '../memoryCore/economy.service';
import { cuzdanDurumu } from '../sk-cuzdan/cuzdan.service';
import { skCuzdanDurt } from '../sk-cuzdan/cuzdan.socket';
import { DAY_MS, utcGun, utcGunAnahtari } from './deneme.rules';
import { SON_GUN_SAYISI, gunTablosu, type GunKaydi } from './gunler.rules';
import { bagliMi, hesapGerekli } from './hesap';
import { STREAK_MILESTONES, nextMilestone, streakGold, type Milestone } from './growth.rules';

/** Gün defterini doğuran göç — kapsam başlangıcı Prisma'nın kendi defterinden okunur. */
export const SERI_DEFTERI_GOCU = '20261011230000_sk_streak_gunler';

export const SERI_ANAHTARI = (uid: string, gun: number) => `sk-streak:${uid}:${gun}`;
export const TAS_ANAHTARI = (uid: string, gun: number) => `sk-streak-milestone:${uid}:${gun}`;

type TasAlani = 'skMilestone7At' | 'skMilestone30At' | 'skMilestone100At';
const TAS_ALANI: Record<number, TasAlani> = { 7: 'skMilestone7At', 30: 'skMilestone30At', 100: 'skMilestone100At' };

type Ilerleme = {
  currentStreak: number;
  lastActiveDate: Date | null;
  skGoldClaimedDay: number | null;
  skMilestone7At: Date | null;
  skMilestone30At: Date | null;
  skMilestone100At: Date | null;
} | null;

const ILERLEME_SECIMI = {
  currentStreak: true,
  lastActiveDate: true,
  skGoldClaimedDay: true,
  skMilestone7At: true,
  skMilestone30At: true,
  skMilestone100At: true,
} as const;

/** Okunan seri: bugün sayıldı mı, bugünkü değer ne (kırık seri 0). */
export function etkinSeri(p: Ilerleme, now: Date): { currentStreak: number; todayCounted: boolean; alive: boolean } {
  if (!p?.lastActiveDate) return { currentStreak: 0, todayCounted: false, alive: false };
  const fark = utcGun(now.getTime()) - utcGun(p.lastActiveDate.getTime());
  if (fark === 0) return { currentStreak: p.currentStreak, todayCounted: true, alive: true };
  if (fark === 1) return { currentStreak: p.currentStreak, todayCounted: false, alive: true };
  return { currentStreak: 0, todayCounted: false, alive: false };
}

export interface SeriTasi {
  day: number;
  cosmeticId: string;
  badgeId: string;
  reachedAt: string | null;
}

export interface SeriDurumu {
  currentStreak: number;
  todayCounted: boolean;
  /** Bugün oynanınca (oynandıysa şimdi) alınacak gold — `streakGold`. */
  goldToday: number;
  claimedToday: boolean;
  claimDay: string;
  milestones: SeriTasi[];
  next: (Omit<SeriTasi, 'reachedAt'> & { daysLeft: number }) | null;
  /**
   * LAST 28 DAYS (sk-streak-gunler, K1–K3): eskiden yeniye, sonuncusu `claimDay`.
   * `kept` true = gün defteri satırı ya da canlı sayaç penceresi · false = defter
   * kapsıyordu, satır yok · null = ölçülemedi (defter o gün yoktu) → istemci "—".
   */
  days: GunKaydi[];
  /** Defterin kapsamaya başladığı UTC gün (göç anı); ölçülemediyse null. */
  daysSince: string | null;
  serverNow: string;
}

let kapsamOnbellek: number | null = null;

/**
 * Gün defterinin kapsam başlangıcı (`utcGun`): göçün uygulandığı an
 * (`_prisma_migrations.finished_at` — Prisma'nın kendi defteri, ölçülen değer);
 * o satır yoksa (taban kurulumu) defterin ilk satırının günü; o da yoksa null.
 * Bir kez bulununca değişmez (süreç içi önbellek).
 */
export async function defterKapsami(): Promise<number | null> {
  if (kapsamOnbellek != null) return kapsamOnbellek;
  try {
    const goc = await prisma.$queryRaw<Array<{ finished_at: Date | null }>>`
      SELECT finished_at FROM "_prisma_migrations" WHERE migration_name = ${SERI_DEFTERI_GOCU} LIMIT 1`;
    const an = goc[0]?.finished_at ?? null;
    if (an) {
      kapsamOnbellek = utcGun(an.getTime());
      return kapsamOnbellek;
    }
  } catch (err) {
    logger.warn('sk.streak.ledger.migrationRowUnreadable', { err: err instanceof Error ? err.message : String(err) });
  }
  const ilk = await prisma.userStreakDay.aggregate({ _min: { day: true } });
  if (ilk._min.day != null) kapsamOnbellek = ilk._min.day;
  return kapsamOnbellek;
}

/** Son 28 günün defter satırları (UTC gün sayıları). */
async function kayitliGunler(uid: string, now: Date): Promise<number[]> {
  const bugun = utcGun(now.getTime());
  const satirlar = await prisma.userStreakDay.findMany({
    where: { userId: uid, day: { gte: bugun - (SON_GUN_SAYISI - 1), lte: bugun } },
    select: { day: true },
  });
  return satirlar.map((s) => s.day);
}

function taslar(p: Ilerleme): SeriTasi[] {
  return STREAK_MILESTONES.map((m) => ({
    day: m.day,
    cosmeticId: m.cosmeticId,
    badgeId: m.badgeId,
    reachedAt: p?.[TAS_ALANI[m.day]!]?.toISOString() ?? null,
  }));
}

export async function seriDurumu(uid: string, now: Date = new Date()): Promise<SeriDurumu> {
  const [p, gunler, kapsam] = await Promise.all([
    prisma.userMissionProgress.findUnique({ where: { userId: uid }, select: ILERLEME_SECIMI }),
    kayitliGunler(uid, now),
    defterKapsami(),
  ]);
  const e = etkinSeri(p, now);
  // Bugün henüz sayılmadıysa, oynayınca seri bir artar (canlıysa) ya da 1'den başlar.
  const bugunkuSeri = e.todayCounted ? e.currentStreak : e.alive ? e.currentStreak + 1 : 1;
  const sonraki = nextMilestone(e.currentStreak);
  const days = gunTablosu({
    now: now.getTime(),
    currentStreak: e.currentStreak,
    lastActiveDate: p?.lastActiveDate?.getTime() ?? null,
    alive: e.alive,
    kayitliGunler: gunler,
    kapsamBaslangici: kapsam,
  });
  return {
    currentStreak: e.currentStreak,
    todayCounted: e.todayCounted,
    goldToday: streakGold(bugunkuSeri),
    claimedToday: p?.skGoldClaimedDay === utcGun(now.getTime()),
    claimDay: utcGunAnahtari(now.getTime()),
    milestones: taslar(p),
    next: sonraki
      ? { day: sonraki.day, cosmeticId: sonraki.cosmeticId, badgeId: sonraki.badgeId, daysLeft: sonraki.day - e.currentStreak }
      : null,
    days,
    daysSince: kapsam == null ? null : utcGunAnahtari(kapsam * DAY_MS),
    serverNow: now.toISOString(),
  };
}

export interface SeriTalebi {
  gold: number;
  claimDay: string;
  currentStreak: number;
  /** Bu claim'le inen taşlar (kutlama yalnız bunlarda). */
  milestones: SeriTasi[];
  balances: { usdCents: number; gold: number; h2oCenti: number };
}

/**
 * CLAIM — günde bir. `claimDay` istemcinin gördüğü UTC gündür; sunucunun
 * bugünü değilse (gün döndü) 409 `CLAIM_DAY_CLOSED` — dünün hakkı bugün
 * alınmaz. Bugün oynanmadıysa 409 `NOT_PLAYED_TODAY`.
 */
export async function seriTalep(uid: string, claimDay: string, now: Date = new Date()): Promise<SeriTalebi> {
  if (!(await bagliMi(uid))) throw hesapGerekli();
  const gun = utcGun(now.getTime());
  if (claimDay !== utcGunAnahtari(now.getTime())) {
    throw new HttpError(409, 'That day is over', undefined, 'CLAIM_DAY_CLOSED');
  }
  const p = await prisma.userMissionProgress.findUnique({ where: { userId: uid }, select: ILERLEME_SECIMI });
  const e = etkinSeri(p, now);
  if (!e.todayCounted || e.currentStreak < 1) {
    throw new HttpError(409, 'Play once today first', undefined, 'NOT_PLAYED_TODAY');
  }
  const gold = streakGold(e.currentStreak);

  const inenler = await prisma.$transaction(async (tx) => {
    // Günde bir: koşullu yazım yarışı serileştirir; geçit anahtarı ikinci kilit.
    const r = await tx.userMissionProgress.updateMany({
      where: { userId: uid, OR: [{ skGoldClaimedDay: null }, { skGoldClaimedDay: { not: gun } }] },
      data: { skGoldClaimedDay: gun },
    });
    if (r.count === 0) throw new HttpError(409, 'Already claimed today', undefined, 'ALREADY_CLAIMED');
    const { replayed } = await applyMutationTx(tx, {
      userId: uid,
      kind: 'SK_STREAK_REWARD',
      source: 'GAMEPLAY',
      deltaGold: gold,
      idempotencyKey: SERI_ANAHTARI(uid, gun),
      description: `SK daily streak gold (day ${e.currentStreak})`,
    });
    if (replayed) throw new HttpError(409, 'Already claimed today', undefined, 'ALREADY_CLAIMED');

    const yeni: Milestone[] = STREAK_MILESTONES.filter((m) => e.currentStreak >= m.day && p?.[TAS_ALANI[m.day]!] == null);
    for (const m of yeni) await tasVer(tx, uid, m, now);
    return yeni;
  });

  logger.info('sk.streak.claimed', { userId: uid, day: e.currentStreak, gold, milestones: inenler.map((m) => m.day) });
  skCuzdanDurt(uid, 'streak');
  const { balances } = await cuzdanDurumu(uid);
  return {
    gold,
    claimDay,
    currentStreak: e.currentStreak,
    milestones: inenler.map((m) => ({ day: m.day, cosmeticId: m.cosmeticId, badgeId: m.badgeId, reachedAt: now.toISOString() })),
    balances,
  };
}

/** Taş: kozmetik örneği (seri no'lu satır, varyant = kimlik) + an. Geçit anahtarı ömürde bir. */
async function tasVer(tx: TxOnly, uid: string, m: Milestone, now: Date): Promise<void> {
  const esya = await tx.item.findUnique({ where: { itemCode: 'SK_COSMETIC' }, select: { id: true } });
  if (!esya) throw new HttpError(500, 'Item SK_COSMETIC is not seeded', undefined, 'SK_ITEM_NOT_SEEDED');
  const { serialCounter: seri } = await tx.skWallet.upsert({
    where: { userId: uid },
    create: { userId: uid, serialCounter: 1 },
    update: { serialCounter: { increment: 1 } },
    select: { serialCounter: true },
  });
  const { replayed } = await applyMutationTx(tx, {
    userId: uid,
    kind: 'SK_STREAK_REWARD',
    source: 'GAMEPLAY',
    items: [{ itemCode: 'SK_COSMETIC', quantity: 1, level: seri }],
    acquisition: 'EARNED_EVENT',
    acquisitionLabel: `Streak ${m.day}`,
    idempotencyKey: TAS_ANAHTARI(uid, m.day),
    description: `SK streak milestone ${m.day}: ${m.cosmeticId} + ${m.badgeId}`,
  });
  if (!replayed) {
    await tx.userItem.update({
      where: { user_item_unique_user_item: { userId: uid, itemId: esya.id, level: seri } },
      data: { cosmeticVariant: m.cosmeticId },
    });
  }
  await tx.userMissionProgress.update({ where: { userId: uid }, data: { [TAS_ALANI[m.day]!]: now } });
}
