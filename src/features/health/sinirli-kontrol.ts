/**
 * ═══ SINIRLI SAĞLIK DENETİMİ (X418 · 2026-11-18/19 olayı) ═══════════════════
 *
 * 🔴 OLAY: 11-17 23:41'den 11-19 10:02'ye dek `/health` yanıt VERMEDİ (istemci
 * 20–45 sn'de vazgeçti), aynı süreçte `/sk/time` 200 dönüyordu. Uç sekiz
 * denetimi `Promise.all` ile BEKLİYORDU ve hiçbirinin süresi yoktu: biri asılı
 * kalınca bütün uç asılı kaldı. Aynı pencerede sezon probu DB'yi okudu
 * (09:58:38 `health.season.issues`) ve yazar Redis'i `redisReady=true` gördü;
 * beklenen denetimler içinde tek DIŞ AĞ çağrısı `checkFirebaseAdmin`
 * (`admin.auth().listUsers(1)`) — firebase-admin isteği 25 sn'de keser ve
 * ETIMEDOUT'ta 4 kez yeniden dener (`utils/api-request.js` `defaultRetryConfig`),
 * yani tek çağrı dakikalarca sürebilir. Hangi await'in asılı kaldığı süreç
 * yeniden başlatıldığı için doğrudan ÖLÇÜLEMEDİ; bu yorum kanıtı ve eksikliği
 * birlikte yazar.
 *
 * KURAL: `/health` hiçbir koşulda sınırsız beklemez. Her denetim `SURE_MS`
 * içinde döner; dönmezse sonucu `{ ok: false, status: 'timeout' }` olur ve uç
 * `degraded` der. "Bakamadım" iyi habere çevrilmez (`ok: false`), ama "bozuk"
 * da değildir (`error` değil) — üç hâl ayrı.
 */
export const SAGLIK_DENETIM_SURE_MS = 3_000;

export type ZamanAsimi = { ok: false; status: 'timeout'; timeoutMs: number };

export function zamanAsimiMi(v: unknown): v is ZamanAsimi {
  return typeof v === 'object' && v !== null && (v as { status?: unknown }).status === 'timeout';
}

/** `is` `ms` içinde biterse sonucu, bitmezse `timeout` döner. Zamanlayıcı her durumda temizlenir. */
export function sinirliDenetim<T>(is: Promise<T>, ms: number = SAGLIK_DENETIM_SURE_MS): Promise<T | ZamanAsimi> {
  let zamanlayici: NodeJS.Timeout | undefined;
  const sure = new Promise<ZamanAsimi>((coz) => {
    zamanlayici = setTimeout(() => coz({ ok: false, status: 'timeout', timeoutMs: ms }), ms);
  });
  return Promise.race([is, sure]).finally(() => clearTimeout(zamanlayici));
}
