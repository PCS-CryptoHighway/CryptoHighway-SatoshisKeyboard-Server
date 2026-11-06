/**
 * zamana-yayma kipi (P14-PLAN §3 ders 9 · §6 E4) — kalıbın iki dersi (P06 · P14) ders kimliğiyle değil
 * SABİTLERDEN ayrılır (kalıbın bugünkü tanıma yolu; eski build de sabitlerden çizer, KARAR 149).
 *
 * - `p06`: P06'nın ayırt edici anahtarlarının hepsi var, P14'ünkilerden hiçbiri yok.
 * - `p14`: P14'ün ayırt edici anahtarlarının hepsi var, P06'nınkilerden hiçbiri yok
 *   (`PARCALAR` / `KUR_MUM_*` yokluğu eski iOS'u dürüst iskelete düşürür).
 * - Karışım ya da hiçbiri → RangeError. `zamanaYaymaEki.seferTanimi` bunu çağırır: atarsa `hazirlik`
 *   loglar, ders listede olmaz (404) — canlı uçta 500 yolu yok (E4 a).
 */
import type { DersSabitleri } from '../kalip.arayuz'

export const ZAMANA_YAYMA_KIPLERI = ['p06', 'p14'] as const
export type ZamanaYaymaKipi = (typeof ZAMANA_YAYMA_KIPLERI)[number]

/** P06'yı P14'ten ayıran anahtarlar (P06 kurulumu parça + kurulum mumu ister). */
export const P06_AYIRT_EDICI = ['PARCALAR', 'KUR_MUM_IV', 'KUR_MUM_N'] as const
/** P14'ün ayırt edici anahtarları (P14-PLAN §3 ders 9). */
export const P14_AYIRT_EDICI = ['ADIMLAR', 'GOSTERGE_PENCERE', 'HIZ_EGRISI', 'ALIM_BOLGESI', 'YETIS_KAT', 'MIN_DOLUM', 'BASLANGICLAR'] as const

export function zamanaYaymaKipi(sabitler: DersSabitleri): ZamanaYaymaKipi {
  const var_ = (k: string) => Object.prototype.hasOwnProperty.call(sabitler, k)
  const p06 = P06_AYIRT_EDICI.filter(var_)
  const p14 = P14_AYIRT_EDICI.filter(var_)
  if (p06.length === P06_AYIRT_EDICI.length && p14.length === 0) return 'p06'
  if (p14.length === P14_AYIRT_EDICI.length && p06.length === 0) return 'p14'
  throw new RangeError(`train: zamana-yayma kipi çözülemedi (p06 anahtarları: ${p06.join(',') || '-'} · p14 anahtarları: ${p14.join(',') || '-'})`)
}

/**
 * Dağıtım yüklemi: kip AÇIKÇA `p14` mü? Çözülemeyen sabitler (karışım/hiçbiri, ya da testlerin P06 referans tablosu gibi
 * eksik küme) P06 yoluna gider — bugünkü davranış. Kipi zorlayan tek yer `seferTanimi` (E4 a: ders yayına giremez).
 */
export function p14KipiMi(sabitler: DersSabitleri): boolean {
  try {
    return zamanaYaymaKipi(sabitler) === 'p14'
  } catch {
    return false
  }
}
