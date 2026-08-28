import { ErrorCode, HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { birthDateSchema } from './user.schema';
import { CreateUserCommand, UpdateUserCommand } from './user.types';
import { assertUsernameAllowed } from './username.guard';

/** App Store 17+ derecelendirmesinin gerektirdiği asgari yaş. */
export const MIN_SIGNUP_AGE = 17;

/**
 * TAKVİM yaşı — "kaç doğum günü geçti" sorusunun cevabı.
 *
 * NEDEN BÖYLE (2026-08-05, canlı kayıt kilidi): yaş, geçen milisaniyeyi
 * `365.25 * 24 * 60 * 60 * 1000` ile bölerek hesaplanıyordu. Bir yıl her zaman
 * 365,25 gün DEĞİLDİR: 17 yıllık aralığa 4 ya da 5 artık gün düşer. 4 artık
 * günlük aralıkta (yani insanların yaklaşık yarısında) 17. doğum gününün TAM
 * sabahında geçen süre 6209 gün olur, formülün beklediği 6209,25 günün
 * altındadır — kullanıcı 16,9993 yaşında sayılıp 403 yer. Yani o gün 17
 * yaşına giren gerçek bir kullanıcı, doğru tarihi girmesine rağmen kayıt
 * olamıyordu.
 *
 * Takvim karşılaştırması bu kaymayı tamamen ortadan kaldırır: yıl farkını al,
 * doğum günü henüz gelmediyse bir eksilt. Her iki taraf da UTC bileşenleriyle
 * okunur; istemci "YYYY-MM-DD" (yani UTC gece yarısı) gönderdiği için tek
 * tutarlı okuma budur ve sunucunun saat dilimi değişse bile sonuç değişmez.
 */
export function calendarAgeInYears(birthDate: Date, now: Date): number {
  let age = now.getUTCFullYear() - birthDate.getUTCFullYear();
  const monthDelta = now.getUTCMonth() - birthDate.getUTCMonth();
  const dayDelta = now.getUTCDate() - birthDate.getUTCDate();
  // Doğum günü bu yıl HENÜZ gelmediyse yaş bir eksiktir.
  if (monthDelta < 0 || (monthDelta === 0 && dayDelta < 0)) {
    age -= 1;
  }
  return age;
}

/**
 * TEK 17+ EŞİĞİ (MİSAFİR S3, tasarım §Adım 2): ham doğum tarihini şemayla
 * doğrular + takvim yaşı MIN_SIGNUP_AGE altındaysa 403 AGE_REQUIREMENT_NOT_MET
 * fırlatır. Kayıt hunisi (toCreateCommand) ve misafir ucu (createGuestUser)
 * AYNI fonksiyonu çağırır — kopyala-yapıştır YASAK: iki ayrı eşik sessiz
 * uyum hatasıdır.
 */
export function assertAdult(rawBirthDate: unknown, now: Date = new Date()): Date {
  // `validator` yalnızca doğrular, sonucu req.body'ye geri yazmaz — değer
  // hâlâ ham metindir; tek kaynak birthDateSchema ile yeniden okunur.
  const parsed = birthDateSchema.safeParse(rawBirthDate);
  if (!parsed.success) {
    throw new HttpError(
      400,
      parsed.error.errors[0]?.message ?? 'Invalid birth date',
      undefined,
      ErrorCode.VALIDATION_ERROR,
    );
  }
  const age = calendarAgeInYears(parsed.data, now);
  if (age < MIN_SIGNUP_AGE) {
    // AYIRT EDİCİ KOD: 403'ün varsayılan kodu "INVALID_CREDENTİAL" idi, yani
    // istemci yaşı sebebiyle geri çevrilen kullanıcıya "yetkiniz yok" diyordu.
    throw new HttpError(
      403,
      `You must be at least ${MIN_SIGNUP_AGE} years old to use this app`,
      undefined,
      ErrorCode.AGE_REQUIREMENT_NOT_MET,
    );
  }
  return parsed.data;
}

/** İstekten CreateUserCommand üretir. */
export function toCreateCommand(req: AuthRequest): CreateUserCommand {
  const user = req.user;
  if (!user) throw new HttpError(401, 'Unauthorized');
  const { platform, username, avatarUrl, name, birthDate } = req.body;

  /**
   * 🔴 UGC KAPISI KAYIT ANINDA DA (2026-08-28) — yaş kapısının ikizi.
   *
   * `usernameSchema` yalnız uzunluk + karakter seti denetliyordu; küfür ve
   * rezerve `bot_` öneki YALNIZ isim töreninde sorulmuştu. Oyuncu kayıt
   * olurken küfürlü bir ad seçip töreni hiç açmadan o adla sıralamada
   * görünebiliyordu.
   */
  assertUsernameAllowed(username);
  const email = user.email;
  const id = user.uid;
  if (!email) {
    throw new HttpError(400, 'Email is required in token');
  }
  const identitiesFromToken = user.firebase?.identities as Record<string, string[]> | undefined;
  const identities =
    identitiesFromToken && Object.keys(identitiesFromToken).length > 0
      ? identitiesFromToken
      : { email: [email] };

  // MİSAFİR S3 refactor — yaş kapısı paylaşılan assertAdult'a çıkarıldı:
  // kayıt VE misafir uçları AYNI eşiği çağırır (iki ayrı 17 eşiği sessiz
  // uyum hatasıdır — tasarım kuralı). Davranış birebir.
  const parsedBirthDate = assertAdult(birthDate);

  const command: CreateUserCommand = {
    id,
    username,
    email,
    status: 'ACTIVE',
    provider: user.firebase.sign_in_provider,
    identities,
    platform,
    avatarUrl: avatarUrl,
    isVerified: user.email_verified ?? false,
    name,
    birthDate: parsedBirthDate,
  };
  return command;
}

/** İstekten UpdateUserCommand üretir. */
export function toUpdateCommand(req: AuthRequest): UpdateUserCommand {
  const { avatarUrl, name, roles } = req.body;
  const { id } = req.params;
  const command: UpdateUserCommand = {
    id,
    avatarUrl,
    name,
    roles,
  };

  return command;
}
