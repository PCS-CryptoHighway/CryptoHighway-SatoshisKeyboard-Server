/**
 * Presenter saati — `GET /sk/time`ın ofseti (M5 · S6-c, 2026-10-01; not §3).
 *
 * Kalıp `sk-arena/arena.saat.ts:10-18`: üretimde ofset OKUNMAZ (0). Fark: değer
 * env'den değil, `POST /sk/sunum/saat`ten gelir (yalnız kum havuzu hesabı,
 * yalnız üretim dışı) ve SÜREÇ BELLEĞİNDE durur:
 *   · Kalıcı değil — sunucu yeniden başlayınca 0'a döner. Unutulmuş bir sunum
 *     ofseti bir sonraki açılışı kaydırmaz.
 *   · Süreç geneli — `/sk/time` kimlik ÖNCESİdir (uyanış oturumdan önce saati
 *     ister), kullanıcıya göre ofset koyacak yer yok. Bu yüzden ofset o üretim
 *     dışı sunucunun BÜTÜN `/sk/time` okuyucularına uygulanır; üretimde hiç.
 *   · API süreci tektir (`ecosystem.config.js`: `instances: 1`, fork). Worker
 *     ayrı süreçtir ve `/sk/time` sunmaz.
 *
 * ⚠ Arena (`arena.saat.ts`) ve kesim (`kesim.saat.ts`) saatleri BU dosyaya
 *   bağlanmaz: maç ve ödeme saati sunumla kaymaz (not §3, dokunulmaz).
 */
import { uretimDisiMi } from './sunum.ortam';

/** |ofset| tavanı: bir ay — haftalık ve aylık kesimi göstermeye yeter, `Date`i taşırmaz. */
export const SAAT_OFSET_TAVANI_MS = 31 * 86_400_000;

let ofsetMs = 0;

/** `/sk/time`ın uyguladığı ofset (ms). Üretimde HER ZAMAN 0 — bellekte değer olsa bile. */
export function sunumSaatOfsetiMs(): number {
  if (!uretimDisiMi()) return 0;
  return ofsetMs;
}

/**
 * Tek oyun saati (#436, alfa yol a): `/sk/time`ın epoch'u ve Train'in (tur · çağrı · sefer · akış) karar saati AYNI
 * sayıdır = duvar saati + sunum ofseti. Üretimde ofset 0 → `Date.now()` ile birebir. Sunum modu bütün oyunu birlikte
 * kaydırır; kart 0:00 dediği milisaniyede sunucu da kapatır. Arena / kesim / Binance bütçe-önbellek saatleri buna bağlanmaz.
 */
export function sunucuZamaniMs(): number {
  return Date.now() + sunumSaatOfsetiMs();
}

/**
 * Ofseti kurar, öncekini döner. Üretimde ve tavan dışında FIRLATIR (savunma:
 * uç zaten 403/400 döner; bu fonksiyon başka yoldan çağrılsa da kaydırmaz).
 */
export function sunumSaatiniKur(yeni: number): number {
  if (!uretimDisiMi()) throw new Error('presenter clock offset is off on a production server');
  if (!Number.isInteger(yeni) || Math.abs(yeni) > SAAT_OFSET_TAVANI_MS) {
    throw new Error(`presenter clock offset must be an integer within ±${SAAT_OFSET_TAVANI_MS} ms`);
  }
  const onceki = ofsetMs;
  ofsetMs = yeni;
  return onceki;
}
