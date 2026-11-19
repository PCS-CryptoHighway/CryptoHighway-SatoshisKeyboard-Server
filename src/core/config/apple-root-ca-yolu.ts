import fs from 'fs';
import path from 'path';
import { sirYolu } from './sir-klasoru';

/**
 * #322 · Apple Root CA klasörü — tek çözüm kuralı (sunucu, `/health`, testler).
 *
 * Kusur: kök CA yalnız `<SECRETS_DIR>/apple-root-ca` altında aranıyordu;
 * `secrets/` gitignore'da olduğu için worktree'de yoktu → her worktree tam
 * süiti «Apple ×3 (bilinen ortam)» 17 kırmızıyla bitiyordu ve o kırmızılar
 * gerçek bir Apple kırılmasını gizleyebiliyordu.
 *
 * Apple Root CA G2/G3 HERKESE AÇIK sertifikalardır (gizli değil;
 * https://www.apple.com/certificateauthority/) → repoya `assets/apple-root-ca/`
 * altında girdi (macOS kök deposundan DER; SHA-256 nöbeti
 * `tests/store-provider/apple-root-ca-yolu.test.ts`).
 *
 * Sıra (çağrı anında ortamla):
 *  (a) `APPLE_ROOT_CA_DIR` verilmişse o;
 *  (b) `<SECRETS_DIR>/apple-root-ca` içinde en az bir `.cer` varsa o
 *      (canlı ve ana Server bugünkü gibi davranır);
 *  (c) yoksa repodaki `assets/apple-root-ca`.
 * Bu modül yalnız YOLU bilir: dosya içeriği okumaz, `secrets/` içindeki başka
 * hiçbir dosyaya bakmaz (Firebase anahtarı açılmaz).
 */
export const APPLE_ROOT_CA_REPO = path.resolve(__dirname, '../../../assets/apple-root-ca');

const cerVarMi = (klasor: string): boolean => {
  try {
    return fs.existsSync(klasor) && fs.readdirSync(klasor).some((f) => f.endsWith('.cer'));
  } catch {
    return false;
  }
};

export function appleRootCaKlasoru(env: NodeJS.ProcessEnv = process.env): string {
  const acik = env.APPLE_ROOT_CA_DIR;
  if (acik !== undefined && acik.trim() !== '') return path.resolve(acik.trim());
  const sir = sirYolu('apple-root-ca');
  if (cerVarMi(sir)) return sir;
  return APPLE_ROOT_CA_REPO;
}
