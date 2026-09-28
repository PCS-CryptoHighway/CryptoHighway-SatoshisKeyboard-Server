import path from 'path';

/**
 * GİZLİ DOSYALARIN KLASÖRÜ — `SECRETS_DIR`, varsayılan `<repo>/secrets` (2026-09-28).
 *
 * ÖLÇÜLEN (DENETIM-M1D-E2E-2026-09-28 §B3 + aynı türün taraması): altı yer
 * `path.resolve(__dirname, '../../../secrets/…')` taşıyordu (Firebase Admin,
 * Apple Root CA ×2, Apple AuthKey, Google hizmet hesabı, SK imza anahtarı).
 * Worktree'de `secrets/` yok → ikinci sunucu Firebase'de düştü, `/health`
 * Apple ayağı `issues` dedi, JWS doğrulayıcısı kurulamazdı. Tek taban: bir
 * değişken hepsini taşır (ör. `SECRETS_DIR=../Server/secrets`); dosyaya özel
 * `FIREBASE_ADMIN_KEY_FILE` / `SK_TRADE_SIGNING_KEY_FILE` yine önceliklidir.
 * Göreli yol çalışma dizinine göre çözülür. Bu modül yalnız YOLU bilir;
 * dosya okumaz, değer görmez.
 */
export const SIR_KLASORU_VARSAYILAN = path.resolve(__dirname, '../../../secrets');

export function sirKlasoru(ham: string | undefined = process.env.SECRETS_DIR): string {
  if (ham === undefined || ham.trim() === '') return SIR_KLASORU_VARSAYILAN;
  return path.resolve(ham.trim());
}

/** `sirKlasoru()` altındaki bir dosya/klasörün mutlak yolu (çağrı anındaki ortamla). */
export function sirYolu(...parca: string[]): string {
  return path.join(sirKlasoru(), ...parca);
}
