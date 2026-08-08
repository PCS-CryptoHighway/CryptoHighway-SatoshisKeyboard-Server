/**
 * MİSAFİR S3 — YARATILIŞ + BAĞLAMA (MISAFIR_GIRIS_TASARIM §2.1 + §2.2).
 * KARANLIK DOĞAR: GUEST_ENABLED kapalı → 403 GUEST_DISABLED; üretimde etkisiz.
 *
 * Yaratılış sözleşmesi (§2.1):
 *  - Yalnız ANONİM oturum (token'da email VARSA 400) — misafir satırı ancak
 *    anonim kimlik üstüne açılır.
 *  - Yaş kapısı paylaşılan assertAdult (tek 17 eşiği kuralı).
 *  - Kod adını SUNUCU üretir (K4); P2002 → yeni ad → yeniden dene (max 5) —
 *    kullanıcı hiçbir çakışma hatası görmez.
 *  - createUser gövdesinin aynısı: USER rolü + MemoryCore → misafir TAM
 *    oyuncudur (LFA/Terminal/vitrin açık); kapalı olan yalnız para+ödül
 *    (S2 kapıları).
 *  - Reward: USER_CREATED eventi atılır; handleUserCreated misafirde kampanya
 *    açar (per-user, kontenjansız — R2 doğrulandı) ama first-N ve early-user
 *    kontenjan yollarını ATLAR — o ikisi ancak bağlanınca (handleGuestLinked).
 *
 * Bağlama sözleşmesi (§2.2):
 *  - Gövdesiz; her şey TOKEN'dan okunur (email yoksa 400).
 *  - ATOMİK GEÇİŞ: updateMany({ id, isGuest: true }) — count === 1 ANCAK İLK
 *    geçişte doğrudur; çift ödül / çift huni olayı yapısal imkânsız.
 *  - E-posta başka satırdaysa: erken existsByEmail kontrolü → 409 + net mesaj
 *    (merge Faz 1'de YOK — ürün kararı).
 *  - isVerified CANLI token claim'inden yazılır (K6 onarımının başlangıcı).
 */
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { Prisma } from '@prisma/client';
import { assignRole } from '../role/role.service';
import { createMemoryCore } from '../memoryCore/memoryCore.service';
import { getDefaultAvatar } from '../avatar/avatar.service';
import { sendRewardEvent } from '../reward/reward.queue';
import { handleGuestLinked } from '../reward/reward.service';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';
import { existsByEmail } from './user.service';
import { generateGuestCodename } from './guest-codename';

const MAX_CODENAME_ATTEMPTS = 5;

export interface GuestCreateInput {
  uid: string;
  tokenEmail?: string | null;
  provider?: string | null;
  platform: 'IOS' | 'ANDROID' | 'WEB';
  birthDate: Date;
}

export async function createGuestUser(input: GuestCreateInput) {
  const flags = await evaluateFlagsForUser(input.uid);
  if (!flags.GUEST_ENABLED?.enabled) {
    throw new HttpError(403, 'Guest entry is not available', undefined, 'GUEST_DISABLED');
  }

  // Bu uç yalnız anonim oturum içindir — e-postalı token kayıt hunisine ait.
  if (input.tokenEmail) {
    throw new HttpError(400, 'This endpoint is for anonymous sessions only');
  }

  // İdempotent tekrar: satır zaten varsa aynen döner (POST /users deseni —
  // düşen ilk istek kullanıcıyı kapıda bırakmaz).
  const existing = await prisma.user.findUnique({ where: { id: input.uid } });
  if (existing) return { data: existing, created: false };

  // Kod adı: P2002 → yeni ad → yeniden dene. Kullanıcı hata GÖRMEZ.
  for (let attempt = 1; attempt <= MAX_CODENAME_ATTEMPTS; attempt++) {
    const codename = generateGuestCodename();
    try {
      const result = await prisma.$transaction(async tx => {
        const user = await tx.user.create({
          data: {
            id: input.uid,
            username: codename,
            email: null,
            isGuest: true,
            // Anonim token'da firebase.identities boş nesnedir; mevcut
            // fallback ({ email: [email] }) misafirde anlamsız olurdu.
            identities: { anonymous: [input.uid] },
            provider: input.provider ?? 'anonymous',
            platform: input.platform,
            avatarUrl: getDefaultAvatar,
            isVerified: false,
            status: 'ACTIVE',
            birthDate: input.birthDate,
          },
        });
        await assignRole({ userId: user.id, roleName: 'USER', assignedBy: user.id }, tx);
        await createMemoryCore(user.id, tx);
        return user;
      });

      // Reward eventi: kampanya misafirde de açılır; kontenjan yolları
      // handleUserCreated içindeki isGuest kapısıyla ATLANIR.
      sendRewardEvent({ type: 'USER_CREATED', userId: result.id }).catch(error => {
        logger.error('guest.create.reward.event.error', { error });
      });

      logger.info('guest.created', { userId: result.id, codename, attempt });
      return { data: result, created: true };
    } catch (error) {
      const isUsernameCollision =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002' &&
        (error.meta?.target as string[] | undefined)?.includes('username');
      if (isUsernameCollision && attempt < MAX_CODENAME_ATTEMPTS) {
        logger.info('guest.codename.collision.retry', { attempt, codename });
        continue;
      }
      throw error;
    }
  }
  // Erişilmez (loop ya döner ya fırlatır) — derleyici için.
  throw new HttpError(500, 'Codename generation failed');
}

export interface GuestLinkInput {
  uid: string;
  tokenEmail?: string | null;
  emailVerified: boolean;
  provider?: string | null;
  identities?: Record<string, string[]> | null;
}

export async function linkGuestAccount(input: GuestLinkInput) {
  if (!input.tokenEmail) {
    throw new HttpError(400, 'Linking requires an authenticated e-mail session');
  }
  const email = input.tokenEmail.trim().toLowerCase();

  // Erken ve anlaşılır 409: e-posta başka satırdaysa misafir ilerlemesi o
  // hesaba BİRLEŞTİRİLMEZ (merge Faz 1'de yok — ekonomi ledger'ı ayrı iş).
  if (await existsByEmail(email)) {
    const self = await prisma.user.findUnique({ where: { id: input.uid }, select: { email: true } });
    if (self?.email?.toLowerCase() !== email) {
      throw new HttpError(
        409,
        'This e-mail already belongs to another account',
        undefined,
        'EMAIL_TAKEN',
      );
    }
  }

  // ATOMİK GEÇİŞ — count === 1 yalnız İLK geçişte: çift ödül imkânsız.
  const res = await prisma.user.updateMany({
    where: { id: input.uid, isGuest: true },
    data: {
      email,
      identities: (input.identities && Object.keys(input.identities).length > 0
        ? input.identities
        : { email: [email] }) as Prisma.InputJsonValue,
      provider: input.provider ?? 'password',
      isVerified: input.emailVerified === true,
      isGuest: false,
      linkedAt: new Date(),
    },
  });

  if (res.count === 1) {
    // Yaratılışta atlanan iki kontenjan yolu TAM BURADA açılır.
    await handleGuestLinked(input.uid);
    logger.info('guest.linked', { userId: input.uid });
    return { linked: true, alreadyLinked: false };
  }

  // count === 0: ya zaten bağlı ya misafir değil — idempotent sessiz sonuç.
  return { linked: false, alreadyLinked: true };
}
