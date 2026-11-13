/**
 * Blok 517 A2 · forceOrder işçisi + okuyucu — KARAR-NOTU-517 §1 · §4 (Z1–Z13, Z8b, O1–O4); Blok 522: Z14 · Z15.
 *
 * Redis AÇIKÇA `redis://127.0.0.1:6380` (SK örneği); 6379'a dokunulmaz. Her
 * test kendi önekini kullanır ve sonunda öneğin anahtarlarını siler. Soket,
 * saat ve zamanlayıcı enjekte: Binance'e bağlanılmaz (canlı kanıt ayrı koşu).
 * Mutasyon: tools/nobet/oyun_dilimi_517_mutasyon.py.
 */
import { EventEmitter } from 'events';
import { readFileSync } from 'fs';
import { join } from 'path';
import { createClient } from 'redis';
import { PHASE_FLAG_SEED } from '../../src/features/configuration/feature-flag.service';
import {
  LIQ_KAPAT_LUA,
  LIQ_YAZ_LUA,
  akisMesajiCoz,
  dkKovalari,
  kapsamHesapla,
  kaynakSec,
  liqAnahtar,
  yenidenBaglanmaMs,
} from '../../src/features/sk-train/zorunlu-akis.kayit';
import { akisOku } from '../../src/features/sk-train/zorunlu-akis.okuyucu';
import { SK_LIQ_BAYRAGI, ZorunluAkisDinleyici, type LiqRedis, type LiqSoket } from '../../src/workers/sk-zorunlu-akis.worker';

const REDIS_URL = 'redis://127.0.0.1:6380';
const r = createClient({ url: REDIS_URL });
let sayi = 0;
const onekler: string[] = [];
const yeniOnek = () => {
  const o = `sk:liq:test517:${process.pid}:${++sayi}`;
  onekler.push(o);
  return o;
};

beforeAll(async () => {
  await r.connect();
});
afterAll(async () => {
  for (const o of onekler) {
    const anahtarlar = await r.keys(`${o}:*`);
    if (anahtarlar.length) await r.del(anahtarlar);
  }
  await r.quit();
});

class SahteSoket extends EventEmitter implements LiqSoket {
  readyState = 0;
  oldu = false;
  ac() {
    this.readyState = 1;
    this.emit('open');
  }
  gonder(c: unknown) {
    this.emit('message', JSON.stringify(c));
  }
  terminate() {
    if (this.oldu) return;
    this.oldu = true;
    this.readyState = 3;
    this.emit('close');
  }
}

const nabiz = (E = 1) => ({ stream: 'btcusdt@markPrice@1s', data: { e: 'markPriceUpdate', E, s: 'BTCUSDT', p: '65000' } });
const tasfiye = (o: Record<string, unknown>, E = 1) => ({
  stream: 'btcusdt@forceOrder',
  data: { e: 'forceOrder', E, o: { s: 'BTCUSDT', S: 'SELL', o: 'LIMIT', f: 'IOC', q: '0.010', p: '64000', ap: '64100', X: 'FILLED', l: '0.010', z: '0.010', T: E, ...o } },
});

interface Kurulum {
  d: ZorunluAkisDinleyici;
  soketler: SahteSoket[];
  saat: { t: number };
  zaman: { fn: () => void; ms: number; iptal: boolean }[];
  onek: string;
  k: ReturnType<typeof liqAnahtar>;
  bayrak: { acik: boolean };
  red: { bozuk: boolean; cagrilar: string[] };
  loglar: { ad: string; veri: unknown }[];
}

function kur(t0 = 1_800_000_000_000, yut?: (m: ReturnType<typeof akisMesajiCoz>) => boolean): Kurulum {
  const onek = yeniOnek();
  const saat = { t: t0 };
  const soketler: SahteSoket[] = [];
  const zaman: Kurulum['zaman'] = [];
  const bayrak = { acik: true };
  const red = { bozuk: false, cagrilar: [] as string[] };
  const loglar: Kurulum['loglar'] = [];
  const kayit = (ad: string, veri?: unknown) => loglar.push({ ad, veri });
  // Gerçek 6380 istemcisi üstünde ince sarmal: `bozuk` iken Redis yazamıyor.
  const redis = {
    get isReady() {
      return !red.bozuk && r.isReady;
    },
    eval: async (betik: string, o: { keys: string[]; arguments: string[] }) => {
      red.cagrilar.push(betik === LIQ_YAZ_LUA ? 'YAZ' : betik === LIQ_KAPAT_LUA ? 'KAPAT' : '?');
      if (red.bozuk) throw new Error('bozuk');
      return r.eval(betik, o);
    },
    hSet: (k: string, v: Record<string, string>) => r.hSet(k, v),
  } as unknown as LiqRedis;
  const d = new ZorunluAkisDinleyici({
    redis,
    onek,
    bayrak: async () => bayrak.acik,
    soketYap: () => {
      const s = new SahteSoket();
      soketler.push(s);
      return s;
    },
    saat: () => saat.t,
    zamanla: (fn, ms) => {
      const h = { fn, ms, iptal: false };
      zaman.push(h);
      return h;
    },
    iptal: (h) => {
      (h as { iptal: boolean }).iptal = true;
    },
    log: { info: kayit, warn: kayit, error: kayit } as never,
    yut,
  });
  return { d, soketler, saat, zaman, onek, k: liqAnahtar(onek), bayrak, red, loglar };
}

const kapsamlar = async (x: Kurulum) => r.zRange(x.k.kapsam, 0, -1);
const son = <T>(a: T[]) => a[a.length - 1];

describe('Z1 · ayrıştırma (pilot onForce aynen)', () => {
  it('gerçek çerçeve: q = z‖q, p = ap‖p, usd mikro-$', () => {
    const m = akisMesajiCoz(JSON.stringify(tasfiye({ q: '0.010', z: '0.020', p: '64000', ap: '64100', S: 'BUY', T: 5 }, 7)));
    expect(m).toEqual({ tur: 'tasfiye', olay: { sym: 'BTCUSDT', T: 5, S: 'BUY', usdMikro: Math.round(0.02 * 64100 * 1e6), E: 7 } });
    const y = akisMesajiCoz(JSON.stringify(tasfiye({ z: '', ap: '', q: '0.5', p: '100', T: 0 }, 9)));
    expect(y).toMatchObject({ tur: 'tasfiye', olay: { usdMikro: 50_000_000, T: 9 } });
  });
  it('kapsam dışı sembol, sıfır/NaN miktar, bozuk yön, bozuk JSON atlanır; markPrice nabızdır', () => {
    expect(akisMesajiCoz(JSON.stringify(tasfiye({ s: 'KGENUSDT' })))).toEqual({ tur: 'atla' });
    expect(akisMesajiCoz(JSON.stringify(tasfiye({ z: '0', q: '0' })))).toEqual({ tur: 'atla' });
    expect(akisMesajiCoz(JSON.stringify(tasfiye({ ap: 'x', p: 'y' })))).toEqual({ tur: 'atla' });
    expect(akisMesajiCoz(JSON.stringify(tasfiye({ S: 'LONG' })))).toEqual({ tur: 'atla' });
    expect(akisMesajiCoz('{nope')).toEqual({ tur: 'atla' });
    expect(akisMesajiCoz(JSON.stringify(nabiz()))).toEqual({ tur: 'nabiz' });
  });
});

describe('Z4 · mikro-$ tamsayı', () => {
  it('0,57 × 100 = 57 $ kesin (kayan nokta 56,99999999 vermez)', () => {
    const m = akisMesajiCoz(JSON.stringify(tasfiye({ z: '0.57', ap: '100' })));
    expect(m).toMatchObject({ olay: { usdMikro: 57_000_000 } });
  });
});

describe('Redis yazımı (6380)', () => {
  it('Z2 · aynı olay iki kez → toplam bir kez', async () => {
    const x = kur();
    await x.d.basla();
    await x.d.bayrakTik();
    const s = x.soketler[0];
    s.ac();
    const T = x.saat.t - 5000;
    s.gonder(tasfiye({ T, z: '1', ap: '100', S: 'SELL' }, T));
    s.gonder(tasfiye({ T, z: '1', ap: '100', S: 'SELL' }, T));
    await x.d.bekle();
    expect(await r.zCard(x.k.ham('BTCUSDT'))).toBe(1);
    const h = await r.hGetAll(x.k.dk('BTCUSDT', Math.floor(T / 60000) * 60000));
    expect(h).toEqual({ sm: '100000000', ns: '1' });
  });

  it('Z3 · ham 3 sa budama: 3 sa + 1 ms eski düşer, tam 3 sa kalır', async () => {
    const x = kur();
    await x.d.basla();
    await x.d.bayrakTik();
    const s = x.soketler[0];
    s.ac();
    const eski = x.saat.t - 3 * 3600000 - 1;
    const sinir = x.saat.t - 3 * 3600000;
    s.gonder(tasfiye({ T: eski }, eski));
    s.gonder(tasfiye({ T: sinir, S: 'BUY' }, sinir));
    s.gonder(tasfiye({ T: x.saat.t, z: '2' }, x.saat.t)); // budama bu yazımda
    await x.d.bekle();
    const uyeler = await r.zRange(x.k.ham('BTCUSDT'), 0, -1);
    expect(uyeler.map((u) => Number(u.split('|')[0]))).toEqual([sinir, x.saat.t]);
  });

  it('Z6 · kopuş → aralık [from, son] (kopuş anı değil)', async () => {
    const x = kur();
    const t0 = x.saat.t;
    await x.d.basla();
    await x.d.bayrakTik();
    const s = x.soketler[0];
    s.ac();
    s.gonder(nabiz());
    await x.d.bekle();
    x.saat.t = t0 + 1000;
    s.gonder(nabiz());
    await x.d.bekle();
    x.saat.t = t0 + 5000;
    s.terminate();
    await x.d.bekle();
    expect(await kapsamlar(x)).toEqual([`${t0}:${t0 + 1000}:kopus`]);
    expect(await r.exists(x.k.kapsamAcik)).toBe(0);
    expect(x.d.durum).toMatchObject({ st: 'kopuk', fails: 1, soket: false });
    expect(son(x.zaman).ms).toBe(1500);
  });

  it('Z7 · açılışta yetim açık aralık [from, son] ile kapanır', async () => {
    const x = kur();
    const f = x.saat.t - 50_000;
    await r.hSet(x.k.kapsamAcik, { from: String(f), son: String(f + 20_000) });
    await x.d.basla();
    expect(await kapsamlar(x)).toEqual([`${f}:${f + 20_000}:yeniden-baslama`]);
    expect(await r.exists(x.k.kapsamAcik)).toBe(0);
  });

  it('Z14 · açılışta Redis yok → yetim kapanış bekletilir; ilk YAZ eski aralığı ezmez', async () => {
    const x = kur();
    const t0 = x.saat.t;
    const f = t0 - 50_000;
    await r.hSet(x.k.kapsamAcik, { from: String(f), son: String(f + 20_000) });
    x.red.bozuk = true;
    await x.d.basla();
    expect(x.d.durum.bekleyenKapanis).toBe('yeniden-baslama');
    x.red.bozuk = false;
    x.red.cagrilar = [];
    await x.d.bayrakTik();
    const s = x.soketler[0];
    s.ac();
    s.gonder(nabiz());
    await x.d.bekle();
    expect(x.red.cagrilar).toEqual(['KAPAT', 'YAZ']);
    expect(await kapsamlar(x)).toEqual([`${f}:${f + 20_000}:yeniden-baslama`]);
    expect(await r.hGetAll(x.k.kapsamAcik)).toEqual({ from: String(t0), son: String(t0) });
    expect(x.d.durum.bekleyenKapanis).toBeNull();
  });

  it('Z5 · nabız 10 sn yok → terminate + sessiz aralık; Z12 · çift kapanış yok', async () => {
    const x = kur();
    const t0 = x.saat.t;
    await x.d.basla();
    await x.d.bayrakTik();
    const s = x.soketler[0];
    s.ac();
    s.gonder(nabiz());
    await x.d.bekle();
    x.saat.t = t0 + 10_000;
    x.d.bekciTik();
    expect(s.oldu).toBe(false);
    x.saat.t = t0 + 10_000 + 1;
    const kapatOnce = x.red.cagrilar.filter((c) => c === 'KAPAT').length;
    x.d.bekciTik();
    await x.d.bekle();
    expect(s.oldu).toBe(true);
    expect(await kapsamlar(x)).toEqual([`${t0}:${t0}:sessiz`]);
    // terminate'in ardından gelen close ikinci kapanış YAZMAZ (Z12)
    expect(x.red.cagrilar.filter((c) => c === 'KAPAT').length - kapatOnce).toBe(1);
    expect(x.loglar.filter((l) => l.ad === 'sk.liq.kapsam.kapandi')).toHaveLength(1);
  });

  it('Z11 · mesajsız soket: açılış + 10 sn → terminate, fails+1, aralık açılmaz', async () => {
    const x = kur();
    const t0 = x.saat.t;
    await x.d.basla();
    await x.d.bayrakTik();
    const s = x.soketler[0];
    s.ac();
    x.saat.t = t0 + 9000;
    x.d.bekciTik();
    expect(s.oldu).toBe(false);
    x.saat.t = t0 + 10_000 + 1;
    x.d.bekciTik();
    await x.d.bekle();
    expect(s.oldu).toBe(true);
    expect(x.d.durum.fails).toBe(1);
    expect(await kapsamlar(x)).toEqual([]);
    expect(await r.exists(x.k.kapsamAcik)).toBe(0);
  });

  it('Z10 · Redis yazamıyor → aralık son başarılı sonda `redis` kapanır; dönüşte kapanış YENİ açılıştan önce', async () => {
    const x = kur();
    const t0 = x.saat.t;
    await x.d.basla();
    await x.d.bayrakTik();
    const s = x.soketler[0];
    s.ac();
    s.gonder(nabiz());
    await x.d.bekle();
    x.saat.t = t0 + 1000;
    s.gonder(nabiz());
    await x.d.bekle();
    x.red.bozuk = true;
    x.saat.t = t0 + 2000;
    s.gonder(tasfiye({ T: t0 + 2000 }, t0 + 2000)); // kaybolan olay
    await x.d.bekle();
    x.saat.t = t0 + 3000;
    s.gonder(nabiz());
    await x.d.bekle();
    expect(x.d.durum.bekleyenKapanis).toBe('redis');
    x.red.bozuk = false;
    x.red.cagrilar = [];
    x.saat.t = t0 + 4000;
    s.gonder(nabiz());
    await x.d.bekle();
    expect(x.red.cagrilar).toEqual(['KAPAT', 'YAZ']);
    expect(await kapsamlar(x)).toEqual([`${t0}:${t0 + 1000}:redis`]);
    expect(await r.hGetAll(x.k.kapsamAcik)).toEqual({ from: String(t0 + 4000), son: String(t0 + 4000) });
    // okuyucu o süreyi «tam» demez
    const o = await akisOku('BTCUSDT', 1, t0, t0 + 4000, t0 + 4000, r, x.onek);
    expect(o).toMatchObject({ kismi: true, kapsamBas: t0 + 4000, nKarsi: 0 });
  });

  it('Z13 · açıkken bayrak kapanır → sebep=bayrak, soket kapalı; Z9 · bayrak kapalıyken soket yok', async () => {
    const x = kur();
    const t0 = x.saat.t;
    await x.d.basla();
    await x.d.bayrakTik();
    const s = x.soketler[0];
    s.ac();
    s.gonder(nabiz());
    await x.d.bekle();
    x.bayrak.acik = false;
    x.saat.t = t0 + 2000;
    await x.d.bayrakTik();
    await x.d.bekle();
    expect(s.oldu).toBe(true);
    expect(await kapsamlar(x)).toEqual([`${t0}:${t0}:bayrak`]);
    expect(x.d.durum).toMatchObject({ st: 'kapali', soket: false, fails: 0 });
    expect(await r.hGet(x.k.durum, 'st')).toBe('kapali');

    const y = kur();
    y.bayrak.acik = false;
    await y.d.basla();
    await y.d.bayrakTik();
    expect(y.soketler).toHaveLength(0);
  });

  it('Z9 · bayrak tohumu: SK_LIQ_STREAM_ENABLED listede, «kapalı doğar»; run-worker başlatır', () => {
    const f = PHASE_FLAG_SEED.find((b) => b.key === SK_LIQ_BAYRAGI);
    expect(f?.description.toLocaleLowerCase('tr')).toMatch(/kapalı doğar/);
    const kaynak = readFileSync(join(__dirname, '../../src/workers/run-worker.ts'), 'utf8');
    expect(kaynak).toMatch(/^ {2}(?:isci\('\w+', )?startSkZorunluAkisWorker\(\)\)?;/m); // X207: durdurucusu ortak kapanışa kayıtlı
  });
});

describe('Z8 · yeniden bağlanma tavanı + çırpınma', () => {
  /** Bir bağlantı: aç, bir mesaj yaz (canlı), `omurMs` sonra kopar. */
  async function cirpin(x: Kurulum, omurMs: number) {
    const s = son(x.soketler);
    s.ac();
    s.gonder(nabiz());
    await x.d.bekle();
    x.saat.t += omurMs;
    x.d.bekciTik();
    s.terminate();
    await x.d.bekle();
    const z = son(x.zaman);
    x.saat.t += z.ms;
    z.fn();
  }

  it('< 60 sn yaşayan bağlantı fails\'i sıfırlayamaz → 10. kopuşta 5 dk soğuma; bekleme 1,5 sn × fails, tavan 15 sn', async () => {
    const x = kur();
    await x.d.basla();
    await x.d.bayrakTik();
    const beklemeler: number[] = [];
    for (let i = 0; i < 9; i++) {
      x.saat.t += 0;
      const s = son(x.soketler);
      s.ac();
      s.gonder(nabiz());
      await x.d.bekle();
      // ilk canlı anın 59 sn sonrası: sıfırlama eşiğinin hemen altı (bekçi bağlantı boyunca koşar)
      x.saat.t += 59_000;
      x.d.bekciTik();
      s.gonder(nabiz());
      await x.d.bekle();
      s.terminate();
      await x.d.bekle();
      const z = son(x.zaman);
      beklemeler.push(z.ms);
      x.saat.t += z.ms;
      z.fn();
    }
    expect(beklemeler).toEqual([1500, 3000, 4500, 6000, 7500, 9000, 10_500, 12_000, 13_500]);
    expect(yenidenBaglanmaMs(20)).toBe(15_000);
    expect(x.d.durum.fails).toBe(9);
    const s = son(x.soketler);
    s.ac();
    s.gonder(nabiz());
    await x.d.bekle();
    s.terminate();
    await x.d.bekle();
    expect(x.d.durum.st).toBe('soguma');
    expect(son(x.zaman).ms).toBe(300_000);
    expect(x.loglar.filter((l) => l.ad === 'sk.liq.soguma')).toHaveLength(1);
  });

  it('≥ 60 sn canlı kalan bağlantı fails\'i sıfırlar', async () => {
    const x = kur();
    await x.d.basla();
    await x.d.bayrakTik();
    await cirpin(x, 1000);
    await cirpin(x, 1000);
    expect(x.d.durum.fails).toBe(2);
    const s = son(x.soketler);
    s.ac();
    s.gonder(nabiz());
    await x.d.bekle();
    x.saat.t += 60_000;
    s.gonder(nabiz());
    x.d.bekciTik();
    expect(x.d.durum.fails).toBe(0);
  });

  it('Z8b · soğuma bitince fails=0 ile YENİ 10\'luk seri', async () => {
    const x = kur();
    await x.d.basla();
    await x.d.bayrakTik();
    for (let i = 0; i < 9; i++) await cirpin(x, 1000);
    const s = son(x.soketler);
    s.ac();
    s.terminate();
    await x.d.bekle();
    const z = son(x.zaman);
    expect(z.ms).toBe(300_000);
    expect(x.d.durum.st).toBe('soguma');
    const soketSayisi = x.soketler.length;
    x.saat.t += 300_000;
    z.fn();
    expect(x.soketler.length).toBe(soketSayisi + 1);
    expect(x.d.durum.fails).toBe(0);
    await cirpin(x, 1000);
    expect(x.d.durum).toMatchObject({ fails: 1 });
    expect(x.d.durum.st).not.toBe('soguma');
  });

  it('Z15 · soğumada bayrak kapanır → fails=0; yeniden açılışta ilk kopuş 1,5 sn bekler, soğuma değil', async () => {
    const x = kur();
    await x.d.basla();
    await x.d.bayrakTik();
    for (let i = 0; i < 9; i++) await cirpin(x, 1000);
    const s = son(x.soketler);
    s.ac();
    s.terminate();
    await x.d.bekle();
    expect(x.d.durum).toMatchObject({ st: 'soguma', fails: 10 });
    x.bayrak.acik = false;
    await x.d.bayrakTik();
    await x.d.bekle();
    expect(x.d.durum).toMatchObject({ st: 'kapali', fails: 0 });
    x.bayrak.acik = true;
    await x.d.bayrakTik();
    const y = son(x.soketler);
    y.ac();
    y.terminate();
    await x.d.bekle();
    expect(x.d.durum).toMatchObject({ st: 'kopuk', fails: 1 });
    expect(son(x.zaman).ms).toBe(1500);
    expect(x.loglar.filter((l) => l.ad === 'sk.liq.soguma')).toHaveLength(1);
  });
});

describe('O · okuyucu kuralları (saf)', () => {
  const S = 10_000_000_000;
  it('O1 · kaynak seçimi: ham sınırı simdi − 3 sa + 60 sn; eski hizasız → null', () => {
    const sinir = S - 3 * 3600000 + 60_000;
    expect(kaynakSec(sinir, S, S)).toBe('ham');
    const eskiHizali = Math.floor((sinir - 1) / 60000) * 60000 - 60000;
    expect(kaynakSec(sinir - 1, S, S)).toBeNull();
    expect(kaynakSec(eskiHizali, eskiHizali + 60000 - 1, S)).toBe('dk');
  });
  it('O3 · dk sınırı + to+1: kovalar from … to−59999', () => {
    const f = 6_000_000_000;
    expect(kaynakSec(f, f + 120_000 - 1, S)).toBe('dk');
    expect(kaynakSec(f, f + 120_000, S)).toBeNull();
    expect(kaynakSec(f + 1, f + 120_000 - 1, S)).toBeNull();
    expect(dkKovalari(f, f + 120_000 - 1)).toEqual([f, f + 60_000]);
  });
  it('O2 · kısmi: tek aralık örterse tam; delik / geç başlama / bayat açık → kısmi', () => {
    expect(kapsamHesapla([{ from: 100, to: 500, sebep: 'kopus' }], null, 100, 500, 1000)).toEqual({ kismi: false, kapsamBas: 100 });
    expect(
      kapsamHesapla(
        [
          { from: 100, to: 200, sebep: 'kopus' },
          { from: 250, to: 500, sebep: 'kopus' },
        ],
        null,
        100,
        500,
        1000,
      ),
    ).toEqual({ kismi: true, kapsamBas: 250 });
    expect(kapsamHesapla([{ from: 150, to: 500, sebep: 'kopus' }], null, 100, 500, 1000).kismi).toBe(true);
    // bayat açık aralık (son 10 sn'den eski): bitiş `son`
    expect(kapsamHesapla([], { from: 100, son: S - 10_000 - 1 }, 100, S, S)).toEqual({ kismi: true, kapsamBas: null });
  });
  it('O4 · açık aralık: taze → bitiş simdi (tam); to > simdi fırlatır', () => {
    expect(kapsamHesapla([], { from: 100, son: S - 900 }, 100, S, S)).toEqual({ kismi: false, kapsamBas: 100 });
    expect(kapsamHesapla([], { from: 100, son: S - 10_000 }, 100, S, S).kismi).toBe(false);
    expect(() => kapsamHesapla([], null, 0, S + 1, S)).toThrow(RangeError);
  });
});

describe('O · okuyucu Redis üstünde (işçinin yazdığından)', () => {
  it('yön: +1 → sıkışan BUY; ham yolu toplamlar; eski pencere dk yolundan', async () => {
    const x = kur();
    const t0 = x.saat.t;
    await x.d.basla();
    await x.d.bayrakTik();
    const s = x.soketler[0];
    s.ac();
    s.gonder(nabiz());
    s.gonder(tasfiye({ T: t0 - 100, S: 'BUY', z: '1', ap: '10' }, t0 - 100));
    s.gonder(tasfiye({ T: t0 - 50, S: 'SELL', z: '2', ap: '10' }, t0 - 50));
    s.gonder(tasfiye({ T: t0 - 40, S: 'SELL', z: '0.57', ap: '100' }, t0 - 40));
    await x.d.bekle();
    x.saat.t = t0 + 500;
    const o = await akisOku('BTCUSDT', 1, t0 - 1000, t0 + 500, x.saat.t, r, x.onek);
    expect(o).toEqual({ sikisan$: 10, karsi$: 77, nSikisan: 1, nKarsi: 2, kismi: true, kapsamBas: t0, altSinir: true });
    const ters = await akisOku('BTCUSDT', -1, t0, t0 + 500, x.saat.t, r, x.onek);
    expect(ters).toMatchObject({ sikisan$: 0, karsi$: 0, kismi: false, kapsamBas: t0 });
    await expect(akisOku('BTCUSDT', 1, t0, x.saat.t + 1, x.saat.t, r, x.onek)).rejects.toThrow(RangeError);

    // 4 sa sonra: ham budanmış olabilir, dakika toplamı hizalı pencereden okunur
    const dk = Math.floor((t0 - 100) / 60000) * 60000;
    const sonra = t0 + 4 * 3600000;
    const eski = await akisOku('BTCUSDT', -1, dk, dk + 60000 - 1, sonra, r, x.onek);
    expect(eski).toMatchObject({ sikisan$: 77, karsi$: 10, nSikisan: 2, nKarsi: 1, kismi: true });
    expect(await akisOku('BTCUSDT', -1, dk + 1, dk + 60000 - 1, sonra, r, x.onek)).toBeNull();
  });
});
