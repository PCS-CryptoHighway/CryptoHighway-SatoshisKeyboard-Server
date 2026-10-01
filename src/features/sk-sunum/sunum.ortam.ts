/**
 * Presenter'ın sunucu ortamı — saat ve zorlamanın TEK kapısı (M5 · S6-c, 2026-10-01; not §3 · §8 D3).
 *
 * Kural "yalnız üretim dışı" (`NODE_ENV ≠ production`). Ama yazılış FAIL-CLOSED:
 * üretim DIŞI sayılan ortamlar bir allowlist'tir, kalan HER değer (`production`,
 * `prod`, boş dize, yazım hatası, unutulmuş env) ÜRETİM sayılır. Gerekçe bu
 * deponun kayıtlı K-8 dersi (`store-provider/index.ts`): "production değilse
 * serbest" kuralında serbest kalmak için hiçbir şey YAPMAK gerekmiyordu ve
 * yanlış ayarlanmış bir prod sessizce açılıyordu. Burada açılmak bir ortam
 * ADI ister; kapalı kalmak hiçbir şey istemez.
 *
 * Değer çağrı anında okunur (test ortamı değiştirir; modül önbelleği yok).
 */
export type SunucuOrtami = 'production' | 'staging' | 'local';

const YEREL = new Set(['development', 'test']);

export function sunucuOrtami(): SunucuOrtami {
  const ortam = (process.env.NODE_ENV ?? '').trim();
  if (YEREL.has(ortam)) return 'local';
  if (ortam === 'staging') return 'staging';
  return 'production';
}

/** Saat ofseti ve sonuç zorlama bu sunucuda var mı. */
export function uretimDisiMi(): boolean {
  return sunucuOrtami() !== 'production';
}
