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
