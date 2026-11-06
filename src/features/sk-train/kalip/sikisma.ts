/**
 * TRAIN · KALIP `sikisma` — P15 (kavram T099 · KARAR) · S-P15-0 İSKELET (2026-11-06)
 * `P15-PLAN-2026-11-06.md` §3 Dalga 0 (ders 1) + §6 S1: ad çifti. `sikisma` adı
 * Server'a girdiği an iOS `sk_train_guard` T7 aynı adı ister; iOS `.sikisma`
 * vakası (I-P15a-0) bu commit'le aynı saatte iner. P10 `ikili` emsali.
 *
 * Bu dosya yalnız adı taşır: her bağ 400 `INVALID_DECISION` (tur açılmaz,
 * karar alınmaz, mum işlenmez). Kayıttaki eki `seferTanimi` null döner →
 * ders HAZIR DEĞİL, listede yok. Kural (perp son-işlem kırılımı · GİT/TERS/GEÇ ·
 * zorunlu akış sınıfı · puan · karne) S-P15-2'de; motor dalları S-P15-M'de.
 *
 * ⚠ SAF: ağ / DB / Redis / saat yok.
 */
import type { TrainKalibi } from '../kalip.arayuz'
import { TrainHatasi } from '../kalip.arayuz'

const henuzYok = (): never => {
  throw new TrainHatasi('INVALID_DECISION', 'Lesson pattern is not ready', { kalip: 'sikisma' })
}

export const sikismaKalibi: TrainKalibi<never, never> = {
  id: 'sikisma',
  canliFiyatGerekir: false,
  dogrula: henuzYok,
  ac: henuzYok,
  ilerlet: henuzYok,
}
