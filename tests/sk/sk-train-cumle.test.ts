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
import { fill, p02GorunurDurum, p02Karnesi, yeniSeferAcilisMs } from '../../src/features/sk-train/kalip/sinyal-seferi';
import { basaBas, isaretliP1x, p01Kapanis, p01Plani, p05Hesap, p05Karne, tpSlCanliDurum, tpSlPlani } from '../../src/features/sk-train/kalip/tp-sl-tur';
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
import { CumleSatiriSemasi, DersDetayDtoSemasi, P02GorunurDurumSemasi, SeferDtoSemasi } from '../../src/features/sk-train/train.schema';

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

// ═══ Blok 533 · açık turun canlı hâli (DENETIM-KAYIP P01 #25 · P02 #3/#21 · P05 #17) ═══

describe('Blok 533 · canlı görünür durum (son taze fiyatla; istemci hesaplamaz)', () => {
  const S05 = Object.fromEntries(Object.entries(p05.sabitler).map(([k, v]) => [k, v])) as never;
  const S01 = Object.fromEntries(Object.entries(p01.sabitler).map(([k, v]) => [k, v])) as never;
  const S02 = Object.fromEntries(Object.entries(p02.sabitler).map(([k, v]) => [k, v])) as never;
  const isaret = { sembol: 'BTCUSDT', dir: 1 as const, atr: 200, th: 2.5, origin: 80_000, originT: 0, flagT: 900_000 * 10, flagP: 80_600, zirve: 80_600 };
  it('P05 işaret penceresi → simdiGirersen = karar anı şimdi olsaydı kaydedilecek ölçü (ENTRY DELAY)', () => {
    const d = { faz: 'isaret', ders: 'P05', sembol: 'BTCUSDT', yon: 1, atr: 200, yaklasik: false, isaret, zirve: 80_700 } as never;
    const now = isaret.flagT + 1_000 * 400; // 6:40 sonra, aynı 15m mumu
    const c = tpSlCanliDurum(S05, d, { sembol: 'BTCUSDT', fiyat: 80_800, zamanMs: now })!;
    expect(c.acik).toBeNull();
    const h = p05Hesap(S05, { dir: 1, qty: 1000 / 80_800, entry: 80_800, stop: 80_000 });
    expect(c.simdiGirersen).toEqual({
      delayS: 400, delayC: 0, pastATR: 1, stopATR: 4, chase: true, pct: 100, stopIsaretteAtr: 3,
      riskP1x: isaretliP1x(h.risk), ucretP1x: isaretliP1x(h.feeIn + h.feeStop),
    });
    expect(tpSlCanliDurum(S05, d, null)).toBeNull(); // OFFLINE → «—»
    expect(tpSlCanliDurum(S05, d, { sembol: 'ETHUSDT', fiyat: 1, zamanMs: now })).toBeNull();
  });
  it('P01 pozisyon → açık net = kapanış formülü (çıkış = canlı); plan = kilitli plan', () => {
    const pl = p01Plani(S01, 84_000, 400, 1, 2);
    const d = { faz: 'pozisyon', ders: 'P01', sembol: 'BTCUSDT', yon: 1, atr: 400, yaklasik: false, girisMs: 1, giris: 84_000, tp: pl.tp, sl: pl.sl, adet: pl.qty, bitisMs: null, zirve: 84_000 } as never;
    const k = p01Kapanis(S01, { qty: pl.qty, entry: 84_000 }, 84_100);
    expect(tpSlCanliDurum(S01, d, { sembol: 'BTCUSDT', fiyat: 84_100, zamanMs: 5 })!.acik).toEqual({ brutP1x: isaretliP1x(k.gross), ucretP1x: isaretliP1x(k.fee), netP1x: isaretliP1x(k.net), R: null });
    expect(tpSlPlani(S01, d, { ders: 'P01', tpAtr: 1, slAtr: 2 } as never)).toEqual({ hedefNetP1x: isaretliP1x(pl.nTp), stopNetP1x: isaretliP1x(pl.nSl), rrBrut: 0.5, rrNet: pl.rrN, basaBas: basaBas(0.001, 84_000, 1, 400) });
    expect(tpSlPlani(S01, d, null)).toBeNull();
  });
  it('P05 pozisyon → açık net + R; plan stop netinde −1R', () => {
    const d = { faz: 'pozisyon', ders: 'P05', sembol: 'BTCUSDT', yon: 1, atr: 200, yaklasik: false, girisMs: 1, giris: 80_800, tp: 81_600, sl: 80_000, adet: 1000 / 80_800, bitisMs: 9, zirve: 80_800 } as never;
    const h = p05Hesap(S05, { dir: 1, qty: 1000 / 80_800, entry: 80_800, stop: 80_000, exit: 81_000 });
    expect(tpSlCanliDurum(S05, d, { sembol: 'BTCUSDT', fiyat: 81_000, zamanMs: 5 })!.acik).toEqual({ brutP1x: isaretliP1x(h.gross!), ucretP1x: isaretliP1x(h.fee!), netP1x: isaretliP1x(h.net!), R: h.R });
    const plan = tpSlPlani(S05, d, null)!;
    const stop = p05Hesap(S05, { dir: 1, qty: 1000 / 80_800, entry: 80_800, stop: 80_000, exit: 80_000 });
    expect(stop.net! / stop.risk).toBeCloseTo(-1, 12);
    expect(plan.stopNetP1x).toBe(isaretliP1x(stop.net!));
    expect(plan.rrBrut).toBe(1);
  });
  it('P05 bırakış → karar fiyatından lehte hareket (ATR)', () => {
    const d = { faz: 'birak', ders: 'P05', sembol: 'BTCUSDT', yon: -1, atr: 200, yaklasik: false, girisMs: 1, giris: 80_000, bitisMs: 9, enIyi: 80_000, zirve: 80_000, p05: {} } as never;
    expect(tpSlCanliDurum(S05, d, { sembol: 'BTCUSDT', fiyat: 79_700, zamanMs: 5 })!.birakSonrasiAtr).toBe(1.5);
  });
  it('P02: teklif → kişisel pencere sonu; giriş → stop/hedef/süre sonu + canlı açık net (`fill`)', () => {
    const teklif = { yon: 'SHORT' as const, kisiselBitisMs: 777 };
    expect(P02GorunurDurumSemasi.parse(p02GorunurDurum(S02, { giris: null }, teklif, null))).toEqual({ yon: 'SHORT', pencereBitisMs: 777, giris: null, canli: null });
    const giris = { riskYuzde: 2, riskUsd: 200, fiyat: 80_000, atr: 300, sl: 80_300, tp: 79_550, adet: 0.6, t0Ms: 10, bitisMs: 7_200_010, gecikmeMs: 5, kesme: null };
    const g = P02GorunurDurumSemasi.parse(p02GorunurDurum(S02, { giris }, teklif, { fiyat: 79_900, zamanMs: 20 }));
    const f = fill(0.001, 0.6, 80_000, 79_900, -1);
    expect(g).toEqual({
      yon: 'SHORT', pencereBitisMs: null,
      giris: { fiyat: 80_000, sl: 80_300, tp: 79_550, adet: 0.6, atr: 300, riskYuzde: 2, riskP1x: 20_000, girisMs: 10, bitisMs: 7_200_010 },
      canli: { fiyat: 79_900, zamanMs: 20, acik: { brutP1x: isaretliP1x(f.gross), ucretP1x: isaretliP1x(f.fee), netP1x: isaretliP1x(f.net) } },
    });
    expect(p02GorunurDurum(S02, { giris }, teklif, null).canli).toBeNull();
  });
});

describe('Blok 533 · KARAR 139 yeniSeferAcilisMs (pilot :306 canNew)', () => {
  const G = 86_400_000;
  it.each([
    ['sefer yok', null, 5 * G, null],
    ['açık', { durum: 'ACIK', bittiMs: null }, 5 * G, null],
    ['VOID beklemez', { durum: 'VOID', bittiMs: 5 * G + 10 }, 5 * G + 20, null],
    ['BITTI aynı gün → ertesi 00:00 UTC', { durum: 'BITTI', bittiMs: 5 * G + 10 }, 5 * G + 20, 6 * G],
    ['IFLAS 23:59 → 00:00', { durum: 'IFLAS', bittiMs: 6 * G - 60_000 }, 6 * G - 1, 6 * G],
    ['ertesi gün açık', { durum: 'BITTI', bittiMs: 5 * G + 10 }, 6 * G, null],
  ] as const)('%s', (_a, son, simdi, beklenen) => {
    expect(yeniSeferAcilisMs(son as never, simdi)).toBe(beklenen);
  });
});

describe('Blok 533 · karne ekleri (P05 GROSS + BREAK-EVEN · AVG · P02 bakiye eğrisi)', () => {
  it('P05: brüt toplam ve başa baş ortalaması yalnız girişlerden', () => {
    const S05 = p05.sabitler as never;
    const giris = (brut: number, be: number) => ({ durum: 'KAPANDI', oyuncuKarari: true, netP1x: brut - 10, sonuc: { mode: 'enter', brutP1x: brut, ucretP1x: 10, pastATR: 0.1, delayS: 1, stopATR: 1, R: 0, riskP1x: 100, basaBas: { d: be, p: be / 10, x: be / 100 } } });
    const k = p05Karne(S05, [giris(300, 4), giris(-100, 6), { durum: 'KAPANDI', oyuncuKarari: true, netP1x: 0, sonuc: { mode: 'birak', brutP1x: 999 } }]);
    expect(k.brutP1x).toBe(200);
    expect(k.basaBas).toEqual({ d: 5, p: 0.5, x: 0.05 });
    expect(p05Karne(S05, []).basaBas).toBeNull();
  });
  it('P02: eğri = başlangıç + her işlemden sonraki bakiye (pilot bals) + kapanış anı', () => {
    const S02 = p02.sabitler as never;
    const isl = (b: number, ms?: number) => ({ riskYuzde: 1, netP1x: 0, bakiyeSonrasiP1x: b, ucretP1x: 0, brutP1x: 0, neden: 'TP' as const, kapanisMs: ms });
    const k = p02Karnesi(S02, { durum: 'ACIK', islemler: [isl(1_010_000, 5), isl(990_000)], kacirmalar: [], lags: [] });
    expect(k.egri).toEqual([{ islem: 0, bakiyeP1x: 1_000_000, zamanMs: null }, { islem: 1, bakiyeP1x: 1_010_000, zamanMs: 5 }, { islem: 2, bakiyeP1x: 990_000, zamanMs: null }]);
  });
});
