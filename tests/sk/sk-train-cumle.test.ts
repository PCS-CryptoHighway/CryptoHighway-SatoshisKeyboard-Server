/**
 * Blok 533 · Train sonuç cümlesi kurucusu (KARAR 10) + P03 karnesi — DB'siz.
 * Sözleşme: kurucunun her satırı ders JSON'unda İKİ dilde var ve `degerler` anahtarları
 * şablonun `{{…}}` tutucularıyla birebir (istemci yalnız biçimler). Dallar pilot `sentence`/`cumle`.
 */
import p01 from '../../src/content/sk/train/dersler/p01.json';
import p02 from '../../src/content/sk/train/dersler/p02.json';
import p03 from '../../src/content/sk/train/dersler/p03.json';
import p04 from '../../src/content/sk/train/dersler/p04.json';
import p05 from '../../src/content/sk/train/dersler/p05.json';
import { cagriKarnesi } from '../../src/features/sk-train/kalip/cagri';
import {
  bolgeCumleSatirlari,
  p01Cumleleri,
  p02BitisSatirlari,
  p02Cumleleri,
  p03Cumleleri,
  p05Cumleleri,
  sablonTutuculari,
  type CumleSatiri,
  type P01CumleGirdisi,
  type P02CumleGirdisi,
  type P05CumleGirdisi,
} from '../../src/features/sk-train/sonuc.cumlesi';
import { CumleSatiriSemasi, DersDetayDtoSemasi, SeferDtoSemasi } from '../../src/features/sk-train/train.schema';

type Ders = { metin: { en: { sonucCumleleri: Record<string, string> }; tr: { sonucCumleleri: Record<string, string> } } };
const anahtarlar = (c: CumleSatiri[]) => c.map((x) => x.anahtar);

/** Her satır şemaya uyar, iki dilde şablonu var ve tutucular değer anahtarlarıyla birebir. */
function sozlesme(ders: Ders, satirlar: CumleSatiri[]) {
  expect(satirlar.length).toBeGreaterThan(0);
  for (const s of satirlar) {
    CumleSatiriSemasi.parse(s);
    for (const dil of ['en', 'tr'] as const) {
      const sablon = ders.metin[dil].sonucCumleleri[s.anahtar];
      expect({ dil, anahtar: s.anahtar, var: typeof sablon }).toEqual({ dil, anahtar: s.anahtar, var: 'string' });
      expect({ anahtar: s.anahtar, dil, t: sablonTutuculari(sablon!) }).toEqual({ anahtar: s.anahtar, dil, t: Object.keys(s.degerler).sort() });
    }
  }
}

const P01_TABAN: P01CumleGirdisi = { n: 10, w: 6, l: 4, tp: 6, netP1x: 1200, ucretP1x: 900, aw: 4000, al: -5000, be: 5 / 9, beNo: false, hr: 0.6 };

describe('Blok 533 · P01 cümlesi (pilot sentence P01:548-566)', () => {
  it.each([
    ['hicKazanc', { w: 0, l: 10, tp: 0, aw: null, al: -5000 }, ['hicKazanc', 'netToplam', 'hepsiSl', 'tpHicGelmedi']],
    ['hepsiKazanc', { w: 10, l: 0, tp: 10, aw: 3000, al: null }, ['hepsiKazanc', 'netToplam', 'hepsiTp', 'slHicGelmedi']],
    ['çoğu kazanç toplam eksi', { w: 7, l: 3, netP1x: -10 }, ['cogunKazancToplamEksi', 'netToplam', 'ortalamalar', 'basaBasGerekli', 'seninIsabetin']],
    ['çoğu kayıp toplam artı', { w: 3, l: 7, netP1x: 10 }, ['cogunKayipToplamArti', 'netToplam', 'ortalamalar', 'basaBasGerekli', 'seninIsabetin']],
    ['karışık', {}, ['karisik', 'netToplam', 'ortalamalar', 'basaBasGerekli', 'seninIsabetin']],
    ['başa baş yok (TP ücretle eksi)', { aw: -20, beNo: true, be: null }, ['karisik', 'netToplam', 'tpBileEksi', 'basaBasYok', 'tpSayisi']],
  ])('%s', (_ad, ek, beklenen) => {
    const c = p01Cumleleri({ ...P01_TABAN, ...ek } as P01CumleGirdisi);
    expect(anahtarlar(c)).toEqual(beklenen);
    sozlesme(p01 as Ders, c);
  });
  it('net toplam işaretli, ücret eksi; isabet oranı yüzde tamsayı', () => {
    const c = p01Cumleleri(P01_TABAN);
    expect(c[1]!.degerler).toEqual({ net: { tur: 'para', deger: 1200, ondalik: 2 }, fee: { tur: 'para', deger: -900, ondalik: 2 } });
    expect(c.find((x) => x.anahtar === 'seninIsabetin')!.degerler.hr).toEqual({ tur: 'yuzde', deger: 60, ondalik: 0 });
    expect(c.find((x) => x.anahtar === 'basaBasGerekli')!.degerler.be!.deger).toBeCloseTo(55.5556, 3);
  });
});

const P02_TABAN: P02CumleGirdisi = {
  durum: 'BITTI', n: 30, sabitRisk: false, riskMin: 1, riskOrt: 2.5, kayipSerisi: 3, kayipSerisiBaslangicP1x: 1_100_000, dususDipP1x: 900_000,
  enDerinDususYuzde: 18.2, geriCikisYuzde: 22.3, simdiGeriCikisYuzde: 0, ucretP1x: 4567, ikiKayipSonrasiN: 4, ikiKayipSonrasiRisk: 4, digerRisk: 2,
};

describe('Blok 533 · P02 cümlesi (pilot sentence P02:415-442)', () => {
  it('bitti · geri çıktı · ücret · 2+ kayıp sonrası risk artışı', () => {
    const c = p02Cumleleri(P02_TABAN, 1.2);
    expect(anahtarlar(c)).toEqual(['tamamOrtalamaRisk', 'enDerinDusus', 'geriCikis', 'geriCiktin', 'ucretler', 'kayipSonrasiRisk', 'digerIslemler']);
    expect(c[1]!.degerler.dd).toEqual({ tur: 'yuzdeIsaretli', deger: -18.2, ondalik: 1 });
    sozlesme(p02 as Ders, c);
  });
  it('iflas · art arda kayıp · sabit risk · ücretsiz · artış eşiği altında', () => {
    const c = p02Cumleleri({ ...P02_TABAN, durum: 'IFLAS', sabitRisk: true, simdiGeriCikisYuzde: 40, ucretP1x: 0, ikiKayipSonrasiRisk: 2.4 }, 1.2);
    expect(anahtarlar(c)).toEqual(['riskHerIslem', 'kayipSerisi', 'tepeyeDonus']);
    expect(c[0]!.degerler.r!.deger).toBe(1); // pilot: sabit riskte rmin
    expect(c[2]!.degerler.need!.deger).toBe(22.3); // pilot s.need = dipten tepeye
    sozlesme(p02 as Ders, c);
  });
  it('iflas · tek kayıp serisi → düşüş satırı; bitmedi (geri çıkış sürüyor) → geriCiktin yok', () => {
    expect(anahtarlar(p02Cumleleri({ ...P02_TABAN, durum: 'IFLAS', kayipSerisi: 1 }, 1.2)).slice(0, 3)).toEqual(['riskOrtalama', 'dusus', 'tepeyeDonus']);
    expect(anahtarlar(p02Cumleleri({ ...P02_TABAN, simdiGeriCikisYuzde: 0.5, sabitRisk: true }, 1.2))).not.toContain('geriCiktin');
    sozlesme(p02 as Ders, p02Cumleleri({ ...P02_TABAN, durum: 'IFLAS', kayipSerisi: 1 }, 1.2));
  });
  it('bitiş satırı: iflas · düşük düşüşle bitti · bitti · açık', () => {
    expect(anahtarlar(p02BitisSatirlari({ durum: 'IFLAS', dusukDusus: false }, 1_000_000))).toEqual(['seferIflas', 'seferBurada']);
    expect(anahtarlar(p02BitisSatirlari({ durum: 'BITTI', dusukDusus: true }, 1_000_000))).toEqual(['seferTamamIcinde']);
    expect(anahtarlar(p02BitisSatirlari({ durum: 'BITTI', dusukDusus: false }, 1_000_000))).toEqual(['seferTamam']);
    expect(p02BitisSatirlari({ durum: 'ACIK', dusukDusus: false }, 1_000_000)).toEqual([]);
    sozlesme(p02 as Ders, [...p02BitisSatirlari({ durum: 'IFLAS', dusukDusus: false }, 1_000_000), ...p02BitisSatirlari({ durum: 'BITTI', dusukDusus: true }, 1)]);
  });
});

// P03 karne turları (cagri `bitir` sonucu alt kümesi).
const cagri = (secim: string, o: { tuttu: boolean; islem?: boolean; net?: number; dogrulandi?: boolean; cf?: number }) => ({
  durum: secim === 'YOK' ? 'KACIRILDI_GECERLI' : 'KAPANDI',
  netP1x: o.islem ? o.net ?? 0 : 0,
  sonuc: {
    secim, tuttu: o.tuttu, islem: !!o.islem, dogrulandi: o.dogrulandi ?? null, brutP1x: o.islem ? (o.net ?? 0) + 200 : null,
    netP1x: o.islem ? o.net ?? 0 : null, ucretGirisP1x: o.islem ? 100 : 0, ucretCikisP1x: o.islem ? 100 : 0, karsiOlgu: { netP1x: o.cf ?? 0 },
  },
}) as const;

describe('Blok 533 · P03 karnesi + cümlesi (pilot stats/sentence P03:644, :810-823)', () => {
  const turlar = [
    cagri('GIR', { tuttu: false, islem: true, net: -300 }),
    cagri('GIR', { tuttu: true, islem: true, net: 500 }),
    cagri('BEKLE', { tuttu: false, dogrulandi: false }),
    cagri('GEC', { tuttu: true, cf: 450 }),
    cagri('YOK', { tuttu: false, cf: -250 }),
    { durum: 'VOID', netP1x: null, ucretP1x: 100, sonuc: { void: 'gap' } },
  ] as const;
  const k = cagriKarnesi(turlar as never);
  it('seçime göre toplam · şartın durdurduğu · bırakılan karşı olgu · VOID ayrı', () => {
    expect(k.secimler.GIR).toEqual({ n: 2, tuttu: 1, geriDondu: 1, islem: 2, brutP1x: 600, netP1x: 200, ucretP1x: 400 });
    expect(k.secimler.BEKLE).toEqual({ n: 1, tuttu: 0, geriDondu: 1, islem: 0, brutP1x: null, netP1x: null, ucretP1x: 0 });
    expect({ kirilim: k.kirilim, tuttu: k.tuttu, geriDondu: k.geriDondu, net: k.netP1x, ucret: k.ucretP1x, brut: k.brutP1x }).toEqual({ kirilim: 5, tuttu: 2, geriDondu: 3, net: 200, ucret: 400, brut: 600 });
    expect(k.bekleEngel).toEqual({ n: 1, geriDondu: 1 });
    expect(k.birakilan).toEqual({ n: 2, tuttu: 1, karsiOlguNetP1x: 200 });
    expect(k.void).toEqual({ n: 1, ucretP1x: 100 });
  });
  const g = (kk: typeof k) => ({ GIR: kk.secimler.GIR, BEKLE: kk.secimler.BEKLE, kirilim: kk.kirilim, tuttu: kk.tuttu, ucretP1x: kk.ucretP1x, bekleEngel: kk.bekleEngel, birakilan: kk.birakilan });
  it('≥2 hemen gir dalı', () => {
    const c = p03Cumleleri(g(k));
    expect(anahtarlar(c)).toEqual(['hemenGirdin', 'hemenGeriDondu', 'hemenNet', 'turTuttu', 'odenenUcret']);
    expect(c[3]!.degerler).toEqual({ h: { tur: 'sayi', deger: 2, ondalik: 0 }, d: { tur: 'sayi', deger: 5, ondalik: 0 } });
    sozlesme(p03 as Ders, c);
  });
  it('≥2 bekle dalı (işlemsiz net null → «—») ve bıraktın dalı', () => {
    const bekle = cagriKarnesi([cagri('BEKLE', { tuttu: false, dogrulandi: false }), cagri('BEKLE', { tuttu: true, dogrulandi: false })] as never);
    const c = p03Cumleleri(g(bekle));
    expect(anahtarlar(c)).toEqual(['bekledin', 'sartGecirdi', 'sartGecenNet', 'sartDurdurdu', 'durdurulanGeriDondu', 'turTuttu', 'odenenUcret']);
    expect(c[2]!.degerler.net!.deger).toBeNull();
    sozlesme(p03 as Ders, c);
    const birak = cagriKarnesi([cagri('GEC', { tuttu: true, cf: 10 })] as never);
    const c2 = p03Cumleleri(g(birak));
    expect(anahtarlar(c2)).toEqual(['biraktin', 'birakilanTuttu', 'girseydin', 'turTuttu', 'odenenUcret']);
    sozlesme(p03 as Ders, c2);
  });
});

describe('Blok 533 · P04 dal satırları (bolgeCumleleri → p04.json)', () => {
  it.each([
    [{ tip: 'ince', sayi: 3, tutmayan: 2 }, ['ince', 'inceTutmadi', 'alandaDoner']],
    [{ tip: 'uzak', sayi: 2 }, ['uzak', 'uzakGelmedi', 'sinanincaPuan']],
    [{ tip: 'kalin', sayi: 2, tutan: 1 }, ['kalin', 'kalinKolay', 'kalinKenar', 'kalinBasardi']],
    [{ tip: 'donus', tutanDonuslu: 2, donuslu: 3, tutanBos: 0, bos: 2 }, ['donuslu', 'bosAlan']],
    [{ tip: 'ozet', tutan: 1, sinanan: 3, cizilen: 5 }, ['tutanSinanan', 'cizilenUlasilan']],
  ] as const)('%o', (girdi, beklenen) => {
    const c = bolgeCumleSatirlari([girdi]);
    expect(anahtarlar(c)).toEqual(beklenen);
    sozlesme(p04 as Ders, c);
  });
});

const P05_TABAN: P05CumleGirdisi = {
  n: 3, past: 0.83, delay: 412.4, ucretP1x: 600, feeR: 0.12,
  early: { n: 2, win: 1, R: 0.25, stop: 1.1 }, late: { n: 1, win: 0, R: -1, stop: 2.4 },
};

describe('Blok 533 · P05 cümlesi (pilot cumle P05:461-476)', () => {
  it('yakın + kovalama iki grup', () => {
    const c = p05Cumleleri(P05_TABAN);
    expect(anahtarlar(c)).toEqual(['gecikme', 'isaretOtesi', 'yakinYesil', 'yakinR', 'kovalamaYesil', 'kovalamaR', 'ucret']);
    expect(c[0]!.degerler.d).toEqual({ tur: 'sure', deger: 412_400, ondalik: 0 });
    sozlesme(p05 as Ders, c);
  });
  it.each([
    ['hepsi yakın', { early: { n: 3, win: 2, R: 0.4, stop: 1 }, late: { n: 0, win: 0, R: null, stop: null } }, 'hepsiYakin'],
    ['hepsi kovalama', { early: { n: 0, win: 0, R: null, stop: null }, late: { n: 3, win: 0, R: -0.9, stop: 2 } }, 'hepsiKovalama'],
  ])('%s', (_ad, ek, ilk) => {
    const c = p05Cumleleri({ ...P05_TABAN, ...ek });
    expect(anahtarlar(c)).toEqual(['gecikme', 'isaretOtesi', ilk, 'tekGrupYesil', 'tekGrupR', 'ucret']);
    expect(c[3]!.degerler.n!.deger).toBe(3);
    sozlesme(p05 as Ders, c);
  });
});

describe('Blok 533 · DTO sözleşmesi', () => {
  it('DersDetayDto şablonları taşır; SeferDto araKarne alanı zorunlu (null serbest)', () => {
    expect(Object.keys(DersDetayDtoSemasi.shape)).toContain('sonucCumleleri');
    expect(Object.keys(SeferDtoSemasi.shape)).toContain('araKarne');
    expect(SeferDtoSemasi.shape.araKarne.safeParse(null).success).toBe(true);
  });
});
