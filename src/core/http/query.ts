/**
 * PUBLIC SINIR — query string okuma sözleşmesi.  (PK-teknik-07 · 2026-08-22)
 *
 * ═══ KUSUR NEYDİ ═════════════════════════════════════════════════════════
 * `GET /market/chart?symbol=BTC&symbol=ETH` — Express tekrarlanan bir query
 * anahtarını TEK STRING olarak değil DİZİ olarak verir: `['BTC','ETH']`.
 * Handler'da duran `(req.query.symbol as string)` bunu yakalayamaz, çünkü
 * `as` bir DENETİM değil bir İDDİADIR: derleyiciyi susturur, çalışma
 * zamanında HİÇBİR ŞEY yapmaz — üretilen JS'te o ifade yoktur bile.
 *
 * ═══ NASIL GÖRÜNÜYORDU ═══════════════════════════════════════════════════
 * Dizi olduğu gibi `market.service.ts › getChart`e geçti, ilk satırdaki
 * `symbol.toUpperCase()` çağrıldı ve `TypeError: symbol.toUpperCase is not a
 * function` doğdu. `core/middlewares/error.ts › errorMiddleware` HttpError
 * OLMAYAN her hatayı 500'e yükseltir → oyuncu düz "Internal Server Error"
 * gördü. Ve bu rota `src/app.ts` içinde `app.use(authenticator)` satırından
 * ÖNCE mount edilmiştir (`app.use('/market', marketRouter)`), yani bu 500'ü
 * üretmek için kimlik doğrulaması bile gerekmiyordu.
 *
 * ═══ NİYE BU ÇÖZÜM ═══════════════════════════════════════════════════════
 * `as` yerine ÇALIŞMA ZAMANI daraltması. Bu dosyanın gövdesinde `as` GEÇMEZ
 * — cast'ı cast'la çözmek kusuru adres değiştirtmekten ibaret olurdu.
 * Daraltma `Array.isArray` + `typeof` ile yapılır; ikisi de derlenmiş JS'te
 * GERÇEKTEN çalışan denetimlerdir.
 *
 * ═══ NİYE `?? default` DEĞİL, ÇAĞIRANDA `|| default` ═════════════════════
 * Bu fonksiyon boş dizeyi (`?symbol=`) YUTMAZ; `''` döndürür. Çağıran taraf
 * bugünkü `|| 'BTC'` deseniyle devam ettiğinde davranış, HÂLİHAZIRDA ÇALIŞAN
 * her girdi için BİT BİT AYNI kalır ve yalnızca çöken girdiler düzelir:
 *
 *   girdi              eski                     yeni
 *   'ETH'           → 'ETH'                  → 'ETH'          (aynı)
 *   ''              → 'BTC' (|| yakalar)     → 'BTC'          (aynı)
 *   undefined       → 'BTC'                  → 'BTC'          (aynı)
 *   ['BTC','ETH']   → dizi → 500 TypeError   → 'BTC'          (DÜZELDİ)
 *   {a:'b'}         → nesne → 500 TypeError  → 'BTC'          (DÜZELDİ)
 *
 * `?? 'BTC'` kullanılsaydı `''` artık yakalanmaz, `getChart('')` çalışır ve
 * boş grafik dönerdi — kusuru düzeltirken sessiz bir gerileme açardı.
 *
 * ═══ NE YAPMAZ ═══════════════════════════════════════════════════════════
 * Değeri NORMALIZE ETMEZ (trim/case yok). `market.service.ts` yorumu açıkça
 * yazıyor: interval case-sensitive KALMALI — '1m' (dakika, tick yolu) ile
 * '1M' (ay, CoinGecko yolu) ayrımı CASE ile yapılır. Buradaki blanket bir
 * normalize o iki yolu çakıştırırdı.
 */

import { HttpError } from '../types/error';

/**
 * Bir query değerinden TEK string üretir.
 *
 * - Dizi ise İLK elemanı alınır (Express tekrarlanan anahtarı diziye çevirir;
 *   ilk eleman kullanıcının yazdığı ilk değerdir).
 * - Dizinin ilk elemanı string değilse (iç içe dizi / nesne) `undefined`.
 * - Dizi değilse ve string değilse (nesne, `?a[b]=c` gibi) `undefined`.
 *
 * @param value `req.query.<anahtar>` — tipi bilinmeyen dış girdi.
 * @returns tek string, ya da string'e daraltılamıyorsa `undefined`.
 */
export function firstQuery(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    const first: unknown = value[0];
    return typeof first === 'string' ? first : undefined;
  }
  return typeof value === 'string' ? value : undefined;
}

/**
 * #177 — `limit` query'sini güvenli sayıya çevirir (merge-fall kalıbı,
 * `merge-fall.service.ts:350`).
 *
 * - Ham değer `firstQuery` ile daraltılır (dizi → ilk eleman).
 * - Yok ya da `''` → `varsayilan`.
 * - Sonlu sayıya çevrilemiyorsa (`abc`, `NaN`, `Infinity`) → `HttpError(400)`.
 *   Eskiden NaN Prisma'ya `take`/Invalid Date olarak gidiyor, 500 doğuyordu.
 * - Öteki değerler `Math.floor` edilip `[1, tavan]` aralığına sıkıştırılır.
 *   `?limit=1000000` bütün tabloyu belleğe çekemez.
 */
export function limitOku(ham: unknown, varsayilan: number, tavan: number): number {
  const metin = firstQuery(ham);
  if (metin === undefined || metin.trim() === '') return varsayilan;
  const sayi = Number(metin);
  if (!Number.isFinite(sayi)) {
    throw new HttpError(400, 'limit must be a finite number');
  }
  return Math.min(tavan, Math.max(1, Math.floor(sayi)));
}
