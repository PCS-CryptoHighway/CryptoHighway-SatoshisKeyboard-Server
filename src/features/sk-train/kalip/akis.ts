/**
 * TRAIN · KALIP `akis` — P18 · S-P18-0 İSKELET (2026-11-07)
 * `P18-PLAN-2026-11-06.md` §3 Dalga 0 + §6 S15 (KARAR 151): ad çifti. `akis` adı
 * Server'a girdiği an iOS `sk_train_guard` T7 aynı adı ister; iOS `.akis`
 * vakası (I-P18a-0) bu commit'le aynı saatte iner. P15 `sikisma` · P16 `itki` · P17 `kabul-ret` emsali.
 *
 * Bu dosya yalnız adı taşır: her bağ 400 `INVALID_DECISION` (tur açılmaz,
 * karar alınmaz, mum işlenmez). Kayıttaki eki `seferTanimi` null döner →
 * ders HAZIR DEĞİL, listede yok. Kural S-P18-2'de; fark okuyucu (S-P18-M) `mum.service.ts`'te adsız durur.
 *
 * ⚠ SAF: ağ / DB / Redis / saat yok.
 */
import type { TrainKalibi } from '../kalip.arayuz'
import { TrainHatasi } from '../kalip.arayuz'

const henuzYok = (): never => {
  throw new TrainHatasi('INVALID_DECISION', 'Lesson pattern is not ready', { kalip: 'akis' })
}

export const akisKalibi: TrainKalibi<never, never> = {
  id: 'akis',
  canliFiyatGerekir: false,
  dogrula: henuzYok,
  ac: henuzYok,
  ilerlet: henuzYok,
}
