/**
 * TRAIN · KALIP `kabul-ret` — P17 · S-P17-0 İSKELET (2026-11-07)
 * `P17-PLAN-2026-11-06.md` §3 Dalga 0 + §4 S1 · S14: ad çifti. `kabul-ret` adı
 * Server'a girdiği an iOS `sk_train_guard` T7 aynı adı ister; iOS `.kabulRet`
 * vakası (I-P17a-0) bu commit'le aynı saatte iner. P15 `sikisma` · P16 `itki` emsali.
 * (Dosya adı kalıp kimliğiyle aynı — dizindeki `tp-sl-tur` · `sinyal-seferi` gibi; plan `kabulRet.ts` der.)
 *
 * Bu dosya yalnız adı taşır: her bağ 400 `INVALID_DECISION` (tur açılmaz,
 * karar alınmaz, mum işlenmez). Kayıttaki eki `seferTanimi` null döner →
 * ders HAZIR DEĞİL, listede yok. Kural (çizim · kilit · ret `ZIYARET_YOK` ·
 * puan çekirdeği `bolge.ts`'ten · karne) S-P17-2'de.
 *
 * ⚠ SAF: ağ / DB / Redis / saat yok.
 */
import type { TrainKalibi } from '../kalip.arayuz'
import { TrainHatasi } from '../kalip.arayuz'

const henuzYok = (): never => {
  throw new TrainHatasi('INVALID_DECISION', 'Lesson pattern is not ready', { kalip: 'kabul-ret' })
}

export const kabulRetKalibi: TrainKalibi<never, never> = {
  id: 'kabul-ret',
  canliFiyatGerekir: false,
  dogrula: henuzYok,
  ac: henuzYok,
  ilerlet: henuzYok,
}
