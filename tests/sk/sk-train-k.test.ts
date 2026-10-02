/**
 * TRAIN · TS-K BİRLEŞİM SÖZLEŞMESİ (2026-10-02, dal `sk-train-k`) —
 * TRAIN-MIMARI-NOTU §3.4 · §3.6 · §3.11 · DERSLER KARAR 39 · 40 · 42.
 *
 *  R — kalıp kaydı (`kalip.kayit.ts`) = `kalip/` dizini; her kalıp bağlı ve
 *      sefer tanımı verir (yoksa ders oynanamaz).
 *  T — KARAR 39 tablosu GERÇEK ders JSON sabitlerinden (literal).
 *  S — sabit adı eşlemesi: kalıp tablosu ⊆ ders JSON (ad · değer · kaynak izi);
 *      P07 vektör sabitleri = ders JSON; ders-yalnız sabitler literal liste.
 *  N — ⓘ HOW IT WORKS (`train.ders.<id>`) ↔ ders `nasilCalisir`: ⓘ'nin her
 *      sayısı derste ya da ders sabitinden türer (EN ve TR).
 *  C — sonuç cümlesi sözleşmesi: anahtar `<dal>` + devamı `<dal>-N` (N = 2…),
 *      satır ≤ 49 karakter, EN/TR aynı anahtarlar; kalıbın döndürdüğü dal
 *      anahtarı derste var.
 *  D — dolum nöbeti: kalıplar dolumun fiyat/adedini DB'den okumaz (defter
 *      6 ondalığa yuvarlanarak yazılır; hesap iç durumda tam değerle).
 *  U — DB uç bağları (gerçek vektör verisi; uydurma mum/defter yok): sefer
 *      değerleri, oyuncunun açamadığı turlar 400, P01 ATR sunucuda, P04 sunucu
 *      turu seçer, P06 plan, P07 kilit → gerçek defterle dolum (istemci defter
 *      gönderemez) + karne puanı, P08 bağlam + karar öncesi mumlar (ikizle aynı
 *      net), P05 "görüldü" izi.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import type { Mum } from '../../src/features/market/klines.service';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';
import { hamDefterCevir } from '../../src/features/sk-train/derinlik';
import { trainIcerigiOku, trainSemaJson, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici';
import { BellekTurMotoru, TrainHatasi, type CanliFiyat, type DersSabitleri } from '../../src/features/sk-train/kalip.arayuz';
import { KALIP_BAGLARI, trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit';
import { BOLGE_SABITLERI } from '../../src/features/sk-train/kalip/bolge';
import { P03_SABITLERI, cagriKalibi } from '../../src/features/sk-train/kalip/cagri';
import { likiditeKalibi, type DerinlikSonucu, type LikiditeTurSonucu } from '../../src/features/sk-train/kalip/likidite';
import { P02_SABITLERI } from '../../src/features/sk-train/kalip/sinyal-seferi';
import { P08_SABITLERI, p08Karar, p08TurAc, tasfiyeKalibi } from '../../src/features/sk-train/kalip/tasfiye';
import { P01_SABITLERI, P05_SABITLERI, tpSlKalibi } from '../../src/features/sk-train/kalip/tp-sl-tur';
import { P06_SABITLERI } from '../../src/features/sk-train/kalip/zamana-yayma';
import type { MumKaynagi } from '../../src/features/sk-train/mum.service';
import { TurServisi, kaliplariYukle, motorOku, type TurOrtami } from '../../src/features/sk-train/tur.service';
import { sinyalBul } from '../../src/features/sk-train/kalip/sinyal-seferi';
import { ATR_GECMISI } from '../../src/features/sk-train/atr';
import { acikSinyaller, type TrainSinyalBildirimi } from '../../src/features/sk-train/sinyal.service';
import { TrainSunucuIsleri, sinyalPushMetni } from '../../src/features/sk-train/sunucu.isleri';
import { kalipSuresi, seferSonu, trainHome, trainIlerleme } from '../../src/features/sk-train/ilerleme.service';
import { resetDatabase } from '../utils/resetDatabase';

const KOK = path.join(__dirname, '../..');
const DERS_DIZINI = path.join(KOK, 'src/content/sk/train/dersler');
const VEKTOR = (ad: string) => JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler', ad), 'utf8'));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any;
const DERSLER: Record<string, Herhangi> = Object.fromEntries(
  fs.readdirSync(DERS_DIZINI).filter((f) => f.endsWith('.json')).map((f) => {
    const d = JSON.parse(fs.readFileSync(path.join(DERS_DIZINI, f), 'utf8'));
    return [d.id, d];
  }),
);
const sabitler = (id: string): DersSabitleri => DERSLER[id].sabitler;

// ═══ R · kayıt ═════════════════════════════════════════════════════════════

describe('R · kalıp kaydı = kalip/ dizini', () => {
  it('kayıt dizindeki her kalıbı tam bir kez taşır; kalıp nesnesi değişmeden eklerle birleşir', () => {
    const dizin = kaliplariYukle();
    const kayit = trainKalipKaydi();
    expect(kayit.map((k) => k.id).sort()).toEqual(dizin.map((k) => k.id).sort());
    expect(new Set(kayit.map((k) => k.id)).size).toBe(kayit.length);
    for (const k of kayit) {
      const ham = dizin.find((d) => d.id === k.id)!;
      for (const ad of ['dogrula', 'ac', 'ilerlet', 'kararVer', 'canliFiyatGerekir'] as const) expect(k[ad]).toBe(ham[ad]);
      expect(typeof k.seferTanimi).toBe('function');
    }
    expect(KALIP_BAGLARI.map(([k]) => k)).toEqual(expect.arrayContaining([tpSlKalibi, cagriKalibi, likiditeKalibi, tasfiyeKalibi]));
  });
});

// ═══ E · kalıp ekleri (TS-1b bağları) ════════════════════════════════════

describe('E · KalipEki bağları (TS-1b B2/B4/B8 · B9 · T4)', () => {
  const ek = (id: string) => trainKalipKaydi().find((k) => k.id === id)!;
  const gor = (durum: string, durumVerisi: unknown) => ({ kalip: 'cagri', durum, sembol: 'BTCUSDT', aralik: '15m', karar: {}, durumVerisi, acilisMumMs: null, sonIslenenMumMs: null, dolumlar: [], oyuncuKarari: false }) as Herhangi;
  it('P01/P05 kanıtı yalnız işlem kaydı (`islem`; ders "first trade") + mum içi işlem kaydı yüklemi bağlı', () => {
    expect(ek('tp-sl-tur').ornekKaynagi).toBe('islem');
    expect(typeof ek('tp-sl-tur').islemKaydiGerekir).toBe('function');
    for (const id of ['sinyal-seferi', 'cagri', 'bolge', 'zamana-yayma', 'likidite', 'tasfiye']) expect([id, ek(id).ornekKaynagi]).toEqual([id, undefined]);
  });
  it('P03 kopuş: karar penceresinde ve canlı kopuk → VOID; canlı tazeyse ya da karar verilmişse değil', () => {
    const k = ek('cagri');
    const dv = { secim: null, sonKararMs: 10_000 };
    expect(k.kopusVoidEdilirMi!(sabitler('P03'), gor('BEKLIYOR', dv), 5_000, false)).toBe(true);
    expect(k.kopusVoidEdilirMi!(sabitler('P03'), gor('BEKLIYOR', dv), 5_000, true)).toBe(false);
    expect(k.kopusVoidEdilirMi!(sabitler('P03'), gor('BEKLIYOR', { ...dv, secim: 'GIR' }), 5_000, false)).toBe(false);
    expect(k.kopusVoidEdilirMi!(sabitler('P03'), gor('BEKLIYOR', dv), 10_000, false)).toBe(false);
  });
  it('P07 kopuş: kilit + KILIT_SN + askı payı (2 × derinlik zaman aşımı) geçti ve hâlâ dolum bekliyor → VOID', () => {
    const k = ek('likidite');
    const dv = { asama: 'dolum-bekliyor', semboller: [], sira: [], kilitMs: 0 };
    const sinir = 3_000 + 2 * 10_000;
    expect(k.kopusVoidEdilirMi!(sabitler('P07'), gor('ACIK', dv), sinir, true)).toBe(false);
    expect(k.kopusVoidEdilirMi!(sabitler('P07'), gor('ACIK', dv), sinir + 1, true)).toBe(true);
    expect(k.kopusVoidEdilirMi!(sabitler('P07'), gor('ACIK', { ...dv, asama: 'bitti' }), sinir + 1, true)).toBe(false);
  });
  it('P06: bırakma canlı fiyat istemez (409 değil), başlatma ister; olay saati kalıptan', () => {
    const k = ek('zamana-yayma');
    const f = k.kararCanliFiyatGerekir as (x: unknown) => boolean;
    expect([f({ eylem: 'birak' }), f({})]).toEqual([false, true]);
    expect(k.siradakiOlayMs!(sabitler('P06'), { startAt: 1_000, ivMs: 60_000, n: 4, endAt: 999_999, B: { fills: [1, 2] } })).toBe(121_000);
  });
  it('P03 görünür durum (B9): seçim · son karar · puanlanan / puan mumu (istemci hesaplamaz)', () => {
    expect(ek('cagri').gorunurDurum!(sabitler('P03'), gor('ACIK', { secim: 'BEKLE', sonKararMs: 7, sonraki: 2, dogrulandi: null }))).toEqual({ secim: 'BEKLE', sonKararMs: 7, puanlanan: 2, puanMumu: 5, dogrulandi: null });
  });
  it('P02 koşul (T4 · EP3G0FAK) = karnenin `dusukDusus` alanı: BITTI ve en derin düşüş ≤ DD_OK', () => {
    const tur = (net: number, bakiye: number) => ({ durum: 'KAPANDI', oyuncuKarari: true, netP1x: net, sonuc: { riskYuzde: 2, bakiyeSonrasiP1x: bakiye, ucretP1x: 10, brutP1x: net + 10, neden: 'TP', gecikmeMs: 1000 } }) as Herhangi;
    expect(ek('sinyal-seferi').kosulTuttu!(sabitler('P02'), [tur(10_000, 1_010_000), tur(-150_000, 860_000)], { bitenSefer: 1 })).toBe(true); // %14,9 düşüş
    expect(ek('sinyal-seferi').kosulTuttu!(sabitler('P02'), [tur(10_000, 1_010_000), tur(-250_000, 760_000)], { bitenSefer: 1 })).toBe(false); // %24,8
  });
  it('P04 koşul (T4 · KARAR 48 · EOXH6TD0): seferler arası, yalnız 5. biten seferde — 4 hayır, 5 evet, 6 hayır (bir kez)', () => {
    const k = ek('bolge');
    expect(sabitler('P04').ROZET_SEFER).toEqual({ deger: 5, kaynakIzi: 'EOXH6TD0' });
    expect([1, 4, 5, 6, 50].map((bitenSefer) => k.kosulTuttu!(sabitler('P04'), [], { bitenSefer }))).toEqual([false, false, true, false, false]);
    const kayit = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/kaynak-izi/kayit.json'), 'utf8'));
    const m = kayit.kayitlar.find((x: Herhangi) => x.kod === 'EOXH6TD0');
    expect([m.durum, /KARAR 48/.test(m.kaynak.karar_satiri)]).toEqual(['READER_KARARI', true]);
  });
});

// ═══ T · KARAR 39 ═════════════════════════════════════════════════════════

describe('T · KARAR 39 sefer değerleri (gerçek ders sabitlerinden)', () => {
  const BEKLENEN: Record<string, { baslangicP1x: number; hedefTur: number | null; aralik: string }> = {
    P01: { baslangicP1x: 0, hedefTur: 10, aralik: '15m' },
    P02: { baslangicP1x: 1_000_000, hedefTur: 30, aralik: '15m' },
    P03: { baslangicP1x: 0, hedefTur: 5, aralik: '15m' },
    P04: { baslangicP1x: 0, hedefTur: 1, aralik: '5m' },
    P05: { baslangicP1x: 1_000_000, hedefTur: 5, aralik: '15m' },
    P06: { baslangicP1x: 0, hedefTur: 1, aralik: '-' },
    P07: { baslangicP1x: 0, hedefTur: 3, aralik: '-' },
    P08: { baslangicP1x: 100_000, hedefTur: null, aralik: '1m' },
  };
  it.each(Object.keys(BEKLENEN))('%s', (id) => {
    const k = trainKalipKaydi().find((x) => x.id === DERSLER[id].kalip)!;
    expect(k.seferTanimi!(sabitler(id), id)).toMatchObject(BEKLENEN[id]!);
  });
  it('P08 MMR = 0.004 (KARAR 40 · MJDHV22M DOGRULANDI), ders JSON ve kalıp aynı', () => {
    expect(sabitler('P08').MMR).toEqual({ deger: 0.004, kaynakIzi: 'MJDHV22M' });
    expect(P08_SABITLERI.MMR).toEqual({ deger: 0.004, kaynakIzi: 'MJDHV22M' });
    const kayit = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/kaynak-izi/kayit.json'), 'utf8'));
    const m = kayit.kayitlar.find((x: Herhangi) => x.kod === 'MJDHV22M');
    expect([m.durum, /KARAR 40/.test(m.kaynak.karar_satiri)]).toEqual(['DOGRULANDI', true]);
  });
});

// ═══ S · sabit adı eşlemesi ═══════════════════════════════════════════════

describe('S · sabit adı eşlemesi (kalıp ↔ ders JSON ↔ vektör)', () => {
  /** Ders-yalnız sabitler (istemci gösterimi ya da sunucu bağlamı; kalıp tablosunda yok) — literal. */
  const DERS_YALNIZ: Record<string, string[]> = {
    P01: [],
    P02: ['KAYIP_SERISI', 'RISK_ARTIS_ORANI'],
    P03: ['IV_MS'],
    P04: ['ATRN', 'ROZET_SEFER'],
    P05: ['IV_MS'],
    P06: ['CFG_AMOUNT', 'CFG_IV', 'CFG_N', 'CFG_SYM', 'KUR_MUM_IV', 'KUR_MUM_N'],
    P08: ['KALDIRAC_ADIM', 'KALDIRAC_VARSAYILAN', 'MARGIN_KIPI', 'MINT_ATR', 'SCALE', 'TEMINAT_VARSAYILAN'],
  };
  const KALIP: Record<string, DersSabitleri> = {
    P01: P01_SABITLERI, P02: P02_SABITLERI, P03: P03_SABITLERI, P04: BOLGE_SABITLERI as unknown as DersSabitleri,
    P05: P05_SABITLERI, P06: P06_SABITLERI as unknown as DersSabitleri, P08: P08_SABITLERI,
  };
  it.each(Object.keys(KALIP))('%s: kalıp tablosu ⊆ ders JSON (ad · değer · kaynak izi); fazlası literal', (id) => {
    const j = sabitler(id);
    const k = KALIP[id]!;
    for (const [ad, s] of Object.entries(k)) expect({ ad, ...j[ad] }).toEqual({ ad, deger: s.deger, kaynakIzi: s.kaynakIzi });
    expect(Object.keys(j).filter((ad) => !(ad in k)).sort()).toEqual(DERS_YALNIZ[id]);
  });
  it('P07: vektör sabitleri = ders JSON (13 ad, değer, kaynak izi)', () => {
    const v = VEKTOR('p07.json').sabitler as Record<string, { deger: unknown; kaynakIzi: string }>;
    const j = sabitler('P07');
    for (const [ad, s] of Object.entries(v)) expect({ ad, ...j[ad] }).toEqual({ ad, deger: s.deger, kaynakIzi: s.kaynakIzi });
  });
  it('kaynak izisiz sabit yok: her ders sabitinin kodu kayıtta (P07 CUMLE_KAT · P02 GAP_IV/KMAX dahil)', () => {
    const kayit = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/kaynak-izi/kayit.json'), 'utf8'));
    const kodlar = new Set(kayit.kayitlar.map((x: Herhangi) => x.kod));
    for (const [id, d] of Object.entries(DERSLER)) for (const [ad, s] of Object.entries(d.sabitler as DersSabitleri)) expect({ id, ad, var: kodlar.has(s.kaynakIzi) }).toEqual({ id, ad, var: true });
    for (const kod of ['SZ1YFECZ', 'SZ1ZSKQ8', 'SZXQEVMV']) expect(kodlar.has(kod)).toBe(true);
    const zsk = kayit.kayitlar.find((x: Herhangi) => x.kod === 'SZ1ZSKQ8');
    expect(zsk.kullanim.map((u: Herhangi) => u.deger.split(' ')[0]).sort()).toEqual(['GERI_DOLUM_DENEME', 'ISLEM_KAYDI_SAYFA_TAVANI', 'ORNEK_DENEME_ARALIGI_MS', 'ORNEK_GECIKME_MS', 'ORNEK_TIK_BASI_SAYFA']);
  });
});

// ═══ N · ⓘ ↔ nasilCalisir ════════════════════════════════════════════════

describe('N · ⓘ HOW IT WORKS ↔ ders nasilCalisir (sayı eşliği, EN + TR)', () => {
  const INFO = {
    en: JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/info/train.icerik.json'), 'utf8')).sayfalar,
    tr: JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/info-tr/train.icerik.tr.json'), 'utf8')).sayfalar,
  };
  const sayilar = (t: string) => new Set([...t.replace(/(\d)[.,](\d{3})\b/g, '$1$2').matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(',', '.'))));
  /** Ders sabitinden türeyen sayılar: değer, ms→sn, ms→dk, oran→%. */
  const turev = (s: DersSabitleri) => {
    const out = new Set<number>();
    for (const x of Object.values(s)) {
      const vs = typeof x.deger === 'number' ? [x.deger] : typeof x.deger === 'string' ? [...sayilar(x.deger)] : [];
      for (const v of vs) for (const t of [v, v / 1000, v / 60_000, Math.round(v * 100 * 1e9) / 1e9]) out.add(t);
    }
    return out;
  };
  const ACIK: Record<string, number[]> = {};
  it.each(['p01', 'p02', 'p03', 'p04', 'p05', 'p06', 'p07', 'p08'])('%s: ⓘ nasil sayıları ⊆ ders nasilCalisir ∪ sabit türevi', (id) => {
    const d = DERSLER[id.toUpperCase()];
    for (const dil of ['en', 'tr'] as const) {
      const ders = sayilar(d.metin[dil].nasilCalisir.join(' '));
      const t = turev(d.sabitler);
      const bilgi = [...sayilar(INFO[dil][`train.ders.${id}`].nasil.join(' '))];
      const disari = bilgi.filter((x) => !ders.has(x) && !t.has(x)).sort((a, b) => a - b);
      expect({ id, dil, disari }).toEqual({ id, dil, disari: ACIK[id] ?? [] });
    }
  });
  it('BİLİNEN AÇIK → P08-perp dilimi: ders + ⓘ metni MMR\'yi hâlâ %0,5 yazıyor, sabit 0,004 (KARAR 40; metin literalleri bu dilimde değil)', () => {
    expect(sabitler('P08').MMR!.deger).toBe(0.004);
    expect(DERSLER.P08.metin.en.nasilCalisir.join(' ')).toMatch(/0\.5%/);
    expect(INFO.en['train.ders.p08'].nasil.join(' ')).toMatch(/0\.5%/);
  });
});

// ═══ C · sonuç cümlesi sözleşmesi ═════════════════════════════════════════

describe('C · sonuç cümlesi sözleşmesi: <dal> + <dal>-N, satır ≤ 49, EN = TR anahtarları', () => {
  const DESEN = /^([a-z][a-zA-Z0-9]*)(?:-([2-9]))?$/;
  it.each(Object.keys(DERSLER).sort())('%s', (id) => {
    const en = DERSLER[id].metin.en.sonucCumleleri as Record<string, string>;
    const tr = DERSLER[id].metin.tr.sonucCumleleri as Record<string, string>;
    expect(Object.keys(tr).sort()).toEqual(Object.keys(en).sort());
    for (const k of Object.keys(en)) {
      const m = DESEN.exec(k);
      expect({ k, gecerli: !!m }).toEqual({ k, gecerli: true });
      if (m![2]) {
        const n = Number(m![2]);
        expect({ k, ana: m![1]! in en, onceki: (n === 2 ? m![1]! : `${m![1]}-${n - 1}`) in en }).toEqual({ k, ana: true, onceki: true });
      }
      for (const dil of [en, tr]) expect({ k, uzun: dil[k]!.length > 49 }).toEqual({ k, uzun: false });
    }
  });
  it('kalıbın döndürdüğü dal anahtarları derste var (P03 sonucTuru · P07 cümle anahtarı)', () => {
    const p03 = fs.readFileSync(path.join(KOK, 'src/features/sk-train/kalip/cagri.ts'), 'utf8');
    for (const [, k] of p03.matchAll(/sonucTuru: tuttu \? '([^']+)' : '([^']+)'/g)) expect(k in DERSLER.P03.metin.en.sonucCumleleri).toBe(true);
    expect([...p03.matchAll(/sonucTuru: tuttu \? '([^']+)' : '([^']+)'/g)].flatMap((m) => [m[1], m[2]])).toEqual(['tuttu', 'geriDondu']);
    for (const k of ['ikiKatIcinde', 'kaymaFazla', 'kaymaAz']) expect(k in DERSLER.P07.metin.en.sonucCumleleri).toBe(true);
  });
});

// ═══ D · dolum nöbeti ═════════════════════════════════════════════════════

describe('D · kalıplar dolumun fiyat/adedini DB satırından okumaz (yalnız tamsayı ücret)', () => {
  /** `tur.dolumlar`dan türeyen ad → o adın `.fiyat`/`.adet` okuması = ihlal. */
  function tara(kod: string): string[] {
    const adlar = new Set<string>();
    for (const m of kod.matchAll(/(?:const|let)\s+(\w+)\s*=\s*[^;\n]*tur\.dolumlar/g)) adlar.add(m[1]!);
    const ihlal: string[] = [];
    for (const a of adlar) if (new RegExp(`\\b${a}!?\\??\\.(fiyat|adet)\\b`).test(kod)) ihlal.push(a);
    if (/tur\.dolumlar[^;\n]*\.(fiyat|adet)\b/.test(kod)) ihlal.push('tur.dolumlar');
    if (/tur\.dolumlar[^;\n]*\(\s*[\w,\s]*\)\s*=>\s*[^;\n]*\.(fiyat|adet)\b/.test(kod)) ihlal.push('lambda');
    return ihlal;
  }
  it('yedi kalıp temiz', () => {
    const dizin = path.join(KOK, 'src/features/sk-train/kalip');
    for (const f of fs.readdirSync(dizin)) expect({ f, ihlal: tara(fs.readFileSync(path.join(dizin, f), 'utf8')) }).toEqual({ f, ihlal: [] });
  });
  it('VAKUM: tarayıcı okumayı yakalar', () => {
    expect(tara('const giris = tur.dolumlar[0];\nconst p = giris.fiyat;')).toEqual(['giris']);
    expect(tara('const x = tur.dolumlar.map((d) => d.adet)')).not.toEqual([]);
    expect(tara('const g = tur.dolumlar[0];\nconst u = g.ucretP1x;')).toEqual([]);
  });
});

// ═══ U · DB uç bağları ════════════════════════════════════════════════════

/** Gerçek ders JSON'ları, yayın kapısı geçilmiş hâlde (yalnız test: telif ölçümü + TR onayı fikstürü). */
function yayindaIcerik(): TrainIcerigi {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-train-k-'));
  fs.mkdirSync(path.join(kok, 'dersler'));
  fs.writeFileSync(path.join(kok, 'sema.json'), JSON.stringify(trainSemaJson()));
  fs.copyFileSync(path.join(KOK, 'src/content/sk/train/index.json'), path.join(kok, 'index.json'));
  for (const d of Object.values(DERSLER)) {
    const y = { ...d, durum: 'yayinda', durumTr: 'onayli', telif: { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-10-02' } };
    fs.writeFileSync(path.join(kok, 'dersler', `${String(d.id).toLowerCase()}.json`), JSON.stringify(y));
  }
  return trainIcerigiOku(kok);
}

type Satir = (number | string)[];
const mum = (r: Satir): Mum => ({ openTime: +r[0]!, open: +r[1]!, high: +r[2]!, low: +r[3]!, close: +r[4]!, volume: r.length > 6 ? +r[5]! : 0, closeTime: +r[r.length - 1]! });

const ICERIK = yayindaIcerik();
let simdi = 0;
let canli: Record<string, CanliFiyat | null> = {};
let seriler: Record<string, Mum[]> = {};
let derinlik: (s: string, l: number, o: { enErkenMs?: number }) => Promise<DerinlikSonucu> = async () => ({ durum: 'OFFLINE', sebep: 'BAG' });
const zil: unknown[] = [];

const mumKaynagi: MumKaynagi = {
  async getir(sembol, aralik, bas, limit) {
    return (seriler[`${sembol}|${aralik}`] ?? []).filter((m) => m.openTime >= bas).slice(0, limit);
  },
};
const ortam = (): TurOrtami => ({
  db: prisma,
  saat: () => simdi,
  tazeMs: TAZE_MS,
  canli: { son: async (s) => canli[s] ?? null },
  kaliplar: trainKalipKaydi,
  icerik: () => ICERIK,
  bildir: async (b) => void zil.push(b),
  pushIptal: async () => undefined,
  yayinla: async () => undefined,
  kancalar: { kaynak: 'test', turKapanisi: async () => undefined, seferSonu: async () => undefined },
  islemKaydi: { getir: async () => null },
  mumlar: mumKaynagi,
  derinlik: (s, l, o) => derinlik(s, l, o),
  uyu: async (ms) => {
    simdi += ms;
  },
  rastgele: () => 0.5,
});
const svc = new TurServisi(ortam());
const UID = 'sk_train_k_oyuncu_0001';

async function hata(f: () => Promise<unknown>): Promise<TrainHatasi> {
  try {
    await f();
  } catch (h) {
    if (h instanceof TrainHatasi) return h;
    throw h;
  }
  throw new Error('TrainHatasi bekleniyordu');
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  await prisma.user.create({
    data: { id: UID, username: 'trk_0001', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
}, 60_000);
afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await prisma.skTrainDolum.deleteMany({});
  await prisma.skTrainTur.deleteMany({});
  await prisma.skTrainSefer.deleteMany({});
  canli = {};
  seriler = {};
  zil.length = 0;
});

describe('U · DB uç bağları (TurServisi + kalıp kaydı)', () => {
  it('ders kartı süresi + sefer açılış değerleri = KARAR 39 (P08 süre yok, hedef null)', async () => {
    simdi = Date.parse('2026-10-01T12:00:10Z');
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: 84000, zamanMs: simdi - 500 } };
    const kart = Object.fromEntries((await svc.dersler(UID, 'en')).map((d) => [d.id, d.sure]));
    expect(kart).toEqual({
      P01: { aralik: '15m', tur: 10 }, P02: { aralik: '15m', tur: 30 }, P03: { aralik: '15m', tur: 5 }, P04: { aralik: '5m', tur: 1 },
      P05: { aralik: '15m', tur: 5 }, P06: { aralik: '-', tur: 1 }, P07: { aralik: '-', tur: 3 }, P08: null,
    });
    const deger: Record<string, [number, number | null]> = {};
    for (const id of Object.keys(kart)) {
      const { sefer } = await svc.seferAc(UID, id, 'en');
      deger[id] = [sefer.baslangicP1x, sefer.hedefTur];
      expect(sefer.bakiyeP1x).toBe(sefer.baslangicP1x);
    }
    expect(deger).toEqual({ P01: [0, 10], P02: [1_000_000, 30], P03: [0, 5], P04: [0, 1], P05: [1_000_000, 5], P06: [0, 1], P07: [0, 3], P08: [100_000, null] });
  });

  it('oyuncu açamaz → 400 INVALID_DECISION, tur yok: P02 (sinyal) · P03 (kırılım) · P05 (işaret)', async () => {
    simdi = Date.parse('2026-10-01T12:00:10Z');
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: 84000, zamanMs: simdi - 500 } };
    for (const [id, kalip] of [['P02', 'sinyal-seferi'], ['P03', 'cagri'], ['P05', 'tp-sl-tur']] as const) {
      const { sefer } = await svc.seferAc(UID, id, 'en');
      const h = await hata(() => svc.turAc(UID, sefer.id, { kalip, karar: {} }));
      expect([id, h.kod, h.http]).toEqual([id, 'INVALID_DECISION', 400]);
    }
    expect(await prisma.skTrainTur.count()).toBe(0);
  });

  it('P01: ATR sunucuda ölçülür (500 kapanmış 15m, Wilder = vektör); istemci ATR gönderemez; defter 6 ondalık, iç durum tam', async () => {
    const V = VEKTOR('p01.json');
    const v = V.vakalar.find((x: Herhangi) => x.ad === 'p01-tp-1x1x');
    seriler = { 'BTCUSDT|15m': V.atrMumlari.mumlar.map(mum).filter((m: Mum) => m.closeTime < v.giris.zamanMs) };
    simdi = v.giris.zamanMs + 1;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: v.giris.fiyat, zamanMs: v.giris.zamanMs } };
    const { sefer } = await svc.seferAc(UID, 'P01', 'en');
    expect((await hata(() => svc.turAc(UID, sefer.id, { kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 1, atr: 1 } }))).kod).toBe('INVALID_DECISION');
    const { tur } = await svc.turAc(UID, sefer.id, { kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 1 } });
    expect([tur.durum, tur.aralik, tur.sembol]).toEqual(['ACIK', '1s', 'BTCUSDT']);
    expect(tur.karar.atr).toBeCloseTo(v.atr.wilder, 9);
    expect(tur.karar.atrMumSayisi).toBe(500);
    const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id }, include: { dolumlar: true } });
    const dv = motorOku(t.sonucJson).durumVerisi as { adet: number; tp: number };
    expect(dv.adet).toBeCloseTo(v.beklenen.plan.qty, 12); // tam kesir (pilot planı)
    expect(Number(t.dolumlar[0]!.adet)).toBe(Number(dv.adet.toFixed(6))); // defter: Dec(36,6)
    expect(dv.tp).toBeCloseTo(v.beklenen.plan.tp, 9);
    // eksik mum geçmişi → MARKET_OFFLINE (uydurma mum yok)
    seriler = { 'BTCUSDT|15m': seriler['BTCUSDT|15m']!.slice(0, -1) }; // son kapanmış mum yok
    expect((await hata(() => svc.turAc(UID, sefer.id, { kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 1 } }))).kod).toBe('MARKET_OFFLINE');
  });

  it('P04: sunucu turu seçer — ilk çizim tur açar, ikincisi aynı tura eklenir (hedefTur 1); aynı anahtar tekrar no-op', async () => {
    const V = VEKTOR('p04.json');
    const c = V.cizimler.find((x: Herhangi) => x.id === 'yarim-dakika-kilit');
    seriler = { 'BTCUSDT|5m': V.mumlar5m.map(mum) };
    simdi = c.kilitMs;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: c.kilitFiyat, zamanMs: c.kilitMs } };
    const { sefer } = await svc.seferAc(UID, 'P04', 'en');
    const a = await svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c.cizim } }, 'bolge-anahtar-1');
    expect([a.yeni, a.tur.durum, (motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: a.tur.id } })).sonucJson).durumVerisi as Herhangi).bolgeler.length]).toEqual([true, 'ACIK', 1]);
    const tekrar = await svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c.cizim } }, 'bolge-anahtar-1');
    expect(tekrar.tur.id).toBe(a.tur.id);
    expect(await prisma.skTrainTur.count()).toBe(1);
    const z0 = (motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: a.tur.id } })).sonucJson).durumVerisi as Herhangi).bolgeler;
    expect(z0).toHaveLength(1);
    // ikinci (başka) çizim: sunucu açık turu seçer — yeni tur açılmaz (hedefTur 1 zaten izin vermez)
    const c2 = V.cizimler.find((x: Herhangi) => x.id === 'sinir-sure-dolarken-ilk-nokta-degdi');
    simdi = c2.kilitMs;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: c2.kilitFiyat, zamanMs: c2.kilitMs } };
    const b = await svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c2.cizim } }, 'bolge-anahtar-2');
    expect([b.yeni, b.tur.id]).toEqual([false, a.tur.id]);
    expect(await prisma.skTrainTur.count()).toBe(1);
    const z1 = (motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: a.tur.id } })).sonucJson).durumVerisi as Herhangi).bolgeler;
    expect(z1.map((z: Herhangi) => z.id)).toEqual(['bolge-anahtar-1', 'bolge-anahtar-2']);
    // istemci bağlam gönderemez
    expect((await hata(() => svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c.cizim, baglam: { mumlar5m: [] } } }))).kod).toBe('INVALID_DECISION');
  });

  it('P07: tur sunucuda kurulur (oyuncu kararı değil) → kilit → KILIT_SN sonra gerçek defterle dolum; istemci defter gönderemez; 3 turda BITTI + karne puanı', async () => {
    const V = VEKTOR('p07.json');
    const turlar = V.turlar.filter((t: Herhangi) => t.anlik === 'A1').slice(0, 3);
    const a = V.anliklar.find((x: Herhangi) => x.id === 'A1');
    const sonuc = (y: Herhangi): DerinlikSonucu => ({ durum: 'VAR', defter: { sembol: y.sembol, limit: y.limit, alindiMs: y.alindiMs, kaynak: 'data-api.binance.vision', ...hamDefterCevir(y.govde)! } });
    derinlik = async (s, l) => {
      const y = (l === 500 ? a.dolum : a.secim).find((x: Herhangi) => x.sembol === s);
      if (!y) return { durum: 'SEMBOL_YOK', http: 400 };
      simdi = Math.max(simdi, y.alindiMs);
      return sonuc(y);
    };
    simdi = a.secim[0].alindiMs - 1000;
    const { sefer } = await svc.seferAc(UID, 'P07', 'en');
    let puanToplami = 0;
    for (const [i, t] of turlar.entries()) {
      simdi = a.secim[0].alindiMs - 1000;
      const ac = await svc.turAc(UID, sefer.id, { kalip: 'likidite', karar: {} });
      expect([ac.tur.durum, ac.tur.oyuncuKarari, ac.tur.aralik]).toEqual(['BEKLIYOR', false, '-']);
      if (i === 0) {
        const h = await hata(() => svc.kararVer(UID, ac.tur.id, { karar: { asama: 'dolum', defterler: [] } }));
        expect(h.kod).toBe('INVALID_DECISION'); // dolum yalnız sunucunun
      }
      simdi = a.kilitMs;
      const son = await svc.kararVer(UID, ac.tur.id, { karar: { tahminler: t.tahmin } });
      expect([son.durum, son.oyuncuKarari, son.kapatan]).toEqual(['KAPANDI', true, 'OYUNCU']);
      expect(son.kararAni).toBe(new Date(a.kilitMs).toISOString());
      expect((son.sonuc as unknown as LikiditeTurSonucu).puan).toBe(t.beklenen.puan);
      puanToplami += t.beklenen.puan;
    }
    const s = await svc.sefer(UID, sefer.id);
    expect([s.durum, s.bitenTur]).toEqual(['BITTI', 3]);
    expect(s.bakiyeP1x).toBe(s.turlar.reduce((x, t) => x + t.netP1x!, 0)); // başlangıç 0 → NET
    expect(s.karne).toMatchObject({ tur: 3, puanToplam: puanToplami, puanTavani: 900, puan: (100 * puanToplami) / 900 });
    expect(zil).toEqual([]); // oyuncu yanıtı bu istekte gördü → zil satırı yok
    // /home: karne ortalaması = kalıbın puanı; en iyi karne ilerlemede (TS-5 kancası seferSonu)
    await seferSonu(sefer.id, {}, ICERIK);
    const h = await trainHome(UID, 'en', new Date(simdi), ICERIK);
    expect(h.sayaclar.karneOrtalamasi).toBeCloseTo((100 * puanToplami) / 900, 9);
    const il = await trainIlerleme(UID);
    expect(il.dersler.find((d) => d.dersId === 'P07')!.enIyiKarne).toMatchObject({ puan: (100 * puanToplami) / 900, seferId: sefer.id });
  });

  it('/home bugünün dersi: açık sefer olmadan da kart (süre kalıptan, KARAR 39); P08 kartı süresiz', async () => {
    const h = await trainHome(UID, 'en', new Date('2026-10-01T12:00:00Z'), ICERIK);
    expect(h.bugununDersi).toMatchObject({ id: 'P01', sure: { aralik: '15m', tur: 10 }, oyuncuDurumu: 'acik' });
    expect(kalipSuresi(ICERIK.dersler.get('P08')!)).toBeNull();
    expect(kalipSuresi(ICERIK.dersler.get('P04')!)).toEqual({ aralik: '5m', tur: 1 });
  });

  it('P08: bağlam sunucuda (bakiye + 59 kapanmış 1h + oluşan saat); açıkken ikinci pozisyon 400; kapat öncesi kapanmış 1m işlenir; net = ikiz', async () => {
    const V = VEKTOR('p08.json');
    const v = V.vektorler.find((x: Herhangi) => x.ad === 'long-25x-250-kapat-kar');
    const g = v.girdi;
    const H1: Mum[] = V.mumlar1h.map(mum);
    const kapanmis = H1.filter((m) => m.closeTime < g.giris.zamanMs);
    const olusan = mum(g.saatMumu);
    seriler = { 'BTCUSDT|1h': [...kapanmis, olusan], 'BTCUSDT|1m': V.mumlar1m.map(mum) };
    simdi = g.giris.zamanMs + 1000;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: g.giris.fiyat, zamanMs: g.giris.zamanMs } };
    const { sefer } = await svc.seferAc(UID, 'P08', 'en');
    const karar = { yon: g.yon, kaldirac: g.kaldirac, teminat: g.teminat };
    expect((await hata(() => svc.turAc(UID, sefer.id, { kalip: 'tasfiye', karar: { ...karar, baglam: {} } }))).kod).toBe('INVALID_DECISION');
    const { tur } = await svc.turAc(UID, sefer.id, { kalip: 'tasfiye', karar });
    expect(tur.durum).toBe('ACIK');
    expect(tur.karar.baglam).toMatchObject({ bakiyeP1x: 100_000 });
    expect((tur.karar.baglam as Herhangi).atrMumlari).toHaveLength(59);
    expect((await hata(() => svc.turAc(UID, sefer.id, { kalip: 'tasfiye', karar }))).kod).toBe('INVALID_DECISION'); // pozisyon açık
    simdi = g.kapat.zamanMs + 1000;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: g.kapat.fiyat, zamanMs: g.kapat.zamanMs } };
    const son = await svc.kararVer(UID, tur.id, { karar: { islem: 'kapat' } });
    expect([son.durum, son.kapatan]).toEqual(['KAPANDI', 'OYUNCU']);
    // ikiz: aynı gerçek veri, aynı ürün sabitleri (MMR 0.004) → aynı net
    let ts = g.giris.zamanMs + 1000;
    const m = new BellekTurMotoru({ saat: () => ts, tazeMs: TAZE_MS, kaliplar: [tasfiyeKalibi] });
    const s2 = m.seferAc({ userId: 'u', dersId: 'P08', icerikSurumu: 1, baslangicP1x: 100_000, hedefTur: null, sabitler: sabitler('P08') });
    const t2 = p08TurAc(m, { seferId: s2.id, govde: { kalip: 'tasfiye', karar }, canli: { sembol: 'BTCUSDT', fiyat: g.giris.fiyat, zamanMs: g.giris.zamanMs }, saatlikMumlar: [...kapanmis.slice(-59), olusan], simdiMs: ts, idemKey: 'k' });
    ts = g.kapat.zamanMs + 1000;
    const dk = V.mumlar1m.map(mum).filter((x: Mum) => x.openTime >= Math.floor(g.giris.zamanMs / 60_000) * 60_000 && x.closeTime + 5_000 <= ts);
    const t3 = p08Karar(m, { turId: t2.id, govde: { karar: { islem: 'kapat' } }, canli: { sembol: 'BTCUSDT', fiyat: g.kapat.fiyat, zamanMs: g.kapat.zamanMs }, dakikaMumlari: dk });
    expect(son.netP1x).toBe(t3.netP1x);
    expect(son.ucretP1x).toBe(t3.ucretP1x);
  });

  it('P08 karar öncesi mumlar: oyuncu yokken çizgiye değildiyse kapat isteği tasfiyeyi işler → ROUND_CLOSED (tur sunucuda kapandı)', async () => {
    const V = VEKTOR('p08.json');
    const v = V.vektorler.find((x: Herhangi) => x.ad === 'short-50x-250-tasfiye');
    const g = v.girdi;
    const H1: Mum[] = V.mumlar1h.map(mum);
    seriler = { 'BTCUSDT|1h': [...H1.filter((m) => m.closeTime < g.giris.zamanMs), mum(g.saatMumu)], 'BTCUSDT|1m': V.mumlar1m.map(mum) };
    simdi = g.giris.zamanMs + 1000;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: g.giris.fiyat, zamanMs: g.giris.zamanMs } };
    const { sefer } = await svc.seferAc(UID, 'P08', 'en');
    const { tur } = await svc.turAc(UID, sefer.id, { kalip: 'tasfiye', karar: { yon: g.yon, kaldirac: g.kaldirac, teminat: g.teminat } });
    simdi = g.giris.zamanMs + 45 * 60_000; // ölçüm: çizgiye 35. dakikada değildi (MMR 0,004 ve 0,005'te aynı dakika)
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: g.giris.fiyat, zamanMs: simdi - 500 } };
    const h = await hata(() => svc.kararVer(UID, tur.id, { karar: { islem: 'kapat' } }));
    expect(h.kod).toBe('ROUND_CLOSED');
    const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } });
    expect([t.durum, t.kapatan]).toEqual(['KAPANDI', 'SUNUCU']);
    expect((t.sonucJson as Herhangi).kapanis).toBe('tasfiye');
    // kaynak eksiksiz değilse karar verilmez (durum bilinmeden yok)
    seriler['BTCUSDT|1m'] = [];
    const s2 = (await prisma.skTrainSefer.update({ where: { id: sefer.id }, data: { durum: 'VOID' } }), (await svc.seferAc(UID, 'P08', 'en')).sefer);
    simdi = g.giris.zamanMs + 1000;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: g.giris.fiyat, zamanMs: g.giris.zamanMs } };
    const t2 = (await svc.turAc(UID, s2.id, { kalip: 'tasfiye', karar: { yon: g.yon, kaldirac: g.kaldirac, teminat: g.teminat } })).tur;
    simdi += 10 * 60_000;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: g.giris.fiyat, zamanMs: simdi - 500 } };
    expect((await hata(() => svc.kararVer(UID, t2.id, { karar: { islem: 'kapat' } }))).kod).toBe('MARKET_OFFLINE');
  });

  it('P05 görüldü izi (KARAR 42 d): işaret penceresi açıkken GET /sefer/:id gorulduMs yazar (bir kez); kapalıyken yazmaz', async () => {
    const V = VEKTOR('p05.json');
    const v = V.vakalar.find((x: Herhangi) => x.beklenen.olay === 'expired');
    simdi = v.isaret.flagT + 4_000;
    canli = { [v.isaret.sembol]: { sembol: v.isaret.sembol, fiyat: v.isaret.flagP, zamanMs: v.isaret.flagT + 3_000 } };
    const { sefer } = await svc.seferAc(UID, 'P05', 'en');
    const isaret = { ...v.isaret, zirve: v.zirveBaslangic };
    const { tur } = await svc.turAcSunucu({ seferId: sefer.id, karar: { ders: 'P05', isaret }, idemKey: `p05:${sefer.id}:x` });
    expect([tur.durum, tur.oyuncuKarari]).toEqual(['BEKLIYOR', false]);
    await svc.sefer(UID, sefer.id);
    const ilk = (await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } })).kararJson as Herhangi;
    expect(ilk.gorulduMs).toBe(simdi);
    simdi += 60_000;
    await svc.sefer(UID, sefer.id);
    expect(((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } })).kararJson as Herhangi).gorulduMs).toBe(ilk.gorulduMs);
    // ikinci sefer: pencere geçtikten sonra bakılır → iz yok
    await prisma.skTrainTur.updateMany({ data: { durum: 'VOID' } });
    await prisma.skTrainSefer.updateMany({ data: { durum: 'VOID' } });
    const s2 = (await svc.seferAc(UID, 'P05', 'en')).sefer;
    simdi = v.isaret.flagT + 4_000;
    const t2 = (await svc.turAcSunucu({ seferId: s2.id, karar: { ders: 'P05', isaret }, idemKey: `p05:${s2.id}:x` })).tur;
    simdi = v.isaret.flagT + sabitler('P05').FLAG_MS!.deger as number;
    await svc.sefer(UID, s2.id);
    expect(((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: t2.id } })).kararJson as Herhangi).gorulduMs).toBeUndefined();
  });
});

// ═══ W · worker kancaları (sunucu işleri; gerçek vektör verisi) ═══════════

describe('W · sunucu işleri: oyuncu yokken turu açan olaylar (P02 · P05 · P03)', () => {
  const bildirimler: TrainSinyalBildirimi[] = [];
  const isler = () =>
    new TrainSunucuIsleri({
      db: prisma, servis: svc, icerik: () => ICERIK, mumlar: mumKaynagi, canli: { son: async (x) => canli[x] ?? null }, tazeMs: TAZE_MS,
      bildirici: { sinyalPenceresiAcildi: async (b) => void bildirimler.push(b) },
    });
  beforeEach(() => void (bildirimler.length = 0));

  it('P02: 15m kapanışında (+5 sn) sinyal + BEKLIYOR teklif (iç durumlu → hat yürütür) + tek bildirim; aynı kapanış ikinci tikte no-op', async () => {
    const V = VEKTOR('p02.json');
    const M15: Mum[] = V.mum15m.map(mum);
    // ATR_GECMISI (500) kapanmış mum gerektirir: geçmişi yeten ilk gerçek kapanışta kalıbın kendi kuralı sinyal veriyor mu
    const aday = M15.map((m, i) => ({ m, i })).filter(({ i }) => i >= ATR_GECMISI - 1).find(({ m, i }) => sinyalBul(sabitler('P02'), M15.slice(i - ATR_GECMISI + 1, i + 1), m.closeTime + 5_001) !== null)!;
    expect(aday).toBeDefined();
    const kap = aday.m;
    seriler = { 'BTCUSDT|15m': M15 };
    simdi = kap.closeTime + 5_001;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: kap.close, zamanMs: simdi - 500 } };
    const { sefer } = await svc.seferAc(UID, 'P02', 'en');
    const w = isler();
    expect((await w.tikle(new Date(simdi))).p02).toBe(1);
    const sinyal = await prisma.skTrainSinyal.findFirstOrThrow({ where: { dersId: 'P02' } });
    expect(Number(sinyal.mumMs)).toBe(kap.openTime);
    const tur = await prisma.skTrainTur.findFirstOrThrow({ where: { seferId: sefer.id } });
    expect([tur.durum, tur.oyuncuKarari, tur.sinyalId]).toEqual(['BEKLIYOR', false, sinyal.id]);
    expect(motorOku(tur.sonucJson).acilisAniMs).toBe(simdi); // hat bu turu işleyebilir
    expect(bildirimler).toHaveLength(1);
    expect(bildirimler[0]).toMatchObject({ userId: UID, turId: tur.id, sembol: 'BTCUSDT' });
    expect(sinyalPushMetni('P02', bildirimler[0]!.yon, 'BTCUSDT', bildirimler[0]!.kisiselBitis).en.baslik).toBe('Train · signal window open');
    expect((await w.tikle(new Date(simdi + 1_000))).p02).toBe(0);
    expect(await prisma.skTrainTur.count({ where: { seferId: sefer.id } })).toBe(1);
    // DTO iç durumu taşımaz (GET /sefer · GET /sinyaller)
    expect((await svc.sefer(UID, sefer.id)).turlar[0]!.sonuc).toBeNull();
    const acik = await acikSinyaller(UID, simdi + 1_000, { db: prisma, fiyatOku: async () => canli.BTCUSDT ?? null, sabitlerGetir: () => sabitler('P02') });
    expect(acik).toHaveLength(1);
    expect(acik[0]!.tur.sonuc).toBeNull();
  });

  it('P05: 15m kapanışında işaret = pilot taraması (Wilder) → sefere BEKLIYOR tur (oyuncu kararı değil); idempotent', async () => {
    const V = VEKTOR('p05.json');
    const ilk = V.tarama.wilder[0];
    seriler = Object.fromEntries(Object.entries(V.degerlendirme.mumlar15m as Record<string, Satir[]>).map(([sym, a]) => [`${sym}|15m`, a.map(mum)]));
    simdi = ilk.flagT + 5_001;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: 84000, zamanMs: simdi - 500 }, [ilk.sembol]: { sembol: ilk.sembol, fiyat: ilk.flagP, zamanMs: simdi - 500 } };
    const { sefer } = await svc.seferAc(UID, 'P05', 'en');
    const w = isler();
    expect((await w.tikle(new Date(simdi))).p05).toBe(1);
    const tur = await prisma.skTrainTur.findFirstOrThrow({ where: { seferId: sefer.id } });
    const k = tur.kararJson as Herhangi;
    expect([tur.durum, tur.oyuncuKarari, tur.sembol]).toEqual(['BEKLIYOR', false, ilk.sembol]);
    expect({ s: k.isaret.sembol, d: k.isaret.dir, o: k.isaret.origin, ot: k.isaret.originT, ft: k.isaret.flagT, fp: k.isaret.flagP }).toEqual({ s: ilk.sembol, d: ilk.dir, o: ilk.origin, ot: ilk.originT, ft: ilk.flagT, fp: ilk.flagP });
    expect(k.isaret.atr).toBeCloseTo(ilk.atr, 6);
    expect((await w.tikle(new Date(simdi + 1_000))).p05).toBe(0);
    expect(await prisma.skTrainTur.count({ where: { seferId: sefer.id } })).toBe(1);
  });

  /** 288 kapanışlık tam tarama: tek başına 13,1 sn ölçüldü (yük ~120); yük > 100'de genel 15 sn sınırını aşıyordu → ~4 katı. İddialar aynı. */
  const P05_TARAMA_SINIRI_MS = 60_000;
  it('P05: 3 gün × 96 kapanış boyunca kanca = pilot taraması birebir (kurulum tikler arası kalıcı; açık tur varken işaret yok)', async () => {
    const V = VEKTOR('p05.json');
    const M: Record<string, Mum[]> = Object.fromEntries(Object.entries(V.degerlendirme.mumlar15m as Record<string, Satir[]>).map(([sym, a]) => [sym, a.map(mum)]));
    seriler = Object.fromEntries(Object.entries(M).map(([sym, a]) => [`${sym}|15m`, a]));
    const anlar = V.degerlendirme.anlar as number[];
    const fiyatlar = (T: number) => Object.fromEntries(Object.entries(M).map(([sym, a]) => [sym, { sembol: sym, fiyat: a.filter((m) => m.closeTime < T).slice(-1)[0]!.close, zamanMs: T + 4_500 }]));
    simdi = anlar[0]! + 5_001;
    canli = fiyatlar(anlar[0]!);
    const { sefer } = await svc.seferAc(UID, 'P05', 'en');
    const w = isler();
    const bulunan: Herhangi[] = [];
    for (const T of anlar) {
      simdi = T + 5_001;
      canli = fiyatlar(T);
      await w.tikle(new Date(simdi));
      const yeni = await prisma.skTrainTur.findMany({ where: { seferId: sefer.id, durum: 'BEKLIYOR' } });
      for (const t of yeni) {
        bulunan.push((t.kararJson as Herhangi).isaret);
        await prisma.skTrainTur.update({ where: { id: t.id }, data: { durum: 'VOID' } }); // tur kapandı (bekleme yok: exitT yok)
      }
    }
    const w0 = V.tarama.wilder as Herhangi[];
    expect(bulunan.map((x) => [x.sembol, x.flagT, x.origin])).toEqual(w0.map((x) => [x.sembol, x.flagT, x.origin]));
    // açık tur engeli: ilk işaretin turu açıkken, ikinci işaretin kapanışında yeni tur yok
    const w2 = isler();
    await prisma.skTrainSefer.update({ where: { id: sefer.id }, data: { durum: 'VOID' } });
    simdi = w0[0].flagT + 5_001;
    canli = fiyatlar(w0[0].flagT);
    await svc.seferAc(UID, 'P05', 'en');
    canli = fiyatlar(w0[0].flagT);
    expect((await w2.tikle(new Date(simdi))).p05).toBe(1);
    simdi = w0[1].flagT + 5_001;
    canli = fiyatlar(w0[1].flagT);
    expect((await w2.tikle(new Date(simdi))).p05).toBe(0); // ilk tur hâlâ BEKLIYOR
  }, P05_TARAMA_SINIRI_MS);

  it('P03: canlı fiyat aralıktan çıkınca (gerçek saniyeler) çağrı açılır = pilot olayı; oyuncu yokken, tek kez', async () => {
    const V = VEKTOR('p03.json');
    const sc = V.senaryolar.find((x: Herhangi) => x.id === 'v01-gir-yukari-tuttu');
    seriler = { [`${sc.sembol}|15m`]: sc.mumlar.map(mum) };
    simdi = sc.kirilimMumMs + 10_000;
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: sc.saniyeler[0][1], zamanMs: simdi - 500 } };
    const { sefer } = await svc.seferAc(UID, 'P03', 'en');
    const w = isler();
    let acilan = 0;
    for (const [t, p] of sc.saniyeler as Array<[number, number]>) {
      if (t < sc.kirilimMumMs + 6_000) continue; // son kapanmış mum sınır + 5 sn'de hazır
      simdi = t;
      canli = { [sc.sembol]: { sembol: sc.sembol, fiyat: p, zamanMs: t } };
      acilan += (await w.tikle(new Date(t))).p03;
    }
    expect(acilan).toBe(1);
    const tur = await prisma.skTrainTur.findFirstOrThrow({ where: { seferId: sefer.id } });
    const k = tur.kararJson as Herhangi;
    const olay = sc.pilot.olay;
    expect([tur.durum, tur.oyuncuKarari, k.yon, k.seviye, k.kirilimMumMs]).toEqual(['BEKLIYOR', false, olay.dir, olay.level, olay.candleT]);
    expect(motorOku(tur.sonucJson).acilisAniMs).toBe(olay.t); // pilotun olay anı = kırılımı gösteren ilk canlı saniye
  });
});
