/**
 * HESAP JETONU — sunucu ile iOS AYNI UUID'yi üretmeli (21.301 · 2026-09-18).
 *
 * Jeton iki tarafta bağımsız hesaplanır: iOS satın alma anında Apple'a verir
 * (`HesapJetonu.swift`), sunucu imzalı yükte geri gelince karşılaştırır. İki
 * uygulama bir bayt ayrışırsa HER jetonlu satın alma "başkasının" sayılır:
 * tek seferlik yolda 403, abonelikte devir hiç olmaz — sessiz ve toplu.
 *
 * Vektörler üçüncü bir uygulamayla (Python `hashlib` + `uuid`) bağımsız
 * hesaplandı; Swift sınaması aynı iki dizeyi kullanır
 * (`CryptoHighwayIOS/tools/numbers/hesap_jetonu_probe.swift`).
 */
import { hesapJetonu, jetonBuHesabinMi } from '../../src/features/store-provider/hesap-jetonu';

const VEKTORLER: Array<[string, string]> = [
  ['Ab3dEfGhIjKlMnOpQrStUvWxYz12', '74f8c4f9-485f-85c0-a285-67f6bee5144e'],
  ['ç-ğ-ü', '44e008f2-a020-84da-bbbc-3ca6e7183d3a'],
];

describe('hesap jetonu — iki taraflı sözleşme', () => {
  it.each(VEKTORLER)('%s → %s (Python ile bağımsız hesaplandı)', (uid, beklenen) => {
    expect(hesapJetonu(uid)).toBe(beklenen);
  });

  it('Apple\'ın kabul ettiği UUID biçimi: sürüm 8 + RFC varyantı', () => {
    const j = hesapJetonu('herhangi');
    expect(j).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('büyük harfle dönen jeton da tanınır (Apple biçimi garanti etmez)', () => {
    const uid = 'Ab3dEfGhIjKlMnOpQrStUvWxYz12';
    expect(jetonBuHesabinMi(hesapJetonu(uid).toUpperCase(), uid)).toBe(true);
  });

  it('🔴 ham uid jeton SAYILMAZ — eski kapı tam bunu karşılaştırıyordu', () => {
    const uid = 'Ab3dEfGhIjKlMnOpQrStUvWxYz12';
    expect(jetonBuHesabinMi(uid, uid)).toBe(false);
  });

  it('jeton yoksa "bu hesabın" DEĞİL; başka hesabın jetonu da değil', () => {
    expect(jetonBuHesabinMi(undefined, 'a')).toBe(false);
    expect(jetonBuHesabinMi('', 'a')).toBe(false);
    expect(jetonBuHesabinMi(hesapJetonu('b'), 'a')).toBe(false);
  });
});
