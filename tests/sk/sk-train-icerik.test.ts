/**
 * TRAIN · İÇERİK DEPOSU — başlangıç seti P01…P08 (TS-3, 2026-10-02)
 * TRAIN-MIMARI-NOTU §3.5 · §3.10 · §9 D2 D3 D4 D8 D9 D10 · DERSLER KARAR 30–35.
 *
 * `sk-train-sozlesme` şemayı ve kapıları FİKSTÜRLE sınar; bu süit GERÇEK
 * içeriği ölçer (DB yok, ağ yok, port yok):
 *   İ1 yükleyici gerçek depoyu okur; sayaçlar türer; TS-Y (2026-10-08): P01–P07 `yayinda`;
 *      S-P08 son adım (2026-11-02): P08 de `yayinda` (KARAR 134: KARAR 40/41 engelleri kapandı; I-P08a iniş denetimi sonrası)
 *   İ2 kalıp ↔ ders (§3.6 tablo) · tür ↔ soru biçimi (tür kuralı, §3.5): KARAR →
 *      karar anı · ALGI → tanıma/tahmin turu · BİLGİ → soru yok
 *   İ3 sabitler: KARAR 3 ücreti dolumlu her derste `FEE = 0.001 · UCT88WB1`, dolumsuz
 *      P04'te YOK; ATR periyodu `ATRN = 14 · AT5HM347` (KARAR 34)
 *   İ4 manifest (D3/D4/D8): yol başına 2–3 ders, her ders tek yolda, kapanış yolun
 *      içinde, ilk yol sıra 1; ustalık 0 ders ve ön koşulu son yol; rozet yok (KARAR 35)
 *   İ5 dil: M0'nun ürüne geçmeyen satırları (quiz · TRAIN STREAK · +25 gold · read it
 *      here) ve M0 örnek adları hiçbir metinde yok; "simulat" / "coming soon" yok;
 *      metinde gold sayısı yok (KARAR 4/35)
 *   İ6 i18n `train` grubu: EN = TR anahtar kümesi; her 409/400 kodunun tek satırı;
 *      her ders türünün etiketi; tek seri adı Daily Streak = ⓘ `bar.streak` (D9)
 *   İ7 kaynak izi ↔ ders JSON: her (kod, ders) çiftinin `kullanim` satırı ders
 *      dosyasını ve o kodlu İLK sabitin GERÇEK satırını gösterir (satır kayarsa kırmızı)
 *   İ8 kaynak izi kapanışları: SZQRR08T artık UYUSMUYOR değil (KARAR 12/14) ·
 *      EOH8K4VS karar satırı KARAR 32/35 · AT5HM347 KARAR 34 · altı kodsuz gold
 *      kaynağının kaydı (karar satırı yok, DOGRULANAMADI)
 *   İ9 nöbetler gerçek depoda yeşil: sk_train_icerik_guard · sk_i18n_parite_guard
 */
import { spawnSync } from 'child_process';
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

import kayitDosyasi from '../../src/content/sk/kaynak-izi/kayit.json';
import { TRAIN_HATA_HTTP, TRAIN_KALIPLARI } from '../../src/features/sk-train/kalip.arayuz';
import { trainIcerigiOku, yayindakiDersler } from '../../src/features/sk-train/icerik.yukleyici';
import { P06_AYIRT_EDICI, zamanaYaymaKipi } from '../../src/features/sk-train/kalip/zamana-yayma-kip';
import { LIQ_SYMS } from '../../src/features/sk-train/zorunlu-akis.kayit';
import { DERS_TURLERI, type TrainDersi } from '../../src/features/sk-train/train.schema';

const KOK = path.resolve(__dirname, '../..');
const EV = path.join(KOK, 'src/content/sk/train');
const ic = trainIcerigiOku(EV);
const DERSLER = [...ic.dersler.values()];
const ders = (id: string): TrainDersi => {
  const d = ic.dersler.get(id);
  if (!d) throw new Error(`ders yok: ${id}`);
  return d;
};

type Kullanim = { no: number; kalem: string; deger: string; dosya: string; satir: number | null; not: string | null };
type Kayit = { kod: string; anahtar: string; durum: string; kaynak: { karar_satiri: string | null }; kullanim: Kullanim[] };
const KAYIT = (kayitDosyasi as unknown as { kayitlar: Kayit[] }).kayitlar;
const kayit = (kod: string): Kayit => {
  const k = KAYIT.find((x) => x.kod === kod);
  if (!k) throw new Error(`kaynak izi yok: ${kod}`);
  return k;
};

/** Dersin bütün oyuncu metinleri (EN + TR), yolu ile. */
function metinler(d: TrainDersi): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const dil of ['en', 'tr'] as const) {
    const m = d.metin[dil];
    out.push([`${d.id}.${dil}.baslik`, m.baslik], [`${d.id}.${dil}.vaat`, m.vaat]);
    m.nasilCalisir.forEach((s, i) => out.push([`${d.id}.${dil}.nasilCalisir.${i}`, s]));
    for (const [k, s] of Object.entries(m.sonucCumleleri)) out.push([`${d.id}.${dil}.sonuc.${k}`, s]);
    for (const q of d.sorular) {
      out.push([`${d.id}.${q.id}.${dil}.soru`, q.soru[dil]]);
      if (q.neden) out.push([`${d.id}.${q.id}.${dil}.neden`, q.neden[dil]]);
      for (const s of q.secenekler) out.push([`${d.id}.${q.id}.${s.id}.${dil}`, s.metin[dil]]);
    }
  }
  return out;
}

describe('İ1 · gerçek depo: yükleyici · sayaçlar · durum', () => {
  it('17 ders (P01…P12 + P14 + P15 + P16 + P17 + P18); P01–P08 yayında (S-P08 son adım) · S-P09-3: P09 de yayında (P09-PLAN §4 S1) · C-P10: P10 denetimli (P10-PLAN S-P10-3 bekler) · C-P11: P11 denetimli (P11-PLAN S-P11-3 bekler) · C-P12: P12 denetimli (P12-PLAN S-P12-3 bekler) · C-P14: P14 denetimli (P14-PLAN S-P14-3 bekler) · C-P15: P15 denetimli (P15-PLAN S-P15-3c bekler) · C-P16: P16 denetimli (P16-PLAN S-P16-3 bekler) · C-P17: P17 denetimli (P17-PLAN S-P17-3 bekler) · C-P18: P18 denetimli (P18-PLAN S-P18-3 bekler) → oyuncu listesi 9', () => {
    expect(DERSLER.map((d) => d.id).sort()).toEqual(['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09', 'P10', 'P11', 'P12', 'P14', 'P15', 'P16', 'P17', 'P18']);
    expect(ic.sayaclar.durumlar).toEqual({ taslak: 0, denetimli: 8, yayinda: 9 });
    expect(yayindakiDersler(ic).map((d) => d.id).sort()).toEqual(['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09']);
    expect(ic.dersler.get('P08')!.durum).toBe('yayinda');
    expect(ic.dersler.get('P09')!.durum).toBe('yayinda');
    expect(ic.dersler.get('P10')!.durum).toBe('denetimli');
    expect(ic.dersler.get('P11')!.durum).toBe('denetimli');
    expect(ic.dersler.get('P12')!.durum).toBe('denetimli');
    expect(ic.dersler.get('P14')!.durum).toBe('denetimli');
    expect(ic.dersler.get('P15')!.durum).toBe('denetimli');
    expect(ic.dersler.get('P16')!.durum).toBe('denetimli');
    expect(ic.dersler.get('P17')!.durum).toBe('denetimli');
    expect(ic.dersler.get('P18')!.durum).toBe('denetimli');
  });

  it('telif TT tek koşuyla ölçüldü (2026-10-02), TR onaylanmadı (yazan onaylamaz)', () => {
    // TT: 6 düzyazı satırı yeniden yazıldı → 0. 2. koşu (araç yöntem 6): yalnız sayı/ayraç
    // satırı (P02 MULTS, P07 MERDIVEN; KARAR 10 gereği değişmez) skora girer, bayrak/ad saymaz.
    const OLCUM: Record<string, { skor: number; bayrakli: number; adIsabeti: number }> = {
      P01: { skor: 0, bayrakli: 0, adIsabeti: 0 },
      P02: { skor: 0.0068, bayrakli: 0, adIsabeti: 0 },
      P03: { skor: 0, bayrakli: 0, adIsabeti: 0 },
      P04: { skor: 0, bayrakli: 0, adIsabeti: 0 },
      P05: { skor: 0, bayrakli: 0, adIsabeti: 0 },
      P06: { skor: 0.0028, bayrakli: 0, adIsabeti: 0 },
      P07: { skor: 0.0649, bayrakli: 0, adIsabeti: 0 },
      P08: { skor: 0, bayrakli: 0, adIsabeti: 0 },
    };
    // C-P09 (2026-11-02): P09 tek koşuyla ölçüldü; TR Onay 210 (130 ONAY · 4 DÜZELT, düzeltmeler C-P09 d1 + S-P09-1 d2) → onaylı.
    const P09_OLCUM = { skor: 0.0036, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-11-02' };
    // S-P04k (Onay 218): P04 metni değişti («mark» → «draw», 4 satır) → tek koşu yeniden ölçüldü: eşleşen n-gram 0/327, ad 0.
    const YENIDEN_OLCULEN: Record<string, string> = { P04: '2026-11-05' };
    // C-P10 (2026-11-05): P10 tek koşuyla ölçüldü; TR onayı bekliyor (yazan onaylamaz, Onay 220).
    const P10_OLCUM = { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-11-05' };
    // C-P11 (2026-11-06): P11 tek koşuyla ölçüldü; TR onayı bekliyor (yazan onaylamaz).
    const P11_OLCUM = { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-11-06' };
    // C-P12 (2026-11-06): P12 tek koşuyla ölçüldü; TR onayı bekliyor (yazan onaylamaz).
    const P12_OLCUM = { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-11-06' };
    // C-P14 (2026-11-06): P14 tek koşuyla ölçüldü; TR onayı bekliyor (yazan onaylamaz).
    const P14_OLCUM = { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-11-06' };
    // C-P15 (2026-11-06): P15 tek koşuyla ölçüldü; TR onayı bekliyor (yazan onaylamaz).
    const P15_OLCUM = { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-11-06' };
    // C-P16 (2026-11-06): P16 tek koşuyla ölçüldü; TR onayı bekliyor (yazan onaylamaz).
    const P16_OLCUM = { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-11-06' };
    // C-P17 (2026-11-06): P17 tek koşuyla ölçüldü; TR onayı bekliyor (yazan onaylamaz).
    const P17_OLCUM = { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-11-06' };
    // C-P18 (2026-11-06; Onay 244 TR düzeltmesinden sonra 2026-11-07, X77 «Bantlar seçimden önce» satırından sonra 2026-11-09, Blok 565
    // `tembelEsit` düzeltmesinden sonra 2026-11-12 son hâlde yeniden: 69 satır, eşleşen n-gram 0): TR onaylı (`DENETIM-TR-ONAY-272.md`).
    const P18_OLCUM = { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-11-12' };
    for (const d of DERSLER) {
      if (d.id === 'P14') {
        expect(d.telif).toEqual(P14_OLCUM);
        expect(d.durumTr).toBe('pending');
        expect(d.pilotKaynagi).toBe('icerik/pilotlar/P14-Y032-degerleme-hizi.html');
        continue;
      }
      if (d.id === 'P17') {
        expect(d.telif).toEqual(P17_OLCUM);
        expect(d.durumTr).toBe('pending');
        expect(d.pilotKaynagi).toBe('icerik/pilotlar/P17-T110-kabul-ret.html');
        continue;
      }
      if (d.id === 'P18') {
        expect(d.telif).toEqual(P18_OLCUM);
        expect(d.durumTr).toBe('onayli');
        expect(d.pilotKaynagi).toBe('icerik/pilotlar/P18-T095-birikimli-fark.html');
        continue;
      }
      if (d.id === 'P16') {
        expect(d.telif).toEqual(P16_OLCUM);
        expect(d.durumTr).toBe('pending');
        expect(d.pilotKaynagi).toBe('icerik/pilotlar/P16-T106-itki-dort-yol.html');
        continue;
      }
      if (d.id === 'P15') {
        expect(d.telif).toEqual(P15_OLCUM);
        expect(d.durumTr).toBe('pending');
        expect(d.pilotKaynagi).toBe('icerik/pilotlar/P15-T099-zorunlu-cikis.html');
        continue;
      }
      if (d.id === 'P12') {
        expect(d.telif).toEqual(P12_OLCUM);
        expect(d.durumTr).toBe('pending');
        expect(d.pilotKaynagi).toBe('icerik/pilotlar/P12-T067-kayip-aynasi.html');
        continue;
      }
      if (d.id === 'P11') {
        expect(d.telif).toEqual(P11_OLCUM);
        expect(d.durumTr).toBe('pending');
        expect(d.pilotKaynagi).toBe('icerik/pilotlar/P11-T130-ucret-r.html');
        continue;
      }
      if (d.id === 'P10') {
        expect(d.telif).toEqual(P10_OLCUM);
        expect(d.durumTr).toBe('pending');
        expect(d.pilotKaynagi).toBe('icerik/pilotlar/P10-Y014-korelasyon.html');
        continue;
      }
      if (d.id === 'P09') {
        expect(d.telif).toEqual(P09_OLCUM);
        expect(d.durumTr).toBe('onayli');
        expect(d.pilotKaynagi).toBe('icerik/pilotlar/P09-T012-trend-yatay.html');
        continue;
      }
      expect([d.id, d.telif]).toEqual([d.id, { ...OLCUM[d.id], olcumTarihi: YENIDEN_OLCULEN[d.id] ?? '2026-10-02' }]);
      // TR denetimi `sk-tr-onay3` 2026-10-03 (KARAR 23: yazan onaylamaz); Train-2 satırları `sk-tr-onay4`
      // (P08 bir tur `pending`e döndü: funding ↔ fonlama; KARAR 49 uygulamasıyla "fonlama", onay geri).
      expect([d.id, d.durumTr]).toEqual([d.id, 'onayli']);
      expect(d.pilotKaynagi).toMatch(new RegExp(`^icerik/pilotlar/${d.id}-${d.kavramlar[0]}-[a-z-]+\\.html$`));
    }
  });

  it('sayaçlar manifestten türer (elle sayı yok)', () => {
    expect(ic.sayaclar.yollar).toEqual({
      'risk-yolu': { ders: 3, yayindaki: 3 }, // S-P08: P08 yayında
      'giris-yolu': { ders: 3, yayindaki: 3 },
      'spot-yolu': { ders: 3, yayindaki: 2 }, // KARAR 174: + P14 (denetimli)
      'disiplin-yolu': { ders: 2, yayindaki: 0 }, // KARAR 174: P11 · P12 (kapanış P12)
      'baglam-yolu': { ders: 3, yayindaki: 1 }, // KARAR 174: P09 (yayında) · P10 · P17 (kapanış P17)
      'akis-yolu': { ders: 3, yayindaki: 0 }, // KARAR 174: P18 · P16 · P15 (kapanış P15)
    });
    expect(ic.sayaclar.ustalik).toEqual({ ders: 0, yayindaki: 0 });
  });
});

describe('İ2 · kalıp ve tür', () => {
  const KALIP: Record<string, string> = {
    P01: 'tp-sl-tur', P02: 'sinyal-seferi', P03: 'cagri', P04: 'bolge',
    P05: 'tp-sl-tur', P06: 'zamana-yayma', P07: 'likidite', P08: 'tasfiye', P09: 'rejim', P10: 'ikili', P11: 'tp-sl-tur', P12: 'tp-sl-tur', P14: 'zamana-yayma', P15: 'sikisma', P16: 'itki', P17: 'kabul-ret', P18: 'akis',
  };
  const KAVRAM: Record<string, [string, string]> = {
    P01: ['T024', 'KARAR'], P02: ['T022', 'KARAR'], P03: ['T014', 'KARAR'], P04: ['T013', 'ALGI'],
    P05: ['T030', 'KARAR'], P06: ['Y012', 'KARAR'], P07: ['A017', 'ALGI'], P08: ['T004', 'BILGI'],
    P09: ['T012', 'ALGI'], P10: ['Y014', 'ALGI'], P11: ['T130', 'KARAR'], P12: ['T067', 'KARAR'], P14: ['Y032', 'KARAR'], P15: ['T099', 'KARAR'], P16: ['T106', 'ALGI'], P17: ['T110', 'ALGI'], P18: ['T095', 'ALGI'],
  };

  it('S-P09-0 · S-P10-0 · S-P15-0 · S-P16-0 · S-P17-0 · S-P18-0 · kalıp adları: tablodaki kalıplar + `ikili` (P10) + `sikisma` (P15) + `itki` (P16) + `kabul-ret` (P17) + `akis` (P18; dersleri C-P15…C-P18 ile doğar) = TRAIN_KALIPLARI (iOS T7 kaynağı)', () => {
    expect([...new Set([...Object.values(KALIP), 'ikili', 'sikisma', 'itki', 'kabul-ret', 'akis'])].sort()).toEqual([...TRAIN_KALIPLARI].sort());
    expect(DERSLER.filter((d) => d.kalip === 'akis').map((d) => d.id)).toEqual(DERSLER.some((d) => d.id === 'P18') ? ['P18'] : []);
    expect(DERSLER.filter((d) => d.kalip === 'kabul-ret').map((d) => d.id)).toEqual(DERSLER.some((d) => d.id === 'P17') ? ['P17'] : []);
    expect(DERSLER.filter((d) => d.kalip === 'itki').map((d) => d.id)).toEqual(DERSLER.some((d) => d.id === 'P16') ? ['P16'] : []);
    expect(DERSLER.filter((d) => d.kalip === 'sikisma').map((d) => d.id)).toEqual(DERSLER.some((d) => d.id === 'P15') ? ['P15'] : []);
    expect(DERSLER.filter((d) => d.kalip === 'ikili').map((d) => d.id)).toEqual(DERSLER.some((d) => d.id === 'P10') ? ['P10'] : []);
    expect(DERSLER.filter((d) => d.kalip === 'rejim').map((d) => d.id)).toEqual(DERSLER.some((d) => d.id === 'P09') ? ['P09'] : []);
  });

  it('C-P11 · P11 sabit adları eski iOS kipine ve sunucu-açar kuralına düşmez (P11-PLAN d2 §3 ders 9 · §4 S7 · K3)', () => {
    // iOS `SKKalipTpSlTur` kipi sabitlerden seçer: TP_SL_* → P01 kipi, FLAG_MS → P05 kipi; Server `p05IsaretDersiMi` = SERIES ∧ SYMS.
    const p11 = DERSLER.find((d) => d.id === 'P11')!;
    for (const ad of ['TP_SL_MIN', 'TP_SL_MAX', 'TP_SL_ADIM', 'TP_SL_VARSAYILAN', 'FLAG_MS', 'SERIES', 'SYMS']) expect([ad, p11.sabitler[ad]]).toEqual([ad, undefined]);
    expect(Object.keys(p11.sabitler).sort()).toEqual(['ATRN', 'AYNI_UCRET', 'FEE', 'IV', 'IVLER', 'N', 'RISK', 'SEMBOL', 'STOP_ADIM', 'STOP_MAX', 'STOP_MIN', 'STOP_VARSAYILAN', 'TP_KAT', 'YON']);
    expect(p11.sabitler.IVLER!.deger).toBe('1m,15m');
    expect(p11.sabitler.TP_KAT!.deger).toBe(2);
  });

  it('C-P12 · P12 sabit adları öteki kiplerin ayırt edici anahtarlarını taşımaz (P12-PLAN §3 ders 9 · DENETIM-P12-PLAN E4; TP_KAT ortak)', () => {
    const p12 = DERSLER.find((d) => d.id === 'P12')!;
    for (const ad of ['TP_SL_MIN', 'TP_SL_MAX', 'TP_SL_ADIM', 'TP_SL_VARSAYILAN', 'FLAG_MS', 'STOP_MIN', 'STOP_MAX', 'STOP_ADIM', 'STOP_VARSAYILAN', 'IVLER', 'SERIES', 'SYMS']) expect([ad, p12.sabitler[ad]]).toEqual([ad, undefined]);
    expect(Object.keys(p12.sabitler).sort()).toEqual(['ATRN', 'ELLE_KAPANIS', 'FEE', 'IV', 'N', 'RISK', 'SEMBOL', 'SL_ATR', 'TP_KAT', 'YON']);
    expect([p12.sabitler.SL_ATR!.deger, p12.sabitler.TP_KAT!.deger, p12.sabitler.ELLE_KAPANIS!.deger, p12.sabitler.IV!.deger]).toEqual([1, 2, 1, '15m']);
  });

  it('C-P14 · P14 sabitleri P14 kipine çözülür, P06 kipine düşmez (P14-PLAN d1 §3 ders 9 · §6 E4)', () => {
    // Kip tek kaynaktan: `zamanaYaymaKipi` (S-P14-E4). Eski iOS `SKYaymaKurulumu` P06 anahtarlarının hepsini ister → P14'te yok → iskelet.
    const p14 = DERSLER.find((d) => d.id === 'P14')!;
    for (const ad of P06_AYIRT_EDICI) expect([ad, p14.sabitler[ad]]).toEqual([ad, undefined]);
    expect(Object.keys(p14.sabitler).sort()).toEqual(['ADIMLAR', 'ALIM_BOLGESI', 'ARALIKLAR', 'BASLANGICLAR', 'BERABERE', 'CFG_AMOUNT', 'CFG_IV', 'CFG_N', 'CFG_SYM', 'FEE', 'GOSTERGE_PENCERE', 'HIZ_EGRISI', 'MIN_DOLUM', 'SEMBOLLER', 'TUTARLAR', 'YETIS_KAT']);
    expect(p14.sabitler.ARALIKLAR!.deger).toBe('1m,1h,1d'); // P14-PLAN §6 E3
    expect(p14.sabitler.CFG_IV!.deger).toBe('1d');
    expect(p14.sabitler.CFG_N!.deger).toBe(30);
    // E4 (c): her zamana-yayma dersi tek kipe çözülür.
    const kipler = Object.fromEntries(DERSLER.filter((d) => d.kalip === 'zamana-yayma').map((d) => [d.id, zamanaYaymaKipi(d.sabitler)]));
    expect(kipler).toEqual({ P06: 'p06', P14: 'p14' });
  });

  it('onay 272: P18 ders metni (başlık · vaat · 26 ⓘ · 7 cümle · soru · 3 seçenek · neden) onaylı baytta (tek mühür) → durumTr onaylı', () => {
    // `DENETIM-TR-ONAY-272.md` (başka göz, KARAR 81 c): 40 satır, 39 ONAY · 1 DÜZELT (`sonuc.tembelEsit` «kazanç değil» →
    // «turu kazanmadın»; EN aynı) → uygulandı. Mühür = sha256[:12] of JSON [[yer, metin], …] (Onay 225 biçimi; sonuç anahtarları sıralı).
    // `durum` `denetimli` KALIR: yayına geçiş ayrı karar (S-P18-3).
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    const p18 = DERSLER.find((d) => d.id === 'P18')!;
    const satirlar = (l: 'en' | 'tr') => {
      const m = p18.metin[l], q = p18.sorular![0]!;
      return [
        ['baslik', m.baslik], ['vaat', m.vaat], ...m.nasilCalisir.map((x, i) => [`nasilCalisir.${i}`, x]),
        ...Object.keys(m.sonucCumleleri!).sort().map((k) => [`sonuc.${k}`, m.sonucCumleleri![k]]),
        ['soru', q.soru[l]], ...q.secenekler.map((o) => [`secenek.${o.id}`, o.metin[l]]), ['neden', q.neden![l]],
      ];
    };
    expect([satirlar('tr').length, satirlar('en').length]).toEqual([40, 40]);
    expect([sha(JSON.stringify(satirlar('tr'))), sha(JSON.stringify(satirlar('en')))]).toEqual(['014f14bf79a4', 'd71665cd926b']);
    expect(p18.metin.tr.sonucCumleleri!.tembelEsit).toBe('Tembel seçimle eşitsin: turu kazanmadın.');
    expect([p18.durum, p18.durumTr]).toEqual(['denetimli', 'onayli']);
  });

  it('onay 225: P14 içeriği (başlık · vaat · 42 ⓘ · 33 cümle · soru · 2 seçenek · neden) + EPG8RZZC balonu TR + EN onaylı baytta (tek mühür)', () => {
    // `DENETIM-TR-ONAY-225.md` (başka göz): 82 satır, 78 ONAY · 4 DEĞİŞTİR (nasilCalisir[3] · [8] · tekBasinaKarYok · balon «yalnız»)
    // C-P14 iniş commit'inde uygulandı. Mühür = sha256[:12] of JSON [[yer, metin], …] (Onay 223 biçimi). `durumTr` S-P14-3'e dek `pending`.
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    const p14 = DERSLER.find((d) => d.id === 'P14')!;
    const balon = (kayitDosyasi as unknown as { kayitlar: { kod: string; balon: { kisa: Record<string, string> } }[] }).kayitlar.find((k) => k.kod === 'EPG8RZZC')!.balon.kisa;
    const satirlar = (l: 'en' | 'tr') => {
      const m = p14.metin[l], q = p14.sorular![0]!;
      return [
        ['baslik', m.baslik], ['vaat', m.vaat], ...m.nasilCalisir.map((x, i) => [`nasilCalisir.${i}`, x]),
        ...Object.keys(m.sonucCumleleri!).sort().map((k) => [`sonuc.${k}`, m.sonucCumleleri![k]]),
        ['soru', q.soru[l]], ...q.secenekler.map((o) => [`secenek.${o.id}`, o.metin[l]]), ['neden', q.neden![l]], ['balon.EPG8RZZC', balon[l]],
      ];
    };
    expect([satirlar('tr').length, satirlar('en').length]).toEqual([82, 82]);
    expect([sha(JSON.stringify(satirlar('tr'))), sha(JSON.stringify(satirlar('en')))]).toEqual(['ba1e0872cb14', 'f96915d1368e']);
    expect([p14.metin.tr.nasilCalisir[3], p14.metin.tr.nasilCalisir[8], p14.metin.tr.sonucCumleleri!.tekBasinaKarYok]).toEqual([
      'Son adım, kalan nakdin tamamını alır.',
      '60 günden az: gösterge yok, hızlı plan almaz.',
      'Yöntem tek başına kâr eklemez.',
    ]);
    expect(p14.durumTr).toBe('pending');
  });

  it('C-P15 · P15 sabitleri P03 değerleri + AKIS_PENCERESI; SYMS ⊆ LIQ_SYMS (zorunlu akış işçisi yalnız bu sembolleri dinler, P15-PLAN §3)', () => {
    const p15 = DERSLER.find((d) => d.id === 'P15')!;
    const p03 = DERSLER.find((d) => d.id === 'P03')!;
    expect(Object.keys(p15.sabitler).sort()).toEqual(['AKIS_PENCERESI', 'CALL_S', 'FEE', 'IV', 'M', 'N', 'ROUND', 'SIZE', 'SYMS']);
    for (const ad of ['FEE', 'IV', 'N', 'M', 'CALL_S', 'ROUND', 'SIZE', 'SYMS']) expect([ad, p15.sabitler[ad]!.deger]).toEqual([ad, p03.sabitler[ad]!.deger]);
    expect(p15.sabitler.AKIS_PENCERESI!.deger).toBe('kirilim-mumu');
    const syms = String(p15.sabitler.SYMS!.deger).split(',');
    for (const s of syms) expect([s, (LIQ_SYMS as readonly string[]).includes(s)]).toEqual([s, true]);
  });

  it.each(Object.keys(KALIP))('%s: kalıp §3.6 tablosundaki · kavram ve tür defterdeki', (id) => {
    const d = ders(id);
    // P12 iki kavramı birleştirir (TRAIN-ICERIK-PLANI-2026-10-26 §2: T067 + T203; pilot dosya adı ilkini taşır).
    const COK_KAVRAM: Record<string, string[]> = { P12: ['T067', 'T203'] };
    expect([d.kalip, d.kavramlar, d.tur]).toEqual([KALIP[id], COK_KAVRAM[id] ?? [KAVRAM[id][0]], KAVRAM[id][1]]);
  });

  it('tür ↔ soru biçimi: KARAR → karar anı · ALGI → tanıma/tahmin · BİLGİ → soru yok', () => {
    for (const d of DERSLER) {
      const bicimler = new Set(d.sorular.map((q) => q.bicim));
      if (d.tur === 'BILGI') expect([d.id, d.sorular.length]).toEqual([d.id, 0]);
      else expect([d.id, d.sorular.length > 0]).toEqual([d.id, true]);
      if (d.tur === 'KARAR') expect([d.id, [...bicimler]]).toEqual([d.id, ['karar-ani']]);
      if (d.tur === 'ALGI') for (const b of bicimler) expect(['tanima-turu', 'tahmin-turu']).toContain(b);
    }
  });

  it('soru kimlikleri ders içinde tekil; seçenek kimlikleri soru içinde tekil', () => {
    for (const d of DERSLER) {
      expect(new Set(d.sorular.map((q) => q.id)).size).toBe(d.sorular.length);
      for (const q of d.sorular) expect(new Set(q.secenekler.map((s) => s.id)).size).toBe(q.secenekler.length);
    }
  });
});

describe('İ3 · sabitler (pilottan aynen, kaynak izli)', () => {
  it('KARAR 3: dolumlu her derste FEE = 0.001 · UCT88WB1; dolumsuz P04, P09, P10, P16, P17 ve P18 ücretsiz', () => {
    // P09 rejim okuması, P10 korelasyon tahmini, P16 itki yolu okuması, P17 bölge kabul/ret okuması ve P18 birikimli fark okuması dolum değildir (TRAIN-ICERIK-PLANI-2026-10-26 :87 «P17, P09, P16 ve P10 hariç»; P16-PLAN §3 · P17-PLAN §3 · P18-PLAN §2.1 :79: FEE/SIZE yok).
    for (const d of DERSLER) {
      if (d.id === 'P04' || d.id === 'P09' || d.id === 'P10' || d.id === 'P16' || d.id === 'P17' || d.id === 'P18') expect(d.sabitler.FEE).toBeUndefined();
      else expect([d.id, d.sabitler.FEE]).toEqual([d.id, { deger: 0.001, kaynakIzi: 'UCT88WB1' }]);
    }
  });

  it('ATR periyodu varsa 14 ve AT5HM347 (KARAR 34: tanım Wilder, sabit değişmez)', () => {
    // Ad, dersi okuyan kalıbınkidir (`ATRN`; tasfiye kalıbı `ATR_N` — orkestra 10-02: içerik kalıp adına hizalanır).
    const atrli = DERSLER.filter((d) => d.sabitler.ATRN ?? d.sabitler.ATR_N);
    expect(atrli.map((d) => d.id)).toEqual(expect.arrayContaining(['P01', 'P02', 'P04', 'P05', 'P08', 'P09']));
    for (const d of atrli) expect([d.id, d.sabitler.ATRN ?? d.sabitler.ATR_N]).toEqual([d.id, { deger: 14, kaynakIzi: 'AT5HM347' }]);
  });

  it('KARAR 6–7: P01 · P02 · P03 · P05 · P09 15 dakikalık mum', () => {
    for (const id of ['P01', 'P02', 'P03', 'P05', 'P09']) expect([id, ders(id).sabitler.IV?.deger]).toEqual([id, '15m']);
  });
});

describe('İ4 · manifest (D3 · D4 · D8)', () => {
  const m = ic.manifest;

  it('yol başına 2–3 ders; yollu her ders tek yolda; kapanış yolun içinde; sıra 1…n', () => {
    const hepsi = m.yollar.flatMap((y) => y.dersler);
    // P09-PLAN §4 S5 · P10-PLAN §4 S9 · P11-PLAN §4 S10 · P12-PLAN §4 S10 · P14-PLAN §4 S8 · P15-PLAN §4 S9 · P16-PLAN §4 S10 · P17-PLAN §4 S11 · P18-PLAN §4 S12: P09, P10, P11, P12, P14, P15, P16, P17 ve P18 yolsuz (`yol: null`, LESSONS'ta serbest); yol yerleşimi P17 ile ayrı karar (KUYRUK).
    expect(hepsi.sort()).toEqual(DERSLER.filter((d) => d.yol !== null).map((d) => d.id).sort());
    // KARAR 174 (2026-11-19): P09–P18 yollara atandı (P13 dosyası yok, #131) → yolsuz ders yok.
    expect(DERSLER.filter((d) => d.yol === null).map((d) => d.id).sort()).toEqual([]);
    expect(m.yollar.map((y) => y.sira)).toEqual(m.yollar.map((_, i) => i + 1));
    for (const y of m.yollar) {
      expect([y.id, y.dersler.length >= 2 && y.dersler.length <= 3]).toEqual([y.id, true]);
      expect(y.dersler).toContain(y.kapanis);
    }
  });

  it('kapanış seferi oyuncu kararıyla biten bir sefer (BİLGİ dersi kapanış olamaz)', () => {
    for (const y of m.yollar) expect([y.id, ders(y.kapanis).tur]).not.toEqual([y.id, 'BILGI']);
  });

  it('ustalık bugün 0 ders (D4 → çip kapalı); ön koşulu var olan bir yol (KARAR 15 · 174)', () => {
    expect(m.ustalik.dersler).toEqual([]);
    // KARAR 174: `onKosul` `spot-yolu` kalır; «son yol» varsayımı «var olan yol» oldu.
    expect(m.yollar.map((y) => y.id)).toContain(m.ustalik.onKosul);
    expect(m.ustalik.onKosul).toBe('spot-yolu');
  });

  it('rozet yok (KARAR 35: sayı/rozet tabloda, bugün null)', () => {
    for (const y of m.yollar) expect([y.id, y.rozetId]).toEqual([y.id, null]);
  });
});

describe('İ5 · dil: M0 satırları ve örnek adları ürüne geçmez', () => {
  // M0/build/frags.js:60-61 — "örnek" adlar (dosyanın kendi notu, :58); §1.6.
  const M0_ADLARI = [
    'Foundations', 'Statistics', 'Risk & Sizing', 'Market Structure', 'Strategy', 'Psychology', 'Masterclass',
    'What a candle says', 'Timeframes: 1 min to 1 week', 'Order types: market, limit, stop', 'Fees, slippage, funding, borrow',
    'Standard deviation — volatility is a number', 'Mean, median and the fat tail', 'Correlation: BTC, ETH, SOL',
    'Position sizing: risk per trade', 'Liquidation math', 'Support, resistance, ranges', 'Mean reversion vs momentum',
    'Revenge trading and the Still Hand', 'Funding-rate cycles', 'Liquidation cascades',
  ].map((s) => s.toLowerCase());
  const YASAK = /\bquiz\b|train streak|read it here|simulat|coming soon|yakında|\+\s*\d+\s*gold|\d+\s*gold\b|\bdemo\b/i;

  it('ders başlıkları ve yol adları M0 örnek adı değil', () => {
    const adlar = [
      ...DERSLER.flatMap((d) => [d.metin.en.baslik, d.metin.tr.baslik]),
      ...ic.manifest.yollar.flatMap((y) => [y.ad.en, y.ad.tr]),
    ];
    for (const a of adlar) expect([a, M0_ADLARI.includes(a.toLowerCase())]).toEqual([a, false]);
  });

  it('hiçbir oyuncu metninde quiz / TRAIN STREAK / read it here / gold sayısı / simulat / coming soon yok', () => {
    const ihlal = DERSLER.flatMap(metinler).filter(([, s]) => YASAK.test(s));
    const yol = ic.manifest.yollar.flatMap((y) => [y.ad.en, y.ad.tr]).filter((s) => YASAK.test(s));
    expect([...ihlal, ...yol]).toEqual([]);
  });

  it('VAKUM: yasak desen gerçekten yakalıyor', () => {
    for (const s of ['quiz at the end', 'TRAIN STREAK', '+25 gold on a pass', 'simulated', 'coming soon', '40 gold']) expect(YASAK.test(s)).toBe(true);
    expect(YASAK.test('Gold · counts for the season')).toBe(false);
  });
});

describe('İ6 · i18n train grubu', () => {
  const oku = (dil: string) => JSON.parse(fs.readFileSync(path.join(KOK, `src/content/sk/i18n/${dil}/train.json`), 'utf8')) as Record<string, string>;
  const en = oku('en');
  const tr = oku('tr');

  it('EN = TR anahtar kümesi; manifest kaynağı Server, yön Server → iOS (EL-KITABI «i18n yönü»)', () => {
    expect(Object.keys(tr).sort()).toEqual(Object.keys(en).sort());
    const i18n = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8')).i18n;
    expect(i18n.kaynak).toMatch(/^Server src\/content\/sk\/i18n\//);
    expect(i18n.yon).toMatch(/^Server → iOS/);
    expect(i18n).not.toHaveProperty('serverDogumlu'); // eski tohumun atlama listesi; artık her grup Server'da doğar
    expect(i18n.grup.train).toBe(Object.keys(en).length);
  });

  it('her uç hata kodunun (§3.4) ve her ders türünün tek satırı var', () => {
    for (const kod of Object.keys(TRAIN_HATA_HTTP)) expect([kod, typeof en[`hata.${kod}`]]).toEqual([kod, 'string']);
    for (const t of DERS_TURLERI) expect([t, typeof en[`kart.tur.${t}`]]).toEqual([t, 'string']);
  });

  it('D9: tek seri — Daily Streak; kanonik ad iki dilde aynı (KARAR 60)', () => {
    // KARAR 60 (a)(b): rolün adı her yüzeyde Daily Streak, EN = TR. ⓘ `bar.streak` TR başlığı
    // ("Günlük Seri") aynı karara RC2 D2 diliminde çekilir; o gelince bu satır başlıkla da eşlenir.
    // 2026-11-02 (orkestra): TR bayt büyük harfle yazılır — iOS `.textCase(.uppercase)` TR yerelinde «Daily» → «DAİLY»
    // yapıyordu (İngilizce ad, KARAR 60). Kardeş iOS `purchase.path.dayStreak` TR zaten «DAILY STREAK» (onaylı bayt;
    // `Localization/tr.lproj/Localizable.strings`) → yeni bayt değil; mühür kardeşle aynı. Ad iki dilde aynı (harf
    // büyüklüğü dışında).
    expect(en['etiket.seri']).toBe('Daily Streak');
    expect(tr['etiket.seri']).toBe('DAILY STREAK');
    expect(createHash('sha256').update(tr['etiket.seri']!, 'utf8').digest('hex').slice(0, 12)).toBe('202606c6a95b');
    expect(tr['etiket.seri']).toBe(en['etiket.seri']!.toLocaleUpperCase('en-US')); // noktasız I: TR yerel büyütmesi değil
    const tum = [...Object.values(en), ...Object.values(tr)].join('\n');
    expect(/TRAIN STREAK|\bQUIZ\b/i.test(tum)).toBe(false);
  });
});

describe('İ7 · kaynak izi ↔ ders JSON (dosya:satır)', () => {
  it('her (kod, ders) çiftinin kullanım satırı ders dosyasını ve o kodlu ilk sabitin gerçek satırını gösterir', () => {
    const ihlal: string[] = [];
    for (const d of DERSLER) {
      const dosya = `Server/src/content/sk/train/dersler/${d.id.toLowerCase()}.json`;
      const satirlar = fs.readFileSync(path.join(KOK, dosya.slice('Server/'.length)), 'utf8').split('\n');
      const ilk = new Map<string, number>();
      for (const [ad, s] of Object.entries(d.sabitler)) {
        if (ilk.has(s.kaynakIzi)) continue;
        const n = satirlar.findIndex((l) => new RegExp(`^\\s*"${ad}": \\{ "deger"`).test(l));
        if (n < 0) ihlal.push(`${d.id}.${ad}: dosyada tek satır biçiminde yok`);
        ilk.set(s.kaynakIzi, n + 1);
      }
      for (const [kod, satir] of ilk) {
        const u = kayit(kod).kullanim.filter((x) => x.dosya === dosya);
        if (u.length !== 1) ihlal.push(`${kod} → ${dosya}: ${u.length} satır (1 olmalı)`);
        else if (u[0].satir !== satir) ihlal.push(`${kod} → ${dosya}: satır ${u[0].satir} ≠ gerçek ${satir}`);
      }
    }
    expect(ihlal).toEqual([]);
  });

  it('kayıtta ders dosyasını gösterip artık o kodu taşımayan bayat satır yok', () => {
    const bayat: string[] = [];
    for (const k of KAYIT) {
      for (const u of k.kullanim ?? []) {
        const m = u.dosya?.match(/^Server\/src\/content\/sk\/train\/dersler\/(p\d+)\.json$/);
        if (!m) continue;
        const d = ic.dersler.get(m[1].toUpperCase());
        if (!d || !Object.values(d.sabitler).some((s) => s.kaynakIzi === k.kod)) bayat.push(`${k.kod} → ${u.dosya}`);
      }
    }
    expect(bayat).toEqual([]);
  });
});

describe('İ8 · kaynak izi kapanışları (TS-3)', () => {
  it('SZQRR08T: P02 sinyali işlem açmaz, bekler → UYUSMUYOR değil; karar satırı KARAR 12 + 14', () => {
    const k = kayit('SZQRR08T');
    expect(k.durum).toBe('READER_KARARI');
    expect(k.kaynak.karar_satiri).toMatch(/KARAR 12/);
    expect(k.kaynak.karar_satiri).toMatch(/KARAR 14/);
  });

  it('EOH8K4VS: karar satırı KARAR 32 (b) + KARAR 35', () => {
    const k = kayit('EOH8K4VS');
    expect(k.durum).toBe('READER_KARARI');
    expect(k.kaynak.karar_satiri).toMatch(/KARAR 32/);
    expect(k.kaynak.karar_satiri).toMatch(/KARAR 35/);
  });

  it('AT5HM347: KARAR 34 karar satırı; ürün ATR\'si Wilder (atr.ts) → DOGRULANDI', () => {
    const k = kayit('AT5HM347');
    expect(k.kaynak.karar_satiri).toMatch(/KARAR 34/);
    expect(k.durum).toBe('DOGRULANDI');
    expect(k.kullanim.some((u) => u.dosya === 'Server/src/features/sk-train/atr.ts')).toBe(true);
  });

  it('altı kodsuz gold kaynağı kayıtta: değerler aynen, karar satırı yok (ODUL-TABLOSU-NOTU §7)', () => {
    const BEKLENEN: Record<string, string> = {
      'seri-tas-odulleri': 'growth.rules.ts',
      'sk-gorev-gold-miktarlari': 'growth.rules.ts',
      'ilk-strike-gold': 'sk.config.ts',
      'davet-gold': 'sk.config.ts',
      'lfk-gold-not-ve-dusme': 'lfa.rules.ts',
      'merge-fall-gold': 'merge-fall.rules.ts',
    };
    for (const [anahtar, dosya] of Object.entries(BEKLENEN)) {
      const k = KAYIT.find((x) => x.anahtar === anahtar);
      expect([anahtar, k?.durum, k?.kaynak.karar_satiri]).toEqual([anahtar, 'DOGRULANAMADI', null]);
      expect(k!.kod.startsWith('EO')).toBe(true);
      expect(k!.kullanim.some((u) => u.dosya.endsWith(dosya))).toBe(true);
    }
  });

  it('kayıttaki değerler koddakiyle aynı (aynen; DEMO sayı değişmedi)', () => {
    const oku = (p: string) => fs.readFileSync(path.join(KOK, p), 'utf8');
    expect(oku('src/features/sk-ilerleme/growth.rules.ts')).toMatch(/goal: 10, gold: 60[\s\S]*gold: 120[\s\S]*gold: 40[\s\S]*gold: 30[\s\S]*gold: 50[\s\S]*gold: 45/);
    expect(oku('src/features/sk-cekirdek/sk.config.ts')).toMatch(/rewardGold: \{ win: 50, loss: 25 \}/);
    expect(oku('src/features/sk-cekirdek/sk.config.ts')).toMatch(/inviterGold: 100, inviteeGold: 100/);
    expect(oku('src/features/sk-arena/lfa.rules.ts')).toMatch(/GRADE_GOLD: Record<LfaGrade, number> = \{ S: 20, A: 10, B: 5, C: 2 \}/);
    expect(oku('src/features/sk-arena/merge-fall.rules.ts')).toMatch(/goldPerPoints: 400,\s*goldCap: 25/);
  });
});

describe('İ9 · nöbetler gerçek depoda yeşil', () => {
  it.each(['tools/nobet/sk_train_icerik_guard.py', 'tools/nobet/sk_i18n_parite_guard.py'])('%s → 0', (nobet) => {
    const r = spawnSync('python3', [path.join(KOK, nobet)], { encoding: 'utf8' });
    expect({ cikis: r.status, stderr: r.stderr }).toEqual({ cikis: 0, stderr: '' });
  });

  it('train nöbeti 17 dersi gerçekten denetledi (ders 0 yeşili değil)', () => {
    const r = spawnSync('python3', [path.join(KOK, 'tools/nobet/sk_train_icerik_guard.py')], { encoding: 'utf8' });
    expect(r.stdout).toContain('ders 17 (taslak 0 · denetimli 8 · yayinda 9) · yol 6');
  });
});

// ═══ KARAR 174 · P09–P18 yol ataması: atama bugünkü oyuncu merdivenini değiştirmez ═══
import { oyuncuYolu, yolListelenirMi } from '../../src/features/sk-train/icerik.yukleyici';
import { ustalikDurumu, yolMerdiveni } from '../../src/features/sk-train/ilerleme.service';

describe('KARAR 174 · yol ataması ve görünürlük', () => {
  const icK = trainIcerigiOku();
  const bosIz = { biten: new Map<string, number>(), acik: new Set<string>() };

  it('manifest: dört yeni/var yol KARAR 174 tablosuyla birebir', () => {
    const y = Object.fromEntries(icK.manifest.yollar.map((x) => [x.id, { sira: x.sira, dersler: x.dersler, kapanis: x.kapanis }]));
    expect(y['spot-yolu']).toEqual({ sira: 3, dersler: ['P07', 'P06', 'P14'], kapanis: 'P06' });
    expect(y['disiplin-yolu']).toEqual({ sira: 4, dersler: ['P11', 'P12'], kapanis: 'P12' });
    expect(y['baglam-yolu']).toEqual({ sira: 5, dersler: ['P09', 'P10', 'P17'], kapanis: 'P17' });
    expect(y['akis-yolu']).toEqual({ sira: 6, dersler: ['P18', 'P16', 'P15'], kapanis: 'P15' });
  });

  it('kapanışı yayında olmayan yol listelenmez; listelenmeyen yolun dersi oyuncu için yolsuz', () => {
    expect(['risk-yolu', 'giris-yolu', 'spot-yolu'].every((id) => yolListelenirMi(icK, id))).toBe(true);
    expect(['disiplin-yolu', 'baglam-yolu', 'akis-yolu'].some((id) => yolListelenirMi(icK, id))).toBe(false);
    expect(oyuncuYolu(icK, 'baglam-yolu')).toBeNull(); // P09 kartı bugünkü gibi yolsuz
    expect(oyuncuYolu(icK, 'spot-yolu')).toBe('spot-yolu');
    expect(oyuncuYolu(icK, null)).toBeNull();
  });

  it('oyuncu merdiveni bugün DEĞİŞMEZ: yalnız risk · giriş · spot, dersleri yalnız yayındakiler', () => {
    const ust = ustalikDurumu(icK, bosIz, 'en');
    const yollar = yolMerdiveni(icK, bosIz, 'en', ust, new Map());
    expect(yollar.map((y) => [y.id, y.dersler.map((d) => d.id)])).toEqual([
      ['risk-yolu', ['P01', 'P08', 'P02']],
      ['giris-yolu', ['P04', 'P05', 'P03']],
      ['spot-yolu', ['P07', 'P06']],
    ]);
  });
});

describe('İ6 · #129 KARAR 174 bağlantı satırları: listelenmeyen yol oyuncuya gitmez (denetçi-2 RET fe8f28a2 · H3–H6)', () => {
  // Dört bağlantı satırı DB testlerinde fikstürsüz (denetçi: P09 hâlini kuran fikstür yok); her biri
  // ham `yol`a dönerse burada kırmızı. Yorumlar atılır ki yorumdaki eski satır geçmesin.
  const kaynak = (f: string) =>
    fs.readFileSync(path.join(__dirname, '../../src/features/sk-train', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const govde = (metin: string, bas: string) => {
    const i = metin.indexOf(bas);
    expect(i).toBeGreaterThan(-1);
    return metin.slice(i, metin.indexOf('\n}\n', i));
  };

  it('H3 + H4 · bugünün dersi: yedek seçim ve kart `oyuncuYolu` ile (ham `d.yol === null` / ham kart yok)', () => {
    const g = govde(kaynak('ilerleme.service.ts'), 'async function bugununDersi(');
    expect(g).toMatch(/d\.durum === 'yayinda' && oyuncuYolu\(icerik, d\.yol\) === null/);
    expect(g).not.toMatch(/d\.yol === null/);
    expect(g).toMatch(/dersKarti\(\{ \.\.\.d, yol: oyuncuYolu\(icerik, d\.yol\) \}/);
    expect(g).not.toMatch(/dersKarti\(d,/);
  });

  it('H5 + H6 · tur kartı `yol` alanı ve `?yol=` süzgeci `oyuncuYolu` ile', () => {
    const t = kaynak('tur.service.ts');
    expect(t).toMatch(/yol: oyuncuYolu\(this\.o\.icerik\(\), ders\.yol\)/);
    expect(t).not.toMatch(/yol: ders\.yol\b/);
    expect(t).toMatch(/\.filter\(\(d\) => !yol \|\| oyuncuYolu\(this\.o\.icerik\(\), d\.yol\) === yol\)/);
    expect(t).not.toMatch(/d\.yol === yol/);
  });

  // #550: p09 tur kuralı cümlesi motora uyar (sefer = 1 tur; kilitliyse yer açılmaz) — eski «yer açar» cümlesi geri gelmesin.
  it('p09 tur kuralı cümlesi (#550): yeni söz birebir var, eski «yer açar» yok', () => {
    const ham = fs.readFileSync(path.join(KOK, 'src/content/sk/train/dersler/p09.json'), 'utf8');
    expect(ham).toContain('A round is 3 reads; scored ones still count.');
    expect(ham).toContain('Bir tur 3 okumadır; puanlanan okuma da sayılır.');
    expect(ham).not.toContain('frees a slot');
    expect(ham).not.toContain('Puanlanan okuma yer açar');
  });

});
