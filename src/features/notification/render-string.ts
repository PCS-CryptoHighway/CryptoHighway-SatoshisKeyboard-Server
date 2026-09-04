/**
 * Şablon değişkenlerini doldurur — `{{anahtar}}` → değer; değer YERELE GÖRE
 * çözülebilir.
 *
 * 🔴 NEDEN VAR (F25.13, 2026-09-04): `notification.service` cihaz başına
 * teslim üretirken `device.locale` elindeydi ama doldurucu onu hiç
 * kullanmıyordu: `{{period}}` gibi bir yuva, gönderici hangi dilde
 * doldurduysa o dilde basılıyordu — Türkçe başlıkta İngilizce kelime.
 *
 * SÖZLEŞME:
 *  · Değer DİZE ise olduğu gibi (eski davranış, tüm mevcut çağıranlar).
 *  · Değer YEREL HARİTASI ise (`{ 'tr-TR': 'GÜNLÜK', 'en-US': 'DAILY' }`)
 *    şablon varyantlarıyla AYNI merdiven: birebir → aynı dil, farklı bölge
 *    → İngilizce → ilk değer. Merdiven `template.service.ts`
 *    `resolveVariant` ile aynıdır; iki yer ayrışırsa oyuncu başlığı bir
 *    dilde, gövdeyi başka dilde alır.
 *  · `dataJson`a (push yükü) NESNE DEĞİL çözülmüş DİZE yazılır —
 *    `veriyiDuzlestir`; istemci yükü düz anahtar-değer bekler.
 *
 * ⚠ SAF DOSYA — Prisma/Redis yok; her ortamda koşar, testi bağlantı istemez.
 */

export type YerelHarita = Readonly<Record<string, string>>;
export type SablonDegeri = string | YerelHarita;
export type SablonVerisi = Record<string, SablonDegeri>;

const dil = (kod: string) => kod.toLowerCase().split(/[-_]/)[0];

/** Tek değeri cihazın yereline göre dizeye indirger. */
export function yereleGoreCoz(deger: SablonDegeri | undefined | null, locale: string): string {
  if (deger == null) return '';
  if (typeof deger === 'string') return deger;

  const girdiler = Object.entries(deger);
  if (girdiler.length === 0) return '';

  const istenen = locale.toLowerCase();
  const birebir = girdiler.find(([k]) => k.toLowerCase() === istenen);
  if (birebir) return birebir[1];

  const ayniDil = girdiler.find(([k]) => dil(k) === dil(istenen));
  if (ayniDil) return ayniDil[1];

  const ingilizce = girdiler.find(([k]) => dil(k) === 'en');
  if (ingilizce) return ingilizce[1];

  return girdiler[0][1];
}

/** `{{anahtar}}` yuvalarını doldurur; bilinmeyen anahtar boş kalır (eski davranış). */
export function renderString(template: string, data: SablonVerisi, locale: string): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => yereleGoreCoz(data[key], locale) || '');
}

/** Push yükü için: her değer o cihazın dilinde DÜZ dizeye iner. */
export function veriyiDuzlestir(data: SablonVerisi, locale: string): Record<string, string> {
  return Object.fromEntries(Object.entries(data).map(([k, v]) => [k, yereleGoreCoz(v, locale)]));
}
