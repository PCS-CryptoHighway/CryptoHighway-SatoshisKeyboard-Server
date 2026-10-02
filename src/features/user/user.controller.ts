import { AuthRequest } from '../../core/types/request';
import prisma from '../../core/config/db';
import { NextFunction, Response } from 'express';
import {
  createUser,
  getUser,
  updateUser,
  deleteUser,
  getUserMemoryCore,
  listUsers,
} from './user.service';
import { exportUserData } from './data-export.service';
import { listItemRequestSchema } from '../../core/types/schema';
import { toCreateCommand, toUpdateCommand, assertAdult } from './user.mapper';
import { guestBirthDateOptional } from './user.schema';
import {
  getUserActiveSubscription,
  getUserSubscriptions,
} from '../subscription/subscription.service';
import { delCache, getCache } from '../../core/services/redis.service';
import { getPreVerifiedKey } from '../../utils/redisKey';
import admin from '../../core/config/firebase';
import { HttpError } from '../../core/types/error';
import { createGuestUser, linkGuestAccount } from './guest.service';
import { chBaglamaKancasi, yeniHesapKancasi } from '../sk-cuzdan/cuzdan.service';
import { getIdentityClaim, claimIdentity } from './identity-claim.service';
import {
  purchaseShowcaseSlot,
  purchaseNameColor,
  NAME_COLOR_PALETTE,
  SHOWCASE_SLOT_PRICE_GOLD,
  NAME_COLOR_PRICE_GOLD,
  SHOWCASE_MAX_BONUS,
  showcaseSlotsFor,
} from './cosmetic-purchase.service';
import logger from '../../core/config/logger';
import {
  rekorlariOku,
  yuksekSuIsaretiYaz,
  gecerliRekorAnahtari,
  sunucuMuhurluMu,
} from './user-record.service';

/** Kimliği doğrulanmış kullanıcıyı oluşturur. */
export async function createUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const email = req.user!.email;
    // İşaret VARSA bu e-postanın sahibi, kod onayında posta kutusunu kanıtladı.
    // Kanıtın kendisi budur; jetondaki `email_verified` iddiası değildir.
    let emailProvenByPreVerify = false;
    // İşaret ANCAK Firebase tarafı da yazıldıysa tüketilir. Yazılamadıysa
    // işaret yerinde kalır: `POST /users` artık idempotent olduğu için (tekrar
    // denemede 200 + mevcut kayıt) bir sonraki deneme aynı kanıtı yeniden
    // uygular. Kanıtı yakıp kullanıcıyı doğrulanmamış bırakmaktan iyidir.
    let preVerifiedKey: string | null = null;
    if (email) {
      try {
        // Anahtar TEK yerden üretilir: burada Firebase jetonundan gelen
        // e-posta, yazan tarafta ise istek gövdesindeki e-posta kullanılıyor.
        // Yazım farkı sessizce emailVerified atlanmasına yol açardı.
        const key = getPreVerifiedKey(email);
        const preVerified = await getCache<string>(key);
        if (preVerified) {
          emailProvenByPreVerify = true;
          await admin.auth().updateUser(req.user!.uid, { emailVerified: true });
          preVerifiedKey = key;
        }
      } catch (error) {
        logger.warn('user.create.preverify.cache.unavailable', {
          email,
          error: String((error as Error)?.message ?? error),
        });
      }
    }
    const command = toCreateCommand(req);
    // KAYITTAKİ `isVerified` ARTIK GERÇEĞİ SÖYLER.
    //
    // Jetondaki `email_verified` iddiası bu noktada KAÇINILMAZ OLARAK eskidir:
    // jeton, hesap açılırken (yani `emailVerified` yazılmadan önce) üretilir ve
    // bu istek boyunca tazelenmez. Sonuç: doğrulamayı tamamlamış kullanıcının
    // satırı bile `isVerified=false` doğuyordu. Elimizde tüketilmemiş bir
    // pre-verify işareti varken doğru cevap bellidir — kayıt yalanla doğmasın.
    if (emailProvenByPreVerify) {
      command.isVerified = true;
    }
    // `created` YALNIZCA durum kodunu seçmek içindir; gövde şekli değişmez
    // (`{ data }`). 201 = kayıt bu istekte doğdu, 200 = kayıt zaten vardı ve
    // bu bir TEKRAR denemedir. İstemci her iki durumu da başarı sayar
    // (APIClient 200..<300 kabul eder), böylece düşen bir ilk istek kullanıcıyı
    // kapıda bırakmaz.
    const { data, created } = await createUser(command);
    // SK KARAR 36 (h.34): Apple/Google ile doğan kalıcı hesap SK'de bağlı doğar +
    // başlangıç paketini alır (sheet ile aynı tek fonksiyon); e-posta/şifre kaydı
    // almaz. Hesap başına bir kez, `/sk/wallet` kapısının arkasında (kapalıyken no-op).
    await yeniHesapKancasi({
      uid: req.user!.uid,
      email: req.user!.email ?? null,
      emailVerified: req.user!.email_verified === true,
      signInProvider: req.user!.firebase?.sign_in_provider ?? null,
      identities: (req.user!.firebase?.identities as Record<string, unknown> | undefined) ?? null,
    });
    // İŞARET ANCAK KAYIT DOĞDUKTAN SONRA TÜKETİLİR.
    //
    // Eskiden işaret, `toCreateCommand` ve `createUser` çalışmadan ÖNCE
    // siliniyordu; oysa ikisi de reddedebilir (doğum tarihi eksik, yaş kapısı,
    // kullanıcı adı çakışması, DB hatası). Kullanıcı hatasını düzeltip tekrar
    // denediğinde kanıtı çoktan yakılmış oluyor ve doğrulanmamış olarak
    // doğuyordu. Kanıt, işini bitirene kadar durur.
    if (emailProvenByPreVerify && preVerifiedKey) {
      try {
        await delCache(preVerifiedKey);
      } catch (error) {
        // Silinemezse zararı yok: işaret kendi TTL'iyle ölür ve tekrar
        // kullanılsa bile aynı sonucu üretir (idempotent).
        logger.warn('user.create.preverify.cleanup_failed', {
          email,
          error: String((error as Error)?.message ?? error),
        });
      }
    }
    res.status(created ? 201 : 200).json({ data });
  } catch (error) {
    next(error);
  }
}

/**
 * MİSAFİR S3 (§2.1) — anonim oturumdan misafir oyuncu yaratır. Kod adı
 * sunucudan; flag kapalıyken 403 GUEST_DISABLED (karanlık doğar).
 */
export async function createGuestUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const tokenUser = req.user;
    if (!tokenUser) throw new HttpError(401, 'Unauthorized');
    const { platform, birthDate } = req.body;
    // M6 · S-web-1: WEB misafiri doğum tarihsiz doğabilir; kapı bağlamada.
    const parsedBirthDate = guestBirthDateOptional(platform, birthDate) ? null : assertAdult(birthDate);
    const { data, created } = await createGuestUser({
      uid: tokenUser.uid,
      tokenEmail: tokenUser.email ?? null,
      provider: tokenUser.firebase?.sign_in_provider ?? 'anonymous',
      platform,
      birthDate: parsedBirthDate,
    });
    // POST /users sözleşmesiyle aynı: 201 = doğdu, 200 = idempotent tekrar.
    res.status(created ? 201 : 200).json({ data });
  } catch (error) {
    next(error);
  }
}

/**
 * MİSAFİR S3 (§2.2) — misafiri kalıcı kimliğe bağlar. Gövdesiz: her şey
 * TOKEN'dan okunur; atomik updateMany tek-geçiş garantisi verir.
 */
export async function linkGuestAccountHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const tokenUser = req.user;
    if (!tokenUser) throw new HttpError(401, 'Unauthorized');
    const result = await linkGuestAccount({
      uid: tokenUser.uid,
      tokenEmail: tokenUser.email ?? null,
      emailVerified: tokenUser.email_verified === true,
      provider: tokenUser.firebase?.sign_in_provider ?? 'password',
      identities: (tokenUser.firebase?.identities as Record<string, string[]> | undefined) ?? null,
      // M6 · S-web-1: yalnız doğum tarihsiz (WEB) misafirde okunur.
      birthDate: req.body?.birthDate,
    });
    // SK KARAR 36 (h.34): token Apple/Google'ı kanıtlıyorsa SK bağlaması +
    // başlangıç paketi burada da yazılır (sheet ile aynı tek fonksiyon); e-posta
    // (OTP) bağlaması paket almaz. `/sk/wallet` kapısının arkasında (kapalıyken no-op).
    await chBaglamaKancasi({
      uid: tokenUser.uid,
      email: tokenUser.email ?? null,
      emailVerified: tokenUser.email_verified === true,
      signInProvider: tokenUser.firebase?.sign_in_provider ?? null,
      identities: (tokenUser.firebase?.identities as Record<string, unknown> | undefined) ?? null,
    });
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * MİSAFİR S4 (§2.3) — isim töreni durumu. Flag kapalıyken { enabled:false }
 * dışında hiçbir bilgi sızmaz (daily-return deseni).
 */
export async function getIdentityClaimHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const tokenUser = req.user;
    if (!tokenUser) throw new HttpError(401, 'Unauthorized');
    const data = await getIdentityClaim(tokenUser.uid);
    res.status(200).json({ data });
  } catch (error) {
    next(error);
  }
}

/**
 * MİSAFİR S4 (§2.3) — isim töreni talebi: ilk isim tanıkla bedava,
 * sonrakiler Gold bedelli. Doğrulama serviste (ortak usernameSchema).
 */
export async function claimIdentityHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const tokenUser = req.user;
    if (!tokenUser) throw new HttpError(401, 'Unauthorized');
    const data = await claimIdentity(tokenUser.uid, req.body?.username);
    res.status(200).json({ data });
  } catch (error) {
    next(error);
  }
}

/**
 * [52] — KOZMETİK VİTRİN (fiyatlar + mevcut durum). Salt-okur.
 *
 * Fiyat ve palet SUNUCUDAN gelir; istemci sabit yazmaz. Aksi hâlde fiyat iki
 * yerde yaşar ve biri değişince öteki yalan söyler — bu deponun kayıtlı
 * "ekranda 7.500, Apple'da 5.000" kusurunun aynısı.
 */
export async function getCosmeticCatalogHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const tokenUser = req.user;
    if (!tokenUser) throw new HttpError(401, 'Unauthorized');
    const u = await prisma.user.findUnique({
      where: { id: tokenUser.uid },
      select: { showcaseSlotBonus: true, nameColor: true },
    });
    if (!u) throw new HttpError(404, 'User not found');
    res.status(200).json({
      data: {
        showcase: {
          slots: showcaseSlotsFor(u.showcaseSlotBonus),
          bonus: u.showcaseSlotBonus,
          maxBonus: SHOWCASE_MAX_BONUS,
          nextPriceGold: u.showcaseSlotBonus >= SHOWCASE_MAX_BONUS ? null : SHOWCASE_SLOT_PRICE_GOLD,
        },
        nameColor: {
          current: u.nameColor,
          palette: NAME_COLOR_PALETTE,
          priceGold: NAME_COLOR_PRICE_GOLD,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

/** [52] — Vitrin slotu +1 (Gold). */
export async function purchaseShowcaseSlotHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const tokenUser = req.user;
    if (!tokenUser) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await purchaseShowcaseSlot(tokenUser.uid) });
  } catch (error) {
    next(error);
  }
}

/** [52] — İsim rengi (Gold). */
export async function purchaseNameColorHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const tokenUser = req.user;
    if (!tokenUser) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await purchaseNameColor(tokenUser.uid, req.body?.color) });
  } catch (error) {
    next(error);
  }
}

/** Kimliği doğrulanmış kullanıcıyı günceller. */
export async function updateUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const command = toUpdateCommand(req);
    const user = await updateUser(command);
    res.status(201).json(user);
  } catch (error) {
    next(error);
  }
}

/** Kimliği doğrulanmış kullanıcıyı siler. */
export async function deleteUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { id: userId } = req.params;
    await deleteUser(userId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

/** Kimliği doğrulanmış kullanıcıyı getirir. */
export async function getUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { id: userId } = req.params;
    const user = await getUser(userId);
    res.status(200).json(user);
  } catch (error) {
    next(error);
  }
}

/** Kullanıcının cüzdanını getirir. */
export async function getUserMemoryCoreHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { id: userId } = req.params;
    const memoryCore = await getUserMemoryCore(userId);
    res.status(200).json(memoryCore);
  } catch (error) {
    next(error);
  }
}

/** Kullanıcıları listeler (paged/list). */
export async function listUsersHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await listUsers(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

/** Kullanıcının aktif aboneliğini getirir. */
export async function getUserActiveSubscriptionHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id: userId } = req.params;
    const subscription = await getUserActiveSubscription(userId);
    res.status(200).json({ data: subscription });
  } catch (error) {
    next(error);
  }
}

/** Kullanıcının tüm aboneliklerini getirir. */
export async function getUserSubscriptionsHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id: userId } = req.params;
    const subscriptions = await getUserSubscriptions(userId);
    res.status(200).json({ data: subscriptions });
  } catch (error) {
    next(error);
  }
}

/**
 * `DELETE /users/me` — KENDİ hesabını sil (Apple 5.1.1(v) · GDPR m.17).
 *
 * 🔴 NEDEN AYRI UÇ: silmenin tek yolu `DELETE /users/:id` idi ve o uç
 * `requirePermission('user/DELETE', ['USER'])` arkasında — yani bir
 * KULLANICI YÖNETİMİ izni. Servis içeride zaten "kendi hesabın mı" diye
 * soruyor (self-or-admin), ama sözleşme yanlış yerde duruyordu: istemcinin
 * kendi kimliğini yola yazması ve bir yönetim izni taşıması gerekiyordu.
 *
 * Bu uç kimliği YOLDAN ALMAZ — jetondan alır. Başkasının hesabını silmek
 * yapısal olarak imkânsızdır; kapı bir kontrole değil, ADRESİN YOKLUĞUNA
 * dayanır ([[feedback_route_at_birth]]).
 */
export async function deleteMyAccountHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const tokenUser = req.user;
    if (!tokenUser) throw new HttpError(401, 'Unauthorized');
    await deleteUser(tokenUser.uid);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

/**
 * `GET /users/me/records` — tüm-zamanlar rekorlarım (20.46).
 *
 * Oyuncunun rekoru 20.33'e kadar YALNIZ telefonda duruyordu; telefon değişince
 * kayboluyordu. Bu uç, girişte istemcinin kendi yerel değerini TOHUMLAMASI için
 * vardır (`max(yerel, sunucu)`). Kimlik jetondan gelir.
 */
export async function getMyRecordsHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const tokenUser = req.user;
    if (!tokenUser) throw new HttpError(401, 'Unauthorized');
    const records = await rekorlariOku(tokenUser.uid);
    res.status(200).json({ records });
  } catch (error) {
    next(error);
  }
}

/**
 * `POST /users/me/records/seed` — 20.46 ÖNCESİ kazanılmış rekorun BİR KEZ
 * taşınması. Yalnız YÜKSELTİR (`GREATEST`), asla düşürmez; anahtar kümesi
 * KAPALI; `source='client'` damgalanır ki "kaçı gerçekten ölçüldü" sayılabilsin.
 *
 * ⚠ NEDEN İSTEMCİYE GÜVENİLİYOR: bu defter EKONOMİ ÜRETMEZ — ödül/fiyat/sıralama
 * yok, sıralama sunucunun kendi çiğ APS'sidir. Alternatif, mevcut HER oyuncunun
 * kazandığı geçmişi silmekti. Yeni rekorlar bu uçtan DEĞİL, koşunun kendi
 * ölçümünden (`source='server'`) doğar.
 */
export async function seedMyRecordsHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const tokenUser = req.user;
    if (!tokenUser) throw new HttpError(401, 'Unauthorized');
    const gelen = (req.body ?? {}) as Record<string, unknown>;
    const yazilan: Record<string, string> = {};
    const reddedilen: string[] = [];
    for (const [anahtar, deger] of Object.entries(gelen)) {
      if (!gecerliRekorAnahtari(anahtar)) continue;      // kapalı küme
      if (typeof deger !== 'string') continue;
      // 🔴 MÜHÜRLÜ ANAHTAR İSTEMCİDEN GELMEZ. Yazım fonksiyonu da reddediyor
      //    (asıl kapı orada); burada ÖNCEDEN elenmesinin sebebi tek bir
      //    mühürlü anahtarın atılan bir hatayla TÜM tohumlamayı düşürmesini
      //    engellemek — meşru rekorlar bir yemin denemesi yüzünden kaybolmaz.
      //    Ve deneme SESSİZ kalmaz: reddedilenler cevapta adıyla döner.
      if (sunucuMuhurluMu(anahtar)) {
        reddedilen.push(anahtar);
        logger.warn('rekor.muhurlu_anahtar_istemciden', { userId: tokenUser.uid, anahtar });
        continue;
      }
      const sonuc = await yuksekSuIsaretiYaz(tokenUser.uid, anahtar, deger, 'client');
      if (sonuc) yazilan[anahtar] = sonuc;
    }
    const records = await rekorlariOku(tokenUser.uid);
    res.status(200).json({ records, yazilan, reddedilen });
  } catch (error) {
    next(error);
  }
}

/**
 * `GET /users/me/export` — verilerimin bir kopyası (GDPR m.20 · KVKK m.11).
 *
 * Gizlilik Politikası §10 taşınabilirliği VAAT EDİYOR; bu uç o vaadin
 * karşılığıdır. Kimlik jetondan gelir — başkasının verisini istemenin
 * adresi yoktur.
 */
export async function exportMyDataHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const tokenUser = req.user;
    if (!tokenUser) throw new HttpError(401, 'Unauthorized');
    const data = await exportUserData(tokenUser.uid);
    // Dosya olarak inmesi istenirse istemci `Content-Disposition`ı kullanır;
    // gövde her hâlde JSON — makine-okunur biçim m.20'nin şartıdır.
    res.setHeader('Content-Disposition', 'attachment; filename="cryptohighway-my-data.json"');
    res.status(200).json({ data });
  } catch (error) {
    next(error);
  }
}
