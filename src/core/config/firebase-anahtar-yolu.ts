import path from 'path';
import { sirKlasoru } from './sir-klasoru';

/**
 * FIREBASE ADMIN ANAHTAR DOSYASININ YOLU — `FIREBASE_ADMIN_KEY_FILE`, yoksa
 * `<SECRETS_DIR>/firebase-admin-key.json` (varsayılan `<repo>/secrets/…`, 2026-09-28).
 *
 * ÖLÇÜLEN (DENETIM-M1D-E2E-2026-09-28 §B3): `firebase.ts` sabit
 * `require('../../../secrets/firebase-admin-key.json')` taşıyordu; worktree'de
 * `secrets/` yok → `Cannot find module`, ikinci sunucu ancak symlink'le kalktı.
 * `SK_TRADE_SIGNING_KEY_FILE` ile aynı desen; göreli yol çalışma dizinine göre
 * çözülür. Bu modül yalnız YOLU bilir; dosyayı okumaz, değeri görmez.
 */
export function firebaseAnahtarYolu(
  ham: string | undefined = process.env.FIREBASE_ADMIN_KEY_FILE,
  klasor: string = sirKlasoru(),
): string {
  if (ham === undefined || ham.trim() === '') return path.join(klasor, 'firebase-admin-key.json');
  return path.resolve(ham.trim());
}
