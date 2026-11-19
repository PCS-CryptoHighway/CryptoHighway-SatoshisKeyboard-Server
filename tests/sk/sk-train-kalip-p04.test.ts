/**
 * TRAIN · TS-2d · kalıp `bolge` (ALGI) — P04 destek/direnç bölgesi.
 *
 * Beklenen değerlerin TEK kaynağı `tests/sk/train/vektorler/p04.json`: pilot
 * sayfasının kendi fonksiyonları (`shape` · `judge` · `countTurns` ·
 * `lockDraft` · `catchUp`→`onPrice`/`onClose` · `renderF4` · `renderF5` ·
 * `sentence`) başsız Chrome'da gerçek BTCUSDT mumlarıyla çağrıldı. Burada
 * sunucu kalıbı aynı girdilerle koşar ve sonuç BİREBİR (`toBe`/`toEqual`,
 * kayan nokta dahil) eşleşmelidir.
 *
 *  V · vektör dosyası (kaynak, sabitler, mum bütünlüğü, ATR çapraz denetimi)
 *  Ş · şekil + yargı (çizim sınırları, ret nedenleri)
 *  B · tek bölge uçtan uca (uç işleyicisi → bellek içi motor → kapanmış 1m mum)
 *  P · pilotun kendi SMA ATR'siyle aynı kural (ATR farkı ayrı alan, kural aynı)
 *  T · tur (3 bölge, aralarda sayfa kapalı) + 2. tur + MAXZ sefer geneli
 *  C · sonuç cümlesi + sefer karnesi (renderF5)
 *  G · gövde, tazelik, idempotency, mum boşluğu, ücret yok
 *  K · KARAR 140: veri boşluğunda VOID bölge başına (iki motor aynı kanca: `kismiVoid`)
 */
import fs from 'fs';
import path from 'path';

import type { Mum } from '../../src/features/market/klines.service';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';
import { wilderAtr } from '../../src/features/sk-train/atr';
import { trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit';
import {
  AnlikDegistiHatasi,
  BellekTurMotoru,
  TRAIN_KALIPLARI,
  TrainHatasi,
  bitenDeneyimMi,
  type CanliFiyat,
} from '../../src/features/sk-train/kalip.arayuz';
import {
  BOLGE_KAYNAK_IZLERI,
  BOLGE_KURAL_LITERALLERI,
  BOLGE_SABITLERI,
  BOLGE_YOL_KURALI,
  bolgeCiz,
  bolgeCumleleri,
  bolgeKalibi,
  bolgeKismiVoid,
  bolgeleriYurut,
  bolgeSabitleri,
  bolgeSeferKarnesi,
  bolgeSekli,
  bolgeYargisi,
  donusSay,
  fiyatOlayi,
  type Bolge,
  type BolgeCumlesi,
  type BolgeKarari,
  type BolgeTurDurumu,
  type BolgeTurKarnesi,
} from '../../src/features/sk-train/kalip/bolge';

const KOK = path.resolve(__dirname, '../..');
type HamMum = [number, string, string, string, string, number];
type PilotBolge = Record<string, unknown> & { id: string; st: string };
interface PilotYargi { side: string; gap: number; wAtr: number; dAtr: number; turns: number; ok: boolean; why: string | null; neden: string | null }
interface PilotKosu { sekil: { y0: number; y1: number }; yargi: PilotYargi; kilit: PilotBolge | null; son: PilotBolge | null }
interface Cizim { a: number; b: number; dokunus: boolean }
interface Vektor {
  kaynakIzi: Record<string, string>;
  pilot: { dosya: string; sha256: string };
  kaynak: { endpointler: string[] };
  sabitler: Record<string, number | string>;
  mumBicimi: string[];
  mumlar1m: HamMum[];
  mumlar5m: HamMum[];
  cizimler: Array<{
    id: string; kilitMs: number; kilitFiyat: number; simdiMs: number; cizim: Cizim; atr: { wilder: number; sma: number };
    beklenen: PilotKosu; pilotSma: PilotKosu; sinir?: { olayFiyati?: number; ilkGirisMs?: number; ilkNoktaFiyati?: number };
  }>;
  yargilar: { kilitMs: number; kilitFiyat: number; atrWilder: number; durumlar: Array<{ id: string; cizim: Cizim; sekil: { y0: number; y1: number }; yargi: PilotYargi }> };
  tur: {
    adimlar: Array<{ kilitMs: number; kilitFiyat: number; cizim: Cizim; atrWilder: number }>;
    simdiMs: number;
    beklenen: { izler: Array<{ once: PilotBolge[]; ok: boolean; why: string | null }>; son: PilotBolge[]; f4: { baslik: string; dd: string[]; rozet: string[]; satirlar: string[] } };
  };
  maxz: { kilitMs: number; kilitFiyat: number; cizimler: Cizim[]; beklenen: Array<{ ok: boolean; acik: number; neden: string | null }> };
  cumleler: Array<{ id: string; bolgeler: PilotBolge[]; beklenen: { en: string; tr: string; f5: { baslik: string; dd: string[]; buyuk?: string; karakter?: string } } }>;
}

const V = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/p04.json'), 'utf-8')) as Vektor;
const mum = (k: HamMum): Mum => ({ openTime: k[0], open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: 0, closeTime: k[5] });
const M1 = V.mumlar1m.map(mum);
const M5 = V.mumlar5m.map(mum);
const S = bolgeSabitleri(BOLGE_SABITLERI);
const kl120 = (L: number) => M5.filter((m) => m.closeTime < L).slice(-S.NK);
const idsiz = (z: PilotBolge | Bolge) => {
  const { id: _id, ...geri } = z as Record<string, unknown>;
  return geri;
};
const govde = (c: Cizim) => ({ kalip: 'bolge', karar: { cizim: c } });
const canli = (fiyat: number, zamanMs: number): CanliFiyat => ({ sembol: 'BTCUSDT', fiyat, zamanMs });

function kur(simdi: { t: number }) {
  const motor = new BellekTurMotoru({ saat: () => simdi.t, tazeMs: TAZE_MS, kaliplar: [bolgeKalibi] });
  const sefer = motor.seferAc({ userId: 'u-p04', dersId: 'P04', icerikSurumu: 1, baslangicP1x: 1, hedefTur: 2, sabitler: BOLGE_SABITLERI });
  return { motor, sefer };
}
/** Sunucu işçisi gibi: saati ileri al, bütün 1m seriyi ver (motor kapanmamış/işlenmiş mumu süzer). */
function isle(motor: BellekTurMotoru, simdi: { t: number }, turId: string, hedef: number, adimMs: number) {
  for (let t = Math.min(hedef, simdi.t + adimMs); ; t = Math.min(hedef, t + adimMs)) {
    simdi.t = t;
    motor.mumlariIsle(turId, M1, 'SUNUCU');
    if (t === hedef) break;
  }
}
const hata = (f: () => unknown): TrainHatasi => {
  try {
    f();
  } catch (e) {
    if (e instanceof TrainHatasi) return e;
    throw e;
  }
  throw new Error('hata beklenirdi');
};

describe('V · vektör dosyası', () => {
  it('pilot kaynağı ve gerçek uçlar kayıtlı; mumlar ardışık', () => {
    expect(V.pilot.dosya).toBe('icerik/pilotlar/P04-T013-destek-direnc.html');
    expect(V.pilot.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(V.kaynak.endpointler.every((u) => u.startsWith('https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT'))).toBe(true);
    for (const [seri, adim] of [[M1, 60000], [M5, 300000]] as const) {
      for (let i = 1; i < seri.length; i++) {
        expect(seri[i]!.openTime).toBe(seri[i - 1]!.openTime + adim);
        expect(seri[i]!.closeTime).toBe(seri[i]!.openTime + adim - 1);
      }
    }
  });

  it('5m kapanışı = o 5m\'nin son 1m kapanışı (sunucu 5m kapanışını 1m yolundan türetir)', () => {
    const son1 = new Map(M1.map((m) => [m.openTime, m]));
    let es = 0;
    for (const m of M5) {
      const s = son1.get(m.openTime + 240000);
      if (!s) continue;
      es++;
      expect(s.close).toBe(m.close);
      expect(s.closeTime).toBe(m.closeTime);
    }
    expect(es).toBeGreaterThan(300);
  });

  it('sabitler pilotun sabit satırıyla birebir; her biri kaynak izli ve kayıtta', () => {
    const kayit = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/kaynak-izi/kayit.json'), 'utf-8')) as { kayitlar: Array<{ kod: string }> };
    const kodlar = new Set(kayit.kayitlar.map((k) => k.kod));
    expect(Object.keys(BOLGE_SABITLERI).sort()).toEqual(Object.keys(V.sabitler).sort());
    for (const [ad, s] of Object.entries(BOLGE_SABITLERI)) {
      expect(s.deger).toBe(V.sabitler[ad]);
      expect(kodlar.has(s.kaynakIzi)).toBe(true);
    }
    for (const s of Object.values(BOLGE_KURAL_LITERALLERI)) expect(kodlar.has(s.kaynakIzi)).toBe(true);
    for (const k of [...Object.values(BOLGE_KAYNAK_IZLERI), BOLGE_YOL_KURALI.kaynakIzi]) expect(kodlar.has(k)).toBe(true);
    expect(Object.keys(BOLGE_SABITLERI).some((k) => /FEE|UCRET/i.test(k))).toBe(false); // KARAR 3: P04 dolumsuz
    expect(TRAIN_KALIPLARI).toContain(bolgeKalibi.id);
  });

  it('vektördeki Wilder ATR = atr.ts (KARAR 34); SMA ayrı alan', () => {
    for (const c of V.cizimler) {
      expect(wilderAtr(kl120(c.kilitMs))).toBe(c.atr.wilder);
      expect(c.beklenen.kilit!.atr).toBe(c.atr.wilder);
      expect(c.atr.sma).not.toBe(c.atr.wilder);
    }
    for (const a of V.tur.adimlar) expect(wilderAtr(kl120(a.kilitMs))).toBe(a.atrWilder);
    expect(wilderAtr(kl120(V.yargilar.kilitMs))).toBe(V.yargilar.atrWilder);
  });

  it('vektör kümesi: ≥ 5 çizim, dört sonuç da (held/broken/flat/expired), iki taraf, sınır durumları', () => {
    const son = V.cizimler.map((c) => c.beklenen.son!.st);
    expect(V.cizimler.length).toBeGreaterThanOrEqual(5);
    for (const st of ['held', 'broken', 'flat', 'expired']) expect(son).toContain(st);
    expect(new Set(V.cizimler.map((c) => c.beklenen.kilit!.side as string))).toEqual(new Set(['S', 'R']));
    for (const id of ['sinir-ayni-dakika-degip-tuttu', 'sinir-altinci-mumda-kirildi', 'sinir-besinci-mumdan-sonra-tuttu', 'sinir-5m-son-dakikasinda-degme', 'dokunus-sekli', 'yarim-dakika-kilit', 'sinir-tam-bir-atr-tuttu', 'sinir-on-iki-saatten-sonra-degdi', 'sinir-yirmi-dort-saatten-sonra-ulasti', 'sinir-sure-dolarken-ilk-nokta-degdi', 'atr-farki']) {
      expect(V.cizimler.map((c) => c.id)).toContain(id);
    }
  });

  it('sınır vektörleri gerçekten sınırda (kayan noktada)', () => {
    const bir = V.cizimler.find((c) => c.id === 'sinir-tam-bir-atr-tuttu')!;
    const z = bir.beklenen.son! as unknown as Bolge;
    // TUTTU olayındaki fiyat − üst kenar === 1 × ATR (pilot `mv>=AWAY*z.atr`, eşitlik)
    expect(bir.sinir!.olayFiyati! - z.y1).toBe(S.AWAY * z.atr);
    expect(z.st).toBe('held');
    const on2 = V.cizimler.find((c) => c.id === 'sinir-on-iki-saatten-sonra-degdi')!.beklenen.son! as unknown as Bolge;
    expect(on2.touchT! - on2.lockT).toBeGreaterThan(S.EXPIRE / 2);
    expect(on2.touchT! - on2.lockT).toBeLessThanOrEqual(S.EXPIRE);
    const y24 = V.cizimler.find((c) => c.id === 'sinir-yirmi-dort-saatten-sonra-ulasti')!;
    expect(y24.beklenen.son!.st).toBe('expired');
    expect(y24.sinir!.ilkGirisMs! - y24.kilitMs).toBeGreaterThan(S.EXPIRE);
    expect(y24.simdiMs).toBeGreaterThan(y24.sinir!.ilkGirisMs!);
    // süre dolduktan sonraki İLK yol noktası bölgeye değiyor: pilot süreyi önce denetler → SINANMADI
    const ilk = V.cizimler.find((c) => c.id === 'sinir-sure-dolarken-ilk-nokta-degdi')!;
    const zi = ilk.beklenen.son! as unknown as Bolge;
    expect(zi.st).toBe('expired');
    expect(ilk.sinir!.ilkGirisMs! - zi.lockT).toBeGreaterThan(S.EXPIRE);
    expect(ilk.sinir!.ilkGirisMs! - zi.lockT - S.EXPIRE).toBeLessThanOrEqual(BOLGE_YOL_KURALI.ofsetMs[1]);
    const p = ilk.sinir!.ilkNoktaFiyati!;
    expect(zi.side === 'S' ? p - zi.y1 : zi.y0 - p).toBeLessThanOrEqual(0);
  });
});

describe('Ş · şekil + yargı (pilot shape/judge/countTurns)', () => {
  const Y = V.yargilar;
  const kl = kl120(Y.kilitMs);
  it.each(Y.durumlar.map((d) => [d.id, d] as const))('%s', (_id, d) => {
    const sekil = bolgeSekli(S, Y.atrWilder, d.cizim.a, d.cizim.b, d.cizim.dokunus);
    expect(sekil).toEqual(d.sekil);
    const j = bolgeYargisi(S, Y.atrWilder, Y.kilitFiyat, sekil, 0, donusSay(kl, Y.atrWilder, sekil.y0, sekil.y1));
    expect({ side: j.side, gap: j.gap, wAtr: j.wAtr, dAtr: j.dAtr, turns: j.turns, ok: j.ok, neden: j.neden }).toEqual({
      side: d.yargi.side, gap: d.yargi.gap, wAtr: d.yargi.wAtr, dAtr: d.yargi.dAtr, turns: d.yargi.turns, ok: d.yargi.ok, neden: d.yargi.neden,
    });
  });

  it('ret nedenleri uç işleyicisinden kodla döner (INVALID_DECISION · neden)', () => {
    for (const d of Y.durumlar.filter((x) => !x.yargi.ok)) {
      const simdi = { t: Y.kilitMs };
      const { motor, sefer } = kur(simdi);
      const e = hata(() => bolgeCiz(motor, { seferId: sefer.id, govde: govde(d.cizim), canli: canli(Y.kilitFiyat, Y.kilitMs), mumlar5m: M5, idemKey: d.id }));
      expect(e.kod).toBe('INVALID_DECISION');
      expect(e.ayrinti?.neden).toBe(d.yargi.neden);
      expect(motor.turlar.size).toBe(0);
    }
  });
});

describe('X13 · sınır vektörü: tam eşitlik anı (S-P17-0b B2 · B4)', () => {
  const A = 2;
  const FIYAT = 100;
  const sekilDestek = (gap: number) => ({ y0: FIYAT - gap - 1, y1: FIYAT - gap });
  const sekilDirenc = (gap: number) => ({ y0: FIYAT + gap, y1: FIYAT + gap + 1 });

  it.each([
    ['destek', sekilDestek, 'S'],
    ['direnç', sekilDirenc, 'R'],
  ] as const)('MINGAP %s: uzaklık tam MINGAP × ATR → geçerli; bir adım altı → FIYATA_YAKIN', (_ad, sekil, taraf) => {
    const sinir = S.MINGAP * A;
    const tam = bolgeYargisi(S, A, FIYAT, sekil(sinir), 0, 0);
    expect([tam.side, tam.gap, tam.ok, tam.neden]).toEqual([taraf, sinir, true, null]);
    const alti = bolgeYargisi(S, A, FIYAT, sekil(sinir / 2), 0, 0);
    expect([alti.side, alti.ok, alti.neden]).toEqual([taraf, false, 'FIYATA_YAKIN']);
  });

  const beklemede = (): Bolge => ({
    id: 'x', n: 1, round: 1, y0: 100, y1: 101, side: 'S', atr: A, lockT: 1_000, lockP: 102, wAtr: 0.5, dAtr: 0.5, turns: 0, st: 'wait',
  });
  const UZAK = 105;

  it('EXPIRE: tam lockT + EXPIRE anında bölge yaşıyor, 1 ms sonra expired ve resT = lockT + EXPIRE', () => {
    const z = beklemede();
    const son = z.lockT + S.EXPIRE;
    expect(fiyatOlayi(S, [z], UZAK, son)).toBe(false);
    expect([z.st, z.resT]).toEqual(['wait', undefined]);
    expect(fiyatOlayi(S, [z], UZAK, son + 1)).toBe(true);
    expect([z.st, z.resT]).toEqual(['expired', son]);
  });

  it('EXPIRE: tam lockT + EXPIRE anında fiyat bölgeye değerse sayılır (eval), süre dolmuş sayılmaz', () => {
    const z = beklemede();
    const son = z.lockT + S.EXPIRE;
    expect(fiyatOlayi(S, [z], 100.5, son)).toBe(true);
    expect([z.st, z.touchT, z.touchP]).toEqual(['eval', son, 100.5]);
  });
});

describe('B · tek bölge uçtan uca (oyuncu yokken sunucu yürütür, KARAR 5)', () => {
  it.each(V.cizimler.map((c) => [c.id, c] as const))('%s', (_id, c) => {
    for (const adimMs of [Infinity, 3600e3]) {
      const simdi = { t: c.kilitMs };
      const { motor, sefer } = kur(simdi);
      const r = bolgeCiz(motor, { seferId: sefer.id, govde: govde(c.cizim), canli: canli(c.kilitFiyat, c.kilitMs), mumlar5m: M5, idemKey: `cizim-${c.id}` });
      expect(r.yeniTur).toBe(true);
      expect(r.tur.aralik).toBe('1m');
      expect(r.tur.sembol).toBe('BTCUSDT');
      expect(r.tur.oyuncuKarari).toBe(true);
      expect(idsiz(r.bolge)).toEqual(idsiz(c.beklenen.kilit!));
      isle(motor, simdi, r.tur.id, c.simdiMs, adimMs);
      const z = (r.tur.durumVerisi as BolgeTurDurumu).bolgeler[0]!;
      expect(idsiz(z)).toEqual(idsiz(c.beklenen.son!));
      // tek bölgeyle tur kapanmaz (tur = 3 bölge); dolum ve ücret yok
      expect(r.tur.durum).toBe('ACIK');
      expect(r.tur.dolumlar).toEqual([]);
      expect(r.tur.ucretP1x).toBe(0);
    }
  });
});

describe('P · pilotun kendi SMA ATR\'si: aynı kural, yalnız ATR tanımı farklı', () => {
  it.each(V.cizimler.map((c) => [c.id, c] as const))('%s', (_id, c) => {
    const kl = kl120(c.kilitMs);
    const sekil = bolgeSekli(S, c.atr.sma, c.cizim.a, c.cizim.b, c.cizim.dokunus);
    expect(sekil).toEqual(c.pilotSma.sekil);
    const j = bolgeYargisi(S, c.atr.sma, c.kilitFiyat, sekil, 0, donusSay(kl, c.atr.sma, sekil.y0, sekil.y1));
    expect(j.ok).toBe(c.pilotSma.yargi.ok);
    expect(j.neden).toBe(c.pilotSma.yargi.neden);
    expect(j.turns).toBe(c.pilotSma.yargi.turns);
    if (!c.pilotSma.kilit) return;
    const z = { ...(c.pilotSma.kilit as unknown as Bolge) };
    bolgeleriYurut(S, [z], M1.filter((m) => m.closeTime < c.simdiMs));
    expect(z).toEqual(c.pilotSma.son);
  });

  it('ATR farkı sonucu değiştirebilir — vektör ayrı alanda gösterir', () => {
    const f = V.cizimler.find((c) => c.id === 'atr-farki')!;
    expect(f.beklenen.son!.st).not.toBe(f.pilotSma.son!.st);
  });
});

const DURUM_METNI: Record<string, string> = { wait: 'WAITING', eval: 'SCORING', held: 'HELD', broken: 'BROKEN', flat: 'NO REACTION', expired: 'NOT TESTED' };
const f2 = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const yuzdeMetni = (n: number | null) => (n === null ? '—' : `${n}%`);

describe('T · tur = 3 bölge (aralarda sayfa kapalı) + 2. tur + MAXZ sefer geneli', () => {
  const T = V.tur;
  it('pilotun tam akışıyla birebir; tur 1 KAPANDI (net 0, dolum yok), 4. bölge yeni tur', () => {
    const simdi = { t: T.adimlar[0]!.kilitMs };
    const { motor, sefer } = kur(simdi);
    const sonuclar = T.adimlar.map((a, i) => {
      simdi.t = a.kilitMs;
      const r = bolgeCiz(motor, {
        seferId: sefer.id, govde: govde(a.cizim), canli: canli(a.kilitFiyat, a.kilitMs), mumlar5m: M5,
        mumlar1m: M1.filter((m) => m.closeTime < a.kilitMs), idemKey: `tur-${i + 1}`,
      });
      // kilitten hemen önceki bölge durumları = pilotun catchUp sonrası durumu
      const once = [...motor.turlar.values()].flatMap((t) => (t.durumVerisi as BolgeTurDurumu).bolgeler).filter((z) => z.id !== r.bolge.id);
      expect(once.map(idsiz)).toEqual(T.beklenen.izler[i]!.once.map(idsiz));
      expect(T.beklenen.izler[i]!.ok).toBe(true);
      return r;
    });
    expect(sonuclar.map((r) => r.yeniTur)).toEqual([true, false, false, true]);
    expect(sonuclar[0]!.tur.id).toBe(sonuclar[2]!.tur.id);
    for (const t of new Set(sonuclar.map((r) => r.tur))) isle(motor, simdi, t.id, T.simdiMs, 3600e3);

    const tur1 = sonuclar[0]!.tur;
    const tur2 = sonuclar[3]!.tur;
    const hepsi = [...(tur1.durumVerisi as BolgeTurDurumu).bolgeler, ...(tur2.durumVerisi as BolgeTurDurumu).bolgeler];
    expect(hepsi.map(idsiz)).toEqual(T.beklenen.son.map(idsiz));

    expect(tur1.durum).toBe('KAPANDI');
    expect(tur1.kapatan).toBe('SUNUCU');
    expect(tur1.netP1x).toBe(0);
    expect(tur1.ucretP1x).toBe(0);
    expect(tur1.dolumlar).toEqual([]);
    expect(bitenDeneyimMi(tur1)).toBe(true); // oyuncu çizdi → seri sayar (§3.9)
    expect(sefer.bakiyeP1x).toBe(1);
    expect(sefer.bitenTur).toBe(1);
    expect(tur2.durum).toBe('ACIK');
    expect(tur2.sira).toBe(2);

    // tur karnesi = pilot renderF4
    const k = tur1.sonuc as unknown as BolgeTurKarnesi;
    const f4 = T.beklenen.f4;
    expect(f4.baslik).toBe(`ROUND ${k.round} · ${k.puanlanan}/3 SCORED`);
    expect(f4.dd).toEqual([String(k.cizilen), String(k.ulasilan), String(k.tutan), yuzdeMetni(k.tutanSinananYuzde), yuzdeMetni(k.tutanCizilenYuzde), `$${f2(k.kilitAtrOrt!)}`]);
    expect(k.kapandi).toBe(true);
    expect(f4.rozet).toEqual(['DAILY STREAK']);
    const satirlar = k.bolgeler.flatMap((b) => [b.ad, b.wAtr.toFixed(2), b.dAtr.toFixed(1), String(b.turns), DURUM_METNI[b.st]!]);
    expect(f4.satirlar).toEqual(['ZONE', 'TALL', 'GAP', 'TURNS', 'RESULT', ...satirlar]);
  });

  it('MAXZ: üç açık bölge varken dördüncüsü (yeni tur) reddedilir — pilot judge', () => {
    const M = V.maxz;
    const simdi = { t: M.kilitMs };
    const { motor, sefer } = kur(simdi);
    M.cizimler.forEach((c, i) => {
      const b = M.beklenen[i]!;
      const f = () => bolgeCiz(motor, { seferId: sefer.id, govde: govde(c), canli: canli(M.kilitFiyat, M.kilitMs), mumlar5m: M5, idemKey: `m-${i}` });
      if (b.ok) {
        f();
        const acik = [...motor.turlar.values()].flatMap((t) => (t.durumVerisi as BolgeTurDurumu).bolgeler).filter((z) => z.st === 'wait' || z.st === 'eval');
        expect(acik.length).toBe(b.acik);
      } else {
        const e = hata(f);
        expect(e.kod).toBe('INVALID_DECISION');
        expect(e.ayrinti?.neden).toBe(b.neden);
      }
    });
    expect(motor.turlar.size).toBe(1); // reddedilen dördüncü tur açmadı
  });
});

/** Pilot `sentence` şablonları (EN/TR) — sunucu yalnız veriyi verir, metni istemci kurar. */
function cumleMetni(c: BolgeCumlesi, dil: 'en' | 'tr'): string {
  const en = dil === 'en';
  switch (c.tip) {
    case 'ince':
      return en ? `${c.sayi} of your tested zones were thinner than ${c.esik} ATR, and ${c.tutmayan} of them failed. Price turns in areas, not on lines.`
        : `Sınanan bölgelerinden ${c.sayi} tanesi ${c.esik} ATR'den inceydi ve ${c.tutmayan} tanesi tutmadı. Fiyat çizgide değil, alanda döner.`;
    case 'uzak':
      return en ? `${c.sayi} of your zones sat more than ${c.esik} ATR away and price never came within a day. A zone scores only once it's tested.`
        : `${c.sayi} bölgen ${c.esik} ATR'den uzaktaydı ve fiyat bir günde oraya hiç gelmedi. Bölge ancak sınanınca puan alır.`;
    case 'kalin':
      return en ? `${c.sayi} of your zones were over ${c.esik} ATR tall. They got touched easily, but the 1 ATR move counts from the edge: ${c.tutan} made it.`
        : `${c.sayi} bölgen ${c.esik} ATR'den kalındı. Fiyat onlara kolayca değdi, ama 1 ATR kenardan sayılır: ${c.tutan} tanesi başardı.`;
    case 'donus':
      return en ? `Zones drawn on 2+ earlier turns held ${c.tutanDonuslu}/${c.donuslu}; zones in open space held ${c.tutanBos}/${c.bos}.`
        : `Önceden 2+ dönüş olan yere çizdiğin bölgelerden ${c.tutanDonuslu}/${c.donuslu} tuttu; boş alana çizdiklerinden ${c.tutanBos}/${c.bos}.`;
    case 'ozet':
      return en ? `${c.tutan} of your ${c.sinanan} tested zones held. You drew ${c.cizilen}; price reached ${c.sinanan}.`
        : `Sınanan ${c.sinanan} bölgenin ${c.tutan} tanesi tuttu. ${c.cizilen} bölge çizdin; fiyat ${c.sinanan} tanesine ulaştı.`;
  }
}

describe('C · sonuç cümlesi + sefer karnesi (pilot sentence / renderF5)', () => {
  it('beş cümle türünün hepsi kümelerde var', () => {
    const tipler = new Set(V.cumleler.flatMap((c) => bolgeCumleleri(S, c.bolgeler as unknown as Bolge[]).map((x) => x.tip)));
    expect(tipler).toEqual(new Set(['ince', 'uzak', 'kalin', 'donus', 'ozet']));
  });
  it.each(V.cumleler.map((c) => [c.id, c] as const))('%s', (_id, c) => {
    const zs = c.bolgeler as unknown as Bolge[];
    const cs = bolgeCumleleri(S, zs);
    expect(cs.map((x) => cumleMetni(x, 'en')).join(' ')).toBe(c.beklenen.en);
    expect(cs.map((x) => cumleMetni(x, 'tr')).join(' ')).toBe(c.beklenen.tr);
    const k = bolgeSeferKarnesi(S, zs);
    const f5 = c.beklenen.f5;
    if (!k.hazir) {
      expect(f5.baslik).toBe('ZONE RESULTS');
      expect(f5.dd).toEqual(['—', '—', '—', '—']);
      expect(f5.karakter).toBe(`The sentence comes after 3 tested zones, from your own zones. Tested so far: ${k.sinanan}.`);
      return;
    }
    expect(f5.baslik).toBe(`AFTER ${k.sinanan} TESTED ZONES`);
    expect(f5.buyuk).toBe(`${k.tutan} / ${k.sinanan}`);
    expect(f5.dd).toEqual([`${(k.ortBoyAtr || 0).toFixed(2)} ATR`, `${(k.ortAraAtr || 0).toFixed(1)} ATR`, String(k.hicUlasilmadi), k.kilitAtrOrt === null ? '—' : `$${f2(k.kilitAtrOrt)}`]);
    expect(f5.karakter).toBe(c.beklenen.en);
  });
});

describe('G · gövde, tazelik, idempotency, mum bütünlüğü, ücret yok', () => {
  const c = V.cizimler.find((x) => x.id === 'tuttu-destek')!;
  const temel = (simdi: { t: number }) => {
    const { motor, sefer } = kur(simdi);
    const ciz = (o: Partial<Parameters<typeof bolgeCiz>[1]> = {}) =>
      bolgeCiz(motor, { seferId: sefer.id, govde: govde(c.cizim), canli: canli(c.kilitFiyat, c.kilitMs), mumlar5m: M5, idemKey: 'g-1', ...o });
    return { motor, sefer, ciz };
  };

  it('istemci bağlam/ATR gönderemez; yanlış kalıp ve bozuk çizim INVALID_DECISION', () => {
    const { ciz } = temel({ t: c.kilitMs });
    const bozuk = [
      { kalip: 'bolge', karar: { cizim: c.cizim, baglam: { atr: 1, turns: 9, aktif: 0, n: 1 } } },
      { kalip: 'bolge', karar: { cizim: c.cizim, atr: 1 } },
      { kalip: 'cagri', karar: { cizim: c.cizim } },
      { kalip: 'bolge', karar: { cizim: { a: c.cizim.a, b: -1, dokunus: false } } },
      { kalip: 'bolge', karar: { cizim: { a: c.cizim.a, b: c.cizim.b } } },
      { kalip: 'bolge' },
    ];
    for (const g of bozuk) expect(hata(() => ciz({ govde: g })).kod).toBe('INVALID_DECISION');
  });

  it('canlı fiyat yok/bayat → MARKET_OFFLINE; ATR mumu bayat/eksik/boşluklu → MARKET_OFFLINE', () => {
    const simdi = { t: c.kilitMs };
    const { ciz } = temel(simdi);
    expect(hata(() => ciz({ canli: null })).kod).toBe('MARKET_OFFLINE');
    simdi.t = c.kilitMs + TAZE_MS + 1;
    expect(hata(() => ciz()).kod).toBe('MARKET_OFFLINE');
    simdi.t = c.kilitMs;
    const kapanmis = M5.filter((m) => m.closeTime < c.kilitMs);
    expect(hata(() => ciz({ mumlar5m: kapanmis.slice(0, -1) })).kod).toBe('MARKET_OFFLINE'); // son kapanmış 5m yok → bayat
    expect(hata(() => ciz({ mumlar5m: kapanmis.slice(-20) })).kod).toBe('MARKET_OFFLINE'); // pilot canDraw: kl.length > 20
    const delikli = [...kapanmis.slice(-60, -30), ...kapanmis.slice(-29)];
    expect(hata(() => ciz({ mumlar5m: delikli })).kod).toBe('MARKET_OFFLINE');
    const uzak = V.cizimler.find((x) => x.id === 'sinanmadi-uzak')!;
    simdi.t = uzak.kilitMs;
    const az = M5.filter((m) => m.closeTime < uzak.kilitMs).slice(-21);
    const r = ciz({ govde: govde(uzak.cizim), canli: canli(uzak.kilitFiyat, uzak.kilitMs), mumlar5m: az, idemKey: 'g-21' });
    expect(r.bolge.atr).toBe(wilderAtr(az));
  });

  it('oluşan 5m mum ATR\'ye girmez (kapanmamış mum karar vermez)', () => {
    const { ciz } = temel({ t: c.kilitMs });
    const olusan = M5.find((m) => m.openTime <= c.kilitMs && c.kilitMs <= m.closeTime)!;
    expect(ciz({ mumlar5m: M5.filter((m) => m.openTime <= olusan.openTime) }).bolge.atr).toBe(c.atr.wilder);
  });

  it('aynı idemKey iki kez → aynı bölge, ikinci bölge yok', () => {
    const { motor, ciz } = temel({ t: c.kilitMs });
    const a = ciz();
    const b = ciz();
    expect(b.tekrar).toBe(true);
    expect(b.bolge).toBe(a.bolge);
    expect(motor.turlar.size).toBe(1);
    expect((a.tur.durumVerisi as BolgeTurDurumu).bolgeler.length).toBe(1);
  });

  it('1m mum boşluğu ve kilit dakikası eksikliği sessiz geçmez (RangeError)', () => {
    const simdi = { t: c.kilitMs };
    const { motor, ciz } = temel(simdi);
    const r = ciz();
    simdi.t = c.kilitMs + 3 * 3600e3;
    const kd = Math.floor(c.kilitMs / 60000) * 60000;
    expect(() => motor.mumlariIsle(r.tur.id, M1.filter((m) => m.openTime > kd), 'SUNUCU')).toThrow(RangeError);
    const delikli = M1.filter((m) => m.openTime !== kd + 30 * 60000);
    expect(() => motor.mumlariIsle(r.tur.id, delikli, 'SUNUCU')).toThrow(RangeError);
    expect(r.tur.durumVerisi).toEqual({ bolgeler: [r.bolge] });
  });

  it('turun 2. bölgesi işlenmiş ufku geçmez; dolu tura bölge eklenmez', () => {
    const simdi = { t: c.kilitMs };
    const { motor, ciz } = temel(simdi);
    const r = ciz();
    simdi.t = c.kilitMs + 10 * 60000;
    motor.mumlariIsle(r.tur.id, M1, 'SUNUCU');
    const uzak = V.cizimler.find((x) => x.id === 'sinanmadi-uzak')!;
    const gorunum = (durumVerisi: BolgeTurDurumu, sonIslenenMumMs: number | null) => ({
      kalip: 'bolge' as const, durum: 'ACIK' as const, sembol: 'BTCUSDT', aralik: '1m', karar: r.tur.karar as BolgeKarari, durumVerisi,
      acilisMumMs: r.tur.acilisMumMs, sonIslenenMumMs, dolumlar: [], oyuncuKarari: true,
    });
    // canlı örnek, turun işlediği son mumdan ESKİ (≤ TAZE_MS): kilit işlenmiş ufka kayar
    const ufuk = r.tur.sonIslenenMumMs! + 59999;
    const anOrnek = ufuk - 3000;
    const ikinci = bolgeKalibi.kararVer!(BOLGE_SABITLERI, gorunum(r.tur.durumVerisi as BolgeTurDurumu, r.tur.sonIslenenMumMs),
      { id: 'g-2', cizim: uzak.cizim, baglam: { mumlar5m: kl120(anOrnek), aktif: 1, n: 2 } }, canli(uzak.kilitFiyat, anOrnek), simdi.t);
    const z2 = (ikinci.durumVerisi as BolgeTurDurumu).bolgeler[1]!;
    expect(z2.lockT).toBe(ufuk);
    expect(z2.lockP).toBe(uzak.kilitFiyat);
    expect(ikinci.dolumlar).toEqual([]);
    const dolu = { bolgeler: [r.bolge, { ...r.bolge, id: 'x' }, { ...r.bolge, id: 'y' }] };
    const e = hata(() => bolgeKalibi.kararVer!(BOLGE_SABITLERI, gorunum(dolu, null),
      { id: 'g-4', cizim: c.cizim, baglam: { mumlar5m: kl120(c.kilitMs), aktif: 3, n: 4 } }, canli(c.kilitFiyat, c.kilitMs), c.kilitMs));
    expect(e.kod).toBe('INVALID_DECISION');
    expect(e.ayrinti?.neden).toBe('TUR_DOLU');
  });

  it('X57: bayat bağlam (kilit dışı okunmuş aktif/n) → AnlikDegistiHatasi (motor tazeden kurar), RangeError/500 değil; taze bağlam kabul', () => {
    const { ciz } = temel({ t: c.kilitMs });
    const r = ciz(); // tur: 1 bölge, n=1, aktif (wait)
    const uzak = V.cizimler.find((x) => x.id === 'sinanmadi-uzak')!;
    const gorunum = { kalip: 'bolge' as const, durum: 'ACIK' as const, sembol: 'BTCUSDT', aralik: '1m', karar: r.tur.karar as BolgeKarari,
      durumVerisi: r.tur.durumVerisi as BolgeTurDurumu, acilisMumMs: r.tur.acilisMumMs, sonIslenenMumMs: null, dolumlar: [], oyuncuKarari: true };
    const ver = (aktif: number, n: number) => () => bolgeKalibi.kararVer!(BOLGE_SABITLERI, gorunum,
      { id: `x57-${aktif}-${n}`, cizim: uzak.cizim, baglam: { mumlar5m: kl120(c.kilitMs), aktif, n } }, canli(uzak.kilitFiyat, c.kilitMs), c.kilitMs);
    // ikisi birden bayat (ilk bölge yazılmadan okunmuş anlık) · yalnız sıra alınmış · yalnız açık sayı eski
    for (const [aktif, n] of [[0, 1], [1, 1], [0, 2]] as const) {
      let yakalanan: unknown = null;
      try { ver(aktif, n)(); } catch (e) { yakalanan = e; }
      expect([aktif, n, (yakalanan as Error | null)?.constructor]).toEqual([aktif, n, AnlikDegistiHatasi]);
    }
    expect((ver(1, 2)().durumVerisi as BolgeTurDurumu).bolgeler.map((z) => z.n)).toEqual([1, 2]);
  });

  it('kapalı seferde çizim yok (CAMPAIGN_CLOSED)', () => {
    const { sefer, ciz } = temel({ t: c.kilitMs });
    sefer.durum = 'BITTI';
    expect(hata(() => ciz()).kod).toBe('CAMPAIGN_CLOSED');
  });

  it('Blok 531-d1 · hedef tur 1 ve tur 3 bölgeyle dolu: 4. çizim 400 TUR_DOLU (409 değil), tur açılmaz; tekrar no-op; sefer kapanınca 409', () => {
    const simdi = { t: c.kilitMs };
    const motor = new BellekTurMotoru({ saat: () => simdi.t, tazeMs: TAZE_MS, kaliplar: [bolgeKalibi] });
    const sefer = motor.seferAc({ userId: 'u-p04', dersId: 'P04', icerikSurumu: 1, baslangicP1x: 0, hedefTur: 1, sabitler: BOLGE_SABITLERI });
    const ciz = (idemKey: string) =>
      bolgeCiz(motor, { seferId: sefer.id, govde: govde(c.cizim), canli: canli(c.kilitFiyat, c.kilitMs), mumlar5m: M5, idemKey });
    const ilk = ['d1-1', 'd1-2', 'd1-3'].map(ciz);
    expect(ilk.map((r) => r.tur.id)).toEqual([ilk[0]!.tur.id, ilk[0]!.tur.id, ilk[0]!.tur.id]);
    const e = hata(() => ciz('d1-4'));
    expect([e.kod, e.ayrinti?.neden]).toEqual(['INVALID_DECISION', 'TUR_DOLU']);
    expect(motor.turlar.size).toBe(1);
    expect((ilk[0]!.tur.durumVerisi as BolgeTurDurumu).bolgeler).toHaveLength(3);
    expect(ciz('d1-3').tekrar).toBe(true); // aynı bölge: no-op, ret yok
    sefer.durum = 'BITTI';
    expect(hata(() => ciz('d1-5')).kod).toBe('CAMPAIGN_CLOSED');
  });

  it('ders sabiti eksikse kalıp uydurmaz', () => {
    const { NK: _nk, ...eksik } = BOLGE_SABITLERI;
    expect(() => bolgeSabitleri(eksik)).toThrow(RangeError);
  });
});

describe('K · KARAR 140 · veri boşluğu: VOID bölge başına (pilot :356/:392-393 · KARAR 42 b)', () => {
  const DK = BOLGE_YOL_KURALI.aralikMs;
  const NEDEN = 'veri yok';
  const kz = (n: number, st: Bolge['st'], lockT: number, ek: Partial<Bolge> = {}): Bolge => ({
    id: `k${n}`, n, round: 1, y0: 100, y1: 101, side: 'S', atr: 2, lockT, lockP: 102, wAtr: 0.5, dAtr: 0.5, turns: 0, st, ...ek,
  });
  const gorunum = (bolgeler: Bolge[], sonIslenenMumMs: number | null) => ({
    kalip: 'bolge' as const, durum: 'ACIK' as const, sembol: 'BTCUSDT', aralik: '1m', karar: {} as never,
    durumVerisi: { bolgeler }, acilisMumMs: sonIslenenMumMs, sonIslenenMumMs, dolumlar: [], oyuncuKarari: true,
  });
  const hook = (bolgeler: Bolge[], son: number | null, ayrinti: Record<string, unknown>) =>
    bolgeKalibi.kismiVoid!(BOLGE_SABITLERI, gorunum(bolgeler, son), NEDEN, ayrinti);

  it('yalnız boşluk dakikasına uzanan aktif bölge VOID; sonuçlanmış ve dakikadan sonra kilitlenen dokunulmaz', () => {
    const g = 100 * DK;
    const zs = [
      kz(1, 'held', 10 * DK, { touchT: 11 * DK, resT: 12 * DK }),
      kz(2, 'wait', 50 * DK),
      kz(3, 'eval', 60 * DK, { touchT: 99 * DK, touchP: 101, touchOpen: 95 * DK, closes: 1, best: 0.2 }),
      kz(4, 'wait', g + BOLGE_YOL_KURALI.ofsetMs[3]! - 1), // son olay (g + 59 998) kilitten sonra → uzanır
      kz(5, 'wait', g + BOLGE_YOL_KURALI.ofsetMs[3]!), // dakikanın her olayı kilitte/öncesinde → uzanmaz
      kz(6, 'expired', 1, { resT: 1 + S.EXPIRE }),
    ];
    const once = zs.map((z) => ({ ...z }));
    expect(bolgeKismiVoid(S, zs, g, NEDEN)).toBe(true);
    expect(zs.map((z) => z.st)).toEqual(['held', 'void', 'void', 'void', 'wait', 'expired']);
    for (const i of [0, 4, 5]) expect(zs[i]).toEqual(once[i]);
    for (const i of [1, 2, 3]) expect(zs[i]).toEqual({ ...once[i], st: 'void', resT: g + DK - 1, voidNeden: NEDEN, voidMs: g });
    expect(bolgeKismiVoid(S, zs, g + DK, NEDEN)).toBe(true); // ileri dakika: kalan aktif (k5) artık uzanır
    expect(zs[4]!.st).toBe('void');
    expect(bolgeKismiVoid(S, zs, g + 2 * DK, NEDEN)).toBe(false); // aktif bölge kalmadı
  });

  it('süresi boşluğun ilk olayında zaten dolmuş wait → expired (VOID değil); sınırda (tam EXPIRE) → void', () => {
    const g = 2000 * DK;
    const ilk = g + BOLGE_YOL_KURALI.ofsetMs[0]!;
    const dolmus = kz(1, 'wait', ilk - S.EXPIRE - 1); // ilk − lockT = EXPIRE + 1 > EXPIRE
    const sinir = kz(2, 'wait', ilk - S.EXPIRE); // ilk − lockT = EXPIRE → o olayda değebilir
    const evalEski = kz(3, 'eval', ilk - S.EXPIRE - 5 * DK, { touchT: g - DK, touchP: 101, touchOpen: g - 5 * DK, closes: 0, best: 0 }); // eval süreyle bitmez
    const zs = [dolmus, sinir, evalEski];
    bolgeKismiVoid(S, zs, g, NEDEN);
    expect(zs.map((z) => [z.st, z.resT])).toEqual([['expired', dolmus.lockT + S.EXPIRE], ['void', g + DK - 1], ['void', g + DK - 1]]);
    expect(dolmus.voidNeden).toBeUndefined();
    // aynı bölgeyi gerçek fiyat yoluyla yürüt: fiyatı ne olursa olsun ilk olayda expired, aynı resT (`fiyatOlayi`)
    const gercek = [kz(1, 'wait', ilk - S.EXPIRE - 1)];
    bolgeleriYurut(S, gercek, [{ openTime: g, open: 100.5, high: 100.5, low: 100.5, close: 100.5, volume: 0, closeTime: g + DK - 1 }]);
    expect(gercek[0]).toEqual(zs[0]);
  });

  it('kanca: imleç boşluk dakikasında değilse ya da ayrıntı mum boşluğu değilse null (motor bütün turu VOID eder)', () => {
    const g = 100 * DK;
    const zs = () => [kz(1, 'wait', 50 * DK)];
    expect(hook(zs(), g - DK, { eksikMumMs: g })).not.toBeNull();
    expect(hook(zs(), g - 2 * DK, { eksikMumMs: g })).toBeNull(); // imleç geride: araya işlenmemiş dakika
    expect(hook(zs(), g, { eksikMumMs: g })).toBeNull(); // dakika zaten işlendi
    expect(hook(zs(), g - DK, {})).toBeNull();
    expect(hook(zs(), g - DK, { eksikMs: g, eksikSonMs: g + 5 })).toBeNull(); // örnek akışı ayrıntısı
    expect(hook(zs(), g - DK, { eksikMumMs: g + 1 })).toBeNull(); // dakika başı değil
    expect(hook(zs(), g - DK, { eksikMumMs: String(g) })).toBeNull();
    // ilk mum (imleç yok): boşluk kilit dakikasında ya da öncesinde olabilir; sonrası atlanamaz
    expect(hook(zs(), null, { eksikMumMs: 50 * DK })).not.toBeNull();
    expect(hook(zs(), null, { eksikMumMs: 49 * DK })).not.toBeNull();
    expect(hook(zs(), null, { eksikMumMs: 51 * DK })).toBeNull();
  });

  it('kanca sonucu: tur dolmadıysa ACIK + imleç boşluğu geçer; 3 bölge, aktif yok → biri gerçekse KAPANDI (net 0), üçü VOID ise tur VOID', () => {
    const g = 100 * DK;
    const acik = hook([kz(1, 'held', 10 * DK, { resT: 20 * DK }), kz(2, 'wait', 50 * DK)], g - DK, { eksikMumMs: g })!;
    expect(acik.sonIslenenMumMs).toBe(g);
    expect(acik.adim.durum).toBe('ACIK');
    expect((acik.adim.durumVerisi as BolgeTurDurumu).bolgeler.map((z) => z.st)).toEqual(['held', 'void']);

    const karisik = hook([kz(1, 'held', 10 * DK, { resT: 20 * DK }), kz(2, 'wait', 50 * DK), kz(3, 'flat', 30 * DK, { resT: 40 * DK })], g - DK, { eksikMumMs: g })!;
    expect([karisik.adim.durum, karisik.adim.netP1x, karisik.sonIslenenMumMs]).toEqual(['KAPANDI', 0, g]);
    const k = karisik.adim.sonuc as unknown as BolgeTurKarnesi & { bolgeKayitlari: Bolge[] };
    // VOID sınanmış sayılmaz (oranlara girmez), puanlanmış (bitmiş) sayılır
    expect([k.cizilen, k.puanlanan, k.ulasilan, k.tutan, k.tutanSinananYuzde, k.kapandi]).toEqual([3, 3, 2, 1, 50, true]);
    expect(k.bolgeKayitlari.map((z) => z.st)).toEqual(['held', 'void', 'flat']);

    const ayrinti = { sembol: 'BTCUSDT', aralik: '1m', eksikMumMs: g, deneme: 3 };
    const hepsi = hook([kz(1, 'wait', 50 * DK), kz(2, 'eval', 60 * DK, { touchT: 70 * DK, touchP: 101, touchOpen: 70 * DK, closes: 0, best: 0 }), kz(3, 'wait', 80 * DK)], g - DK, ayrinti)!;
    expect(hepsi.adim.durum).toBe('VOID');
    expect(hepsi.adim.sonuc).toMatchObject({ void: NEDEN, ...ayrinti, kapandi: true, ulasilan: 0 });
    expect((hepsi.adim.sonuc!.bolgeKayitlari as Bolge[]).map((z) => z.st)).toEqual(['void', 'void', 'void']);
    // iki VOID + bir expired: tur KAPANDI (VOID değil — expired gerçek sonuçtur)
    const iki = hook([kz(1, 'wait', 50 * DK), kz(2, 'wait', 60 * DK), kz(3, 'wait', g - S.EXPIRE - 10)], g - DK, { eksikMumMs: g })!;
    expect([iki.adim.durum, (iki.adim.durumVerisi as BolgeTurDurumu).bolgeler.map((z) => z.st)]).toEqual(['KAPANDI', ['void', 'void', 'expired']]);
  });

  it('karne: VOID bölge sefer karnesinde sınanmış ve «hiç ulaşılmadı» sayılmaz; tur karnesi VOID\'i bitmiş sayar', () => {
    const zs = [kz(1, 'held', 1, { resT: 2 }), kz(2, 'void', 3, { resT: 4 }), kz(3, 'expired', 5, { resT: 6 })];
    const k = bolgeSeferKarnesi(S, zs);
    expect([k.sinanan, k.tutan, k.hicUlasilmadi]).toEqual([1, 1, 1]);
    expect(bolgeCumleleri(S, zs)).toEqual([{ tip: 'ozet', tutan: 1, sinanan: 1, cizilen: 3 }]);
  });

  it('bellek motoru, gerçek vektör: S2 beklerken boşluk → yalnız S2 VOID; S1 TUTTU kalır, imleç geçer, S3 boşluksuz yürür; tur KAPANDI', () => {
    const T = V.tur;
    const [L1, L2, L3] = T.adimlar.map((a) => a.kilitMs);
    const g = Math.floor(L2! / DK) * DK + DK; // S2 kilidinden sonraki ilk tam dakika
    const M1g = M1.filter((m) => m.openTime !== g); // kaynak o dakikayı hiç vermez
    const simdi = { t: L1! };
    const { motor, sefer } = kur(simdi);
    const ciz = (i: number) => {
      const a = T.adimlar[i]!;
      simdi.t = a.kilitMs;
      return bolgeCiz(motor, {
        seferId: sefer.id, govde: govde(a.cizim), canli: canli(a.kilitFiyat, a.kilitMs), mumlar5m: M5,
        mumlar1m: M1g.filter((m) => m.closeTime < a.kilitMs), idemKey: `tur-${i + 1}`,
      });
    };
    const r1 = ciz(0);
    ciz(1);
    const tur = r1.tur;
    simdi.t = g; // g'den önceki her dakika kapandı ve işlendi
    motor.mumlariIsle(tur.id, M1g, 'SUNUCU');
    expect(tur.sonIslenenMumMs).toBe(g - DK);
    expect(motor.mumlariIsle(tur.id, M1g.filter((m) => m.openTime > g), 'SUNUCU').sonIslenenMumMs).toBe(g - DK); // boşluk sessiz geçilmez
    const once = (tur.durumVerisi as BolgeTurDurumu).bolgeler.map((z) => ({ ...z }));
    expect(once.map((z) => z.st)).toEqual(['held', 'wait']);

    motor.voidEt(tur.id, NEDEN, { sembol: 'BTCUSDT', aralik: '1m', eksikMumMs: g, deneme: 3 });
    expect(tur.durum).toBe('ACIK'); // tur 3 bölgeye dolmadı
    expect(tur.sonIslenenMumMs).toBe(g);
    const sonra = (tur.durumVerisi as BolgeTurDurumu).bolgeler;
    expect(sonra[0]).toEqual(once[0]);
    expect(sonra[1]).toEqual({ ...once[1], st: 'void', resT: g + DK - 1, voidNeden: NEDEN, voidMs: g });
    expect(tur.gecisler).toEqual([]);

    // S3: boşluktan sonra çizilir; motor kalan mumları boşluğu atlayarak sürekli işler (RangeError yok)
    const r3 = ciz(2);
    expect(r3.tur.id).toBe(tur.id);
    expect(r3.bolge.n).toBe(3);
    isle(motor, simdi, tur.id, T.simdiMs, 3600e3);
    const son = (tur.durumVerisi as BolgeTurDurumu).bolgeler;
    expect(son.map((z) => z.st)).toEqual(['held', 'void', 'flat']);
    expect(idsiz(son[0]!)).toEqual(idsiz(T.beklenen.son[0]!)); // gerçek sonuç korunur
    expect(idsiz(son[2]!)).toEqual(idsiz(T.beklenen.son[2]!)); // boşluktan sonra yürüyen bölge pilotla birebir
    expect([tur.durum, tur.netP1x, tur.kapatan, sefer.bitenTur]).toEqual(['KAPANDI', 0, 'SUNUCU', 1]);
    expect((tur.sonuc as unknown as BolgeTurKarnesi).ulasilan).toBe(2);
  });

  it('bellek motoru: 24 saat sınırı gerçek vektörle — süre boşluk dakikasının içinde dolarsa VOID (ilk olayda değebilirdi); bir dakika sonra zaten SINANMADI', () => {
    const c = V.cizimler.find((x) => x.id === 'sinir-yirmi-dort-saatten-sonra-ulasti')!;
    expect(c.beklenen.son!.st).toBe('expired');
    const sinir = Math.floor((c.kilitMs + S.EXPIRE) / DK) * DK; // süre bu dakikanın içinde dolar (ilk olay − kilit = tam EXPIRE)
    expect(sinir + BOLGE_YOL_KURALI.ofsetMs[0]! - c.kilitMs).toBe(S.EXPIRE);
    for (const [g, st] of [[sinir - DK, 'void'], [sinir, 'void'], [sinir + DK, 'expired']] as const) {
      const simdi = { t: c.kilitMs };
      const { motor, sefer } = kur(simdi);
      const r = bolgeCiz(motor, { seferId: sefer.id, govde: govde(c.cizim), canli: canli(c.kilitFiyat, c.kilitMs), mumlar5m: M5, idemKey: 'k24' });
      isle(motor, simdi, r.tur.id, g, 3600e3);
      expect(r.tur.sonIslenenMumMs).toBe(g - DK);
      motor.voidEt(r.tur.id, NEDEN, { eksikMumMs: g });
      const z = (r.tur.durumVerisi as BolgeTurDurumu).bolgeler[0]!;
      expect([g, z.st]).toEqual([g, st]);
      // sınırdan sonra: bölge g−1 dakikasında gerçek yolla zaten SINANMADI olmuştu — boşluk ona dokunmaz, pilotla birebir
      if (st === 'expired') expect(idsiz(z)).toEqual(idsiz(c.beklenen.son!));
      expect(r.tur.durum).toBe('ACIK'); // tek bölge: tur dolmadı
      expect(r.tur.sonIslenenMumMs).toBe(g);
    }
  });

  it('öteki kalıplar ve kancasız yol: bütün tur VOID, sonuç {void, ...ayrıntı} (davranış değişmedi)', () => {
    const c = V.cizimler.find((x) => x.id === 'tuttu-destek')!;
    const simdi = { t: c.kilitMs };
    const { motor, sefer } = kur(simdi);
    const r = bolgeCiz(motor, { seferId: sefer.id, govde: govde(c.cizim), canli: canli(c.kilitFiyat, c.kilitMs), mumlar5m: M5, idemKey: 'kv' });
    const t = motor.voidEt(r.tur.id, 'offline', { canliTaze: false }); // mum boşluğu değil → kanca null
    expect([t.durum, t.sonuc]).toEqual(['VOID', { void: 'offline', canliTaze: false }]);
    expect((t.durumVerisi as BolgeTurDurumu).bolgeler[0]!.st).toBe('wait');
  });
});

// ═══ X12 · ATR penceresi 119 ↔ 120 (P17 d1 K1 karşılığı; sk-orkestra#340) ═══
// Pilot canlıda `klines(limit=NK=120)` ile 119 kapanmış + 1 oluşan mum sayar; ürün yalnız
// kapanmış mum işler (KARAR 34). P17 bu ölçümle 119'a geçti; P04 için aynı ölçüm burada.
// Gerçek vektör mumlarıyla iki pencere hesaplanır ve `V.nkOlcum` ile BİREBİR karşılaştırılır
// (değerler elle değil, bu hesabın çıktısıdır). Sonuç: 34/34 durumda turns · ok · neden aynı
// → NK 120 KALIR (vektör `nkOlcum.karar`).
describe('X12 · ATR penceresi 119 ↔ 120 (P17 d1 K1 karşılığı)', () => {
  type Olcum = { atr119: number; atr120: number; turns: number; ok: boolean; neden: string | null };
  const O = (V as unknown as { nkOlcum: { cizimler: Record<string, Olcum>; yargilar: Record<string, Olcum>; tur: Record<string, Olcum> } }).nkOlcum;
  const pencere = (L: number, n: number) => M5.filter((m) => m.closeTime < L).slice(-n);
  const olc = (L: number, fiyat: number, c: Cizim) => {
    const r = [119, 120].map((n) => {
      const k = pencere(L, n);
      const A = wilderAtr(k)!;
      const sekil = bolgeSekli(S, A, c.a, c.b, c.dokunus);
      const j = bolgeYargisi(S, A, fiyat, sekil, 0, donusSay(k, A, sekil.y0, sekil.y1));
      return { A, turns: j.turns, ok: j.ok, neden: j.neden };
    });
    return { iki: r, olcum: { atr119: r[0]!.A, atr120: r[1]!.A, turns: r[1]!.turns, ok: r[1]!.ok, neden: r[1]!.neden } };
  };
  const durumlar = [
    ...V.cizimler.map((c) => ({ ad: c.id, kume: O.cizimler, L: c.kilitMs, f: c.kilitFiyat, c: c.cizim })),
    ...V.yargilar.durumlar.map((d) => ({ ad: d.id, kume: O.yargilar, L: V.yargilar.kilitMs, f: V.yargilar.kilitFiyat, c: d.cizim })),
    ...V.tur.adimlar.map((a) => ({ ad: String(a.kilitMs), kume: O.tur, L: a.kilitMs, f: a.kilitFiyat, c: a.cizim })),
  ];

  it('ürün NK 120 (kilitli): 120 kapanmış mum = vektör ATR; pencere tam 119 / 120 mum', () => {
    expect(S.NK).toBe(120);
    expect(durumlar.length).toBe(34);
    for (const d of durumlar) {
      expect(pencere(d.L, 119)).toHaveLength(119);
      expect(pencere(d.L, 120)).toHaveLength(120);
      expect(pencere(d.L, 120)).toEqual(kl120(d.L));
    }
  });

  it('iki pencere de hesaplandı ve vektöre (nkOlcum) birebir yazılı', () => {
    for (const d of durumlar) expect({ ad: d.ad, ...olc(d.L, d.f, d.c).olcum }).toEqual({ ad: d.ad, ...d.kume[d.ad] });
  });

  it('bu mum setinde 119 = 120 sonucu: turns · ok · neden aynı, yalnız ATR farklı (≤ 0.01)', () => {
    let atrFarkli = 0;
    for (const d of durumlar) {
      const [a, b] = olc(d.L, d.f, d.c).iki;
      expect({ ad: d.ad, turns: a!.turns, ok: a!.ok, neden: a!.neden }).toEqual({ ad: d.ad, turns: b!.turns, ok: b!.ok, neden: b!.neden });
      expect(Math.abs(a!.A - b!.A)).toBeLessThan(0.01);
      if (a!.A !== b!.A) atrFarkli++;
    }
    expect(atrFarkli).toBe(34); // VAKUM: pencere gerçekten farklı mum seti
  });

  it('ürün isteği NK kapanmış 5m mum ister (kayıt yolu `istemciTurAc`) ve karar bağlamı tam NK mum taşır', async () => {
    const c = V.cizimler[0]!;
    const istek: number[] = [];
    const ek = trainKalipKaydi().find((k) => k.id === 'bolge')!;
    const sonuc = await ek.istemciTurAc!({
      dersId: 'P04', seferId: 's-x12', sabitler: BOLGE_SABITLERI, karar: { cizim: c.cizim }, simdiMs: c.kilitMs,
      bakiyeP1x: 1, hedefTur: 2, bitenTur: 0, anahtar: 'x12-bolge',
      kapanmisMumlar: async (_sembol: string, _aralik: string, n: number) => {
        istek.push(n);
        return M5.filter((m) => m.closeTime < c.kilitMs).slice(-n);
      },
      turlar: async () => [],
    } as never);
    expect(istek).toEqual([S.NK]);
    expect((sonuc as { karar: { baglam: { mumlar5m: Mum[] } } }).karar.baglam.mumlar5m).toHaveLength(S.NK);
  });

  it('pilot SMA ATR (atr.sma) aynı 120 kapanmış mumla yeniden üretilir', () => {
    const sma = (m: Mum[]) => {
      const tr: number[] = [];
      for (let i = 1; i < m.length; i++) tr.push(Math.max(m[i]!.high - m[i]!.low, Math.abs(m[i]!.high - m[i - 1]!.close), Math.abs(m[i]!.low - m[i - 1]!.close)));
      const s = tr.slice(-14);
      return s.reduce((x, y) => x + y, 0) / s.length;
    };
    for (const c of V.cizimler) expect(sma(kl120(c.kilitMs))).toBe(c.atr.sma);
  });
});
