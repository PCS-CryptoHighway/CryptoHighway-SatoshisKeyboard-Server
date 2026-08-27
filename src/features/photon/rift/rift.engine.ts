/**
 * RIFT MOTORU — SAF (2026-08-27)
 *
 * DB yok · tarih yok · **rastgele yok**. Clash motorunun emsali: saf bir
 * çekirdek mutasyonla çivilenebilir, kalıcılık katmanı ise ayrı sınanır.
 *
 * Tek soru: *"havuzlanmış madencilik şu kadarken derinlik kaçtır, ve o
 * yolda hangi anahtarlar düşmüştür?"*
 */
import { ANAHTAR_DERINLIKLERI, direnc } from './rift.config';

export interface DerinlikSonucu {
  /** Ulaşılan derinlik (1 tabanlı). */
  derinlik: number;
  /** Bu derinlikte, bir sonrakine kalan madencilik. */
  sonrakineKalan: number;
  /** Bu koşuda düşen anahtarlar (kademe adları), derinlik sırasıyla. */
  anahtarlar: Array<'TIER_2' | 'TIER_3'>;
}

/**
 * HAVUZLANMIŞ madencilikten derinliği türetir.
 *
 * ⚠ Girdi ODANIN TOPLAMI: co-op'un tek karşılığı budur — dört kişi derinliğe
 * dört kat hızlı iner. Gelir bundan ETKİLENMEZ (bkz. `rift.config` yasası).
 *
 * ⚠ TAMAMEN TÜRETİLMİŞ, biriktirilmiş DEĞİL: aynı toplam her zaman aynı
 * derinliği verir. Artımlı bir sayaç olsaydı bir kayıp yazım derinliği
 * kalıcı olarak yanlış bırakırdı ve kimse fark etmezdi.
 */
export function derinlikHesapla(havuzlanmisMadencilik: number): DerinlikSonucu {
  const toplam = Math.max(0, Math.floor(havuzlanmisMadencilik));
  let derinlik = 1;
  let kalan = toplam;
  const anahtarlar: Array<'TIER_2' | 'TIER_3'> = [];

  // ⚠ ÜST SINIR: girdi bozuksa (negatif değil ama devasa) döngü kilitlenmesin.
  // Sınır bir OYUN kararı değil bir GÜVENLİK kelepçesi; oyun onu görmez.
  const TAVAN = 10_000;
  while (derinlik < TAVAN) {
    const gerekli = direnc(derinlik);
    if (kalan < gerekli) break;
    kalan -= gerekli;
    derinlik += 1;
    const anahtar = ANAHTAR_DERINLIKLERI[derinlik];
    if (anahtar) anahtarlar.push(anahtar);
  }

  return { derinlik, sonrakineKalan: direnc(derinlik) - kalan, anahtarlar };
}

/**
 * Bir kademede oda açmak için gereken anahtar tutuluyor mu.
 *
 * ⚠ Bilinmeyen kademe **REDDEDİLİR** (varsayılan bir kademeye düşmez):
 * sessizce TIER_1'e düşmek, istemcinin yanlış bir dize göndermesini
 * "başarı" gibi gösterirdi ve oyuncu neden TIER_2'de olmadığını hiç
 * öğrenemezdi.
 */
export function kademeAcilabilirMi(
  kademe: string,
  tutulanAnahtarlar: ReadonlyArray<string>,
): boolean {
  if (kademe === 'TIER_1') return true;
  if (kademe !== 'TIER_2' && kademe !== 'TIER_3') return false;
  return tutulanAnahtarlar.includes(kademe);
}

/**
 * BU EYLEMLE GEÇİLEN anahtar derinlikleri.
 *
 * 🔴 SIZINTI KAPATIR: `derinlikHesapla` YOLDAKİ TÜM anahtarları döndürür.
 * Onu doğrudan dağıtmak, derin bir odaya SONRADAN davet edilen bir
 * oyuncuya ilk tick'te **emeksiz anahtar** verirdi — yani üst kademeye
 * (ve ödül çarpanına) erişim, bir davetle satın alınabilir olurdu.
 *
 * Anahtar, derinliğin GEÇİLDİĞİ anda odada olanların hakkıdır.
 */
export function yeniAnahtarlar(
  oncekiDerinlik: number,
  yeniDerinlik: number,
): Array<'TIER_2' | 'TIER_3'> {
  const cikti: Array<'TIER_2' | 'TIER_3'> = [];
  for (let d = Math.max(2, Math.floor(oncekiDerinlik) + 1); d <= Math.floor(yeniDerinlik); d++) {
    const a = ANAHTAR_DERINLIKLERI[d];
    if (a) cikti.push(a);
  }
  return cikti;
}
