/**
 * TRAIN · KALIP `ikili` — P10 (kavram Y014 · ALGI) · S-P10-0 İSKELET (2026-11-05)
 * `P10-PLAN-2026-11-05.md` §3 Dalga 0 (ders 1): ad çifti. `ikili` adı Server'a
 * girdiği an iOS `sk_train_guard` T7 aynı adı ister; iOS `.ikili` vakası
 * (I-P10a-0) bu commit'le aynı saatte iner.
 *
 * Bu dosya yalnız adı taşır: her bağ 400 `INVALID_DECISION` (tur açılmaz,
 * karar alınmaz, mum işlenmez). Kayıttaki eki `seferTanimi` null döner →
 * ders HAZIR DEĞİL, listede yok. Kural (pencere · hizalama · Pearson · bölge ·
 * tembel · tur sonu) S-P10-2'de.
 *
 * ⚠ SAF: ağ / DB / Redis / saat yok.
 */
import type { TrainKalibi } from '../kalip.arayuz'
import { TrainHatasi } from '../kalip.arayuz'

const henuzYok = (): never => {
  throw new TrainHatasi('INVALID_DECISION', 'Lesson pattern is not ready', { kalip: 'ikili' })
}

export const ikiliKalibi: TrainKalibi<never, never> = {
  id: 'ikili',
  canliFiyatGerekir: false,
  dogrula: henuzYok,
  ac: henuzYok,
  ilerlet: henuzYok,
}
