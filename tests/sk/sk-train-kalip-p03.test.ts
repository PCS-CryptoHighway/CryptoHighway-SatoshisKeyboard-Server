/**
 * TRAIN · TS-2c · KALIP `cagri` — P03 · T014 "Kırılım anı" (2026-10-02, dal `sk-train-p03`).
 * TRAIN-MIMARI-NOTU §3.6 · §7 · DERSLER KARAR 3 · 7(a) · 9(a)(b) · 10.
 *
 *  V — VEKTÖR: `vektorler/p03.json` = pilot sayfasının KENDİ kodu (başsız Chrome,
 *      gerçek Binance 15m + 1 sn mumları) → kalıp aynı girdiyle aynı sonucu verir:
 *      aralık, kırılım anı/fiyatı, son karar, doğrulama, giriş, çıkış, TUTTU,
 *      brüt/ücret/net (P1X = cent), karşı olgu, başa baş %.
 *  S — sabitler: pilotun değerleri aynen + her biri kayıtta olan kaynak izi kodu.
 *  D — dedektör: yalnız içeriden dışarıya geçiş; ilk gözlem silahlandırır.
 *  K — karar penceresi: 60 sn / mum kapanışı sınırı, ikinci karar, geçersiz gövde,
 *      bayat canlı fiyat, uydurma açılış.
 *  T — tur/sefer: ROUND seçimli çağrı; SEÇİLMEDİ sayılmaz (KARAR 9b); gap → VOID;
 *      pilotun tur sayımıyla birebir.
 *  U — uç işleyicileri: karar zarfı, oyuncu çağrı açamaz.
 *
 * Saf süit: DB/Redis'e bağlanmaz (motor = TS-0 `BellekTurMotoru`, saat enjekte).
 */
import fs from 'fs';
import path from 'path';

import type { Mum } from '../../src/features/market/klines.service';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';
import {
  BellekTurMotoru,
  TrainHatasi,
  bitenDeneyimMi,
  dolumUcretiP1x,
  type BellekTur,
  type CanliFiyat,
  type DersSabitleri,
} from '../../src/features/sk-train/kalip.arayuz';
import {
  CAGRI_KURAL_IZI,
  P03_SABITLERI,
  YENI_IZLEYICI,
  aralikTazeMi,
  cagriAc,
  cagriAcilabilirMi,
  cagriAraligi,
  cagriKalibi,
  cagriKarariIsle,
  cagriSabitleri,
  cagriSeferHedefi,
  cagriTurAcIsle,
  kirilimAdimi,
  kopusVoidEdilirMi,
  type CagriDurumu,
  type CagriTurOzeti,
  type KirilimIzleyici,
} from '../../src/features/sk-train/kalip/cagri';
import { KAYNAK_IZI_DESENI } from '../../src/features/sk-train/train.schema';

// ─── Vektör ────────────────────────────────────────────────────────────────

type Satir = [number, string, string, string, string, string, number];
interface PilotOlay {
  id: string; sym: string; dir: 1 | -1; level: number; hi: number; lo: number; avgV: number; px: number; t: number;
  candleT: number; choice: 'enter' | 'wait' | 'pass' | 'none'; choiceAt: number; entry: number | null; exit: number | null;
  exitT?: number; held: boolean | null; conf: boolean | null; bc?: number; bv?: number; after: number; done: boolean; void?: string;
}
interface PilotDolum { gross: number | null; feeIn: number; feeOut: number | null; fee: number; net: number | null }
interface Senaryo {
  id: string; sinir: string; sembol: string; kirilimMumMs: number;
  secim: { pilot: string; kalip: 'GIR' | 'BEKLE' | 'GEC' | 'YOK'; zamanMs: number | null };
  mumlar: Satir[]; saniyeler: Array<[number, number]>;
  pilot: { aralik: { hi: number; lo: number; avgV: number }; olay: PilotOlay; fill: PilotDolum | null; karsiOlgu: PilotDolum | null; beP: number };
  sayfaHatasi: number;
}
interface Vektor {
  sabitler: Record<string, number | string>;
  atr: { kullanir: boolean; smaWilderFarki: null };
  senaryolar: Senaryo[];
  gap: { kaynakOlay: PilotOlay; simdiMs: number; ilkMumlar: Satir[]; pencereIlkMumMs: number; pilot: { void: string }; sayfaHatasi: number };
  tur: { sira: string[]; pilotIlk5: { counted: number; inRound: number; missed: number }; pilotHepsi: { counted: number; inRound: number; missed: number } };
}

const V: Vektor = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p03.json'), 'utf8'));
const S: DersSabitleri = P03_SABITLERI;
const C = cagriSabitleri(S);
const sen = (id: string) => V.senaryolar.find((s) => s.id === id)!;
const mum = (r: Satir): Mum => ({ openTime: r[0], open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: +r[5], closeTime: r[6] });
const cent = (usd: number) => Math.round(usd * 100);
/** Tek enjekte saat: bütün motorlar bunu okur. */
const SAAT = { t: 0 };
const yeniMotor = () => new BellekTurMotoru({ saat: () => SAAT.t, tazeMs: TAZE_MS, kaliplar: [cagriKalibi] });
const saatAyarla = (t: number) => { SAAT.t = t; };
/** Fırlatılan TrainHatasi'nin kodu ('yok' = fırlatmadı). */
const kod = (f: () => unknown): string => {
  try { f(); return 'yok'; } catch (x) { return x instanceof TrainHatasi ? x.kod : `başka: ${String(x)}`; }
};

/** Bir senaryoyu motorda baştan sona koşturur; ara durumları da döner. */
function kos(sc: Senaryo, motor?: BellekTurMotoru, seferId?: string) {
  const m = motor ?? yeniMotor();
  const sefer = seferId ? m.seferler.get(seferId)! : m.seferAc({ userId: 'u1', dersId: 'P03', icerikSurumu: 1, baslangicP1x: C.size * 100, hedefTur: cagriSeferHedefi(S), sabitler: S });
  const e = sc.pilot.olay;
  const mumlar = sc.mumlar.map(mum);
  const aralikMumlari = mumlar.slice(0, C.n);
  const sonra = mumlar.slice(C.n);
  saatAyarla(e.t);
  const turlar = [...m.turlar.values()].filter((t) => t.seferId === sefer.id) as unknown as CagriTurOzeti[];
  const tur = cagriAc(m, { seferId: sefer.id, sabitler: S, kapanmisMumlar: aralikMumlari, yon: e.dir, canli: { sembol: sc.sembol, fiyat: e.px, zamanMs: e.t }, turlar });
  return { m, sefer, tur, sonra, e };
}

function tamKos(sc: Senaryo, motor?: BellekTurMotoru, seferId?: string) {
  const r = kos(sc, motor, seferId);
  if (!r.tur) return { ...r, son: null as BellekTur | null, acilis: null };
  const acilis = { durum: r.tur.durum, dv: { ...(r.tur.durumVerisi as CagriDurumu) } };
  if (sc.secim.kalip !== 'YOK') {
    const z = sc.secim.zamanMs!;
    saatAyarla(z);
    const canli: CanliFiyat = { sembol: sc.sembol, fiyat: sc.saniyeler[sc.saniyeler.length - 1]![1], zamanMs: z };
    cagriKarariIsle(r.m, r.tur.id, { karar: { secim: sc.secim.kalip } }, canli);
  }
  saatAyarla(r.sonra[r.sonra.length - 1]!.closeTime + 1);
  const son = r.m.mumlariIsle(r.tur.id, r.sonra);
  return { ...r, son, acilis };
}

// ─── S · sabitler ──────────────────────────────────────────────────────────

describe('S · sabitler (pilottan aynen, kaynak izi zorunlu)', () => {
  it('değerler pilotun window.P03 değerleriyle birebir', () => {
    expect(V.sabitler.FEE).toBe(P03_SABITLERI.FEE.deger);
    expect(V.sabitler.SIZE).toBe(P03_SABITLERI.SIZE.deger);
    expect(V.sabitler.IV).toBe(P03_SABITLERI.IV.deger);
    expect(V.sabitler.N).toBe(P03_SABITLERI.N.deger);
    expect(V.sabitler.M).toBe(P03_SABITLERI.M.deger);
    expect(V.sabitler.CALL_S).toBe(P03_SABITLERI.CALL_S.deger);
    expect(V.sabitler.ROUND).toBe(P03_SABITLERI.ROUND.deger);
    expect(V.sabitler.SYMS).toBe(P03_SABITLERI.SYMS.deger);
    expect(Object.keys(P03_SABITLERI).sort()).toEqual(['CALL_S', 'FEE', 'IV', 'M', 'N', 'ROUND', 'SIZE', 'SYMS']);
  });

  it('her sabitin ve kuralın kaynak izi kodu kayıtta var', () => {
    const kayit = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/sk/kaynak-izi/kayit.json'), 'utf8')) as { kayitlar: Array<{ kod: string }> };
    const kodlar = new Set(kayit.kayitlar.map((k) => k.kod));
    for (const [ad, s] of [...Object.entries(P03_SABITLERI), ['kural', { kaynakIzi: CAGRI_KURAL_IZI }] as const]) {
      expect([ad, KAYNAK_IZI_DESENI.test(s.kaynakIzi)]).toEqual([ad, true]);
      expect([ad, kodlar.has(s.kaynakIzi)]).toEqual([ad, true]);
    }
  });

  it('P03 ATR kullanmaz → KARAR 34 farkı yok (vektörde ayrı alan, null)', () => {
    expect(V.atr.kullanir).toBe(false);
    expect(V.atr.smaWilderFarki).toBeNull();
    expect(fs.readFileSync(path.join(__dirname, '../../src/features/sk-train/kalip/cagri.ts'), 'utf8')).not.toMatch(/from '\.\.\/atr'/);
  });

  it('eksik / bozuk sabit hata verir (uydurma yok)', () => {
    const eksik = Object.fromEntries(Object.entries(P03_SABITLERI).filter(([ad]) => ad !== 'N'));
    expect(() => cagriSabitleri(eksik)).toThrow(/N/);
    expect(() => cagriSabitleri({ ...P03_SABITLERI, IV: { deger: '7m', kaynakIzi: 'MAVJMJWV' } })).toThrow(/IV/);
    expect(() => cagriSabitleri({ ...P03_SABITLERI, M: { deger: 2.5, kaynakIzi: 'EP1Q1DVS' } })).toThrow(/M/);
  });
});

// ─── V · vektörler ─────────────────────────────────────────────────────────

describe('V · vektör = pilotun kendi hesabı (gerçek mumlar)', () => {
  it('vektör dolu: ≥ 5 senaryo, sınır durumları, sayfa hatası 0', () => {
    expect(V.senaryolar.length).toBeGreaterThanOrEqual(5);
    const secimler = new Set(V.senaryolar.map((s) => s.secim.kalip));
    expect([...secimler].sort()).toEqual(['BEKLE', 'GEC', 'GIR', 'YOK']);
    expect(V.senaryolar.every((s) => s.sayfaHatasi === 0) && V.gap.sayfaHatasi === 0).toBe(true);
    expect(V.senaryolar.every((s) => s.pilot.olay.done && !s.pilot.olay.void)).toBe(true);
  });

  for (const sc of V.senaryolar) {
    describe(sc.id, () => {
      const e = sc.pilot.olay;

      it('aralık = pilot recalc (son 20 kapanmış mum)', () => {
        const a = cagriAraligi(S, sc.mumlar.slice(0, C.n).map(mum))!;
        expect(a.ust).toBe(sc.pilot.aralik.hi);
        expect(a.alt).toBe(sc.pilot.aralik.lo);
        expect(a.ortHacim).toBeCloseTo(sc.pilot.aralik.avgV, 9);
        expect([a.ust, a.alt]).toEqual([e.hi, e.lo]);
        expect(aralikTazeMi(S, a, e.t)).toBe(true);
      });

      it('dedektör: ilk içeriden-dışarıya geçiş pilotun çağrı anı ve fiyatı', () => {
        const a = cagriAraligi(S, sc.mumlar.slice(0, C.n).map(mum))!;
        let iz: KirilimIzleyici = YENI_IZLEYICI;
        let bulunan: { t: number; px: number; yon: number } | null = null;
        for (const [t, px] of sc.saniyeler) {
          const r = kirilimAdimi(iz, a, px);
          iz = r.iz;
          if (r.yon) { bulunan = { t, px, yon: r.yon }; break; }
        }
        expect(bulunan).toEqual({ t: e.t, px: e.px, yon: e.dir });
      });

      it('motor: açılış → karar → 5 mum → sonuç pilotla birebir', () => {
        const r = tamKos(sc);
        expect(r.tur).not.toBeNull();
        expect(r.acilis!.durum).toBe('BEKLIYOR');
        expect(r.acilis!.dv.sonKararMs).toBe(Math.min(e.t + C.kararMs, e.candleT + C.ivMs));
        expect(r.tur!.oyuncuKarari).toBe(sc.secim.kalip !== 'YOK');
        const son = r.son!;
        const s = son.sonuc as Record<string, unknown>;
        const dv = son.durumVerisi as CagriDurumu;
        expect(dv.kirilimKapanisi).toBe(e.bc);
        expect(dv.kirilimHacmi).toBe(e.bv);
        expect(s.dogrulandi).toBe(e.conf);
        expect(s.giris).toBe(e.entry);
        expect(s.cikis).toBe(e.exit);
        expect(s.tuttu).toBe(e.held);
        expect(s.seviye).toBe(e.level);
        expect(s.kirilimFiyati).toBe(e.px);
        expect(s.acildiMs).toBe(e.t);
        expect(s.secimMs).toBe(e.choiceAt);
        expect(s.sonucTuru).toBe(e.held ? 'tuttu' : 'geriDondu');
        expect(s.basaBasYuzdesi).toBe(sc.pilot.beP);
        // karşı olgu ("almadığın yol") = pilot cfFill
        const k = sc.pilot.karsiOlgu!;
        const ko = s.karsiOlgu as { brutP1x: number; ucretP1x: number; netP1x: number };
        expect(ko.brutP1x).toBe(cent(k.gross!));
        expect(ko.ucretP1x).toBe(cent(k.feeIn) + cent(k.feeOut!));
        expect(Math.abs(ko.netP1x - cent(k.net!))).toBeLessThanOrEqual(1);
        if (sc.secim.kalip === 'YOK') {
          expect(son.durum).toBe('KACIRILDI_GECERLI');
          expect(son.netP1x).toBeNull();
          expect(s.sayilir).toBe(false);
          expect(bitenDeneyimMi(son)).toBe(false);
          expect(r.m.seferler.get(r.sefer.id)!.bitenTur).toBe(0);
          return;
        }
        expect(son.durum).toBe('KAPANDI');
        expect(bitenDeneyimMi(son)).toBe(true);
        expect(r.m.seferler.get(r.sefer.id)!.bitenTur).toBe(1);
        const f = sc.pilot.fill;
        if (e.entry === null) {
          expect(f).toBeNull();
          expect(son.dolumlar).toHaveLength(0);
          expect(son.ucretP1x).toBe(0);
          expect(son.netP1x).toBe(0);
          expect(s.netP1x).toBeNull();
          expect(s.islem).toBe(false); // X28: defter başlığı «—» bu bayraktan (tur netP1x 0 = bakiye katkısı, işlem değil)
          return;
        }
        expect(son.dolumlar).toHaveLength(2);
        const [gD, cD] = son.dolumlar;
        expect(gD!.fiyat).toBe(e.entry);
        expect(cD!.fiyat).toBe(e.exit);
        expect(gD!.yon).toBe(e.dir > 0 ? 'BUY' : 'SELL');
        expect(cD!.yon).toBe(e.dir > 0 ? 'SELL' : 'BUY');
        expect(gD!.kaynak).toBe(sc.secim.kalip === 'GIR' ? 'canli-1s' : `mum-15m:${e.candleT}`);
        expect(cD!.kaynak).toBe(`mum-15m:${e.exitT! - C.ivMs + 1}`);
        expect(gD!.ucretP1x).toBe(cent(f!.feeIn));
        expect(cD!.ucretP1x).toBe(cent(f!.feeOut!));
        expect(s.brutP1x).toBe(cent(f!.gross!));
        expect(son.netP1x).toBe((s.brutP1x as number) - gD!.ucretP1x - cD!.ucretP1x);
        expect(Math.abs(son.netP1x! - cent(f!.net!))).toBeLessThanOrEqual(1);
        expect(son.ucretP1x).toBe(gD!.ucretP1x + cD!.ucretP1x);
        expect(r.m.seferler.get(r.sefer.id)!.bakiyeP1x).toBe(C.size * 100 + son.netP1x!);
      });

      it('adım adım: kırılım mumu kapanınca doğrulama, sonra 4 mum boyunca açık, 5.de biter', () => {
        const r = kos(sc);
        if (sc.secim.kalip !== 'YOK') {
          saatAyarla(sc.secim.zamanMs!);
          r.m.kararVer(r.tur!.id, { secim: sc.secim.kalip }, { sembol: sc.sembol, fiyat: sc.saniyeler[sc.saniyeler.length - 1]![1], zamanMs: sc.secim.zamanMs! });
        }
        const beklenenAra = sc.secim.kalip === 'YOK' ? 'BEKLIYOR' : 'ACIK';
        r.sonra.forEach((x, i) => {
          saatAyarla(x.closeTime + 1);
          const t = r.m.mumlariIsle(r.tur!.id, [x]);
          const dv = t.durumVerisi as CagriDurumu;
          if (i === 0) {
            expect(dv.dogrulandi).toBe(e.conf);
            expect(dv.secim).toBe(sc.secim.kalip);
            if (sc.secim.kalip === 'BEKLE') expect(dv.giris).toBe(e.entry);
          }
          expect([i, t.durum]).toEqual([i, i < C.m ? beklenenAra : sc.secim.kalip === 'YOK' ? 'KACIRILDI_GECERLI' : 'KAPANDI']);
          if (i > 0) expect(dv.sonraki).toBe(i);
        });
      });
    });
  }
});

// ─── D · dedektör ──────────────────────────────────────────────────────────

describe('D · kırılım dedektörü (pilot check)', () => {
  const sc = sen('v09-disarida-silahlanma');
  const a = cagriAraligi(S, sc.mumlar.slice(0, C.n).map(mum))!;

  it('akış dışarıda başlarsa çağrı yok; içeri dönüp yeniden çıkınca çağrı (gerçek BTC 1 sn akışı)', () => {
    const [t0, p0] = sc.saniyeler[0]!;
    expect(p0 > a.ust || p0 < a.alt).toBe(true);
    const ilk = kirilimAdimi(YENI_IZLEYICI, a, p0);
    expect(ilk).toEqual({ iz: { silahli: true, disarida: true }, yon: null });
    expect(sc.pilot.olay.t).toBeGreaterThan(t0);
    const iceri = sc.saniyeler.findIndex(([, p]) => p <= a.ust && p >= a.alt);
    expect(iceri).toBeGreaterThan(0);
    expect(sc.saniyeler[iceri]![0]).toBeLessThan(sc.pilot.olay.t);
  });

  it('ilk gözlem içerideyse silahlanır; dışarıda kalmak ikinci çağrı doğurmaz; içeri dönünce yeniden', () => {
    const ic = (a.ust + a.alt) / 2;
    let r = kirilimAdimi(YENI_IZLEYICI, a, ic);
    expect(r).toEqual({ iz: { silahli: true, disarida: false }, yon: null });
    r = kirilimAdimi(r.iz, a, a.ust + 1);
    expect(r.yon).toBe(1);
    r = kirilimAdimi(r.iz, a, a.ust + 2);
    expect(r.yon).toBeNull();
    r = kirilimAdimi(r.iz, a, a.alt - 1); // dışarıdan dışarıya (yukarıdan aşağıya atlama) = yeni geçiş değil
    expect(r.yon).toBeNull();
    r = kirilimAdimi(r.iz, a, ic);
    r = kirilimAdimi(r.iz, a, a.alt - 1);
    expect(r.yon).toBe(-1);
    expect(kirilimAdimi({ silahli: true, disarida: false }, a, a.ust).yon).toBeNull(); // seviyeye eşit = içeride
  });

  it('aralık N mumdan azsa yok; bayat aralık (son mum henüz alınmadı) çağrı açtırmaz', () => {
    const mumlar = sc.mumlar.map(mum);
    const e = sc.pilot.olay;
    expect(cagriAraligi(S, mumlar.slice(0, C.n - 1))).toBeNull();
    const a20 = cagriAraligi(S, mumlar.slice(0, C.n))!;
    expect(aralikTazeMi(S, a20, e.t)).toBe(true);
    expect(aralikTazeMi(S, a20, e.t + C.ivMs)).toBe(false); // bir mum sonra: aralık bayat
    const m = yeniMotor();
    saatAyarla(e.t + C.ivMs);
    const s = m.seferAc({ userId: 'u', dersId: 'P03', icerikSurumu: 1, baslangicP1x: 1, hedefTur: 5, sabitler: S });
    const ac = (kapanmisMumlar: Mum[], zamanMs: number) =>
      cagriAc(m, { seferId: s.id, sabitler: S, kapanmisMumlar, yon: e.dir, canli: { sembol: sc.sembol, fiyat: e.px, zamanMs }, turlar: [] });
    expect(ac(mumlar.slice(0, C.n - 1), e.t + C.ivMs)).toBeNull();
    expect(ac(mumlar.slice(0, C.n), e.t + C.ivMs)).toBeNull();
    expect(m.turlar.size).toBe(0);
  });
});

// ─── K · karar penceresi + açılış kapıları ─────────────────────────────────

describe('K · karar penceresi (60 sn / kırılım mumu kapanışı) ve açılış', () => {
  it('SEÇİLMEDİ sınırı: pilot son karar anında (açılış + 60 sn) kapattı; o anda karar WINDOW_CLOSED, 1 ms önce kabul', () => {
    const sc = sen('v06-secilmedi-sure-doldu');
    const e = sc.pilot.olay;
    expect(e.choiceAt).toBe(e.t + C.kararMs);
    const fiyat = sc.saniyeler[sc.saniyeler.length - 1]![1];
    const r = kos(sc);
    saatAyarla(e.choiceAt);
    expect(kod(() => r.m.kararVer(r.tur!.id, { secim: 'GIR' }, { sembol: sc.sembol, fiyat, zamanMs: e.choiceAt }))).toBe('WINDOW_CLOSED');
    const r2 = kos(sc);
    saatAyarla(e.choiceAt - 1);
    expect(r2.m.kararVer(r2.tur!.id, { secim: 'BEKLE' }, { sembol: sc.sembol, fiyat, zamanMs: e.choiceAt - 1 }).durum).toBe('ACIK');
  });

  it('son 60 sn içinde kırılım: son karar = mum kapanışı; pilot kapanıştan 1 sn önce HEMEN GİR kabul etti', () => {
    const sc = sen('v07-son-60-sn-kapanis-siniri');
    const e = sc.pilot.olay;
    const kapanis = e.candleT + C.ivMs;
    expect(e.t + C.kararMs).toBeGreaterThan(kapanis);
    const r = kos(sc);
    expect((r.tur!.durumVerisi as CagriDurumu).sonKararMs).toBe(kapanis);
    expect(e.choiceAt).toBe(kapanis - 1000);
    saatAyarla(kapanis);
    expect(kod(() => r.m.kararVer(r.tur!.id, { secim: 'GIR' }, { sembol: sc.sembol, fiyat: e.entry!, zamanMs: kapanis }))).toBe('WINDOW_CLOSED');
  });

  it('ikinci karar, geçersiz gövde, bayat canlı fiyat', () => {
    const sc = sen('v01-gir-yukari-tuttu');
    const e = sc.pilot.olay;
    const r = kos(sc);
    const canli = { sembol: sc.sembol, fiyat: e.entry!, zamanMs: e.choiceAt };
    saatAyarla(e.choiceAt);
    expect(kod(() => r.m.kararVer(r.tur!.id, { secim: 'AL' }, canli))).toBe('INVALID_DECISION');
    expect(kod(() => r.m.kararVer(r.tur!.id, { secim: 'GIR', fazla: 1 }, canli))).toBe('INVALID_DECISION');
    expect(kod(() => r.m.kararVer(r.tur!.id, { secim: 'GIR' }, { ...canli, zamanMs: e.choiceAt - TAZE_MS - 1 }))).toBe('MARKET_OFFLINE');
    expect(kod(() => r.m.kararVer(r.tur!.id, { secim: 'GIR' }, { ...canli, sembol: 'ETHUSDT' }))).toBe('MARKET_OFFLINE');
    expect(r.m.kararVer(r.tur!.id, { secim: 'GIR' }, canli).durum).toBe('ACIK');
    expect(kod(() => r.m.kararVer(r.tur!.id, { secim: 'GEC' }, canli))).toBe('WINDOW_CLOSED');
  });

  it('uydurma açılış reddedilir: fiyat aralık içinde, yön/seviye tutarsız, bayat aralık, bilinmeyen sembol, fazla alan', () => {
    const sc = sen('v01-gir-yukari-tuttu');
    const e = sc.pilot.olay;
    const a = cagriAraligi(S, sc.mumlar.slice(0, C.n).map(mum))!;
    const k = { sembol: sc.sembol, yon: 1, kirilimMumMs: e.candleT, aralikSonMumMs: a.sonMumMs, ust: a.ust, alt: a.alt, seviye: a.ust, ortHacim: a.ortHacim };
    const m = yeniMotor();
    saatAyarla(e.t);
    const s = m.seferAc({ userId: 'u', dersId: 'P03', icerikSurumu: 1, baslangicP1x: 1, hedefTur: 5, sabitler: S });
    let n = 0;
    const ac = (karar: unknown, fiyat = e.px, zamanMs = e.t) =>
      m.turAc({ seferId: s.id, kalip: 'cagri', karar, canli: { sembol: sc.sembol, fiyat, zamanMs }, idemKey: `x${++n}`, oyuncuKarari: false });
    expect(kod(() => ac(k, (a.ust + a.alt) / 2))).toBe('INVALID_DECISION');
    expect(kod(() => ac({ ...k, seviye: a.alt }))).toBe('INVALID_DECISION');
    expect(kod(() => ac({ ...k, yon: -1 }))).toBe('INVALID_DECISION');
    expect(kod(() => ac({ ...k, aralikSonMumMs: a.sonMumMs - C.ivMs }))).toBe('INVALID_DECISION');
    expect(kod(() => ac({ ...k, sembol: 'DOGEUSDT' }))).toBe('INVALID_DECISION');
    expect(kod(() => ac({ ...k, fazla: true }))).toBe('INVALID_DECISION');
    expect(kod(() => ac(k, e.px, e.t + C.ivMs))).toBe('MARKET_OFFLINE'); // canlı örnek gelecekte = bayat
    expect(m.turlar.size).toBe(0);
    expect(ac(k).durum).toBe('BEKLIYOR');
  });

  it('kopuş: yalnız karar penceresindeki çağrı VOID edilir; karar verilmiş tur bekler', () => {
    const sc = sen('v01-gir-yukari-tuttu');
    const e = sc.pilot.olay;
    const r = kos(sc);
    const t = r.tur!;
    expect(kopusVoidEdilirMi(t as unknown as CagriTurOzeti, e.t + 1)).toBe(true);
    expect(kopusVoidEdilirMi(t as unknown as CagriTurOzeti, e.t + C.kararMs)).toBe(false);
    saatAyarla(e.choiceAt);
    r.m.kararVer(t.id, { secim: 'GIR' }, { sembol: sc.sembol, fiyat: e.entry!, zamanMs: e.choiceAt });
    expect(kopusVoidEdilirMi(t as unknown as CagriTurOzeti, e.choiceAt)).toBe(false);
  });
});

// ─── T · tur / sefer ───────────────────────────────────────────────────────

describe('T · tur = ROUND seçimli çağrı; SEÇİLMEDİ sayılmaz; gap → VOID', () => {
  it('pilotun tur sayımıyla birebir: ilk sefer 5 seçimle BITTI, SEÇİLMEDİ ikinci seferde sayılmadan durur', () => {
    const m = yeniMotor();
    const yeniSefer = () => m.seferAc({ userId: 'u1', dersId: 'P03', icerikSurumu: 1, baslangicP1x: C.size * 100, hedefTur: cagriSeferHedefi(S), sabitler: S });
    const seferler = [yeniSefer()];
    const reddedilen: string[] = [];
    for (const id of V.tur.sira) {
      const sc = sen(id);
      let s = seferler[seferler.length - 1]!;
      const ozet = () => [...m.turlar.values()].filter((t) => t.seferId === s.id) as unknown as CagriTurOzeti[];
      if (s.durum !== 'ACIK' || !cagriAcilabilirMi(S, ozet(), sc.sembol, sc.pilot.olay.t)) {
        reddedilen.push(id);
        s = yeniSefer();
        seferler.push(s);
      }
      saatAyarla(sc.pilot.olay.t);
      const r = tamKos(sc, m, s.id);
      expect([id, r.son?.durum]).toEqual([id, sc.secim.kalip === 'YOK' ? 'KACIRILDI_GECERLI' : 'KAPANDI']);
    }
    const [s1, s2] = seferler;
    const turlar = (s: typeof s1) => [...m.turlar.values()].filter((t) => t.seferId === s!.id);
    // pilot: ilk 5 olay → counted 5, inRound 5, missed 0
    expect(s1!.durum).toBe('BITTI');
    expect(s1!.bitenTur).toBe(V.tur.pilotIlk5.counted);
    expect(turlar(s1).filter((t) => t.durum === 'KACIRILDI_GECERLI')).toHaveLength(V.tur.pilotIlk5.missed);
    // pilot: 8 olay → counted 7 (5 + 2), güncel tur 2 seçim + 1 SEÇİLMEDİ
    expect(seferler).toHaveLength(2);
    expect(reddedilen).toEqual(['v06-secilmedi-sure-doldu']);
    expect(s1!.bitenTur + s2!.bitenTur).toBe(V.tur.pilotHepsi.counted);
    expect(s2!.bitenTur).toBe(V.tur.pilotHepsi.inRound);
    expect(turlar(s2).filter((t) => t.durum === 'KACIRILDI_GECERLI')).toHaveLength(V.tur.pilotHepsi.missed);
    expect(s2!.durum).toBe('ACIK');
    // seri/ödül süzgeci: SEÇİLMEDİ biten deneyim değildir
    expect([...m.turlar.values()].filter(bitenDeneyimMi)).toHaveLength(V.tur.pilotHepsi.counted);
    // bakiye = başlangıç + yalnız sayılan turların neti
    const net1 = turlar(s1).reduce((a, t) => a + (t.netP1x ?? 0), 0);
    expect(s1!.bakiyeP1x).toBe(C.size * 100 + net1);
  });

  it('kapı: karar bekleyen çağrı (her sembolde) ve sembolde puanlanan çağrı yenisini engeller', () => {
    const dv = (x: Partial<CagriDurumu>): CagriDurumu => ({
      acildiMs: 0, sonKararMs: 60_000, kirilimFiyati: 1, secim: null, secimMs: null, giris: null, adet: null,
      kirilimKapanisi: null, kirilimHacmi: null, dogrulandi: null, sonraki: 0, ...x,
    });
    const bekleyen: CagriTurOzeti = { sembol: 'ETHUSDT', durum: 'BEKLIYOR', durumVerisi: dv({}) };
    expect(cagriAcilabilirMi(S, [bekleyen], 'BTCUSDT', 59_999)).toBe(false);
    expect(cagriAcilabilirMi(S, [bekleyen], 'BTCUSDT', 60_000)).toBe(true);
    expect(cagriAcilabilirMi(S, [bekleyen], 'ETHUSDT', 60_000)).toBe(false); // SEÇİLMEDİ puanlanırken sembol meşgul
    const acik: CagriTurOzeti = { sembol: 'BTCUSDT', durum: 'ACIK', durumVerisi: dv({ secim: 'GEC' }) };
    expect(cagriAcilabilirMi(S, [acik], 'BTCUSDT', 1e9)).toBe(false);
    expect(cagriAcilabilirMi(S, [acik], 'SOLUSDT', 1e9)).toBe(true);
    const bitti = (secim: CagriDurumu['secim'], durum: CagriTurOzeti['durum']): CagriTurOzeti => ({ sembol: 'SOLUSDT', durum, durumVerisi: dv({ secim }) });
    const dort = [1, 2, 3, 4].map(() => bitti('GIR', 'KAPANDI'));
    expect(cagriAcilabilirMi(S, [...dort, bitti('YOK', 'KACIRILDI_GECERLI')], 'SOLUSDT', 1e9)).toBe(true);
    expect(cagriAcilabilirMi(S, [...dort, bitti('GEC', 'KAPANDI')], 'SOLUSDT', 1e9)).toBe(false);
    // Blok 517 A3 (KUYRUK 24): karar verilmiş çağrı sonradan VOID olsa da yerini tutar → 6. çağrı açılmaz.
    // Eski hâl (pilot valid() :424, VOID düşer → yer yeniden verilir) kusurdu.
    expect(cagriAcilabilirMi(S, [...dort, bitti('BEKLE', 'VOID')], 'SOLUSDT', 1e9)).toBe(false);
  });

  it('gap: kırılım mumu veride yoksa (pilot evaluate :446) tur VOID; bakiye/seri yok', () => {
    const sc = sen('v09-disarida-silahlanma');
    expect(V.gap.kaynakOlay.id).toBe(sc.pilot.olay.id);
    expect(V.gap.pilot.void).toBe('gap');
    const ilk = V.gap.ilkMumlar.map(mum);
    expect(ilk[0]!.openTime).toBe(V.gap.pencereIlkMumMs);
    expect(ilk[0]!.openTime).toBeGreaterThan(sc.kirilimMumMs);
    const r = kos(sc);
    saatAyarla(sc.secim.zamanMs!);
    r.m.kararVer(r.tur!.id, { secim: 'BEKLE' }, { sembol: sc.sembol, fiyat: sc.saniyeler[sc.saniyeler.length - 1]![1], zamanMs: sc.secim.zamanMs! });
    saatAyarla(V.gap.simdiMs);
    const t = r.m.mumlariIsle(r.tur!.id, ilk);
    expect(t.durum).toBe('VOID');
    expect(t.sonuc).toMatchObject({ void: 'gap', kirilimMumMs: sc.kirilimMumMs, ilkMumMs: ilk[0]!.openTime });
    expect(t.netP1x).toBeNull();
    expect(bitenDeneyimMi(t)).toBe(false);
    const s = r.m.seferler.get(r.sefer.id)!;
    expect([s.bitenTur, s.bakiyeP1x]).toEqual([0, C.size * 100]);
  });

  it('kapanmamış mum karar vermez; 15m olmayan mum hata', () => {
    const sc = sen('v02-bekle-asagi-dogrulandi');
    const r = kos(sc);
    saatAyarla(sc.secim.zamanMs!);
    r.m.kararVer(r.tur!.id, { secim: 'BEKLE' }, { sembol: sc.sembol, fiyat: 1, zamanMs: sc.secim.zamanMs! });
    const B = r.sonra[0]!;
    saatAyarla(B.closeTime); // closeTime < şimdi değil → mum kapanmamış
    expect(r.m.mumlariIsle(r.tur!.id, [B]).dolumlar).toHaveLength(0);
    expect((r.m.turlar.get(r.tur!.id)!.durumVerisi as CagriDurumu).kirilimKapanisi).toBeNull();
    saatAyarla(B.closeTime + 1);
    expect(() => r.m.mumlariIsle(r.tur!.id, [{ ...B, closeTime: B.openTime + 60_000 - 1 }])).toThrow(/15m olmayan/);
  });

  it('GİR dolum ücreti = SIZE × FEE (giriş tam $1.00 = 100 P1X)', () => {
    expect(dolumUcretiP1x(86498.61, C.size / 86498.61, C.fee)).toBe(100);
  });
});

// ─── U · uç işleyicileri ───────────────────────────────────────────────────

describe('U · uç işleyicileri', () => {
  it('POST /tur/:id/karar: zarf yoksa INVALID_DECISION; zarf varsa kalıbın Zod\'u', () => {
    const sc = sen('v05-gec-karsi-olgu');
    const r = kos(sc);
    const canli = { sembol: sc.sembol, fiyat: 1, zamanMs: sc.secim.zamanMs! };
    saatAyarla(sc.secim.zamanMs!);
    expect(kod(() => cagriKarariIsle(r.m, r.tur!.id, { secim: 'GEC' }, canli))).toBe('INVALID_DECISION');
    expect(kod(() => cagriKarariIsle(r.m, r.tur!.id, { karar: { secim: 'GEC' }, fazla: 1 }, canli))).toBe('INVALID_DECISION');
    const t = cagriKarariIsle(r.m, r.tur!.id, { karar: { secim: 'GEC' } }, canli);
    expect([t.durum, t.oyuncuKarari, t.kararAniMs, t.dolumlar.length]).toEqual(['ACIK', true, sc.secim.zamanMs, 0]);
  });

  it('POST /sefer/:id/tur (cagri): oyuncu çağrı açamaz', () => {
    expect(kod(() => cagriTurAcIsle({ kalip: 'cagri', karar: {} }))).toBe('INVALID_DECISION');
  });

  it('cagriAc idempotent: aynı sefer + sembol + kırılım mumu ikinci kez açılmaz', () => {
    const sc = sen('v04-bekle-hacim-yetersiz');
    const r = kos(sc);
    const ikinci = cagriAc(r.m, {
      seferId: r.sefer.id, sabitler: S, kapanmisMumlar: sc.mumlar.slice(0, C.n).map(mum), yon: r.e.dir,
      canli: { sembol: sc.sembol, fiyat: r.e.px, zamanMs: r.e.t }, turlar: [],
    });
    expect(ikinci!.id).toBe(r.tur!.id);
    expect(r.m.turlar.size).toBe(1);
  });
});

// ─── Blok 517 A3 · tur yeri (KARAR-NOTU-517 §2 · KUYRUK 24) — bellek motoru ──

describe('A3 · P03 tur yeri (bellek motoru; DB eşi sk-train-tur.test.ts)', () => {
  const KARARLI = ['v01-gir-yukari-tuttu', 'v02-bekle-asagi-dogrulandi', 'v03-bekle-kapanis-iceride', 'v04-bekle-hacim-yetersiz', 'v05-gec-karsi-olgu', 'v07-son-60-sn-kapanis-siniri', 'v08-gir-geri-dondu-zarar'];
  const yer = (t: BellekTur | null | undefined) => (t?.durumVerisi as CagriDurumu | undefined)?.turYeri ?? null;
  /** Çağrıyı aç + oyuncu kararı; dönüş: karar verilmiş tur ve kalan mumlar. */
  function kararli(id: string, m: BellekTurMotoru, seferId: string) {
    const sc = sen(id);
    const r = kos(sc, m, seferId);
    expect(r.tur).not.toBeNull();
    expect(yer(r.tur)).toBeNull(); // T7: açılışta yer yok
    saatAyarla(sc.secim.zamanMs!);
    const canli: CanliFiyat = { sembol: sc.sembol, fiyat: sc.saniyeler[sc.saniyeler.length - 1]![1], zamanMs: sc.secim.zamanMs! };
    cagriKarariIsle(m, r.tur!.id, { karar: { secim: sc.secim.kalip } }, canli);
    return { tur: m.turlar.get(r.tur!.id)!, sonra: r.sonra };
  }
  const bitir = (m: BellekTurMotoru, x: { tur: BellekTur; sonra: Mum[] }) => {
    saatAyarla(x.sonra[x.sonra.length - 1]!.closeTime + 1);
    return m.mumlariIsle(x.tur.id, x.sonra);
  };
  const ozet = (m: BellekTurMotoru, seferId: string) => [...m.turlar.values()].filter((t) => t.seferId === seferId) as unknown as CagriTurOzeti[];

  it('T7 · karar anında turYeri yazılır, VOID\'de değişmez; T5 · VOID yer tutar → 6. çağrı açılmaz; T6 · 4 KAPANDI + 1 VOID yer → BITTI', () => {
    const m = yeniMotor();
    const s = m.seferAc({ userId: 'u1', dersId: 'P03', icerikSurumu: 1, baslangicP1x: C.size * 100, hedefTur: cagriSeferHedefi(S), sabitler: S });
    const ilk = kararli(KARARLI[0]!, m, s.id);
    expect(yer(ilk.tur)).toEqual({ turNo: 1, yer: 1 });
    m.voidEt(ilk.tur.id, 'gap'); // karar verilmiş çağrı sonradan VOID (pilot evaluate :446)
    expect([m.turlar.get(ilk.tur.id)!.durum, yer(m.turlar.get(ilk.tur.id))]).toEqual(['VOID', { turNo: 1, yer: 1 }]);
    const yerler: unknown[] = [];
    for (const id of KARARLI.slice(1, 5)) {
      const x = kararli(id, m, s.id);
      yerler.push(yer(x.tur));
      expect(m.seferler.get(s.id)!.durum).toBe('ACIK');
      bitir(m, x);
    }
    expect(yerler).toEqual([2, 3, 4, 5].map((y) => ({ turNo: 1, yer: y })));
    const sf = m.seferler.get(s.id)!;
    expect([sf.durum, sf.bitenTur]).toEqual(['BITTI', 4]); // bitenTur < hedefTur ama 5 yer verildi
    expect(cagriAcilabilirMi(S, ozet(m, s.id), 'BTCUSDT', 1e15)).toBe(false);
  });

  it('T6 · son yer VOID olunca sefer o geçişte BITTI; kancasız kalıp eski kuralla (VOID sefer bitirmez)', () => {
    for (const kancali of [true, false]) {
      const kalip = kancali ? cagriKalibi : { ...cagriKalibi, seferTamamMi: undefined };
      const m = new BellekTurMotoru({ saat: () => SAAT.t, tazeMs: TAZE_MS, kaliplar: [kalip] });
      const s = m.seferAc({ userId: 'u1', dersId: 'P03', icerikSurumu: 1, baslangicP1x: C.size * 100, hedefTur: cagriSeferHedefi(S), sabitler: S });
      for (const id of KARARLI.slice(0, 4)) bitir(m, kararli(id, m, s.id));
      const son = kararli(KARARLI[4]!, m, s.id);
      expect(m.seferler.get(s.id)!.durum).toBe('ACIK');
      m.voidEt(son.tur.id, 'gap');
      expect([kancali, m.seferler.get(s.id)!.durum]).toEqual([kancali, kancali ? 'BITTI' : 'ACIK']);
    }
  });

  it('T5 · eski kayıt (yer yazılmamış, seçim var) yer verilmiş sayılır; SEÇİLMEDİ sayılmaz', () => {
    const dv = (x: Partial<CagriDurumu>): CagriDurumu => ({
      acildiMs: 0, sonKararMs: 60_000, kirilimFiyati: 1, secim: null, secimMs: null, giris: null, adet: null,
      kirilimKapanisi: null, kirilimHacmi: null, dogrulandi: null, sonraki: 0, ...x,
    });
    const t = (secim: CagriDurumu['secim'], durum: CagriTurOzeti['durum'], turYeri?: { turNo: number; yer: number }): CagriTurOzeti => ({ sembol: 'SOLUSDT', durum, durumVerisi: dv({ secim, turYeri }) });
    const eski = [t('GIR', 'KAPANDI'), t('BEKLE', 'VOID'), t('GEC', 'KAPANDI'), t('YOK', 'KACIRILDI_GECERLI')];
    expect(cagriAcilabilirMi(S, [...eski, t('GIR', 'KAPANDI', { turNo: 1, yer: 4 })], 'BTCUSDT', 1e9)).toBe(true);
    expect(cagriAcilabilirMi(S, [...eski, t('GIR', 'KAPANDI', { turNo: 1, yer: 4 }), t('BEKLE', 'VOID', { turNo: 1, yer: 5 })], 'BTCUSDT', 1e9)).toBe(false);
    expect(cagriKalibi.seferTamamMi!([...eski, t('GIR', 'KAPANDI', { turNo: 1, yer: 4 }), t('BEKLE', 'VOID', { turNo: 1, yer: 5 })], S)).toBe(true);
    expect(cagriKalibi.seferTamamMi!([...eski, t('GIR', 'ACIK', { turNo: 1, yer: 4 })], S)).toBe(false);
  });
});
