/**
 * TRAIN · KALIP `itki` — P16 (kavram T106 · ALGI) · S-P16-0 İSKELET (2026-11-06)
 * `P16-PLAN-2026-11-06.md` §3 Dalga 0 (ders 1) + §6 S1 · S14: ad çifti. `itki` adı
 * Server'a girdiği an iOS `sk_train_guard` T7 aynı adı ister; iOS `.itki`
 * vakası (I-P16a-0) bu commit'le aynı saatte iner. P10 `ikili` · P15 `sikisma` emsali.
 *
 * Bu dosya yalnız adı taşır: her bağ 400 `INVALID_DECISION` (tur açılmaz,
 * karar alınmaz, mum işlenmez). Kayıttaki eki `seferTanimi` null döner →
 * ders HAZIR DEĞİL, listede yok. Kural (itki tetiği · dört seçenek · tahmin kilidi ·
 * puan · karne) S-P16-2'de; motor (kart kancası · seferTamamMi) S-P16-M'de.
 *
 * ⚠ SAF: ağ / DB / Redis / saat yok.
 */
import type { TrainKalibi } from '../kalip.arayuz'
import { TrainHatasi } from '../kalip.arayuz'

const henuzYok = (): never => {
  throw new TrainHatasi('INVALID_DECISION', 'Lesson pattern is not ready', { kalip: 'itki' })
}

export const itkiKalibi: TrainKalibi<never, never> = {
  id: 'itki',
  canliFiyatGerekir: false,
  dogrula: henuzYok,
  ac: henuzYok,
  ilerlet: henuzYok,
}
