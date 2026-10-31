/**
 * TRAIN · TS-2b · kalıp `sinyal-seferi` (P02) — vektör + bellek içi tur motoru.
 * TRAIN-MIMARI-NOTU §3.6 · §7 · DERSLER KARAR 3 · 6 · 10 · 12 · 14 · 34.
 *
 * Vektör `tests/sk/train/vektorler/p02.json`: pilot sayfasının KENDİ hesap
 * fonksiyonları başsız Chrome'da (TZ=UTC), gerçek Binance 15m + 1m mumlarıyla.
 * Wilder koşuları (w1, w2) birebir beklenen; SMA14 koşuları (s1, s2) KARAR 34
 * denetim izi (ATR farkı ayrı alan, kural aynı).
 *
 *  S — sabitler pilotla aynı, her biri kayıtlı kaynak izi taşır.
 *  K — global kural: dönemdeki her 15m kapanışta sinyal kümesi + seviye + ATR
 *      (Wilder) pilotla birebir; kısa tampon (N+2) ve kapanmamış mum.
 *  P — pencere + kişisel sınır + süre istatistiği (KARAR 14 b, ders örneği).
 *  M — sefer motorda yeniden oynanır: teklif → giriş/kaçırma → 1m çıkış →
 *      bakiye → BITTI/IFLAS; her işlem, her kaçırma, karne pilotla aynı.
 *  A — sınır: TP ve SL aynı 1m mumda → SL (gerçek mum 2026-09-30T12:40Z).
 *  Z — uç işleyicisi (karar Zod'u) + hata kodları + yeni sefer günü.
 */
import fs from 'fs';
import path from 'path';

import type { Mum } from '../../src/features/market/klines.service';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';
import { kaynakIziVarMi } from '../../src/features/sk-train/icerik.yukleyici';
import { BellekTurMotoru, TrainHatasi, bitenDeneyimMi, type BellekTur } from '../../src/features/sk-train/kalip.arayuz';
import {
  P02_SABITLERI,
  gecikmeIstatistigi,
  kesmeDakikasi,
  kesmeSecenekleri,
  oyuncuDurumu,
  p02Ayari,
  p02Karnesi,
  sinyalBul,
  sinyalSeferiKalibi,
  teklifKarari,
  teklifUygunMu,
  utcGun,
  utcGunAraligi,
  bugunGirilenSay,
  yeniSeferAcilabilirMi,
  type P02KarneIslemi,
  type P02Teklifi,
} from '../../src/features/sk-train/kalip/sinyal-seferi';
import { KAYNAK_IZI_DESENI } from '../../src/features/sk-train/train.schema';

type Satir = [number, number, number, number, number, number];
interface PilotIslem {
  n: number; day: string; side: 'LONG' | 'SHORT'; r: number; riskUSD: number; entry: number; atr: number; exit: number;
  gross: number; fee: number; pnl: number; bal: number; why: 'SL' | 'TP' | 'TIME'; t: number; sigT: number; lag: number;
}
interface PilotSinyal {
  no: number; t: number; side: 'LONG' | 'SHORT'; close: number; level: number; atr: number; deadline: number; cut: string; day: string;
  davranis: { tip: 'gir' | 'gec' | 'kacir'; gor: boolean; gecikmeMs?: number; risk?: number; kesme?: string };
}
interface PilotKampanya {
  atr: 'wilder' | 'sma14'; basT: number; sinyaller: PilotSinyal[];
  olaylar: Array<{ tip: string; no?: number; t0?: number; sl?: number; tp?: number; qty?: number; lag?: number }>;
  trades: PilotIslem[]; miss: Array<{ t: number; side: string; kind: 'ok' | 'err'; deadline: number; cut: string }>;
  status: 'done' | 'bust' | 'active'; bal: number; start: number; lags: number[]; cut: string;
  stats: Record<string, number | boolean>; lagStats: { n: number; avg: number; med: number } | null;
  secenekler: Array<{ k: string; m: number; min: number }>; beMove: Array<{ d: number; p: number; x: number | null }>;
}
const V = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p02.json'), 'utf-8')) as {
  pilotSha256: string;
  sabitlerPilot: Record<string, number | string | number[]>;
  mum15m: Satir[]; mum1m: Satir[];
  kural: { sinyaller: Array<{ t: number; side: string; close: number; level: number; deadline: number; atrWilder: number; atrSma14: number }>; kisaTampon: { t: number; mum21: null; mum22: { side: string; atr: number } } };
  kampanyalar: Record<'w1' | 's1' | 'w2' | 's2', PilotKampanya>;
  ayniMum: Array<{ side: 'LONG' | 'SHORT'; t0: number; atr: number; giris: { entry: number; sl: number; tp: number; qty: number }; trade: PilotIslem }>;
  pencere: Record<string, { lags: number[]; secenekler: Array<{ k: string; m: number; min: number }>; cutMin: Record<string, number | null>; lagStats: { n: number; avg: number; med: number } | null }>;
  kacirmaTuru: { gorulen: string; gorulmeyen: string };
  canNew: { ayniGun: boolean; ertesi: boolean; aktif: boolean };
};
const mum = ([openTime, open, high, low, close, closeTime]: Satir): Mum => ({ openTime, open, high, low, close, volume: 0, closeTime });
const M15 = V.mum15m.map(mum);
const M1 = V.mum1m.map(mum);
const M1_ACILIS = new Map(M1.map((m) => [m.openTime, m]));
const A = p02Ayari(P02_SABITLERI);

describe('S · sabitler (pilot :210-239) + kaynak izi', () => {
  it('pilotun kendi sabitleriyle aynı', () => {
    const p = V.sabitlerPilot;
    expect([A.fee, A.sym, A.iv, A.startP1x, A.bust, A.total, A.perDay, A.n, A.slk, A.tpk, A.holdMs, A.ddOk, A.chips]).toEqual([
      p.FEE, p.SYM, p.IV, (p.START as number) * 100, p.BUST, p.TOTAL, p.PER_DAY, p.N, p.SLK, p.TPK, p.HOLD_MS, p.DD_OK, p.CHIPS,
    ]);
    expect(A.ivMs).toBe((p.IV_MIN as number) * 60000);
    expect([A.minN, A.reliableN, A.mults, A.riskMin, A.riskMax, A.riskAdim, A.risk0, A.atrN, A.kmax, A.gapIv]).toEqual([5, 100, [1.5, 2, 2.5], 0.5, 50, 0.5, 2, 14, 120, '1m']);
  });
  it('her sabit biçimli ve kayıtta olan kaynak izi taşır', () => {
    for (const [ad, s] of Object.entries(P02_SABITLERI)) {
      expect([ad, KAYNAK_IZI_DESENI.test(s.kaynakIzi), kaynakIziVarMi(s.kaynakIzi)]).toEqual([ad, true, true]);
    }
  });
});

describe('K · global kural (pilot onClose :310-321) — gerçek 15m mumlar', () => {
  const basI = M15.findIndex((m) => m.openTime === V.kampanyalar.w1.basT);
  const pencere = (i: number) => M15.slice(Math.max(0, i - 119), i + 1);

  it('dönemin her kapanışında sinyal kümesi, seviye, kanal ve Wilder ATR pilotla birebir', () => {
    const bulunan = [];
    for (let i = basI; i < M15.length; i++) {
      const s = sinyalBul(P02_SABITLERI, pencere(i), M15[i]!.closeTime + 5000);
      if (s) bulunan.push(s);
    }
    expect(bulunan).toHaveLength(V.kural.sinyaller.length);
    expect(V.kural.sinyaller.length).toBeGreaterThanOrEqual(5);
    bulunan.forEach((s, k) => {
      const p = V.kural.sinyaller[k]!;
      expect([s.kapanisMs, s.yon, s.kapanis, s.seviye, s.pencereBitisMs, s.atr]).toEqual([p.t, p.side, p.close, p.level, p.deadline, p.atrWilder]);
      expect(s.yon === 'LONG' ? s.seviye === s.kanalTepe : s.seviye === s.kanalDip).toBe(true);
      expect(s.mumMs).toBe(p.t - A.ivMs + 1);
    });
    // KARAR 34: aynı mumlarda pilot SMA14 başka sayı verir (ayrı alan), kural aynı.
    expect(V.kural.sinyaller.filter((p) => p.atrSma14 !== p.atrWilder).length).toBe(V.kural.sinyaller.length);
    expect(new Set(bulunan.map((s) => s.yon))).toEqual(new Set(['LONG', 'SHORT']));
  });

  it('kısa tampon: 21 kapanmış mumla kırılım olsa da sinyal yok, 22 ile var (N + 2)', () => {
    const i = M15.findIndex((m) => m.closeTime === V.kural.kisaTampon.t);
    const s21 = sinyalBul(P02_SABITLERI, pencere(i).slice(-21), M15[i]!.closeTime + 5000);
    const s22 = sinyalBul(P02_SABITLERI, pencere(i).slice(-22), M15[i]!.closeTime + 5000);
    expect(s21).toBeNull();
    expect(V.kural.kisaTampon.mum21).toBeNull();
    expect([s22?.yon, s22?.atr]).toEqual([V.kural.kisaTampon.mum22.side, V.kural.kisaTampon.mum22.atr]);
  });

  it('kapanmamış mum karar vermez: kapanış anında sinyal mumu sayılmaz', () => {
    const p = V.kural.sinyaller[0]!;
    const i = M15.findIndex((m) => m.closeTime === p.t);
    expect(sinyalBul(P02_SABITLERI, pencere(i), p.t + 1)?.kapanisMs).toBe(p.t);
    expect(sinyalBul(P02_SABITLERI, pencere(i), p.t)?.kapanisMs).not.toBe(p.t);
  });

  it('15m olmayan mum hata (sessiz yanlış kural yok)', () => {
    expect(() => sinyalBul(P02_SABITLERI, M1.slice(0, 30), Number.MAX_SAFE_INTEGER)).toThrow(/15m/);
  });
});

describe('P · pencere + kişisel sınır (pilot PENCERE :224-238 · KARAR 14 b)', () => {
  it.each(Object.keys(V.pencere))('%s: seçenekler, kesme dakikası, süre istatistiği pilotla aynı', (ad) => {
    const p = V.pencere[ad]!;
    expect(kesmeSecenekleri(P02_SABITLERI, p.lags).map((o) => [o.kesme, o.carpan, o.dakika])).toEqual(p.secenekler.map((o) => [o.k, o.m, o.min]));
    for (const [k, v] of Object.entries(p.cutMin)) expect([k, kesmeDakikasi(P02_SABITLERI, /^\d+$/.test(k) ? Number(k) : k, p.lags)]).toEqual([k, v]);
    const g = gecikmeIstatistigi(p.lags);
    expect(g && [g.n, g.ortalamaMs, g.medyanMs]).toEqual(p.lagStats && [p.lagStats.n, p.lagStats.avg, p.lagStats.med]);
  });
  it('ders örneği: ortalama 4 dk → 6 / 8 / 10 dk; 3 girişte seçenek yok', () => {
    expect(V.pencere.ort4_5giris!.secenekler.map((o) => o.min)).toEqual([6, 8, 10]);
    expect(kesmeSecenekleri(P02_SABITLERI, V.pencere.ort4_3giris!.lags)).toEqual([]);
  });
  it('kaçırma türü: görülen → hata, görülmeyen → geçerli (pilot PENCERE.kind)', () => {
    expect(V.kacirmaTuru).toEqual({ gorulen: 'err', gorulmeyen: 'ok' });
  });
});

// ─── M · seferin motorda yeniden oynanması ───────────────────────────────────

interface Oynatma {
  motor: BellekTurMotoru;
  seferId: string;
  teklifler: Array<{ tur: BellekTur; teklif: P02Teklifi }>;
  gecKalan: number[];
}

/**
 * Pilot koşumundaki sıra: her 15m kapanışta (saat = kapanış + 5 sn) önce açık/
 * bekleyen tur 1m mumlarla ilerler (çıkış, pencere sonu), sonra kural; uygun
 * ise teklif turu açılır; oyuncu (vektördeki davranış) görür/girer/kaçırır.
 */
function oynat(k: PilotKampanya, kalip = sinyalSeferiKalibi): Oynatma {
  let saat = 0;
  const motor = new BellekTurMotoru({ saat: () => saat, tazeMs: TAZE_MS, kaliplar: [kalip] });
  const sefer = motor.seferAc({ userId: 'u-p02', dersId: 'P02', icerikSurumu: 1, baslangicP1x: A.startP1x, hedefTur: A.total, sabitler: P02_SABITLERI });
  const teklifler: Oynatma['teklifler'] = [];
  const gecKalan: number[] = [];
  const turlar = () => [...motor.turlar.values()].filter((t) => t.seferId === sefer.id);
  for (let i = M15.findIndex((m) => m.openTime === k.basT); i < M15.length; i++) {
    const kapanis = M15[i]!.closeTime;
    saat = kapanis + 5000;
    for (const t of turlar()) if (t.durum === 'BEKLIYOR' || t.durum === 'ACIK') motor.mumlariIsle(t.id, M1.filter((m) => m.closeTime < saat));
    if (sefer.durum !== 'ACIK') break;
    const s = sinyalBul(P02_SABITLERI, M15.slice(Math.max(0, i - 119), i + 1), saat);
    if (!s) continue;
    const bugun = utcGun(saat);
    const uygun = teklifUygunMu(P02_SABITLERI, {
      seferDurumu: sefer.durum,
      acikVeyaBekleyenTur: turlar().some((t) => t.durum === 'BEKLIYOR' || t.durum === 'ACIK'),
      bugunGirilen: turlar().filter((t) => t.kararAniMs !== null && utcGun(t.kararAniMs) === bugun).length,
    });
    if (!uygun) continue;
    const girilen = [...motor.turlar.values()]
      .filter((t) => t.userId === 'u-p02' && t.kararAniMs !== null)
      .map((t) => ({ kararAniMs: t.kararAniMs!, sinyalKapanisMs: (t.karar as P02Teklifi).sinyalKapanisMs, kesme: ((t.sonuc?.kesme ?? null) as string | null) }));
    const teklif = teklifKarari(P02_SABITLERI, { ...s, sinyalId: `sinyal-${s.mumMs}` }, oyuncuDurumu(girilen, sefer.bakiyeP1x));
    const tur = motor.turAc({
      seferId: sefer.id, kalip: 'sinyal-seferi', karar: teklif, canli: { sembol: A.sym, fiyat: s.kapanis, zamanMs: s.kapanisMs + 1 },
      idemKey: `sinyal-seferi:${sefer.id}:${teklif.sinyalId}`, oyuncuKarari: false, sinyalId: teklif.sinyalId,
    });
    teklifler.push({ tur, teklif });
    const p = k.sinyaller[teklifler.length - 1];
    if (!p || p.t !== s.kapanisMs) break; // pilottan ayrıştı: oynatma durur, karşılaştırma kırmızı yazar
    const d = p.davranis;
    if (d.gor) (tur.karar as P02Teklifi).gorulduMs = s.kapanisMs + 30000; // sinyal.service: pencere içinde GET /sinyaller
    if (d.tip === 'gir' || d.tip === 'gec') {
      const t0 = s.kapanisMs + 1 + d.gecikmeMs!;
      saat = t0;
      const m = M1_ACILIS.get(t0);
      if (!m) break; // vektörde bu dakika yok = pilot bu girişi yapmadı (ayrışma)
      try {
        motor.kararVer(tur.id, { riskYuzde: d.risk, ...(d.kesme ? { kesme: d.kesme } : {}) }, { sembol: A.sym, fiyat: m.open, zamanMs: t0 });
      } catch (e) {
        if (!(e instanceof TrainHatasi) || e.kod !== 'WINDOW_CLOSED') throw e;
        gecKalan.push(teklifler.length);
      }
    }
  }
  return { motor, seferId: sefer.id, teklifler, gecKalan };
}

const BEKLENEN_DURUM = { done: 'BITTI', bust: 'IFLAS', active: 'ACIK' } as const;

function karsilastir(adi: 'w1' | 'w2') {
  const k = V.kampanyalar[adi];
  const o = oynat(k);
  const sefer = o.motor.seferler.get(o.seferId)!;
  const turlar = [...o.motor.turlar.values()].filter((t) => t.seferId === o.seferId).sort((a, b) => a.sira - b.sira);
  return { k, o, sefer, turlar };
}

describe.each(['w1', 'w2'] as const)('M · %s seferi motorda (Wilder) — pilotla birebir', (adi) => {
  const k = V.kampanyalar[adi];
  let o: Oynatma;
  let sefer: ReturnType<typeof karsilastir>['sefer'];
  let turlar: BellekTur[];
  beforeAll(() => {
    ({ o, sefer, turlar } = karsilastir(adi));
  });

  it('teklifler = pilotun sinyalleri (zaman, yön, seviye, ATR, kişisel bitiş, kesme)', () => {
    expect(o.teklifler.map(({ teklif: t }) => [t.sinyalKapanisMs, t.yon, t.kapanis, t.seviye, t.atr, t.kisiselBitisMs, t.kesme])).toEqual(
      k.sinyaller.map((p) => [p.t, p.side, p.close, p.level, p.atr, p.deadline, p.cut]),
    );
    // sunucu teklifi işlem AÇMAZ (KARAR 12): her teklif BEKLIYOR doğdu, oyuncu kararı yok.
    for (const { tur } of o.teklifler) expect(tur.gecisler[0]?.[0] ?? 'BEKLIYOR').toBe('BEKLIYOR');
  });

  it('işlemler: giriş, stop/hedef, boyut, çıkış nedeni/fiyatı/anı, ücret, net, bakiye', () => {
    const kapanan = turlar.filter((t) => t.durum === 'KAPANDI');
    expect(kapanan).toHaveLength(k.trades.length);
    const girisler = k.olaylar.filter((e) => e.tip === 'giris');
    let pilotBal = k.start * 100;
    kapanan.forEach((t, j) => {
      const p = k.trades[j]!;
      const g = girisler[j]!;
      const s = t.sonuc as Record<string, number | string>;
      expect([s.yon, s.riskYuzde, s.girisFiyati, s.atr, s.sl, s.tp, s.neden, s.cikisFiyati, s.kapanisMs, s.sinyalKapanisMs, s.gecikmeMs]).toEqual([
        p.side, p.r, p.entry, p.atr, g.sl, g.tp, p.why, p.exit, p.t, p.sigT, p.lag,
      ]);
      // Boyut bakiyeden türer: sunucu bakiyesi cent (P1X) tamsayısı, pilotunki float → göreli fark ≤ bakiye kayması / bakiye.
      expect(Math.abs((s.adet as number) / g.qty! - 1)).toBeLessThanOrEqual((1.5 * j) / (k.start * 100 * A.bust) + 1e-12);
      expect(t.dolumlar.map((d) => d.yon)).toEqual(p.side === 'LONG' ? ['BUY', 'SELL'] : ['SELL', 'BUY']);
      // P1X: üç yuvarlama (brüt, iki ücret) → işlem başı ≤ 1,5 cent; ücret toplamı ≤ 1 cent.
      expect(Math.abs(t.netP1x! - p.pnl * 100)).toBeLessThanOrEqual(1.5 + Math.abs(p.pnl) * 1e-6);
      expect(Math.abs(t.ucretP1x - p.fee * 100)).toBeLessThanOrEqual(1 + p.fee * 1e-6);
      expect(t.oyuncuKarari && bitenDeneyimMi(t)).toBe(true);
      pilotBal = p.bal * 100;
      expect(Math.abs((s.bakiyeSonrasiP1x as number) - pilotBal)).toBeLessThanOrEqual(1.5 * (j + 1));
    });
    expect(Math.abs(sefer.bakiyeP1x - k.bal * 100)).toBeLessThanOrEqual(1.5 * k.trades.length);
  });

  it('kaçırmalar: sıra, yön, tür (görülen → hata, görülmeyen → geçerli); seriye/ödüle sayılmaz', () => {
    const kacan = turlar.filter((t) => t.durum === 'KACIRILDI_GECERLI' || t.durum === 'KACIRILDI_HATA');
    expect(kacan.map((t) => [(t.karar as P02Teklifi).sinyalKapanisMs, (t.karar as P02Teklifi).yon, t.durum === 'KACIRILDI_HATA' ? 'err' : 'ok'])).toEqual(
      k.miss.map((m) => [m.t, m.side, m.kind]),
    );
    for (const t of kacan) expect([t.oyuncuKarari, bitenDeneyimMi(t), t.dolumlar.length, t.netP1x]).toEqual([false, false, 0, null]);
    expect(o.gecKalan.length).toBe(k.olaylar.filter((e) => e.tip === 'gec-kaldi').length);
  });

  it('sefer sonu ve sayaç: BITTI (30 işlem) / IFLAS (yarının altı)', () => {
    expect([sefer.durum, sefer.bitenTur]).toEqual([BEKLENEN_DURUM[k.status], k.trades.length]);
    expect(turlar.filter((t) => t.durum === 'ACIK' || t.durum === 'BEKLIYOR')).toHaveLength(0);
  });

  it('karne: pilot stats + lagStats (tutarlar P1X, yüzdeler aynı formül)', () => {
    const islemler: P02KarneIslemi[] = turlar.filter((t) => t.durum === 'KAPANDI').map((t) => {
      const s = t.sonuc as Record<string, number | string>;
      return { riskYuzde: s.riskYuzde as number, netP1x: t.netP1x!, bakiyeSonrasiP1x: s.bakiyeSonrasiP1x as number, ucretP1x: t.ucretP1x, brutP1x: s.brutP1x as number, neden: s.neden as 'SL' };
    });
    const lags = turlar.filter((t) => t.kararAniMs !== null).map((t) => (t.sonuc as Record<string, number>).gecikmeMs);
    const kn = p02Karnesi(P02_SABITLERI, {
      durum: sefer.durum, islemler, lags,
      kacirmalar: turlar.filter((t) => t.durum.startsWith('KACIRILDI')).map((t) => t.durum as 'KACIRILDI_HATA'),
    });
    const p = k.stats as Record<string, number>;
    const yakin = (a: number, b: number, tol: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol);
    expect([kn.n, kn.kazanc, kn.kayip, kn.dususIslem, kn.tepeIslem, kn.kayipSerisi, kn.ikiKayipSonrasiN, kn.hedefSayisi, kn.sabitRisk]).toEqual([
      p.n, p.wins, p.losses, p.ddAt, p.peakAt, p.run, p.afterN, p.tpHits, p.sameR,
    ]);
    expect([kn.riskMin, kn.riskMax, kn.riskOrt, kn.riskSd, kn.ikiKayipSonrasiRisk, kn.digerRisk]).toEqual([p.rmin, p.rmax, p.avg, p.sd, p.after, p.other]);
    yakin(kn.enDerinDususYuzde, p.maxDD, 1e-3);
    yakin(kn.geriCikisYuzde, p.need, 1e-3);
    yakin(kn.degisimYuzde!, p.chg, 1e-3);
    yakin(kn.tepeP1x, p.peak * 100, 1.5 * p.n);
    yakin(kn.ucretP1x, p.fees * 100, p.n);
    yakin(kn.brutP1x, p.gross * 100, p.n);
    expect(kn.dusukDusus).toBe(k.status === 'done' && p.maxDD <= A.ddOk);
    expect(kn.kacirma).toEqual({ gecerli: k.miss.filter((m) => m.kind === 'ok').length, hata: k.miss.filter((m) => m.kind === 'err').length });
    expect(kn.gecikme && [kn.gecikme.n, kn.gecikme.ortalamaMs, kn.gecikme.medyanMs]).toEqual(k.lagStats && [k.lagStats.n, k.lagStats.avg, k.lagStats.med]);
    // KARAR 14 b: sefer sonundaki kişisel sınır seçenekleri pilotla aynı.
    expect(kesmeSecenekleri(P02_SABITLERI, lags).map((x) => x.dakika)).toEqual(k.secenekler.map((x) => x.min));
    // KARAR 10 geri bildirimi: başa baş hareketi (pilot beMove) her işlemde.
    turlar.filter((t) => t.durum === 'KAPANDI').forEach((t, j) => {
      const b = (t.sonuc as { basaBas: { hareket: number; yuzde: number; atrKati: number } }).basaBas;
      expect([b.hareket, b.yuzde, b.atrKati]).toEqual([k.beMove[j]!.d, k.beMove[j]!.p, k.beMove[j]!.x]);
    });
  });
});

describe('M · kapsam (vektör sınır durumlarını gerçekten taşıyor)', () => {
  const w1 = V.kampanyalar.w1;
  it('w1: SL + TP + TIME, iki kaçırma türü, kişisel sınırla geç kalma, günde 5 sınırı, BITTI; w2: IFLAS', () => {
    expect(new Set(w1.trades.map((t) => t.why))).toEqual(new Set(['SL', 'TP', 'TIME']));
    expect(new Set(w1.miss.map((m) => m.kind))).toEqual(new Set(['ok', 'err']));
    expect(w1.olaylar.some((e) => e.tip === 'gec-kaldi')).toBe(true);
    expect(w1.sinyaller.some((s) => s.deadline - s.t < A.ivMs)).toBe(true); // kişisel sınır uygulandı
    const gunluk = new Map<string, number>();
    for (const t of w1.trades) gunluk.set(t.day, (gunluk.get(t.day) ?? 0) + 1);
    expect(Math.max(...gunluk.values())).toBe(A.perDay);
    expect([w1.status, V.kampanyalar.w2.status]).toEqual(['done', 'bust']);
  });
  it('SMA14 denetim izi: aynı davranış, farklı ATR → farklı sefer sonucu (KARAR 34, kural aynı)', () => {
    const [w, s] = [V.kampanyalar.w1, V.kampanyalar.s1];
    expect(s.atr).toBe('sma14');
    expect(w.sinyaller[0]!.t).toBe(s.sinyaller[0]!.t);
    expect(w.sinyaller[0]!.atr).not.toBe(s.sinyaller[0]!.atr);
    expect(w.bal).not.toBe(s.bal);
  });
});

describe('A · TP ve SL aynı 1m mumda → önce SL (pilot resolveGap :374-376)', () => {
  it.each([0, 1])('%#: gerçek mum 2026-09-30T12:40Z', (j) => {
    const p = V.ayniMum[j]!;
    let saat = p.t0;
    const motor = new BellekTurMotoru({ saat: () => saat, tazeMs: TAZE_MS, kaliplar: [sinyalSeferiKalibi] });
    const sefer = motor.seferAc({ userId: 'u', dersId: 'P02', icerikSurumu: 1, baslangicP1x: A.startP1x, hedefTur: A.total, sabitler: P02_SABITLERI });
    const giris = M1_ACILIS.get(p.t0)!;
    const teklif: P02Teklifi = {
      sinyalId: 's', yon: p.side, sinyalMumMs: p.t0 - A.ivMs, sinyalKapanisMs: p.t0 - 1, kapanis: giris.open,
      seviye: p.side === 'LONG' ? giris.open - 1 : giris.open + 1, atr: p.atr, pencereBitisMs: p.t0 - 1 + A.ivMs, kesme: 'close',
      kisiselBitisMs: p.t0 - 1 + A.ivMs, bakiyeP1x: A.startP1x, gorulduMs: null,
    };
    const tur = motor.turAc({ seferId: sefer.id, kalip: 'sinyal-seferi', karar: teklif, canli: { sembol: 'BTCUSDT', fiyat: giris.open, zamanMs: p.t0 }, idemKey: 'a', oyuncuKarari: false });
    motor.kararVer(tur.id, { riskYuzde: 2 }, { sembol: 'BTCUSDT', fiyat: giris.open, zamanMs: p.t0 });
    saat = p.t0 + 3 * 3600000;
    motor.mumlariIsle(tur.id, M1);
    const s = tur.sonuc as Record<string, number | string>;
    expect([tur.durum, s.neden, s.cikisFiyati, s.kapanisMs, s.sl, s.tp]).toEqual(['KAPANDI', p.trade.why, p.trade.exit, p.trade.t, p.giris.sl, p.giris.tp]);
    expect(p.trade.why).toBe('SL');
  });
  it('SHORT tarafında mum hem stop hem hedefi kapsıyor (sınır gerçekten sınanıyor)', () => {
    const p = V.ayniMum.find((x) => x.side === 'SHORT')!;
    const m = M1_ACILIS.get(p.t0)!;
    expect(m.high >= p.giris.sl && m.low <= p.giris.tp).toBe(true);
  });
});

describe('Z · uç işleyicisi (karar Zod) + hata kodları + yeni sefer', () => {
  const s0 = V.kampanyalar.w1.sinyaller[0]!;
  const i = M15.findIndex((m) => m.closeTime === s0.t);
  const sin = sinyalBul(P02_SABITLERI, M15.slice(i - 119, i + 1), s0.t + 5000)!;
  const kur = () => {
    let saat = s0.t + 5000;
    const motor = new BellekTurMotoru({ saat: () => saat, tazeMs: TAZE_MS, kaliplar: [sinyalSeferiKalibi] });
    const sefer = motor.seferAc({ userId: 'u', dersId: 'P02', icerikSurumu: 1, baslangicP1x: A.startP1x, hedefTur: A.total, sabitler: P02_SABITLERI });
    const teklif = teklifKarari(P02_SABITLERI, { ...sin, sinyalId: 'z' }, { kesme: 'close', lags: [], bakiyeP1x: A.startP1x });
    const canli = { sembol: 'BTCUSDT', fiyat: sin.kapanis, zamanMs: s0.t + 1 };
    const tur = motor.turAc({ seferId: sefer.id, kalip: 'sinyal-seferi', karar: teklif, canli, idemKey: 'z', oyuncuKarari: false, sinyalId: 'z' });
    return { motor, tur, teklif, setSaat: (x: number) => (saat = x) };
  };
  const kod = (f: () => unknown) => {
    try { f(); } catch (e) { return e instanceof TrainHatasi ? e.kod : (e as Error).message; }
    return 'hata yok';
  };

  it('teklif sunucunun işi: istemci bu kalıpla tur açamaz; teklif BEKLIYOR, dolum yok, işlem açılmaz', () => {
    const { tur } = kur();
    expect(sinyalSeferiKalibi.istemciTurAcamaz).toBe(true);
    expect([tur.durum, tur.dolumlar.length, tur.oyuncuKarari, tur.aralik, tur.sembol]).toEqual(['BEKLIYOR', 0, false, '1m', 'BTCUSDT']);
  });

  it('geçersiz teklif INVALID_DECISION (seviye yönle çelişir, kişisel bitiş sistem sınırını aşar, alan fazlası)', () => {
    const { teklif } = kur();
    const d = (x: unknown) => kod(() => sinyalSeferiKalibi.dogrula(P02_SABITLERI, x));
    expect(d({ ...teklif, seviye: teklif.kapanis + (teklif.yon === 'LONG' ? 1 : -1) })).toBe('INVALID_DECISION');
    expect(d({ ...teklif, kisiselBitisMs: teklif.pencereBitisMs + 1 })).toBe('INVALID_DECISION');
    expect(d({ ...teklif, kesme: 'x3' })).toBe('INVALID_DECISION');
    expect(d({ ...teklif, gorulduMs: teklif.kisiselBitisMs })).toBe('INVALID_DECISION');
    expect(d({ ...teklif, ekAlan: 1 })).toBe('INVALID_DECISION');
    expect(d(teklif)).toBe('hata yok');
  });

  it('giriş gövdesi: risk 0,5–50 ve 0,5 adım; bilinmeyen alan ve kesme reddedilir', () => {
    const c = (karar: unknown) => {
      const { motor, tur, setSaat } = kur();
      setSaat(s0.t + 60001);
      return kod(() => motor.kararVer(tur.id, karar, { sembol: 'BTCUSDT', fiyat: sin.kapanis, zamanMs: s0.t + 60001 }));
    };
    expect([c({ riskYuzde: 0.4 }), c({ riskYuzde: 50.5 }), c({ riskYuzde: 2.3 }), c({ riskYuzde: '2' }), c({ riskYuzde: 2, x: 1 }), c({ riskYuzde: 2, kesme: 'x4' }), c({})]).toEqual(
      Array(7).fill('INVALID_DECISION'),
    );
    expect([c({ riskYuzde: 0.5 }), c({ riskYuzde: 50 }), c({ riskYuzde: 33, kesme: 'x2.5' })]).toEqual(['hata yok', 'hata yok', 'hata yok']);
  });

  it('pencere sınırı: kişisel bitişten 1 ms önce girer, tam bitişte WINDOW_CLOSED (pilot nowM() ≥ deadline)', () => {
    for (const [dt, beklenen] of [[-1, 'hata yok'], [0, 'WINDOW_CLOSED'], [1, 'WINDOW_CLOSED']] as const) {
      const { motor, tur, teklif, setSaat } = kur();
      const t = teklif.kisiselBitisMs + dt;
      setSaat(t);
      expect([dt, kod(() => motor.kararVer(tur.id, { riskYuzde: 2 }, { sembol: 'BTCUSDT', fiyat: sin.kapanis, zamanMs: t }))]).toEqual([dt, beklenen]);
    }
  });

  it('canlı fiyat bayat → MARKET_OFFLINE (teklif de giriş de); girilen sinyale ikinci giriş yok; kapanan tura karar ROUND_CLOSED', () => {
    const { motor, tur, setSaat } = kur();
    setSaat(s0.t + 60001);
    expect(kod(() => motor.kararVer(tur.id, { riskYuzde: 2 }, { sembol: 'BTCUSDT', fiyat: sin.kapanis, zamanMs: s0.t + 60001 - TAZE_MS - 1 }))).toBe('MARKET_OFFLINE');
    expect(kod(() => motor.kararVer(tur.id, { riskYuzde: 2 }, null))).toBe('MARKET_OFFLINE');
    motor.kararVer(tur.id, { riskYuzde: 2 }, { sembol: 'BTCUSDT', fiyat: sin.kapanis, zamanMs: s0.t + 60001 });
    expect([tur.durum, tur.oyuncuKarari, tur.kararAniMs]).toEqual(['ACIK', true, s0.t + 60001]);
    expect(kod(() => motor.kararVer(tur.id, { riskYuzde: 2 }, { sembol: 'BTCUSDT', fiyat: sin.kapanis, zamanMs: s0.t + 60001 }))).toBe('INVALID_DECISION');
    const yeni = kur();
    yeni.setSaat(s0.t + 5000);
    const sefer = [...yeni.motor.seferler.values()][0]!;
    expect(kod(() => yeni.motor.turAc({ seferId: sefer.id, kalip: 'sinyal-seferi', karar: { ...yeni.teklif, sinyalId: 'b' }, canli: { sembol: 'BTCUSDT', fiyat: 1, zamanMs: s0.t - TAZE_MS } , idemKey: 'b', oyuncuKarari: false }))).toBe('MARKET_OFFLINE');
    yeni.motor.voidEt(yeni.tur.id, 'veri yok');
    expect(kod(() => yeni.motor.kararVer(yeni.tur.id, { riskYuzde: 2 }, null))).toBe('ROUND_CLOSED');
  });

  it('teklif uygunluğu: açık/bekleyen tur ya da günde 5 → teklif yok (pilot onClose :311-312)', () => {
    const u = (o: Partial<{ seferDurumu: 'ACIK' | 'BITTI'; acikVeyaBekleyenTur: boolean; bugunGirilen: number }>) =>
      teklifUygunMu(P02_SABITLERI, { seferDurumu: 'ACIK', acikVeyaBekleyenTur: false, bugunGirilen: 0, ...o });
    expect([u({}), u({ bugunGirilen: 4 }), u({ bugunGirilen: 5 }), u({ acikVeyaBekleyenTur: true }), u({ seferDurumu: 'BITTI' })]).toEqual([true, true, false, false, false]);
  });

  it('oyuncu durumu: süre = giriş − sinyal kapanışı, kesme = son bildirilen (pilot S.lags / S.cut)', () => {
    const d = oyuncuDurumu([
      { kararAniMs: 300, sinyalKapanisMs: 100, kesme: 'x2' },
      { kararAniMs: 100, sinyalKapanisMs: 150, kesme: null },
      { kararAniMs: 500, sinyalKapanisMs: 200, kesme: null },
    ], 7);
    expect(d).toEqual({ kesme: 'x2', lags: [0, 200, 300], bakiyeP1x: 7 });
    expect(oyuncuDurumu([], 1).kesme).toBe('close');
  });

  it('yeni sefer: biten seferden sonra ertesi UTC günü (pilot canNew), açıkken hayır', () => {
    const bitti = Date.UTC(2026, 8, 30, 12, 0, 0);
    expect([
      yeniSeferAcilabilirMi({ durum: 'BITTI', bittiMs: bitti }, Date.UTC(2026, 8, 30, 23, 59, 59, 999)),
      yeniSeferAcilabilirMi({ durum: 'IFLAS', bittiMs: bitti }, Date.UTC(2026, 9, 1)),
      yeniSeferAcilabilirMi({ durum: 'ACIK', bittiMs: null }, Date.UTC(2026, 9, 1)),
      yeniSeferAcilabilirMi(null, 0),
    ]).toEqual([V.canNew.ayniGun, V.canNew.ertesi, V.canNew.aktif, true]);
  });
});

describe('R3 · Blok 542-b · karne `iflasEsigiP1x` + açık karne `bugun` (KARAR 146) — gerçek vektör', () => {
  const karne = (r: ReturnType<typeof karsilastir>, durum: 'ACIK' | 'BITTI' | 'IFLAS', bugun?: { kararAnlari: (number | null)[]; simdiMs: number }) => {
    const islemler: P02KarneIslemi[] = r.turlar.filter((t) => t.durum === 'KAPANDI').map((t) => {
      const s = t.sonuc as Record<string, number | string>;
      return { riskYuzde: s.riskYuzde as number, netP1x: t.netP1x!, bakiyeSonrasiP1x: s.bakiyeSonrasiP1x as number, ucretP1x: t.ucretP1x, brutP1x: s.brutP1x as number, neden: s.neden as 'SL' };
    });
    return p02Karnesi(P02_SABITLERI, { durum, islemler, lags: [], kacirmalar: [], ...(bugun ? { bugun } : {}) });
  };

  it('iflasEsigiP1x = pilot START × BUST (cent); w2 (bust) son işlemde eşiğin altına iner → IFLAS, öncekiler eşikte/üstünde; w1 (done) hiç inmez', () => {
    const esik = (V.sabitlerPilot.START as number) * (V.sabitlerPilot.BUST as number) * 100;
    for (const adi of ['w1', 'w2'] as const) {
      const r = karsilastir(adi);
      const kn = karne(r, BEKLENEN_DURUM[r.k.status]);
      expect(kn.iflasEsigiP1x).toBe(esik);
      expect(kn.iflasEsigiP1x).toBe(A.startP1x * A.bust);
      const altinda = kn.egri.slice(1).map((e) => e.bakiyeP1x < kn.iflasEsigiP1x);
      expect([adi, r.sefer.durum, altinda.indexOf(true)]).toEqual(adi === 'w2' ? [adi, 'IFLAS', altinda.length - 1] : [adi, 'BITTI', -1]);
      // Pilot bakiyesiyle aynı taraf (eşiğe yakın float/cent farkı yok).
      expect(r.k.trades.map((t) => t.bal * 100 < esik)).toEqual(altinda);
    }
  });

  it('bugun: her girişte (karar anı) o UTC günün giriş sayısı = pilotun aynı gündeki giriş sayısı; sınır PER_DAY; vektör sınıra varır', () => {
    let enCok = 0;
    for (const adi of ['w1', 'w2'] as const) {
      const r = karsilastir(adi);
      const anlar = r.turlar.map((t) => t.kararAniMs);
      const pilot = r.k.olaylar.filter((e) => e.tip === 'giris').map((e) => e.t0!);
      expect(anlar.filter((x) => x !== null)).toEqual(pilot);
      pilot.forEach((t0, j) => {
        const gecmis = anlar.filter((x) => x !== null && x <= t0);
        const kn = karne(r, 'ACIK', { kararAnlari: [...gecmis, null], simdiMs: t0 });
        const beklenen = pilot.slice(0, j + 1).filter((x) => new Date(x).toISOString().slice(0, 10) === new Date(t0).toISOString().slice(0, 10)).length;
        expect([adi, j, kn.bugun]).toEqual([adi, j, { girilen: beklenen, sinir: V.sabitlerPilot.PER_DAY }]);
        enCok = Math.max(enCok, beklenen);
      });
    }
    expect(enCok).toBe(V.sabitlerPilot.PER_DAY);
  });

  it('bugun sınırları: [00:00, ertesi 00:00) UTC; null karar sayılmaz; sefer bitince ya da girdi yoksa null', () => {
    const r = karsilastir('w1');
    const simdiMs = Date.parse('2026-10-01T12:00:00.000Z');
    const g = utcGunAraligi(simdiMs);
    expect(g).toEqual({ basMs: Date.parse('2026-10-01T00:00:00.000Z'), bitisMs: Date.parse('2026-10-02T00:00:00.000Z') });
    expect(utcGunAraligi(g.bitisMs - 1)).toEqual(g);
    expect(utcGunAraligi(g.basMs)).toEqual(g);
    expect(bugunGirilenSay([g.basMs - 1, g.basMs, g.bitisMs - 1, g.bitisMs, null], simdiMs)).toBe(2);
    expect(karne(r, 'ACIK', { kararAnlari: [g.basMs, simdiMs, g.bitisMs - 1], simdiMs }).bugun).toEqual({ girilen: 3, sinir: 5 });
    expect(karne(r, 'BITTI', { kararAnlari: [simdiMs], simdiMs }).bugun).toBeNull();
    expect(karne(r, 'IFLAS', { kararAnlari: [simdiMs], simdiMs }).bugun).toBeNull();
    expect(karne(r, 'ACIK').bugun).toBeNull();
  });
});
