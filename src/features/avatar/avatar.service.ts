import admin from '../../core/config/firebase';
import logger from '../../core/config/logger';

export type AvatarKind = 'ai' | 'animal' | 'human';

interface AvatarResponse {
  id: string;
  url: string;
  kind: AvatarKind;
}

type StorageFileLike = {
  name: string;
};

export const getDefaultAvatar =
  'https://firebasestorage.googleapis.com/v0/b/cyriptohighway.firebasestorage.app/o/avatars%2Fhuman%2Fhuman_2.png?alt=media';

const ALLOWED_AVATAR_KINDS: AvatarKind[] = ['ai', 'animal', 'human'];

/**
 * N-15 (2026-08-11) — AVATAR URL'İ SUNUCUDA DOĞRULANIR.
 *
 * `avatarUrl` şeması `z.string().url()` idi: **internetteki HERHANGİ bir URL**
 * kabul ediliyor ve doğrudan `User.avatarUrl`e yazılıyordu. O alan başka
 * oyunculara render ediliyor (`user.store.service.ts:387,451,505`
 * `bidderAvatarUrl` bunun kanıtı) — yani bir avatar seçici gibi görünen alan,
 * aslında **denetimsiz bir UGC enjeksiyon noktasıydı.**
 *
 * Üç ayrı zarar:
 *   1. **İçerik denetimi** — kullanıcının koyduğu görsel başka oyunculara
 *      gösteriliyor. App Store 1.2 (kullanıcı üretimi içerik) moderasyon
 *      şartı; submission riski.
 *   2. **Takip/gizlilik** — dış URL, o avatarı gören HER oyuncunun IP'sini
 *      üçüncü tarafa sızdırır.
 *   3. **Kırık görsel** — dış kaynak ölünce avatar kalıcı olarak boş kalır.
 *
 * Kural: yalnız oyunun KENDİ Firebase Storage `avatars/<kind>/` ön ekindeki
 * dosyalar. Karşılaştırma yol-tabanlı; sorgu dizesi (`?alt=media&token=…`)
 * yok sayılır çünkü Firebase indirme bağlantıları token taşıyabilir.
 */
const AVATAR_HOST = 'firebasestorage.googleapis.com';

export const isAllowedAvatarUrl = (url: string): boolean => {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.hostname !== AVATAR_HOST) return false;

  // Yol biçimi: /v0/b/<bucket>/o/<encoded-object-path>
  const m = parsed.pathname.match(/^\/v0\/b\/[^/]+\/o\/(.+)$/);
  if (!m) return false;

  let objectPath: string;
  try {
    objectPath = decodeURIComponent(m[1]);
  } catch {
    return false;
  }

  // `..` ile üst dizine çıkma ya da ön ek kaçışı olmasın.
  if (objectPath.includes('..')) return false;

  return ALLOWED_AVATAR_KINDS.some(kind => objectPath.startsWith(`avatars/${kind}/`));
};

export const getAvatars = async (kind: AvatarKind): Promise<AvatarResponse[]> => {
  try {
    // FIX (audit LOW/güvenlik): kind runtime'da allowlist'e karşı doğrulanır. TS tipi
    // erased; controller'dan gelen ham string doğrudan prefix'e (avatars/${kind}/)
    // gömülüyordu → beklenmedik prefix listelemesini önlemek için defense-in-depth.
    if (!ALLOWED_AVATAR_KINDS.includes(kind)) {
      logger.warn('avatar.service.getAvatars.invalid_kind', { kind });
      return [];
    }
    logger.debug('avatar.service.getAvatars.start', { kind });
    const bucket = admin.storage().bucket();
    const prefix = `avatars/${kind}/`;
    const [files] = await bucket.getFiles({
      prefix: prefix,
    });
    logger.debug('avatar.service.getAvatars.files', { files });

    const avatarList: AvatarResponse[] = files
      .filter((file: StorageFileLike) => !file.name.endsWith('/'))
      .map((file: StorageFileLike) => {
        const publicUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(file.name)}?alt=media`;
        const fileName = file.name.split('/').pop() || file.name;
        return {
          id: fileName,
          url: publicUrl,
          kind: kind,
        };
      });

    logger.info('avatar.service.getAvatars.end', { count: avatarList.length });
    return avatarList;
  } catch (error) {
    logger.error({ message: `Error fetching avatars for ${kind}`, error });
    return [];
  }
};
