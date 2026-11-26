import { cumleMetni, isaretliSanalDolar, pnlSanalDolar, zilMetni } from '../../src/features/sk-train/zil.metni';

/**
 * TRAIN ZİLİ · net tutar oyuncunun dilinde (KARAR 52 · K6 sanal $ kuralı · 2026-10-08)
 *
 * Z1 · net `sanalDolarMetni`den, işaretli: EN `+$1,234.50` · TR `+$1.234,50`
 *      · `-$0,75`; sıfırda `+` (istemci kuralı `isaretli`). Zilin net'i PnL'dir:
 *      `pnlSanalDolar` — cent'e sıfır yuvarlanan işaretsiz `$0,00` (#506 · iOS
 *      `SKSanalDolar.pnl`; vektör `sanal-dolar-vektorleri.json` › `pnl`). Eski yerel
 *      `dolar()` iki dilde `+$1234.50` basıyordu.
 * Z2 · `$` bir kez (KARAR 52 g); rol terimi `·` ekiyle ayrı, tutarın
 *      arkasında değil (`tr-para-bicimi` `sondaSanal` deseni geçer). Rol
 *      terimi oyuncunun dilinde: EN "VIRTUAL $", TR "sanal $" (10-08).
 * Z3 · VOID ve henüz net'i olmayan tur tutar uydurmaz.
 */
describe('Train zili', () => {
  it('Z1 · işaretli sanal $ iki dilde', () => {
    expect(isaretliSanalDolar(123_450, 'en')).toBe('+$1,234.50');
    expect(isaretliSanalDolar(123_450, 'tr')).toBe('+$1.234,50');
    expect(isaretliSanalDolar(-75, 'en')).toBe('-$0.75');
    expect(isaretliSanalDolar(-75, 'tr')).toBe('-$0,75');
    expect(isaretliSanalDolar(0, 'tr')).toBe('+$0,00');
    expect(pnlSanalDolar(0, 'tr')).toBe('$0,00');
    expect(pnlSanalDolar(-0.4, 'en')).toBe('$0.00');
    expect(pnlSanalDolar(-75, 'en')).toBe('-$0.75');
    expect(pnlSanalDolar(123_450, 'en')).toBe('+$1,234.50');
    expect(isaretliSanalDolar(Number.NaN, 'en')).toBe('—');
  });

  it('Z1–Z2 · tur kapanış gövdesi', () => {
    const m = zilMetni({ sira: 3, netP1x: BigInt(-123_450) }, 'P02', 'KAPANDI');
    expect(m.en).toEqual({ baslik: 'Train · round closed', govde: 'P02 · round 3 · net -$1,234.50 · VIRTUAL $' });
    expect(m.tr).toEqual({ baslik: 'Train · tur kapandı', govde: 'P02 · tur 3 · net -$1.234,50 · sanal $' });
    // `tr-para-bicimi` T1/T2'nin iki deseni: sonda rol terimi ve karşı dilin ondalığı yok.
    for (const g of [m.en.govde, m.tr.govde]) expect(g).not.toMatch(/\d\s+(?:VIRTUAL|sanal) \$/);
    expect(m.tr.govde).not.toMatch(/virtual/i);
    expect(m.tr.govde).not.toMatch(/\$\d+\.\d{1,2}(?!\d)/);
    expect(m.tr.govde.match(/\$/g)).toHaveLength(2); // tutar + rol terimi; tutarın arkasında ikinci $ yok
  });

  it('Z1 · tur net\'i PnL: sıfır işaretsiz (#506)', () => {
    expect(zilMetni({ sira: 4, netP1x: BigInt(0) }, 'P02', 'KAPANDI').tr.govde).toBe('P02 · tur 4 · net $0,00 · sanal $');
    expect(zilMetni({ sira: 4, netP1x: BigInt(0) }, 'P02', 'KAPANDI').en.govde).toBe('P02 · round 4 · net $0.00 · VIRTUAL $');
  });

  it('Z1 · sonuç cümlesi `para` değeri PnL: cent\'e sıfır işaretsiz (#506 · funding/net/ücret)', () => {
    const DERS = { x: 'net {{n}}' };
    const para = (deger: number) => ({ anahtar: 'x', degerler: { n: { tur: 'para' as const, deger, ondalik: 2 } } });
    for (const v of [0, 0.4, -0.4]) {
      expect(cumleMetni(para(v), DERS, 'en')).toBe('net $0.00');
      expect(cumleMetni(para(v), DERS, 'tr')).toBe('net $0,00');
    }
    expect([cumleMetni(para(75), DERS, 'en'), cumleMetni(para(-75), DERS, 'tr')]).toEqual(['net +$0.75', 'net -$0,75']);
  });

  it('Z3 · net yoksa tutar yazılmaz; VOID kendi metni', () => {
    expect(zilMetni({ sira: 1, netP1x: null }, 'P01', 'KAPANDI').tr.govde).toBe('P01 · tur 1');
    expect(zilMetni({ sira: 2, netP1x: BigInt(500) }, 'P01', 'VOID').en).toEqual({
      baslik: 'VOID · market data unavailable',
      govde: 'P01 · round 2',
    });
  });
});
