/**
 * REFORGE TRIAL servisi — "tat, sonra kazan" (MLBB skin-trial DNA'sının
 * CryptoMarket karşılığı).
 *
 * MİMARİ: geçici ITEM VERİLMEZ (UserItem'de expiry yok, grant'ler kalıcı,
 * revoke yok) — iki karar noktasında OVERRIDE katmanı (paidTier emsali):
 *   1. deployment.resolveKeyboardMultiplier → effectiveLevel = max(klavye, trial)
 *   2. refinement REFINE_MASTER gate + checkRefineMaster → aynı max
 *
 * GUARDRAIL'ler:
 *   - Trial hiçbir currency vermez (deltaGold 0, deltaP1x 0) → P1X-satılmaz
 *     invariantı otomatik korunur; audit kaydı EconomyMutation (AD_SSV
 *     sıfır-gold "kayıt yalnız cap+idempotency" emsali).
 *   - endsAt start'ta BİR KEZ yazılır, ASLA uzatılmaz (dürüst pencere kanonu).
 *     Default windowHours=null → yalnız kullanım sayacı (sıfır sahte-aciliyet).
 *   - Kullanım düşümü çağıranın TX'i İÇİNDE koşullu updateMany (yarış-güvenli;
 *     quest claimedAt-null deseni). MARKET order'da create anında; LIMIT
 *     order'da FILL anında (iptal edilirse hak sessizce YANMAZ — dürüst pencere).
 *   - REFORGE_TRIAL_ENABLED kapalı doğar (çift karanlık); flag kapalıysa
 *     grant DB'de dursa bile ETKİ ÜRETMEZ.
 *   - LFA'ya SIFIR temas.
 */
import prisma, { TxOnly } from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';
import { applyMutationTx } from '../memoryCore/economy.service';

export const TRIAL_KIND_REFORGE = 'REFORGE';

/** Mutlak tavan — deployment.MAX_KEYBOARD_LEVEL (11010) + activeMission.schema
 *  powerMultiplier max(11011) ile hizalı. Flag payload bunu AŞAMAZ. */
const TRIAL_TIER_CEILING = 11010;

export interface ReforgeTrialConfig {
  tierLevel: number;
  usesTotal: number;
  windowHours: number | null;
}

/** Default: Primal tadı (11011x), 3 kullanım, zaman penceresi YOK. */
const DEFAULT_CONFIG: ReforgeTrialConfig = { tierLevel: 11010, usesTotal: 3, windowHours: null };

function tierLabelOf(level: number): string {
  if (level >= 11010) return 'PRIMAL ANCIENT';
  if (level >= 1010) return 'ANCIENT';
  if (level >= 10) return 'PARAGON';
  return 'STANDARD';
}

async function resolveConfig(userId: string): Promise<ReforgeTrialConfig | null> {
  const flags = await evaluateFlagsForUser(userId);
  const flag = flags.REFORGE_TRIAL_ENABLED;
  if (!flag?.enabled) return null;
  const p = (flag.payload ?? {}) as Partial<ReforgeTrialConfig>;
  return {
    tierLevel: Math.min(Math.max(1, p.tierLevel ?? DEFAULT_CONFIG.tierLevel), TRIAL_TIER_CEILING),
    usesTotal: Math.max(1, p.usesTotal ?? DEFAULT_CONFIG.usesTotal),
    windowHours: p.windowHours ?? DEFAULT_CONFIG.windowHours,
  };
}

async function bestKeyboardLevel(userId: string): Promise<number> {
  const best = await prisma.userItem.findFirst({
    where: { userId, item: { itemCode: 'KEYBOARD' } },
    orderBy: { level: 'desc' },
    select: { level: true },
  });
  return best?.level ?? -1;
}

/** Aktif trial — override hook'larının TEK okuma ucu. Flag kapalıysa null. */
export async function getActiveReforgeTrial(
  userId: string,
  now: Date = new Date(),
): Promise<{ tierLevel: number } | null> {
  const config = await resolveConfig(userId);
  if (!config) return null;
  const grant = await prisma.userTrialGrant.findUnique({
    where: { user_trial_unique_user_kind: { userId, kind: TRIAL_KIND_REFORGE } },
  });
  if (!grant) return null;
  if (grant.usesRemaining <= 0) return null;
  if (grant.endsAt && now >= grant.endsAt) return null;
  return { tierLevel: Math.min(grant.tierLevel, TRIAL_TIER_CEILING) };
}

/** LIMIT-fill hook'u — grant VAR MI (durumdan bağımsız)? Flag kapalıysa null
 *  (çift karanlık: sıfır iz). Doğrulayıcı fix'i: LIMIT order create'te hak
 *  DÜŞÜRMEZ; fill anında worker bu uçla "order trial gücü taşıyor mu"yu
 *  saptar — hak kalmadıysa gerçek klavye leverage'ına düşerek doldurur. */
export async function getReforgeTrialGrantForFill(
  userId: string,
): Promise<{ tierLevel: number } | null> {
  const config = await resolveConfig(userId);
  if (!config) return null;
  const grant = await prisma.userTrialGrant.findUnique({
    where: { user_trial_unique_user_kind: { userId, kind: TRIAL_KIND_REFORGE } },
  });
  if (!grant) return null;
  return { tierLevel: Math.min(grant.tierLevel, TRIAL_TIER_CEILING) };
}

/** Kullanım düşümü — ÇAĞIRANIN transaction'ı içinde. Koşullu updateMany:
 *  yarışta iki istek aynı hakkı düşemez (quest claimedAt-null deseni). */
export async function consumeReforgeTrialUseTx(
  tx: TxOnly,
  userId: string,
  now: Date = new Date(),
): Promise<void> {
  const res = await tx.userTrialGrant.updateMany({
    where: {
      userId,
      kind: TRIAL_KIND_REFORGE,
      usesRemaining: { gt: 0 },
      OR: [{ endsAt: null }, { endsAt: { gt: now } }],
    },
    data: { usesRemaining: { decrement: 1 } },
  });
  if (res.count !== 1) {
    throw new HttpError(409, 'Reforge Trial is exhausted.', undefined, 'TRIAL_EXHAUSTED');
  }
  // Son hak tükendiyse tamamlanma damgası (offer-engine segment sinyali).
  await tx.userTrialGrant.updateMany({
    where: { userId, kind: TRIAL_KIND_REFORGE, usesRemaining: 0, completedAt: null },
    data: { completedAt: now },
  });
}

export interface ReforgeTrialStatus {
  available: boolean;
  serverNow: string;
  eligible: boolean;
  started: boolean;
  active: boolean;
  completed: boolean;
  pathOpen: boolean;
  tierLevel?: number;
  leverage?: number;
  tierLabel?: string;
  usesTotal?: number;
  usesRemaining?: number;
  endsAt?: string | null;
}

export async function getReforgeTrialStatus(
  userId: string,
  now: Date = new Date(),
): Promise<ReforgeTrialStatus> {
  const serverNow = now.toISOString();
  const config = await resolveConfig(userId);
  if (!config) {
    return {
      available: false,
      serverNow,
      eligible: false,
      started: false,
      active: false,
      completed: false,
      pathOpen: false,
    };
  }
  const [grant, bestLevel] = await Promise.all([
    prisma.userTrialGrant.findUnique({
      where: { user_trial_unique_user_kind: { userId, kind: TRIAL_KIND_REFORGE } },
    }),
    bestKeyboardLevel(userId),
  ]);
  // Doğrulayıcı fix'i — LAZY completedAt damgası: zaman penceresi dolduysa
  // (kullanım bitmese de) idempotent update ile completedAt = endsAt yazılır.
  // Zaman-penceresi dolumu da offer-engine 'trial bitti' segment sinyalini üretir.
  if (grant && grant.completedAt == null && grant.endsAt != null && now >= grant.endsAt) {
    await prisma.userTrialGrant.updateMany({
      where: { id: grant.id, completedAt: null },
      data: { completedAt: grant.endsAt },
    });
    grant.completedAt = grant.endsAt;
  }
  const started = grant != null;
  const active =
    !!grant && grant.usesRemaining > 0 && (!grant.endsAt || now < grant.endsAt);
  const completed = started && !active;
  const tierLevel = Math.min(grant?.tierLevel ?? config.tierLevel, TRIAL_TIER_CEILING);
  return {
    available: true,
    serverNow,
    /** Başlatabilir: henüz başlamamış + en iyi klavyesi tadın altında. */
    eligible: !started && bestLevel < config.tierLevel,
    started,
    active,
    completed,
    /** SAHİPLİK YOLU açık: tamamladı ve tadı henüz kazanmadı (iOS sessiz köprü;
     *  kullanıcı tier'ı gerçekten kazanınca kendiliğinden söner). */
    pathOpen: completed && bestLevel < tierLevel,
    tierLevel,
    leverage: tierLevel + 1,
    tierLabel: tierLabelOf(tierLevel),
    usesTotal: grant?.usesTotal ?? config.usesTotal,
    usesRemaining: grant?.usesRemaining ?? config.usesTotal,
    endsAt: grant?.endsAt?.toISOString() ?? null,
  };
}

/** İdempotent başlatma — @@unique([userId, kind]); çift istek zararsız. */
export async function startReforgeTrial(
  userId: string,
  now: Date = new Date(),
): Promise<ReforgeTrialStatus> {
  const config = await resolveConfig(userId);
  if (!config) {
    throw new HttpError(403, 'Reforge Trial is not available.', undefined, 'TRIAL_UNAVAILABLE');
  }

  const existing = await prisma.userTrialGrant.findUnique({
    where: { user_trial_unique_user_kind: { userId, kind: TRIAL_KIND_REFORGE } },
  });
  if (existing) return getReforgeTrialStatus(userId, now); // idempotent — hata değil

  const bestLevel = await bestKeyboardLevel(userId);
  if (bestLevel >= config.tierLevel) {
    throw new HttpError(
      409,
      'Your Keyboard already reaches this tier.',
      undefined,
      'TRIAL_ALREADY_OWNED',
    );
  }

  // Dürüst pencere — BİR KEZ yazılır, asla uzatılmaz (default: pencere yok).
  const endsAt =
    config.windowHours != null
      ? new Date(now.getTime() + config.windowHours * 60 * 60 * 1000)
      : null;

  try {
    await prisma.$transaction(async tx => {
      const grant = await tx.userTrialGrant.create({
        data: {
          userId,
          kind: TRIAL_KIND_REFORGE,
          tierLevel: config.tierLevel,
          usesTotal: config.usesTotal,
          usesRemaining: config.usesTotal,
          startedAt: now,
          endsAt,
        },
      });
      // Audit kaydı — currency YOK (deltaGold 0, P1X 0): P1X-satılmaz
      // invariantı dokunulmadan korunur; kayıt idempotency+KPI içindir.
      const mutation = await applyMutationTx(tx, {
        userId,
        kind: 'TRIAL_GRANT',
        source: 'SYSTEM',
        deltaGold: 0,
        idempotencyKey: `trial:reforge:${userId}`,
        refId: grant.id,
        description: `Reforge Trial start — tier ${config.tierLevel}, uses ${config.usesTotal}`,
      });
      await tx.userTrialGrant.update({
        where: { id: grant.id },
        data: { mutationId: mutation.mutationId },
      });
    });
  } catch (err) {
    // P2002 = eş-zamanlı ikinci start yarışı — idempotent davran.
    if ((err as { code?: string })?.code !== 'P2002') throw err;
  }
  logger.info('trial.reforge.started', {
    userId,
    tierLevel: config.tierLevel,
    usesTotal: config.usesTotal,
  });
  return getReforgeTrialStatus(userId, now);
}
