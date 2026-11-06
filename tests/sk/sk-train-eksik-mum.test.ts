/**
 * S-P17-M · iniş denetimi notu (DENETIM-INIS-SP17-0b-M-ve-SP15-0): `kayitEksigi` aynı tur + aynı eksik ms'de
 * önceki deneme durumunu kopyalar → `eksikMum` yalnız SON denemenin mumundan gelmeli; mumsuz bir deneme
 * (olay örneği · perp yolu) önceki mumu VOID ayrıntısına taşımamalı. DB'siz: sahte servis, hattın kendi sayacı.
 */
import { GERI_DOLUM_DENEME, MumHatti, type HatServisi, type HatTuru } from '../../src/features/sk-train/mum.service';

type Ayrinti = Record<string, unknown>;
const voidler: Ayrinti[] = [];
const servis: HatServisi = {
  acikTurlar: async () => [],
  mumlariIsle: async () => undefined,
  voidEt: async (_id, _neden, ayrinti) => void voidler.push(ayrinti),
};
const tur: HatTuru = { id: 't1', sembol: 'BTCUSDT', aralik: '1m', siradakiMumMs: 0 };
const G = 1_790_000_040_000;
const MUM_A = { o: 1, h: 3, l: 0.5, c: 2 };
const MUM_B = { o: 10, h: 30, l: 5, c: 20 };

/** Hattın özel deneme yolu (`kayitEksigi`) — üretim çağrı biçimiyle. */
type Hat = { kayitEksigi(t: HatTuru, ms: number, simdi: Date, sonuc: unknown, kaynak?: string, eksikMum?: typeof MUM_A): Promise<void> };
const sonuc = () => ({ dusenDeneme: 0, voidEdilen: 0 });

describe('S-P17-M · eksikMum yalnız son denemenin mumundan', () => {
  beforeEach(() => void (voidler.length = 0));

  it('mumlu deneme → durum mumu taşır; aynı ms mumsuz deneme → mum silinir; tavanda VOID eksikMum TAŞIMAZ', async () => {
    const hat = new MumHatti(servis, { getir: async () => null });
    const h = hat as unknown as Hat;
    await h.kayitEksigi(tur, G, new Date(G + 60_000), sonuc(), 'aggTrades', MUM_A);
    expect(hat.kayitDurumu('t1')).toMatchObject({ eksikMs: G, denemeler: 1, eksikMum: MUM_A });
    await h.kayitEksigi(tur, G, new Date(G + 120_000), sonuc(), 'aggTrades');
    expect(hat.kayitDurumu('t1')).toMatchObject({ eksikMs: G, denemeler: 2 });
    expect(hat.kayitDurumu('t1')).not.toHaveProperty('eksikMum');
    await h.kayitEksigi(tur, G, new Date(G + 180_000), sonuc(), 'aggTrades');
    expect(voidler).toHaveLength(1);
    expect(voidler[0]).toEqual({ sembol: 'BTCUSDT', aralik: '1m', eksikMumMs: G, kaynak: 'aggTrades', deneme: GERI_DOLUM_DENEME });
  });

  it('her deneme mumlu → VOID son denemenin mumunu taşır (eski mum değil)', async () => {
    const hat = new MumHatti(servis, { getir: async () => null });
    const h = hat as unknown as Hat;
    await h.kayitEksigi(tur, G, new Date(G + 60_000), sonuc(), 'aggTrades', MUM_A);
    await h.kayitEksigi(tur, G, new Date(G + 120_000), sonuc(), 'aggTrades', MUM_A);
    await h.kayitEksigi(tur, G, new Date(G + 180_000), sonuc(), 'aggTrades', MUM_B);
    expect(voidler).toEqual([{ sembol: 'BTCUSDT', aralik: '1m', eksikMumMs: G, kaynak: 'aggTrades', deneme: GERI_DOLUM_DENEME, eksikMum: MUM_B }]);
  });

  it('başka ms\'e geçen eksiklik yeni durumla başlar (önceki mum taşınmaz)', async () => {
    const hat = new MumHatti(servis, { getir: async () => null });
    const h = hat as unknown as Hat;
    await h.kayitEksigi(tur, G, new Date(G + 60_000), sonuc(), 'aggTrades', MUM_A);
    await h.kayitEksigi(tur, G + 60_000, new Date(G + 120_000), sonuc(), 'aggTrades');
    expect(hat.kayitDurumu('t1')).toEqual({ eksikMs: G + 60_000, denemeler: 1, sonrakiDenemeMs: expect.any(Number) });
  });
});
