/**
 * Kesim saati — `SK_CLOCK_OFFSET_MS` YALNIZ TESTTE (M3 · S3-A, 2026-09-28).
 *
 * Plan kabulü: "3 günlük simüle kesim harmonik tutarları bir kez öder, tekrar
 * koşu ödemez." Üç pencereyi gerçek zamanda beklemek 3 gün sürer; test saati
 * ileri alır. Ama saati oynatan bir düğme üretimde bir YALAN kaynağıdır
 * (kesim erken/geç koşar, kayıt gerçek anı söylemez). O yüzden:
 *   · Ofset yalnız `NODE_ENV === 'test'` iken okunur.
 *   · Başka ortamda değişken TANIMLIYSA modül yüklenirken FIRLATIR — sunucu
 *     boot ETMEZ (kesim rotası `app.ts`ten yüklenir). "Yanlışlıkla üretimde
 *     ofset" hâli sessizce koşamaz.
 *   · Servis `now`u parametre alır; bu dosya yalnız varsayılanı verir.
 */
export const SAAT_OFSET_DEGISKENI = 'SK_CLOCK_OFFSET_MS'

const tanimli = process.env[SAAT_OFSET_DEGISKENI]
if (tanimli !== undefined && tanimli !== '' && process.env.NODE_ENV !== 'test') {
  throw new Error(`${SAAT_OFSET_DEGISKENI} is test-only; refusing to boot with a clock offset outside NODE_ENV=test`)
}

/** Etkin ofset (ms). Test dışı her zaman 0. Okuma çağrı anında (test ortamı değeri değiştirir). */
export function saatOfsetiMs(): number {
  if (process.env.NODE_ENV !== 'test') return 0
  const n = Number(process.env[SAAT_OFSET_DEGISKENI] ?? 0)
  return Number.isFinite(n) ? n : 0
}

/** Kesimin "şimdi"si. */
export function simdi(): Date {
  return new Date(Date.now() + saatOfsetiMs())
}
