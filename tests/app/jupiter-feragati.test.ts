/**
 * Uygulama içi bildirimde Jupiter feragati (MAGAZA-2.0 §12.4 + §12.8 bulgu 1,
 * KARAR: Reader 2026-09-28 "olur"). Mağaza metni Jupiter'i anıyor; uygulama
 * aynı güvenceyi vermeli. Metin onaylı cümleyle BİREBİR — değişirse bu test
 * kırılır ve hukuki onay yeniden gerekir. DB istemez.
 */
import { DEFAULT_DISCLAIMERS, DEFAULT_DISCLAIMERS_TR } from '../../src/features/app/disclaimer.config';

const EN = '• BTC, ETH, SOL, JUP and PAXG appear only as live price references for gameplay. CryptoHighway is not affiliated with Jupiter or any other crypto project, and it does not sell, hold or transfer any crypto asset.';
const TR = "• BTC, ETH, SOL, JUP ve PAXG yalnızca oynanış için canlı fiyat referansı olarak görünür. CryptoHighway'in Jupiter ya da başka bir kripto projesiyle bağı yoktur; hiçbir kripto varlığı satmaz, tutmaz ya da aktarmaz.";

describe('Jupiter feragati — firstLaunch', () => {
  it.each([
    ['EN', DEFAULT_DISCLAIMERS.firstLaunch.body, EN, '• Binance is a trademark'],
    ['TR', DEFAULT_DISCLAIMERS_TR.firstLaunch.body, TR, '• Binance, sahibinin ticari markasıdır'],
  ])('%s: tek madde, birebir, Binance maddesinin hemen ardında', (_dil, body, cumle, binance) => {
    const maddeler = body.split('\n\n');
    expect(maddeler.filter((m) => m === cumle)).toHaveLength(1);
    const i = maddeler.indexOf(cumle);
    expect(maddeler[i - 1].startsWith(binance)).toBe(true);
  });

  it('iki dilde madde sayısı eşit', () => {
    expect(DEFAULT_DISCLAIMERS.firstLaunch.body.split('\n\n')).toHaveLength(
      DEFAULT_DISCLAIMERS_TR.firstLaunch.body.split('\n\n').length,
    );
  });
});
