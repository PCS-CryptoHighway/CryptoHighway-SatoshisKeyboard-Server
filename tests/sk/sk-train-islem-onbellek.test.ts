/**
 * S-P17-M2 · turlar arası işlem kaydı önbelleği (`mum.service.ts` › `onbellekliIslemKaydi`) — DB'siz.
 * Ölçüm: OLCUM-P17-YUK-2026-11-06 (N = 50 en ağır dakika: önbelleksiz %60, önbellekle %1,2). Davranış diff 0:
 * yalnız tam sonuç tutulur, null/eksik tutulmaz, düşük sayfa tavanı önbelleği atlar, dönen dizi kopyadır.
 */
import { onbellekliIslemKaydi, type IslemKaydi, type IslemKaydiKaynagi } from '../../src/features/sk-train/mum.service';
import { varsayilanOrtam } from '../../src/features/sk-train/tur.service';

const G = 1_790_000_040_000;
const SON = G + 59_999;
const ornek = (t: number, sira: number) => ({ openTime: t, closeTime: t, open: 1, high: 1, low: 1, close: 1, volume: 1, sira, adet: 1, ornek: 'aggTrades' }) as never;
const tam = (n = 2, sayfa = 1): IslemKaydi => ({ ornekler: Array.from({ length: n }, (_, i) => ornek(G + i, i)), tamamMs: SON, sayfa });

function sahte(cevaplar: Array<IslemKaydi | null>) {
  const cagri: Array<[string, number, number, number]> = [];
  const k: IslemKaydiKaynagi = {
    async getir(s, b, e, t) {
      cagri.push([s, b, e, t]);
      return cevaplar.length > 1 ? cevaplar.shift()! : cevaplar[0]!;
    },
  };
  return { k, cagri };
}

describe('S-P17-M2 · onbellekliIslemKaydi', () => {
  it('aynı sembol + pencere: N tur tek istek; sonuç aynı, dizi kopya (çağıran sıralaması önbelleği bozmaz)', async () => {
    const { k, cagri } = sahte([tam(3)]);
    const o = onbellekliIslemKaydi(k, { saat: () => 0 });
    const a = await o.getir('BTCUSDT', G, SON, 30);
    a!.ornekler.reverse();
    const sonuclar = await Promise.all(Array.from({ length: 49 }, () => o.getir('BTCUSDT', G, SON, 30)));
    expect(cagri).toHaveLength(1);
    for (const r of sonuclar) expect(r).toEqual(tam(3));
    expect(o.boyut()).toEqual({ girdi: 1, ornek: 3 });
  });

  it('aynı anda süren istek paylaşılır: 10 eşzamanlı çağrı → kaynakta tek istek', async () => {
    let coz!: (v: IslemKaydi) => void;
    const cagri: number[] = [];
    const k: IslemKaydiKaynagi = { getir: () => (cagri.push(1), new Promise((r) => (coz = r))) };
    const o = onbellekliIslemKaydi(k, { saat: () => 0 });
    const hepsi = Promise.all(Array.from({ length: 10 }, () => o.getir('BTCUSDT', G, SON, 30)));
    await Promise.resolve();
    coz(tam(2));
    const r = await hepsi;
    expect(cagri).toHaveLength(1);
    expect(r.every((x) => x!.ornekler.length === 2)).toBe(true);
  });

  it('S-P17-M2b · önbellekten dönen sonuç da kopya: çağıran diziyi boşaltsa/sıralasa sonraki çağrı tam veriyi alır', async () => {
    const { k, cagri } = sahte([tam(3)]);
    const o = onbellekliIslemKaydi(k, { saat: () => 0 });
    await o.getir('BTCUSDT', G, SON, 30); // kaynaktan → önbelleğe
    const onbellekten = await o.getir('BTCUSDT', G, SON, 30);
    expect(cagri).toHaveLength(1); // ikinci çağrı önbellekten
    onbellekten!.ornekler.length = 0;
    onbellekten!.tamamMs = 0;
    expect(await o.getir('BTCUSDT', G, SON, 30)).toEqual(tam(3));
    expect(o.boyut()).toEqual({ girdi: 1, ornek: 3 });
  });

  it.each([
    ['null (ağ)', null],
    ['yarım (tamamMs < son)', { ornekler: [], tamamMs: SON - 1, sayfa: 1 } as IslemKaydi],
    ['tavanı aşan sayfa', { ...tam(2, 40) }],
  ])('S-P17-M2b · paylaşılan istek %s dönünce bekleyen çağıran kendi isteğini atar', async (_ad, ilk) => {
    const coz: Array<(v: IslemKaydi | null) => void> = [];
    const cagri: number[] = [];
    const k: IslemKaydiKaynagi = { getir: (_s, _b, _e, t) => (cagri.push(t), new Promise((r) => coz.push(r))) };
    const o = onbellekliIslemKaydi(k, { saat: () => 0 });
    const birinci = o.getir('BTCUSDT', G, SON, 50);
    const ikinci = o.getir('BTCUSDT', G, SON, 30); // aynı pencere, süren isteği bekler
    await Promise.resolve();
    expect(cagri).toEqual([50]);
    coz[0]!(ilk);
    await birinci;
    for (let i = 0; i < 5 && coz.length < 2; i++) await Promise.resolve();
    expect(cagri).toEqual([50, 30]); // paylaşılan sonuç kullanılamadı → ikinci çağıran kaynağa kendisi gitti
    coz[1]!(tam(2));
    expect(await ikinci).toEqual(tam(2));
  });

  it('sembol ya da pencere farklıysa ayrı istek', async () => {
    const { k, cagri } = sahte([tam()]);
    const o = onbellekliIslemKaydi(k, { saat: () => 0 });
    await o.getir('BTCUSDT', G, SON, 30);
    await o.getir('ETHUSDT', G, SON, 30);
    await o.getir('BTCUSDT', G + 60_000, SON + 60_000, 30);
    expect(cagri.map((c) => c[0] + c[1])).toEqual(['BTCUSDT' + G, 'ETHUSDT' + G, 'BTCUSDT' + (G + 60_000)]);
  });

  it('null (ağ) ve eksik (tamamMs < son) sonuç TUTULMAZ → her çağrı kaynağa gider (deneme sayacı aynı)', async () => {
    const eksik: IslemKaydi = { ...tam(), tamamMs: SON - 1 };
    const { k, cagri } = sahte([null, eksik, tam()]);
    const o = onbellekliIslemKaydi(k, { saat: () => 0 });
    expect(await o.getir('BTCUSDT', G, SON, 30)).toBeNull();
    expect(await o.getir('BTCUSDT', G, SON, 30)).toEqual(eksik);
    expect(await o.getir('BTCUSDT', G, SON, 30)).toEqual(tam());
    await o.getir('BTCUSDT', G, SON, 30);
    expect(cagri).toHaveLength(3);
  });

  it('istenen sayfa tavanı tutulan sayfa sayısından küçükse önbellek atlanır (kaynak o tavanda eksik dönerdi)', async () => {
    const { k, cagri } = sahte([tam(2, 5)]);
    const o = onbellekliIslemKaydi(k, { saat: () => 0 });
    await o.getir('BTCUSDT', G, SON, 30);
    await o.getir('BTCUSDT', G, SON, 4);
    await o.getir('BTCUSDT', G, SON, 5);
    expect(cagri.map((c) => c[3])).toEqual([30, 4]);
  });

  it('ömür dolunca girdi düşer, kaynağa yeniden gidilir', async () => {
    let t = 0;
    const { k, cagri } = sahte([tam()]);
    const o = onbellekliIslemKaydi(k, { omurMs: 1000, saat: () => t });
    await o.getir('BTCUSDT', G, SON, 30);
    t = 1000;
    await o.getir('BTCUSDT', G, SON, 30);
    expect(cagri).toHaveLength(1);
    t = 1001;
    await o.getir('BTCUSDT', G, SON, 30);
    expect(cagri).toHaveLength(2);
  });

  it('toplam işlem tavanı aşılınca en eski girdi düşer; tavandan büyük tek sonuç hiç tutulmaz', async () => {
    const { k, cagri } = sahte([tam(3)]);
    const o = onbellekliIslemKaydi(k, { ornekTavani: 5, saat: () => 0 });
    await o.getir('A', G, SON, 30);
    await o.getir('B', G, SON, 30);
    expect(o.boyut()).toEqual({ girdi: 1, ornek: 3 }); // A düştü
    await o.getir('B', G, SON, 30);
    expect(cagri).toHaveLength(2);
    const buyuk = sahte([tam(6)]);
    const o2 = onbellekliIslemKaydi(buyuk.k, { ornekTavani: 5, saat: () => 0 });
    await o2.getir('A', G, SON, 30);
    expect(o2.boyut()).toEqual({ girdi: 0, ornek: 0 });
  });

  it('üretim ortamı TurServisi işlem kaydını önbellekle sarar', () => {
    expect(typeof (varsayilanOrtam().islemKaydi as { boyut?: unknown }).boyut).toBe('function');
  });
});
