/**
 * TRAIN · KALIP `rejim` — P09 (kavram T012 · ALGI) · S-P09-0 İSKELET (2026-11-02)
 * `P09-PLAN-2026-11-02.md` §3 Dalga 0 (K1): ad çifti. `rejim` adı Server'a
 * girdiği an iOS `sk_train_guard` T7 aynı adı ister; iOS `.rejim` vakası
 * (I-P09a-0) bu commit'le aynı saatte iner.
 *
 * Bu dosya yalnız adı taşır: her bağ 400 `INVALID_DECISION` (tur açılmaz,
 * karar alınmaz, mum işlenmez). Kayıttaki eki `seferTanimi` null döner →
 * ders HAZIR DEĞİL, listede yok. Kural (kutu · ATR · pencere · sonuç) S-P09-2'de.
 *
 * ⚠ SAF: ağ / DB / Redis / saat yok.
 */
import type { TrainKalibi } from '../kalip.arayuz'
import { TrainHatasi } from '../kalip.arayuz'

const henuzYok = (): never => {
  throw new TrainHatasi('INVALID_DECISION', 'Lesson pattern is not ready', { kalip: 'rejim' })
}

export const rejimKalibi: TrainKalibi<never, never> = {
  id: 'rejim',
  canliFiyatGerekir: false,
  dogrula: henuzYok,
  ac: henuzYok,
  ilerlet: henuzYok,
}
