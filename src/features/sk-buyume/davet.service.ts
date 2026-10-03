/**
 * DAVET — kod, kabul, aşama, ödül (M3-E, 2026-09-28, dal `sk-m3-buyume`)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Sözleşme: M3-MIMARI-NOTU §4.1 `sk-buyume` · DURUM.md "M3-E" tablosu; alan
 * alan `tests/sk/sk-buyume.test.ts` I1–I6. Kural `davet.rules.ts`.
 *
 *  · "BAĞLI" TEK TANIM (KARAR 36, 2026-10-02): `sk-ilerleme/hesap.ts` —
 *    Apple/Google token kanıtı. Modülün eski kendi tanımı (CH
 *    `isRewardEligible`, e-postayı bağlı sayıyordu) bırakıldı.
 *  · KOD YALNIZ BAĞLI HESABA: misafir ve e-posta hesabı kod alamaz
 *    (`linkRequired: true`). Gerekçe: misafir hesap da e-posta da bedavadır,
 *    davet ödülü onlardan toplanırsa sınırsız basılır.
 *  · KABUL misafire AÇIK (davetli uygulamayı yeni kurmuştur); bir hesap
 *    ömründe BİR davet kabul eder, kendi kodunu kabul edemez (409 INVITE_SELF).
 *  · AŞAMA olgudan: JOINED = davetli hesabı bağlı (tek tanım; `joinedAt` =
 *    `SkWallet.connectedAt`, kabulden önceye düşmez), PLAYING = bağlı davetli
 *    kabulden SONRA gerçek ilk oyununu oynadı
 *    (`ilkOyunAni`: arcade girişi · strike · pozisyon). Saat uydurulmaz
 *    (prototipin `inviteStage` demo zamanları GİRMEZ).
 *  · ÖDÜL YALNIZ PLAYING'de, iki tarafa 100'er gold, ekonomi geçidinden BİR
 *    KEZ (`sk-invite-reward:<id>:{inviter,invitee}`); ödeme/IAP şartı YOK (D10).
 *  · İlerletme tembel (iki tarafın okuması) + zamanlayıcı (`sk.buyume.tick`);
 *    ikisi yarışırsa koşullu güncelleme tek kazanan bırakır.
 *
 * Saat: her yazma enjekte `now`; testler saati verir.
 */
import { NotificationTopic, Prisma, SkDavetAsamasi } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { applyMutationTx } from '../memoryCore/economy.service';
import { sendNotificationEvent } from '../notification/notification.queue';
import { BAGLI_SECIMI, bagliMi, bagliSatir } from '../sk-ilerleme/hesap';
import {
  DAVET_ODULU,
  davetAsamasi,
  davetBaglantisi,
  davetKodu,
  ileriAsama,
  kodBicimiGecerli,
} from './davet.rules';
import { ikiDilde, sayiMetni } from '../sk-cekirdek/sayi.rules';

export const ODUL_ANAHTARI = (inviteId: string, taraf: 'inviter' | 'invitee') =>
  `sk-invite-reward:${inviteId}:${taraf}`;

/** PLAYING'i açan gerçek oyun kayıtları — başka kaynak eklenirse burada ve I4'te. */
export const OYUN_KAYNAKLARI = ['SkArcadeEntry.createdAt', 'SkStrike.openedAt', 'ActiveMission.openedAt'] as const;

type DavetSatiri = Prisma.SkInviteGetPayload<object>;

export interface DavetKalemi {
  id: string;
  username: string | null;
  stage: SkDavetAsamasi;
  acceptedAt: string;
  joinedAt: string | null;
  playedAt: string | null;
  rewardedAt: string | null;
  goldEarned: number;
}

export interface DavetDurumu {
  code: string | null;
  link: string | null;
  /** Bağlı olmayan (misafir · e-posta) hesap kod alamaz; önce Apple/Google bağlanır. */
  linkRequired: boolean;
  reward: { inviterGold: number; inviteeGold: number; stage: 'PLAYING' };
  invites: DavetKalemi[];
  totals: { SENT: number; JOINED: number; PLAYING: number; goldEarned: number };
  invitedBy: { username: string | null; stage: SkDavetAsamasi; rewardedAt: string | null; goldEarned: number } | null;
}

export interface DavetKabulu {
  id: string;
  stage: SkDavetAsamasi;
  inviter: { username: string | null };
}

async function hesap(uid: string) {
  const u = await prisma.user.findUnique({ where: { id: uid }, select: { id: true } });
  if (!u) throw new HttpError(409, 'Create the account first', undefined, 'ACCOUNT_REQUIRED');
  return u;
}

/** Kodu okur; yoksa doğurur. Çakışmada (iki kimlik aynı koda) sonraki türev denenir. */
export async function kodunuAl(uid: string): Promise<string> {
  const var_ = await prisma.skInviteCode.findUnique({ where: { userId: uid }, select: { code: true } });
  if (var_) return var_.code;
  for (let deneme = 0; deneme < 4; deneme++) {
    const code = davetKodu(uid, deneme);
    const r = await prisma.skInviteCode.createMany({ data: [{ userId: uid, code }], skipDuplicates: true });
    if (r.count === 1) return code;
    // Ya aynı kullanıcı eşzamanlı yazdı (satır onun) ya da kod başkasının.
    const sahip = await prisma.skInviteCode.findUnique({ where: { userId: uid }, select: { code: true } });
    if (sahip) return sahip.code;
  }
  throw new HttpError(503, 'Invite code could not be issued', undefined, 'INVITE_CODE_UNAVAILABLE');
}

/** Davetlinin `since`ten sonraki ilk gerçek oyununun anı; yoksa null. */
export async function ilkOyunAni(uid: string, since: Date): Promise<Date | null> {
  const [arcade, strike, pozisyon] = await Promise.all([
    prisma.skArcadeEntry.findFirst({
      where: { userId: uid, createdAt: { gte: since } },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    }),
    prisma.skStrike.findFirst({
      where: { userId: uid, openedAt: { gte: since } },
      orderBy: { openedAt: 'asc' },
      select: { openedAt: true },
    }),
    prisma.activeMission.findFirst({
      where: { userId: uid, openedAt: { gte: since } },
      orderBy: { openedAt: 'asc' },
      select: { openedAt: true },
    }),
  ]);
  const anlar = [arcade?.createdAt, strike?.openedAt, pozisyon?.openedAt].filter((d): d is Date => d != null);
  if (anlar.length === 0) return null;
  return new Date(Math.min(...anlar.map((d) => d.getTime())));
}

/**
 * Bir davet satırını olgulara göre ilerletir; PLAYING'e ilk varışta ödülü
 * öder. Döner: ödül bu çağrıda ödendi mi.
 */
async function ilerlet(satir: DavetSatiri, now: Date): Promise<boolean> {
  if (satir.stage === 'PLAYING' && satir.rewardedAt) return false;
  // KARAR 36: davet altını yalnız tek tanımla bağlı davetliye.
  const cuzdan = await prisma.skWallet.findUnique({ where: { userId: satir.inviteeId }, select: BAGLI_SECIMI });
  const bagli = bagliSatir(cuzdan);
  const oyun = bagli ? await ilkOyunAni(satir.inviteeId, satir.acceptedAt) : null;
  const hedef = ileriAsama(
    satir.stage,
    davetAsamasi({ hesapBagli: bagli, kabulAni: satir.acceptedAt.getTime(), ilkOyunAni: oyun?.getTime() ?? null }),
  );
  if (hedef === satir.stage && hedef !== 'PLAYING') return false;

  // Bağlanma anı gerçek: kabulden sonra bağlandıysa `connectedAt`, önce
  // bağlıydıysa kabul anı. Kabulden önceye düşmez.
  const baglanma = cuzdan?.connectedAt && cuzdan.connectedAt > satir.acceptedAt ? cuzdan.connectedAt : satir.acceptedAt;

  const odendi = await prisma.$transaction(async (tx) => {
    // Koşullu geçiş: aynı satırı iki süreç ilerletirse yalnız biri yazar.
    const r = await tx.skInvite.updateMany({
      where: { id: satir.id, stage: satir.stage, rewardedAt: null },
      data: {
        stage: hedef,
        joinedAt: satir.joinedAt ?? baglanma,
        ...(hedef === 'PLAYING' ? { playedAt: oyun, rewardedAt: now } : {}),
      },
    });
    if (r.count === 0 || hedef !== 'PLAYING') return false;
    for (const [taraf, userId, gold] of [
      ['inviter', satir.inviterId, DAVET_ODULU.davetEden],
      ['invitee', satir.inviteeId, DAVET_ODULU.davetli],
    ] as const) {
      await applyMutationTx(tx, {
        userId,
        kind: 'SK_INVITE_REWARD',
        source: 'GAMEPLAY',
        deltaGold: gold,
        idempotencyKey: ODUL_ANAHTARI(satir.id, taraf),
        refId: satir.id,
        description: `SK invite reward (${taraf}) — invitee's first real game`,
      });
    }
    return true;
  });

  if (odendi) {
    logger.info('sk.invite.rewarded', { inviteId: satir.id, inviterId: satir.inviterId, inviteeId: satir.inviteeId });
    sendNotificationEvent({
      userId: satir.inviterId,
      topic: NotificationTopic.SOCIAL,
      templateKey: 'sk_invite_playing',
      data: { gold: ikiDilde(dil => sayiMetni(DAVET_ODULU.davetEden, dil)) },
    }).catch((error) => logger.error('sk.invite.notify_failed', { inviteId: satir.id, error: String(error) }));
  }
  return odendi;
}

/**
 * Bekleyen davetleri ilerletir. `userId` verilirse yalnız onun davet ettiği
 * ve onu davet eden satırlar; verilmezse (zamanlayıcı) en eski `limit` satır.
 */
export async function davetleriIlerlet(now: Date, userId?: string, limit = 200): Promise<{ bakilan: number; odenen: number }> {
  const bekleyen = await prisma.skInvite.findMany({
    where: {
      rewardedAt: null,
      ...(userId ? { OR: [{ inviterId: userId }, { inviteeId: userId }] } : {}),
    },
    orderBy: { acceptedAt: 'asc' },
    take: limit,
  });
  let odenen = 0;
  for (const s of bekleyen) {
    try {
      if (await ilerlet(s, now)) odenen++;
    } catch (error) {
      // Bir satırın hatası ötekileri durdurmaz ama "başarılı" da sayılmaz.
      logger.error('sk.invite.advance_failed', { inviteId: s.id, error: String(error) });
      if (userId) throw error;
    }
  }
  return { bakilan: bekleyen.length, odenen };
}

const iso = (d: Date | null) => d?.toISOString() ?? null;
const kazanc = (s: { rewardedAt: Date | null }, gold: number) => (s.rewardedAt ? gold : 0);

export async function davetDurumu(uid: string, now: Date = new Date()): Promise<DavetDurumu> {
  await hesap(uid);
  await davetleriIlerlet(now, uid);

  const bagli = await bagliMi(uid);
  const code = bagli ? await kodunuAl(uid) : null;

  const [satirlar, sayim, beniDavetEden] = await Promise.all([
    prisma.skInvite.findMany({
      where: { inviterId: uid },
      orderBy: { acceptedAt: 'desc' },
      take: 100,
      include: { invitee: { select: { username: true } } },
    }),
    prisma.skInvite.groupBy({ by: ['stage'], where: { inviterId: uid }, _count: { _all: true } }),
    prisma.skInvite.findUnique({
      where: { inviteeId: uid },
      include: { inviter: { select: { username: true } } },
    }),
  ]);
  const odenmis = await prisma.skInvite.count({ where: { inviterId: uid, rewardedAt: { not: null } } });

  const totals = { SENT: 0, JOINED: 0, PLAYING: 0, goldEarned: odenmis * DAVET_ODULU.davetEden };
  for (const g of sayim) totals[g.stage] = g._count._all;

  return {
    code,
    link: code ? davetBaglantisi(code) : null,
    linkRequired: !bagli,
    reward: { inviterGold: DAVET_ODULU.davetEden, inviteeGold: DAVET_ODULU.davetli, stage: 'PLAYING' },
    invites: satirlar.map((s) => ({
      id: s.id,
      username: s.invitee?.username ?? null,
      stage: s.stage,
      acceptedAt: s.acceptedAt.toISOString(),
      joinedAt: iso(s.joinedAt),
      playedAt: iso(s.playedAt),
      rewardedAt: iso(s.rewardedAt),
      goldEarned: kazanc(s, DAVET_ODULU.davetEden),
    })),
    totals,
    invitedBy: beniDavetEden
      ? {
          username: beniDavetEden.inviter?.username ?? null,
          stage: beniDavetEden.stage,
          rewardedAt: iso(beniDavetEden.rewardedAt),
          goldEarned: kazanc(beniDavetEden, DAVET_ODULU.davetli),
        }
      : null,
  };
}

export async function davetKabul(uid: string, kod: string, now: Date = new Date()): Promise<DavetKabulu> {
  if (!kodBicimiGecerli(kod)) {
    throw new HttpError(400, 'Invite code must be 8 base58 characters', undefined, 'INVITE_CODE_INVALID');
  }
  await hesap(uid);
  const sahip = await prisma.skInviteCode.findUnique({
    where: { code: kod },
    select: { userId: true, user: { select: { username: true } } },
  });
  if (!sahip) throw new HttpError(404, 'Invite code not found', undefined, 'INVITE_NOT_FOUND');
  if (sahip.userId === uid) throw new HttpError(409, 'You cannot accept your own invite', undefined, 'INVITE_SELF');

  // Bir hesap ömründe bir davet: tekil `inviteeId` yarışı da keser.
  const r = await prisma.skInvite.createMany({
    data: [{ code: kod, inviterId: sahip.userId, inviteeId: uid, acceptedAt: now, stage: 'SENT' }],
    skipDuplicates: true,
  });
  if (r.count === 0) throw new HttpError(409, 'An invite was already accepted', undefined, 'ALREADY_INVITED');

  await davetleriIlerlet(now, uid);
  const satir = await prisma.skInvite.findUniqueOrThrow({ where: { inviteeId: uid } });
  logger.info('sk.invite.accepted', { inviteId: satir.id, inviterId: sahip.userId, inviteeId: uid });
  return { id: satir.id, stage: satir.stage, inviter: { username: sahip.user?.username ?? null } };
}
