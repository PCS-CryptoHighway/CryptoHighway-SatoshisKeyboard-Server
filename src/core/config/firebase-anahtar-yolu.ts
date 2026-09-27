import path from 'path';

/**
 * FIREBASE ADMIN ANAHTAR DOSYASININ YOLU — `FIREBASE_ADMIN_KEY_FILE`, varsayılan
 * `secrets/firebase-admin-key.json` (2026-09-28).
 *
 * ÖLÇÜLEN (DENETIM-M1D-E2E-2026-09-28 §B3): `firebase.ts` sabit
 * `require('../../../secrets/firebase-admin-key.json')` taşıyordu; worktree'de
 * `secrets/` yok → `Cannot find module`, ikinci sunucu ancak symlink'le kalktı.
 * Artık yol ortamdan verilebilir (ör. `../Server/secrets/firebase-admin-key.json`);
 * `SK_TRADE_SIGNING_KEY_FILE` ile aynı desen. Göreli yol çalışma dizinine göre
 * çözülür. Bu modül yalnız YOLU bilir; dosyayı okumaz, değeri görmez.
 */
export const FIREBASE_ANAHTARI_VARSAYILAN = path.resolve(__dirname, '../../../secrets/firebase-admin-key.json');

export function firebaseAnahtarYolu(ham: string | undefined = process.env.FIREBASE_ADMIN_KEY_FILE): string {
  if (ham === undefined || ham.trim() === '') return FIREBASE_ANAHTARI_VARSAYILAN;
  return path.resolve(ham.trim());
}
