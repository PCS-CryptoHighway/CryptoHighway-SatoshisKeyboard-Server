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
import { getCache, delCache } from '../../core/services/redis.service';
import { getPreVerifiedKey } from '../../utils/redisKey';
import admin from '../../core/config/firebase';
import { existsByEmail } from './user.service';
import { generateGuestCodename } from './guest-codename';
import { assertAdult } from './user.mapper';

const MAX_CODENAME_ATTEMPTS = 5;

export interface GuestCreateInput {
  uid: string;
  tokenEmail?: string | null;
  provider?: string | null;
  platform: 'IOS' | 'ANDROID' | 'WEB';
  /** `null` YALNIZ WEB'de (M6 · S-web-1): yaş kapısı bağlama adımına geçer. */
  birthDate: Date | null;
}

export async function createGuestUser(input: GuestCreateInput) {
  const flags = await evaluateFlagsForUser(input.uid);
  if (!flags.GUEST_ENABLED?.enabled) {
    throw new HttpError(403, 'Guest entry is not available', undefined, 'GUEST_DISABLED');
  }
  // M6 · S-web-1 — WEB KAPSAMI: GUEST_ENABLED tek başına web'i açmaz; web
  // misafiri SK şemsiyesi + `SK_WEB_ENABLED` ister (ikisi de kapalı doğar).
  // IOS/ANDROID yolu DEĞİŞMEZ.
  if (
    input.platform === 'WEB' &&
    !(flags.SK_BOOTSTRAP_ENABLED?.enabled && flags.SK_WEB_ENABLED?.enabled)
  ) {
    throw new HttpError(403, 'Guest entry is not available', undefined, 'GUEST_DISABLED');
  }
  // Doğum tarihsiz misafir yalnız WEB'de doğar (şema da aynı kuralı taşır;
  // burası servis çağıranlarına karşı ikinci kat).
  if (input.birthDate === null && input.platform !== 'WEB') {
    throw new HttpError(400, 'birthDate is required', undefined, 'VALIDATION_ERROR');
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
  /**
   * Ham doğum tarihi (M6 · S-web-1). Yalnız doğum tarihi olmadan doğmuş
   * (WEB) misafirin bağlanmasında okunur ve ZORUNLUDUR; 17+ kapısı burada.
   */
  birthDate?: unknown;
}

export async function linkGuestAccount(input: GuestLinkInput) {
  if (!input.tokenEmail) {
    throw new HttpError(400, 'Linking requires an authenticated e-mail session');
  }
  const email = input.tokenEmail.trim().toLowerCase();

  // M6 · S-web-1 (WEB-MIMARI-NOTU §9 D8) — doğum tarihsiz doğan misafir
  // kalıcı hesaba YAŞ KAPISINDAN geçmeden bağlanamaz. Doğum tarihi olan
  // misafir (IOS/ANDROID, bugünkü herkes) için bu blok hiçbir şey yapmaz.
  let linkBirthDate: Date | undefined;
  const guestRow = await prisma.user.findUnique({
    where: { id: input.uid },
    select: { isGuest: true, birthDate: true },
  });
  if (guestRow?.isGuest && guestRow.birthDate === null) {
    if (input.birthDate === undefined || input.birthDate === null) {
      throw new HttpError(
        400,
        'Birth date is required to link this account',
        undefined,
        'BIRTH_DATE_REQUIRED',
      );
    }
    linkBirthDate = assertAdult(input.birthDate);
  }

  // B2 — KANIT ŞARTI: bağlama posta kutusuna ERİŞİM kanıtı ister. Firebase
  // linkWithCredential email_verified=false token üretir; yalnız "token'da
  // e-posta var" demek, uydurma bir dizeyle kontenjan yollarını açmak olurdu.
  // İki geçerli kanıt: (a) token email_verified=true (Apple/Google OAuth),
  // (b) bizim pre-verified işaretimiz (OTP kodu oyunda onaylandı — kayıt
  // hunisiyle AYNI mekanizma). İkisi de yoksa 403; istemci OTP akışına döner.
  let emailProven = input.emailVerified === true;
  if (!emailProven) {
    try {
      emailProven = Boolean(await getCache<string>(getPreVerifiedKey(email)));
    } catch (error) {
      logger.warn('guest.link.preverify.cache_unavailable', {
        userId: input.uid,
        error: String((error as Error)?.message ?? error),
      });
    }
  }
  if (!emailProven) {
    throw new HttpError(
      403,
      'E-mail ownership must be verified before linking',
      undefined,
      'EMAIL_PROOF_REQUIRED',
    );
  }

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
      // Kanıt yukarıda kuruldu (token claim YA DA pre-verify işareti) —
      // satır gerçeği söyler: bağlanan hesap doğrulanmış hesaptır.
      isVerified: true,
      isGuest: false,
      linkedAt: new Date(),
      ...(linkBirthDate ? { birthDate: linkBirthDate } : {}),
    },
  });

  if (res.count === 1) {
    // S7 GÜVENLİ SIRA GEREĞİ: istemci OTP+işareti LINK'TEN ÖNCE alır (aksi
    // sıra T0-8d yetim onarımının, yeni bağlanmış misafir hesabını 'orphan'
    // sanıp SİLMESİNE yol açardı). Bu yüzden linkWithCredential anında
    // Firebase emailVerified=false kalır ve SessionManager'ın e-posta kapısı
    // bağlanmış oyuncuyu içeri almaz. Kanıt burada elimizde (B2 kapısı
    // geçildi) — bayrağı SUNUCU çevirir. Hata NON-FATAL: satır yazıldı;
    // bayrak çevrilemezse oyuncu VerifyEmail yolundan (type 'signup'
    // confirm) aynı bayrağı sonradan çevirebilir.
    try {
      await admin.auth().updateUser(input.uid, { emailVerified: true });
    } catch (error) {
      logger.warn('guest.link.firebase_flag_flip_failed', {
        userId: input.uid,
        error: String((error as Error)?.message ?? error),
      });
    }
    // Yaratılışta atlanan kontenjan + kampanya yolları TAM BURADA açılır.
    await handleGuestLinked(input.uid);
    logger.info('guest.linked', { userId: input.uid });
    // İşaret ancak iş bittikten sonra tüketilir (signup'la aynı disiplin);
    // silinemezse TTL'iyle ölür — idempotent, zararsız.
    try {
      await delCache(getPreVerifiedKey(email));
    } catch { /* cache soft-dep */ }
    return { linked: true, alreadyLinked: false };
  }

  // count === 0: ya zaten bağlı ya misafir değil — idempotent sessiz sonuç.
  return { linked: false, alreadyLinked: true };
}
