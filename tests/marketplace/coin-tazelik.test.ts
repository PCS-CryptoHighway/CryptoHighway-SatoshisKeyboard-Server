/**
 * COİN TAZELİK NÖBETİ — eşik coin başına ÖLÇÜLÜR (Server COIN dilimi, 2026-10-02 · KARAR 33 kalıbı)
 *
 *  T1  Koddaki `COIN_TAZE_MS` = ölçüm dosyasındaki `esik_ms` (her ilan edilen
 *      coin; dosyada fazla/eksik coin yok). Ölçüm yeniden koşulup sayı
 *      değişirse KIRMIZI — sessiz güncelleme yok.
 *  T2  Ölçüm dosyası kendi kuralına uyar: esik = max(5 sn, ⌈p99⌉ tam saniye);
 *      kaynak = Binance aggTrades; yüzdelikler sıralı.
 *  T3  Okuyucu eşiği coin başına uygular: PAXG 33 sn içi tik CANLI, dışı
 *      OFFLINE; BTC 5 sn dışı OFFLINE (seyrek coinin eşiği yoğun coine sızmaz).
 *
 * Gerçek ağ yok; Redis sahte istemci (canlı `market:ticks:*` anahtarına yazılmaz).
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { COIN_TAZE_MS, coinFiyatKaynagi } from '../../src/features/marketplace/coin-fiyati';
import { ILAN_EDILEN_COINLER } from '../../src/features/market/coin-kapsami';
import { TAZE_MS } from '../../src/features/sk-terminal/terminal.fiyat';

type Olcum = {
  uc: string;
  olcum_utc: string;
  coinler: Record<string, { p50_ms: number; p90_ms: number; p99_ms: number; p999_ms: number; en_buyuk_ms: number; esik_ms: number; aralik_sayisi: number }>;
};
const O: Olcum = JSON.parse(readFileSync(join(__dirname, '../../tools/kaynak-izi/coin-tazelik-olcum.json'), 'utf-8'));

describe('COİN TAZELİK — ölçülmüş eşik', () => {
  it('T1 · COIN_TAZE_MS = ölçüm dosyasının esik_ms (ilan edilen her coin, fazlası/eksiği yok)', () => {
    expect(Object.keys(O.coinler).sort()).toEqual([...ILAN_EDILEN_COINLER].sort());
    expect(Object.keys(COIN_TAZE_MS).sort()).toEqual([...ILAN_EDILEN_COINLER].sort());
    for (const c of ILAN_EDILEN_COINLER) expect([c, COIN_TAZE_MS[c]]).toEqual([c, O.coinler[c].esik_ms]);
  });

  it('T2 · ölçüm kendi kuralına uyar: esik = max(5 sn, ⌈p99⌉ s); kaynak Binance aggTrades; yüzdelikler sıralı', () => {
    expect(O.uc).toBe('https://data-api.binance.vision/api/v3/aggTrades');
    expect(O.olcum_utc).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    expect(TAZE_MS).toBe(5_000);
    for (const [c, m] of Object.entries(O.coinler)) {
      expect([c, m.esik_ms]).toEqual([c, Math.max(TAZE_MS, Math.ceil(m.p99_ms / 1000) * 1000)]);
      expect(m.aralik_sayisi).toBeGreaterThan(1000);
      expect(m.p50_ms).toBeLessThanOrEqual(m.p90_ms);
      expect(m.p90_ms).toBeLessThanOrEqual(m.p99_ms);
      expect(m.p99_ms).toBeLessThanOrEqual(m.p999_ms);
      expect(m.p999_ms).toBeLessThanOrEqual(m.en_buyuk_ms);
    }
  });

  it('T3 · okuyucu eşiği coin başına uygular (PAXG 33 sn · JUP 39 sn · BTC 5 sn)', async () => {
    const t = 1_900_000_000_000;
    const kume: Record<string, Array<{ score: number; value: string }>> = {};
    const r = {
      zRange: async (k: string, max: number, min: number) =>
        (kume[k] ?? []).filter(x => x.score >= min && x.score <= max).sort((a, b) => b.score - a.score).slice(0, 1).map(x => x.value),
    };
    const onek = `test:coin-tazelik:${process.pid}`;
    const koy = (sym: string, yas: number, fiyat: number) => {
      kume[`${onek}:${sym}:1s`] = [{ score: t - yas, value: `${t - yas}:${fiyat}` }];
    };
    const k = coinFiyatKaynagi(r as never, onek);

    koy('PAXG', 32_000, 4152.83);
    expect(await k.olc('PAXG', t)).toEqual({ price: 4152.83, at: t - 32_000 });
    koy('PAXG', 33_000, 4152.83);
    expect(await k.olc('PAXG', t)).not.toBeNull(); // sınır dahil
    koy('PAXG', 33_001, 4152.83);
    expect(await k.olc('PAXG', t)).toBeNull();

    koy('JUP', 38_500, 0.33);
    expect(await k.olc('JUP', t)).not.toBeNull();
    koy('JUP', 39_001, 0.33);
    expect(await k.olc('JUP', t)).toBeNull();

    koy('BTC', 4_999, 83800);
    expect(await k.olc('BTC', t)).not.toBeNull();
    koy('BTC', 5_001, 83800);
    expect(await k.olc('BTC', t)).toBeNull(); // PAXG'nin geniş eşiği BTC'ye sızmaz
  });
});
