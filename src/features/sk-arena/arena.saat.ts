/**
 * Arena saati — presenter "hızlı mod"un TEK kapısı (M4 · S5-c, 2026-09-29; not §2.3)
 *
 * Prototipin `setRoyaleFast` / `startRoyaleNow` eylemleri sunucuya TAŞINMADI:
 * bir oyuncunun maçı hızlandırması öteki koltukların gerçek zamanını çalar.
 * Sahnede gösterim için sunucu saati `SK_CLOCK_OFFSET_MS` kadar kaydırılır
 * (yalnız üretim DIŞI; üretimde okunmaz). Worker ve uçlar aynı saati okur
 * ki lobi geri sayımı ile elenme anı tek kaynaktan gelsin.
 */
export function saatKaydirmasiMs(): number {
  if (process.env.NODE_ENV === 'production') return 0;
  const n = Number(process.env.SK_CLOCK_OFFSET_MS);
  return Number.isFinite(n) ? n : 0;
}

export function arenaSimdi(): Date {
  return new Date(Date.now() + saatKaydirmasiMs());
}
