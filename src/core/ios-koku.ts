/**
 * #411 · iOS deposunun kökü — TEK yer (ayna nöbetleri, sözleşme testleri, nöbet araçları).
 *
 * Sıra pre-push kancasıyla AYNI (`tools/hooks/pre-push`, `NOBET_IOS`):
 * `CHW_IOS_KOK` → `CRYPTOHIGHWAY_IOS_KOK` → `CHW_IOS_DIR` → proje kökündeki kardeş `IOS/`.
 * Eski son çare (başka kullanıcının ev dizinindeki bayat kopya) #388'de üç sahte ayna
 * kırmızısı verdi; #404 onu bir dosyadan, #411 bütün koddan çıkardı.
 *
 * İki biçim:
 *  · `iosKokuYolu()` — ATMAZ: sıradaki ilk yolu döndürür (kardeş yoksa da kardeş yolunu).
 *    Yükleme anında atmaması gereken modüller içindir; varlığı çağıran sınar («AYNA_YOK»).
 *  · `iosKokunuBul()` — kök yoksa açık hata (`IOS_KOKU_YOK`).
 */
import fs from 'fs';
import path from 'path';

type Ortam = Record<string, string | undefined>;
const DEPO_KOKU = path.resolve(__dirname, '../..');

export function iosKokuYolu(ortam: Ortam = process.env, depoKoku: string = DEPO_KOKU): string {
  return ortam.CHW_IOS_KOK || ortam.CRYPTOHIGHWAY_IOS_KOK || ortam.CHW_IOS_DIR || path.join(path.dirname(depoKoku), 'IOS');
}

export function iosKokunuBul(
  ortam: Ortam = process.env,
  depoKoku: string = DEPO_KOKU,
  varMi: (yol: string) => boolean = (yol) => fs.existsSync(yol),
): string {
  const degisken = ortam.CHW_IOS_KOK || ortam.CRYPTOHIGHWAY_IOS_KOK || ortam.CHW_IOS_DIR;
  if (degisken) return degisken;
  const kardes = path.join(path.dirname(depoKoku), 'IOS');
  if (varMi(kardes)) return kardes;
  throw new Error(
    `IOS_KOKU_YOK: CHW_IOS_KOK / CRYPTOHIGHWAY_IOS_KOK / CHW_IOS_DIR verilmedi ve kardeş klasör yok (${kardes}). ` +
      'Ayna nöbeti güncel iOS deposunu okur: CHW_IOS_KOK=<iOS sk ağacı> ver.',
  );
}
