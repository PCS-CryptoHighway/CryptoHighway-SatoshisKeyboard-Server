/**
 * TEST SAATİ — tek kaynak `SK_TEST_NOW` (Blok 136 · 2026-10-09; web Blok 135 yöntemi)
 * ════════════════════════════════════════════════════════════════════════════════
 *
 * Olay: `sk-kesim-tohum` T5/T6 UTC 22:57–24:00 arasında kırmızıydı (Blok 125 ve
 * 128 tam süitleri). Test `D0`ı gerçek saatten alıp sahte saati GERÇEK saate ofsetle
 * bağlıyordu; gece yarısına yakın ofset bir sonraki pencereyi de kapattı. Kırmızı
 * koşu saatine bağlıydı — gündüz koşan süit bu sınıfı hiç görmez.
 *
 * Düzenek: `SK_TEST_NOW=<ISO an>` verilirse her test dosyası o andan başlar ve saat
 * işler — `Date.now()` ve argümansız `new Date()` (argümanlı `new Date(x)`,
 * `Date.UTC`, `Date.parse` aynen). Verilmezse HİÇBİR ŞEY yapmaz (`Date` dokunulmaz).
 * Jest `setupFiles`in İLKİ: test dosyası ve modülleri yüklenmeden önce kurulur.
 *
 * Kaydırmaz (ölçülecek şey o sürecin dışında): Postgres `now()` / Prisma
 * `@default(now())` / `@updatedAt` (sorgu motoru), Redis TTL, `performance.now()`.
 * O saatlere bağlı test `tests/sk/sk-saat-test.test.ts › GERCEK_SAAT`te gerekçesiyle
 * durur ve kaydırmada atlanır (ölçülmedi sayılır, yeşil değil).
 *
 * 5 an taraması: `bash tools/nobet/saat_noktalari.sh` (karne `saat-noktalari-karnesi.txt`).
 */
export const TEST_SAATI_DEGISKENI = 'SK_TEST_NOW';

/**
 * `hedef`ten başlayan ve işleyen bir `Date` kurucusu. Proxy DEĞİL düz işlev: `now` kendi
 * (yazılabilir) özelliği — `jest.spyOn(Date, 'now')` onu değiştirip geri koyabilir; saat
 * gerçek `now`un BAĞLI kopyasını okur, `Date.now`u değil (taklit kendini çağırmaz).
 */
export function kaydirilmisDate(Gercek: DateConstructor, hedefMs: number): DateConstructor {
  const gercekNow = Gercek.now.bind(Gercek);
  const ofset = hedefMs - gercekNow();
  const simdi = () => gercekNow() + ofset;
  function SaatliDate(this: unknown, ...args: unknown[]): unknown {
    if (!new.target) return new Gercek(simdi()).toString();
    return Reflect.construct(Gercek, args.length === 0 ? [simdi()] : args, new.target);
  }
  Object.setPrototypeOf(SaatliDate, Gercek); // UTC, parse ve öteki statikler
  SaatliDate.prototype = Gercek.prototype; // instanceof iki yönde aynı
  (SaatliDate as unknown as { now: () => number }).now = simdi;
  return SaatliDate as unknown as DateConstructor;
}

/** `SK_TEST_NOW` → ms; boş/yok → null; tarih değilse koşu başlamaz. */
export function testSaati(ham: string | undefined): number | null {
  if (ham === undefined || ham === '') return null;
  const ms = Date.parse(ham);
  if (!Number.isFinite(ms)) throw new Error(`${TEST_SAATI_DEGISKENI} is not a date: ${ham}`);
  return ms;
}

const hedef = testSaati(process.env[TEST_SAATI_DEGISKENI]);
if (hedef !== null) {
  globalThis.Date = kaydirilmisDate(globalThis.Date, hedef);
}
