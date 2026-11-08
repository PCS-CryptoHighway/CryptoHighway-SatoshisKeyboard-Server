/**
 * TRAIN · SONUÇ CÜMLESİ KURUCUSU (Blok 533, 2026-10-28) — DERSLER KARAR 10
 * («cümle oyuncunun kendi sayılarıyla, sonuçtan SONRA») · TRAIN-MIMARI-NOTU D2.
 *
 * Ders JSON'undaki `metin.<dil>.sonucCumleleri` şablonlarının HANGİSİNİN hangi
 * sırayla geleceği ve `{{yer}}` tutucularının DEĞERİ burada, sunucuda seçilir
 * (pilotların `sentence`/`cumle` dalları birebir). İstemci yalnız şablonu
 * (`DersDetayDto.sonucCumleleri`, isteğin dilinde) alır, `{{ad}}` yerine değeri
 * `tur` kuralıyla BİÇİMLER — hesap yapmaz, dal seçmez (§3.11).
 *
 * Değer türleri (biçim istemcinin rol kuralı; sayı sunucunun):
 *   sayi           tamsayı adet                     ("3")
 *   para           P1X, işaretli (+/−)              ("+$12.40" · "-$3.10")
 *   tutar          P1X, işaretsiz                   ("$10,000.00")
 *   fiyat          dolar fiyatı                     ("$84,400")
 *   yuzde          yüzde değeri (×100 yapılmış)     ("2.5%")
 *   yuzdeIsaretli  yüzde, her zaman işaretli        ("-18.2%" · "+22.3%")
 *   kat            ATR katı                         ("0.8")
 *   r              R katı                           ("-0.53")
 *   sure           milisaniye → mm:ss / s:dd:ss
 *   metin          olduğu gibi (P04 bölge adı «S1»; sunucunun adı)
 *   plan           iki planlı kalıbın plan anahtarı (P06 `now` · `spread`; P14 `flat` · `paced`); istemci plan etiketine çevirir
 *   carpan         oran / sapma katı (pilot `CK.kx`)  ("2.3x" · "12x")
 *   etiket         X63: `train:` i18n anahtarı; istemci t() ile oyuncunun dilinde çizer (P18 okuma adı · P16 yol adı;
 *                  karne dilden bağımsız saklandığı için ad sunucuda tek dilde çözülemez — KARAR 61, istemci eşleme kuralı yok)
 * `ondalik` pilotun basamağıdır; `deger: null` → istemci «—» yazar (uydurma yok).
 * `sinir` (isteğe bağlı, S-P07): değerin önüne aynen yazılan sınır işareti — `<` gerçek değer daha küçük
 * («<0.001%»), `>` alt sınır («>12x»), `≥` defter bitti, en az bu kadar («≥-0.84%»). Yoksa işaret yok.
 * `onEtiket` (isteğe bağlı, X63 · orkestra 11-08): değerin önüne yazılan ad — `train:` i18n anahtarı, istemci t() ile çizer,
 * araya bir boşluk koyar (`sinir` emsali; şablon değişmez). Katalogda yoksa ham anahtar basılmaz, «—» (P18 `dagilim` harf dizisi
 * «H/A/D/B 3/4/2/0» · TR «U/E/A/D …», pilot `READS.map(rI)`).
 */

export const CUMLE_DEGER_TURLERI = ['sayi', 'para', 'tutar', 'fiyat', 'yuzde', 'yuzdeIsaretli', 'kat', 'r', 'sure', 'metin', 'plan', 'carpan', 'etiket'] as const;
export const CUMLE_SINIRLARI = ['<', '>', '≥'] as const;
export type CumleSiniri = (typeof CUMLE_SINIRLARI)[number];
export type CumleDegerTuru = (typeof CUMLE_DEGER_TURLERI)[number];

export interface CumleDegeri {
  tur: CumleDegerTuru;
  /** `metin` · `plan` · `etiket` türünde dize (ör. P04 bölge adı «S1» · plan `now`); öteki türlerde sayı. */
  deger: number | string | null;
  ondalik: number;
  sinir?: CumleSiniri;
  onEtiket?: string;
}

/**
 * Bir cümle satırı: `anahtar` = ders JSON'u `sonucCumleleri` anahtarı (iki dilde aynı). Blok 536 · KARAR 140:
 * P04 bölge olay cümlesinin (değdi · VOID) anahtarı `train:` ile başlar = i18n kataloğu (`train.json`), ders JSON'u değil.
 */
export interface CumleSatiri {
  anahtar: string;
  degerler: Record<string, CumleDegeri>;
}

const sonlu = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const d = (tur: CumleDegerTuru, deger: unknown, ondalik: number): CumleDegeri => ({ tur, deger: sonlu(deger), ondalik });
export const sayi = (v: unknown) => d('sayi', v, 0);
export const para = (v: unknown) => d('para', v, 2);
export const tutar = (v: unknown) => d('tutar', v, 2);
const satir = (anahtar: string, degerler: Record<string, CumleDegeri> = {}): CumleSatiri => ({ anahtar, degerler });

// ─── P01 (pilot `sentence(s)` P01:548-566) ─────────────────────────────────

export interface P01CumleGirdisi {
  n: number; w: number; l: number; tp: number;
  netP1x: number; ucretP1x: number;
  aw: number | null; al: number | null; be: number | null; beNo: boolean; hr: number | null;
}

/** İki cümle: (a) kazanılan/kaybedilen + net toplam · (b) başa baş isabeti ya da tek yönlü seri. */
export function p01Cumleleri(s: P01CumleGirdisi): CumleSatiri[] {
  const out: CumleSatiri[] = [];
  const n = sayi(s.n);
  if (s.w === 0) out.push(satir('hicKazanc', { n }));
  else if (s.l === 0) out.push(satir('hepsiKazanc', { n }));
  else if (s.w > s.l && s.netP1x < 0) out.push(satir('cogunKazancToplamEksi', { w: sayi(s.w), n }));
  else if (s.w < s.l && s.netP1x > 0) out.push(satir('cogunKayipToplamArti', { l: sayi(s.l), n }));
  else out.push(satir('karisik', { w: sayi(s.w), n }));
  // Pilot `sg(-fee)`: ücret toplamı eksi işaretle yazılır.
  out.push(satir('netToplam', { net: para(s.netP1x), fee: para(-s.ucretP1x) }));
  // Pilot `pcTxt`: oran × 100, tamsayıya yuvarlanır.
  const oran = (v: number | null) => d('yuzde', v === null ? null : v * 100, 0);
  if (s.aw !== null && s.al !== null) {
    if (!s.beNo) {
      out.push(satir('ortalamalar', { aw: para(s.aw), al: para(s.al) }), satir('basaBasGerekli', { be: oran(s.be) }), satir('seninIsabetin', { hr: oran(s.hr) }));
    } else {
      out.push(satir('tpBileEksi', { aw: para(s.aw) }), satir('basaBasYok'), satir('tpSayisi', { tp: sayi(s.tp), n }));
    }
  } else if (s.al !== null) out.push(satir('hepsiSl', { al: para(s.al) }), satir('tpHicGelmedi'));
  else if (s.aw !== null) out.push(satir('hepsiTp', { aw: para(s.aw) }), satir('slHicGelmedi'));
  return out;
}

// ─── P11 (pilot `sentence(s)` P11-T130:529-537) ───────────────────────────

export interface P11CumleGirdisi {
  n: number; tp: number; kayip: number; netP1x: number; ucretP1x: number;
  ort: number | null; ort1m: number | null; n1m: number; ort15m: number | null; n15m: number; enDar: number | null; enGenis: number | null;
}

/**
 * İki cümle (pilot dalları birebir; ürün şablonları bütçe için bölünmüş satırlar, `p11.json` `sonucCumleleri`):
 * (a) TP yok → `tpYok` + `ikiUcret` · ücretle eksiye dönen TP var → `ucretleEksi` · yoksa `hepsiKarda`; ardından `netToplam`
 * (ücret pilot `sgn(-fee)`: eksi işaretle) · (b) iki mum da oynandıysa `ikiMum1m` + `ikiMum15m`, değilse `tekMumOrt` +
 * `enDar` + `enGenis`. Pay = ücret ÷ R, pilot `pr`: × 100, tamsayı.
 */
export function p11Cumleleri(s: P11CumleGirdisi): CumleSatiri[] {
  const pay = (v: number | null) => d('yuzde', v === null ? null : v * 100, 0);
  const out: CumleSatiri[] = [];
  if (s.tp === 0) out.push(satir('tpYok', { n: sayi(s.n) }), satir('ikiUcret'));
  else if (s.kayip > 0) out.push(satir('ucretleEksi', { lost: sayi(s.kayip), tp: sayi(s.tp) }));
  else out.push(satir('hepsiKarda', { tp: sayi(s.tp) }));
  out.push(satir('netToplam', { net: para(s.netP1x), fee: para(-s.ucretP1x) }));
  if (s.n1m > 0 && s.n15m > 0) out.push(satir('ikiMum1m', { f1: pay(s.ort1m) }), satir('ikiMum15m', { f15: pay(s.ort15m) }));
  else out.push(satir('tekMumOrt', { fr: pay(s.ort) }), satir('enDar', { max: pay(s.enDar) }), satir('enGenis', { min: pay(s.enGenis) }));
  return out;
}

// ─── P12 (pilot `sentence(s)` P12-T067:507-518; Onay 131 DÜZELT-1) ───────────

export interface P12CumleGirdisi {
  n: number; w: number; hw: number | null; hl: number | null; oran: number | null;
  h: number; hwN: number; hlN: number; hwTp: number; hlSl: number; izleniyor: number;
}

/**
 * İki cümle (pilot dalları birebir; ürün şablonları bütçe için bölünmüş satırlar, `p12.json` `sonucCumleleri`):
 * (a) oran var → `oran` + `oranSureler` · hepsi kazanç → `hepsiKazanc` + `kazancTutma` + `kayipYok` · yoksa `hepsiKayip` + `kayipTutma` +
 * `kazancYok` · (b) elle yok → `elleYok` + `fiyatKapatti`; varsa (`hwN` > 0) `elleKazancTp` · (`hlN` > 0) `elleKayipSl` · (izlenen > 0)
 * `train:p12.cumle.izleniyor` (katalog, çoğul). Oran pilot `toFixed(1)` → `kat` 1 hane (TR «2,1 katı»: × yok, Onay 131 DÜZELT-1); süreler ms (`sure`).
 */
export function p12Cumleleri(s: P12CumleGirdisi): CumleSatiri[] {
  const sure = (v: number | null) => d('sure', v, 0);
  const out: CumleSatiri[] = [];
  if (s.oran !== null) out.push(satir('oran', { k: d('kat', s.oran, 1) }), satir('oranSureler', { hl: sure(s.hl), hw: sure(s.hw) }));
  else if (s.w === s.n) out.push(satir('hepsiKazanc', { n: sayi(s.n) }), satir('kazancTutma', { hw: sure(s.hw) }), satir('kayipYok'));
  else out.push(satir('hepsiKayip', { n: sayi(s.n) }), satir('kayipTutma', { hl: sure(s.hl) }), satir('kazancYok'));
  if (s.h === 0) out.push(satir('elleYok'), satir('fiyatKapatti'));
  else {
    if (s.hwN) out.push(satir('elleKazancTp', { tp: sayi(s.hwTp), n: sayi(s.hwN) }));
    if (s.hlN) out.push(satir('elleKayipSl', { sl: sayi(s.hlSl), n: sayi(s.hlN) }));
    // Orkestra 11-07: sayılı söz çoğul ister → i18n katalog satırı (`train:` öneki, KARAR 140 emsali; `_one/_other`, TR one = other).
    if (s.izleniyor) out.push(satir('train:p12.cumle.izleniyor', { p1: sayi(s.izleniyor) }));
  }
  return out;
}

// ─── P02 (pilot `sentence(s,status)` P02:415-442 + bitiş satırı) ───────────

export interface P02CumleGirdisi {
  durum: string;
  n: number;
  sabitRisk: boolean;
  riskMin: number | null;
  riskOrt: number | null;
  kayipSerisi: number;
  kayipSerisiBaslangicP1x: number;
  dususDipP1x: number;
  enDerinDususYuzde: number;
  geriCikisYuzde: number;
  simdiGeriCikisYuzde: number;
  ucretP1x: number;
  ikiKayipSonrasiN: number;
  ikiKayipSonrasiRisk: number | null;
  digerRisk: number | null;
}

/** Pilot `pf(n,1)`: yüzde tek basamak. `riskArtisOrani` = ders sabiti RISK_ARTIS_ORANI (pilot `*1.2`). */
export function p02Cumleleri(s: P02CumleGirdisi, riskArtisOrani: number): CumleSatiri[] {
  const out: CumleSatiri[] = [];
  const y = (v: number | null) => d('yuzde', v, 1);
  const yi = (v: number | null) => d('yuzdeIsaretli', v, 1);
  if (s.durum === 'IFLAS') {
    out.push(s.sabitRisk ? satir('riskHerIslem', { r: y(s.riskMin) }) : satir('riskOrtalama', { r: y(s.riskOrt) }));
    if (s.kayipSerisi >= 2) out.push(satir('kayipSerisi', { run: sayi(s.kayipSerisi), from: tutar(s.kayipSerisiBaslangicP1x), low: tutar(s.dususDipP1x) }));
    else out.push(satir('dusus', { dd: yi(-s.enDerinDususYuzde) }));
    out.push(satir('tepeyeDonus', { need: yi(s.geriCikisYuzde) })); // pilot `s.need` (dipten tepeye)
  } else {
    out.push(satir(s.sabitRisk ? 'tamamSabitRisk' : 'tamamOrtalamaRisk', { n: sayi(s.n), r: y(s.riskOrt) }));
    out.push(satir('enDerinDusus', { dd: yi(-s.enDerinDususYuzde) }), satir('geriCikis', { need: yi(s.geriCikisYuzde) }));
    // Pilot `needNow <= 0.0001` (needNow yüzde birimindedir; aynı eşik).
    if (s.simdiGeriCikisYuzde <= 0.0001) out.push(satir('geriCiktin'));
  }
  if (s.ucretP1x > 0) out.push(satir('ucretler', { fee: tutar(s.ucretP1x) }));
  if (s.ikiKayipSonrasiN > 0 && s.digerRisk !== null && s.ikiKayipSonrasiRisk !== null && s.ikiKayipSonrasiRisk > s.digerRisk * riskArtisOrani) {
    out.push(satir('kayipSonrasiRisk', { ra: y(s.ikiKayipSonrasiRisk) }), satir('digerIslemler', { ro: y(s.digerRisk) }));
  }
  return out;
}

/**
 * P02 bitiş ekranının neden satırı (pilot kare 5 rozet altı): iflas → yarı eşiği + «burada durur»;
 * 30 işlem → düşük düşüşle mi bitti. `baslangicP1x` = START.
 */
export function p02BitisSatirlari(s: { durum: string; dusukDusus: boolean }, baslangicP1x: number): CumleSatiri[] {
  if (s.durum === 'IFLAS') return [satir('seferIflas', { start: tutar(baslangicP1x) }), satir('seferBurada')];
  if (s.durum === 'BITTI') return [satir(s.dusukDusus ? 'seferTamamIcinde' : 'seferTamam')];
  return [];
}

// ─── P03 (pilot `sentence(list)` P03:810-823) ──────────────────────────────

export interface P03SecimOzeti { n: number; tuttu: number; geriDondu: number; islem: number; netP1x: number | null; ucretP1x: number }
export interface P03CumleGirdisi {
  GIR: P03SecimOzeti;
  BEKLE: P03SecimOzeti;
  kirilim: number;
  tuttu: number;
  ucretP1x: number;
  bekleEngel: { n: number; geriDondu: number };
  birakilan: { n: number; tuttu: number; karsiOlguNetP1x: number };
}

export function p03Cumleleri(s: P03CumleGirdisi): CumleSatiri[] {
  const out: CumleSatiri[] = [];
  if (s.GIR.n >= 2) {
    out.push(
      satir('hemenGirdin', { n: sayi(s.GIR.n) }), satir('hemenGeriDondu', { b: sayi(s.GIR.geriDondu) }),
      satir('hemenNet', { net: para(s.GIR.netP1x), fee: tutar(s.GIR.ucretP1x) }),
    );
  } else if (s.BEKLE.n >= 2) {
    out.push(satir('bekledin', { n: sayi(s.BEKLE.n) }), satir('sartGecirdi', { t: sayi(s.BEKLE.islem) }), satir('sartGecenNet', { net: para(s.BEKLE.netP1x) }));
    out.push(satir('sartDurdurdu', { s: sayi(s.bekleEngel.n) }), satir('durdurulanGeriDondu', { f: sayi(s.bekleEngel.geriDondu) }));
  } else {
    out.push(
      satir('biraktin', { o: sayi(s.birakilan.n) }), satir('birakilanTuttu', { h: sayi(s.birakilan.tuttu) }),
      satir('girseydin', { c: para(s.birakilan.karsiOlguNetP1x) }),
    );
  }
  out.push(satir('turTuttu', { h: sayi(s.tuttu), d: sayi(s.kirilim) }), satir('odenenUcret', { fs: tutar(s.ucretP1x) }));
  return out;
}

// ─── P15 (pilot `sentence(list)` P15-T099:835-847) ─────────────────────────

export interface P15CumleGirdisi {
  /** Sayılan (seçimli) puanlanmış kırılım sayısı — pilot `counted()` listesi. */
  kirilim: number;
  akis: Record<'on' | 'off' | 'part', { n: number; tuttu: number }>;
  secim: Record<'GIT' | 'TERS' | 'GEC', { n: number; netP1x: number | null }>;
  ucretP1x: number;
}

/**
 * Pilot iki cümlesi (P15-T099:835-847) satırlara bölünür; anahtarlar ve yer tutucular `p15.json › sonucCumleleri` (C-P15):
 * `akisli` {n, on} · `akisliTuttu` {h} · `akissiz` {off, h} · `kismi` {p} (yalnız kısmen ölçülen varsa — pilot `if(part.length)`) ·
 * `git` {r, net} · `ters` {f, net} · `gec` {p} · `ucret` {fee}. İşlem yoksa net `deger: null` → istemci «—» (pilot `netSum` null).
 * Orkestra KARAR (DENETIM-INIS-SP15-2 N2; KARAR 10 dürüstlük): sıfırdan sıfır cümle YOK — bayrak kapalıyken her çağrı `part`
 * olur ve pilot «0 of 0 held» basardı. `akisli` yalnız ölçülen (on/off) kırılım varsa, `akisliTuttu` yalnız on > 0, `akissiz`
 * yalnız off > 0; ölçülemeyenler `kismi` satırında («n tanesi kısmen ölçüldü»).
 */
export function p15Cumleleri(s: P15CumleGirdisi): CumleSatiri[] {
  const out: CumleSatiri[] = [];
  if (s.akis.on.n + s.akis.off.n > 0) out.push(satir('akisli', { n: sayi(s.kirilim), on: sayi(s.akis.on.n) }));
  if (s.akis.on.n > 0) out.push(satir('akisliTuttu', { h: sayi(s.akis.on.tuttu) }));
  if (s.akis.off.n > 0) out.push(satir('akissiz', { off: sayi(s.akis.off.n), h: sayi(s.akis.off.tuttu) }));
  if (s.akis.part.n > 0) out.push(satir('kismi', { p: sayi(s.akis.part.n) }));
  out.push(
    satir('git', { r: sayi(s.secim.GIT.n), net: para(s.secim.GIT.netP1x) }),
    satir('ters', { f: sayi(s.secim.TERS.n), net: para(s.secim.TERS.netP1x) }),
    satir('gec', { p: sayi(s.secim.GEC.n) }),
    satir('ucret', { fee: tutar(s.ucretP1x) }),
  );
  return out;
}

// ─── P04 (pilot `sentence(zs)` P04:694-707 — dal `bolgeCumleleri`'nde) ─────

export type BolgeCumlesiGirdisi =
  | { tip: 'ince'; sayi: number; tutmayan: number }
  | { tip: 'uzak'; sayi: number }
  | { tip: 'kalin'; sayi: number; tutan: number }
  | { tip: 'donus'; tutanDonuslu: number; donuslu: number; tutanBos: number; bos: number }
  | { tip: 'ozet'; tutan: number; sinanan: number; cizilen: number };

/** P04 dalı → şablon satırları (p04.json anahtarları; eşik sayıları şablonda yazılı). */
export function bolgeCumleSatirlari(cumleler: readonly BolgeCumlesiGirdisi[]): CumleSatiri[] {
  return cumleler.flatMap((c): CumleSatiri[] => {
    switch (c.tip) {
      case 'ince':
        return [satir('ince', { thin: sayi(c.sayi) }), satir('inceTutmadi', { thinFail: sayi(c.tutmayan) }), satir('alandaDoner')];
      case 'uzak':
        return [satir('uzak', { far: sayi(c.sayi) }), satir('uzakGelmedi'), satir('sinanincaPuan')];
      case 'kalin':
        return [satir('kalin', { wide: sayi(c.sayi) }), satir('kalinKolay'), satir('kalinKenar'), satir('kalinBasardi', { wideHeld: sayi(c.tutan) })];
      case 'donus':
        return [
          satir('donuslu', { ha: sayi(c.tutanDonuslu), na: sayi(c.donuslu) }),
          satir('bosAlan', { hb: sayi(c.tutanBos), nb: sayi(c.bos) }),
        ];
      case 'ozet':
        return [satir('tutanSinanan', { held: sayi(c.tutan), tested: sayi(c.sinanan) }), satir('cizilenUlasilan', { drawn: sayi(c.cizilen), tested: sayi(c.sinanan) })];
    }
  });
}

// ─── P05 (pilot `cumle(s)` P05:461-476) ────────────────────────────────────

interface P05Grubu { n: number; win: number; R: number | null; stop: number | null }
export interface P05CumleGirdisi {
  n: number;
  past: number | null;
  delay: number | null;
  ucretP1x: number;
  feeR: number | null;
  early: P05Grubu;
  late: P05Grubu;
}

/** Pilot: gecikme `mmss(delay×1000)` · ATR `f1` · R `f2` · ücret payı `toFixed(2)`. */
export function p05Cumleleri(s: P05CumleGirdisi): CumleSatiri[] {
  const kat = (v: number | null) => d('kat', v, 1);
  const r = (v: number | null) => d('r', v, 2);
  const out: CumleSatiri[] = [
    satir('gecikme', { n: sayi(s.n), d: d('sure', s.delay === null ? null : Math.round(s.delay * 1000), 0) }),
    satir('isaretOtesi', { x: kat(s.past) }),
  ];
  const E = s.early;
  const L = s.late;
  if (E.n && L.n) {
    out.push(
      satir('yakinYesil', { yw: sayi(E.win), yn: sayi(E.n) }), satir('yakinR', { yr: r(E.R), ys: kat(E.stop) }),
      satir('kovalamaYesil', { kw: sayi(L.win), kn: sayi(L.n) }), satir('kovalamaR', { kr: r(L.R), ks: kat(L.stop) }),
    );
  } else {
    const G = E.n ? E : L;
    out.push(satir(E.n ? 'hepsiYakin' : 'hepsiKovalama', { n: sayi(G.n) }), satir('tekGrupYesil', { w: sayi(G.win), n: sayi(G.n) }), satir('tekGrupR', { r: r(G.R), s: kat(G.stop) }));
  }
  out.push(satir('ucret', { fee: tutar(s.ucretP1x), fr: r(s.feeR) }));
  return out;
}

// ─── zamana-yayma (P06; pilot `cumle(r,d,tie,kaz)` P06:605-635) ─────────────
// Adlar kalıbın (P14 aynı kalıba bağlı); şablon anahtarları dersin JSON'undan.

interface IkiPlanOzeti { ort: number; enKotu: number; dolumSayisi: number; ucretP1x: number; netP1x: number }
/**
 * `ZamanaYaymaSonucu`nun cümleye giren alanları (sefer karnesi `plan`). S-P06 d1: para sayıları (fark, ücretler)
 * karne tablosunun defter değerlerinden (`*P1x`: dolum başına cent ücret); pilotun kayan nokta `fark`/`onde`/`ucret`i
 * cümleye girmez — aynı kartta GROSS/FEE/NET ile çelişmesin.
 */
export interface ZamanaYaymaCumleGirdisi {
  plan: { tutar: number; secim: 'now' | 'spread' };
  berabereEsigi: number;
  yumusatti: boolean;
  planlar: { now: IkiPlanOzeti; spread: IkiPlanOzeti };
}

/**
 * S-P06 d1 · karne başlığı ve cümle farkı defterden: `farkP1x` = parçalı NET − hepsi-şimdi NET (karne tablosunun
 * NET satırları, cent); |farkP1x| ≤ berabere eşiği (cent) → önde yok (pilotun `≤ tie` kuralı, defter birimiyle).
 */
export function zamanaYaymaDefterFarki(r: Pick<ZamanaYaymaCumleGirdisi, 'berabereEsigi' | 'planlar'>): { farkP1x: number; onde: 'now' | 'spread' | null } {
  const farkP1x = r.planlar.spread.netP1x - r.planlar.now.netP1x;
  const onde = Math.abs(farkP1x) <= Math.round(r.berabereEsigi * 100) ? null : farkP1x > 0 ? 'spread' : 'now';
  return { farkP1x, onde };
}

/** Pilot `CK.usd`/`sgn`/`eksi` dolar → P1X (cent); `pxf` fiyat. */
const usdP1x = (v: number) => Math.round(v * 100);
const planDegeri = (p: 'now' | 'spread'): CumleDegeri => ({ tur: 'plan', deger: p, ondalik: 0 });

/** Üç blok: sonuç (önde olan + ortalama ya da yumuşatma) · ücret · seçim. */
export function zamanaYaymaCumleleri(r: ZamanaYaymaCumleGirdisi): CumleSatiri[] {
  const A = r.planlar.now;
  const B = r.planlar.spread;
  const { farkP1x, onde } = zamanaYaymaDefterFarki(r);
  const gap = d('tutar', Math.abs(farkP1x), 2);
  const ortalar = [satir('ortParcali', { aS: d('fiyat', B.ort, 2) }), satir('ortHepsi', { aA: d('fiyat', A.ort, 2) })];
  const enKotuler = [satir('enKotuParcali', { wS: para(usdP1x(B.enKotu)) }), satir('enKotuHepsi', { wA: para(usdP1x(A.enKotu)) })];
  const out: CumleSatiri[] = [];
  if (onde === 'spread') {
    out.push(satir('parcaliOnde', { gap }), satir('fiyatGeriledi'), satir('sonrakilerUcuz'), ...ortalar, satir('piyasaVerdi'), satir('duzYukseliste'));
  } else if (onde === 'now') {
    out.push(satir('hepsiOnde', { gap }), satir('fiyatYukseldi'), satir('sonrakilerPahali'), ...ortalar, satir('yontemDegil'));
    out.push(satir(r.yumusatti ? 'yineYumusatti' : 'yumusatmadiDa'), ...enKotuler);
  } else {
    out.push(satir('berabere', { gap, amt: d('tutar', r.plan.tutar * 100, 0) }), satir(r.yumusatti ? 'yumusatti' : 'yumusatmadi'), ...enKotuler);
  }
  // Ücretler karnenin FEE satırı (defter cent'i); «aynı ücret» yalnız iki FEE birebir eşitse (pilotun `< 0.005`'i cent'te).
  out.push(satir('ucretHepsi', { fA: para(-A.ucretP1x) }), satir('ucretParcali', { fS: para(-B.ucretP1x), n: sayi(B.dolumSayisi) }));
  if (A.ucretP1x === B.ucretP1x) out.push(satir('ucretAyni'), satir('ucretBuyumedi'));
  out.push(satir('ucretSonrasi'));
  out.push(satir('secimin', { pick: planDegeri(r.plan.secim) }));
  if (onde === null) out.push(satir('netOndeYok'), satir('dersYol'));
  else if (r.plan.secim === onde) out.push(satir('secimOnde'), satir('tekSefer'));
  else out.push(satir('piyasaLehine', { fav: planDegeri(onde) }), satir('hukumDegil'));
  return out;
}

/** Pilot kare 4 «YOUR PICK» altındaki sabit satır (P06:152): karnenin notu, cümle dalı değil. */
export function zamanaYaymaKarneNotu(): CumleSatiri[] {
  return [satir('piyasaninVerdigi'), satir('genelHukumYok')];
}

// ─── zamana-yayma `p14` kipi (pilot P14 `cumle(r,d,kaz)` :690-714; şablonlar `p14.json` › `sonucCumleleri`, C-P14) ──
// Pilotun tek paragraflık dalları ürün şablonlarında bütçe için bölünmüş satırlar; sıra ve dal koşulları birebir.
// Para sayıları defterden (P06 d1 emsali): fark NET satırlarının cent'i, ücretler dolum başına cent, kalan nakit cent.

interface P14PlanOzeti { ort: number | null; enKotu: number; dolumSayisi: number; ucretP1x: number; netP1x: number; kalanNakit: number }
/** `P14Sonucu`nun cümleye giren alanları (sefer karnesi `plan`). */
export interface P14CumleGirdisi {
  plan: { tutar: number; secim: 'flat' | 'paced' };
  berabereEsigi: number;
  adimSayisi: number;
  voidAdim: number;
  planlar: { flat: P14PlanOzeti; paced: P14PlanOzeti };
}

/**
 * Karne başlığı (BİTİŞTE ÖNDE / NEREDEYSE BERABERE) ve cümle farkı defterden: `farkP1x` = hızlı NET − düz NET (cent);
 * |farkP1x| ≤ berabere eşiği (cent) → önde yok (pilot `Math.abs(d) <= tie`).
 */
export function p14DefterFarki(r: Pick<P14CumleGirdisi, 'berabereEsigi' | 'planlar'>): { farkP1x: number; onde: 'flat' | 'paced' | null } {
  const farkP1x = r.planlar.paced.netP1x - r.planlar.flat.netP1x;
  const onde = Math.abs(farkP1x) <= Math.round(r.berabereEsigi * 100) ? null : farkP1x > 0 ? 'paced' : 'flat';
  return { farkP1x, onde };
}

const p14Plan = (p: 'flat' | 'paced'): CumleDegeri => ({ tur: 'plan', deger: p, ondalik: 0 });

/** Dört blok (pilot sırası): sonuç dalı · en kötü an · ücret · seçim. */
export function p14Cumleleri(r: P14CumleGirdisi): CumleSatiri[] {
  const A = r.planlar.flat;
  const B = r.planlar.paced;
  const { farkP1x, onde } = p14DefterFarki(r);
  const gap = d('tutar', Math.abs(farkP1x), 2);
  const aA = d('fiyat', A.ort, 2);
  const aB = d('fiyat', B.ort, 2);
  const cB = d('tutar', usdP1x(B.kalanNakit), 2);
  const mn = { m: sayi(B.dolumSayisi), n: sayi(r.adimSayisi) };
  const out: CumleSatiri[] = [];
  // Pilot: `r.B.fills === 0` dalı önde/berabere dallarından ÖNCE (hızlı hiç almadıysa fark ne olursa olsun bu dal).
  if (B.dolumSayisi === 0) out.push(satir('hicUcuzDemedi'), satir('hizliHicAlmadi', { cB }), satir('duzHerAdim', { aA }), satir('beklemekSecim'));
  else if (onde === 'paced') {
    out.push(satir('hizliOnde', { gap }), satir('hizliAldi', mn), satir('enAgirUcuzda'), satir('ortalamalar', { aB, aA }), satir('halaNakitte', { cB }), satir('piyasaVerdi'), satir('duzYukseliste'));
  } else if (onde === 'flat') {
    out.push(satir('duzOnde', { gap }), satir('hizliBekledi'), satir('hizliAldi', mn), satir('fiyatBeklemedi'), satir('ortalamalar', { aB, aA }), satir('kalanNakit', { cB }), satir('tekBasinaKarYok'));
  } else out.push(satir('berabere', { gap, amt: d('tutar', r.plan.tutar * 100, 0) }));
  // Pilot `r2(r.B.worst - r.A.worst) > 0`: kenarda bekleyen nakit en kötü anı hafifletti mi (2 basamak = cent).
  out.push(satir('enKotu', { wB: para(usdP1x(B.enKotu)), wA: para(usdP1x(A.enKotu)) }));
  out.push(satir(Math.round((B.enKotu - A.enKotu) * 100) > 0 ? 'yumusatti' : 'yumusatmadi'));
  out.push(satir('ucretler', { fA: para(-A.ucretP1x), fB: para(-B.ucretP1x) }), satir('dolumlar', { nA: sayi(A.dolumSayisi), nB: sayi(B.dolumSayisi) }));
  out.push(satir('ucretAdim'), satir('ucretSonrasi'));
  // Pilotta seçim her zaman var (SEÇİM zorunlu, :551) → `if(pk)` dalı daima.
  out.push(satir('secimin', { pick: p14Plan(r.plan.secim) }));
  if (onde === null) out.push(satir('netOndeYok'), satir('dersYol'));
  else if (r.plan.secim === onde) out.push(satir('secimOnde'), satir('tekSefer'));
  else out.push(satir('piyasaLehine', { fav: p14Plan(onde) }), satir('hukumDegil'));
  return out;
}

/** Pilot kare 4 `kr-void` (:681): VOID adım varsa karnenin notu (ürün şablonu iki satır), yoksa boş. */
export function p14KarneNotu(r: Pick<P14CumleGirdisi, 'voidAdim'>): CumleSatiri[] {
  return r.voidAdim > 0 ? [satir('voidAdim', { v: sayi(r.voidAdim) }), satir('voidNakit')] : [];
}

// ─── likidite (P07; pilot `cumle(r)` P07:457-477) ───────────────────────────
// Adlar kalıbın; dal ve oranlar `kalip/likidite.ts › sonucCumlesi`ten (`sonuc.cumle`), para sayıları tur
// satırının defter değerlerinden (`*P1x`: kare 3 SLIP · FEE · TOTAL satırıyla aynı cent).

/** Pilot `kay(s, alt)`: kayma büyüklüğü eksi işaretli; < KAYMA_TABAN «<0.001%»; defter bittiyse «≥». */
function kaymaDegeri(slip: number, out: boolean, taban: number): CumleDegeri {
  if (slip < taban) return { tur: 'yuzde', deger: taban, ondalik: 3, sinir: '<' };
  const v: CumleDegeri = d('yuzdeIsaretli', -slip, slip < 0.01 ? 4 : slip < 0.1 ? 3 : 2);
  return out ? { ...v, sinir: '≥' } : v;
}
/** Pilot `gstr(g)`: tahmin eksi işaretli, basamak büyüklüğe göre. */
const tahminDegeri = (g: number): CumleDegeri => d('yuzdeIsaretli', -g, g < 0.01 ? 3 : g < 0.1 ? 2 : g < 1 ? 1 : 0);
/** Pilot `CK.kx(k ≥ 10 ? round : toFixed(1))`; alt sınırsa «>». */
function carpanDegeri(v: number, altSinir: boolean): CumleDegeri {
  const c = d('carpan', v, v >= 10 ? 0 : 1);
  return altSinir ? { ...c, sinir: '>' } : c;
}
export const metinDegeri = (v: string): CumleDegeri => ({ tur: 'metin', deger: v, ondalik: 0 });
/** X63: `etiket` değeri; `anahtar` `train:` önekli i18n anahtarı (iki katalogda da var — nöbet `sk-train-x63`). */
export const etiketDegeri = (anahtar: string): CumleDegeri => ({ tur: 'etiket', deger: anahtar, ondalik: 0 });

/** Bir likidite turunun cümleye giren alanları (`LikiditeTurSonucu` · `kalip/likidite.ts`). */
export interface LikiditeCumleGirdisi {
  semboller: readonly { sym: string; g: number; slip: number; out: boolean; toplamP1x: number; ucretP1x: number }[];
  cumle: { anahtar: 'ikiKatIcinde' | 'kaymaFazla' | 'kaymaAz'; ince: string; kalin: string; kotu: string; oran: number; kalinKipirdamadi: boolean; kat: number; katAltSinir: boolean; kalinAyri: boolean };
}

/** Üç blok: en kötü sapma (ya da üçü de 2× içinde) · derin paritenin kayması · çıkışın bedeli (ücret dahil). */
export function likiditeCumleleri(r: LikiditeCumleGirdisi, kaymaTaban: number): CumleSatiri[] {
  const c = r.cumle;
  const p = (sym: string) => {
    const x = r.semboller.find((v) => v.sym === sym);
    if (!x) throw new RangeError(`train: cümle paritesi yok: ${sym}`);
    return x;
  };
  const ince = p(c.ince);
  const kalin = p(c.kalin);
  const kotu = p(c.kotu);
  const out: CumleSatiri[] = [];
  if (c.anahtar === 'ikiKatIcinde') {
    out.push(
      satir('ikiKatIcinde'),
      satir('ikiKatIcinde-2', { ince: metinDegeri(ince.sym), kayma: kaymaDegeri(ince.slip, ince.out, kaymaTaban) }),
      satir('ikiKatIcinde-3', { oran: carpanDegeri(c.oran, c.kalinKipirdamadi) }),
    );
  } else if (c.anahtar === 'kaymaFazla') {
    out.push(
      satir('kaymaFazla', { tahmin: tahminDegeri(kotu.g), kotu: metinDegeri(kotu.sym) }),
      satir('kaymaFazla-2', { kayma: kaymaDegeri(kotu.slip, kotu.out, kaymaTaban), kat: carpanDegeri(c.kat, c.katAltSinir) }),
      satir('kaymaFazla-3', { toplam: tutar(kotu.toplamP1x) }),
      satir('kaymaFazla-4'),
    );
  } else {
    out.push(
      satir('kaymaAz', { tahmin: tahminDegeri(kotu.g), kotu: metinDegeri(kotu.sym) }),
      satir('kaymaAz-2', { kayma: kaymaDegeri(kotu.slip, kotu.out, kaymaTaban) }),
      satir('kaymaAz-3', { kat: carpanDegeri(c.kat, c.katAltSinir) }),
    );
  }
  if (c.kalinAyri) {
    // Pilot `kalinS`: kalın paritenin kayması (defter bitti işareti yok — `kay(kalin.slip)`).
    out.push(
      c.kalinKipirdamadi
        ? satir('kalinKipirdamadi', { kalin: metinDegeri(kalin.sym) })
        : satir('kalinKayma', { kalin: metinDegeri(kalin.sym), kalinKayma: kaymaDegeri(kalin.slip, false, kaymaTaban) }),
    );
  }
  out.push(satir('ucret', { cikis: tutar(kalin.toplamP1x) }), satir('ucret-2', { ucret: tutar(kalin.ucretP1x) }));
  return out;
}

// ─── tasfiye (P08; pilot `resultHTML` kapanış satırı + `.karakter` cümlesi, P08:267-289) ──────────────────
// Adlar kalıbın; sayılar pozisyonun kapanış `sonuc`undan (kalıp `kapanisAdimi`), para defter cent'i (`netP1x`).

/** Bir tasfiye pozisyonunun cümleye giren alanları (`kalip/tasfiye.ts › kapanisAdimi` sonucu). */
export interface TasfiyeCumleGirdisi {
  kapanis: 'tasfiye' | 'oyuncu';
  cikis: number;
  netP1x: number;
  acilisMesafesi: { pct: number; atr: number | null };
  enYakinAtr: number | null;
  sureMs: number;
  cikisKaynagi: string;
  kaldiracDegisti: boolean;
  erken: boolean;
}

/** Pilot `atrN`: ≥ 100 tamsayı, altı tek basamak; yoksa «—». */
const atrDegeri = (a: number | null): CumleDegeri => d('kat', a, a !== null && a >= 100 ? 0 : 1);

/**
 * Dallar (pilot sırası): kapanış satırı (borsa kapattı · sen kapattın) → tasfiyede açılış mesafesi (% · ATR) + fiyat
 * geçti (süre yalnız fiyatın geçtiği gerçek tasfiyede — mark kaynaklı; funding'in teminattan düşüp çizgiyi kaydırdığı
 * kapanışta süre yazılmaz) · oyuncu kapanışında net + en yakın ATR → kaldıraç değiştiyse «büyüklük aynı, çizgi oynadı» →
 * uyarıdan sonra davrandıysa (erken) son satır.
 */
export function tasfiyeCumleleri(r: TasfiyeCumleGirdisi): CumleSatiri[] {
  const out: CumleSatiri[] = [];
  const exit = d('fiyat', r.cikis, 2);
  if (r.kapanis === 'tasfiye') {
    out.push(
      satir('borsaKapatti', { exit }),
      satir('acilisMesafesi', { pct: d('yuzde', r.acilisMesafesi.pct, 2) }),
      satir('acilisAtr', { atr: atrDegeri(r.acilisMesafesi.atr) }),
      r.cikisKaynagi.startsWith('mark') ? satir('fiyatGectiSure', { dur: d('sure', r.sureMs, 0) }) : satir('fiyatGecti'),
    );
  } else {
    out.push(satir('senKapattin', { exit }), satir('kapanisNet', { pnl: para(r.netP1x) }), satir('enYakin', { atr: atrDegeri(r.enYakinAtr) }));
  }
  if (r.kaldiracDegisti) out.push(satir('kaldiracDegisti'));
  if (r.erken) out.push(satir('uyaridanSonra'));
  return out;
}

// ─── P09 rejim (pilot `sentence(zs)` P09:614-633) ───────────────────────────

/** Kalıbın (`kalip/rejim.ts` › `rejimCumleGirdisi`) puanlanan okumalardan ölçtüğü sayılar. */
export interface RejimCumleSatirGirdisi {
  ok: number;
  scored: number;
  trendOk: number;
  trendN: number;
  rangeOk: number;
  rangeN: number;
  inBox: number;
  outBox: number;
  dal: 'dar' | 'yonlu' | 'sahte' | null;
  esik: number | null;
  a: number | null;
  b: number | null;
  c: number | null;
  d: number | null;
  fakeIn: number | null;
  fakeOut: number | null;
}

/**
 * Pilot `sentence`: önce isabet + bitiş (pilot 1. cümle, p09.json `isabet` · `isabetTrend` · `isabetYatay` · `bitis`),
 * sonra TEK dal (pilot 2. cümle; sıra dar → yönlü → sahte, hiçbiri tutmazsa yalnız isabet). Ortalama sahte kırılım
 * pilot `CK.fmt(…, 1)` gibi tek ondalık.
 */
export function rejimCumleleri(r: RejimCumleSatirGirdisi): CumleSatiri[] {
  const out: CumleSatiri[] = [
    satir('isabet', { ok: sayi(r.ok), scored: sayi(r.scored) }),
    satir('isabetTrend', { trendOk: sayi(r.trendOk), trendN: sayi(r.trendN) }),
    satir('isabetYatay', { rangeOk: sayi(r.rangeOk), rangeN: sayi(r.rangeN) }),
    satir('bitis', { inBox: sayi(r.inBox), outBox: sayi(r.outBox) }),
  ];
  switch (r.dal) {
    case 'dar':
      return [...out, satir('dar', { narrow: sayi(r.esik), a: sayi(r.a), b: sayi(r.b) }), satir('genis', { c: sayi(r.c), d: sayi(r.d) })];
    case 'yonlu':
      return [...out, satir('yonlu', { diry: sayi(r.esik), a: sayi(r.a), b: sayi(r.b) }), satir('yanal', { c: sayi(r.c), d: sayi(r.d) })];
    case 'sahte':
      return [...out, satir('sahteYatay', { fakeIn: d('sayi', r.fakeIn, 1) }), satir('sahteTrend', { fakeOut: d('sayi', r.fakeOut, 1) })];
    default:
      return out;
  }
}

// ─── P10 (pilot `renderK5` :632-:633) ─────────────────────────────────────

export interface IkiliCumleSatirGirdisi {
  n: number
  hits: number
  lazy: number
  gap: number
  sh: number
  kazandi: boolean
}

/**
 * S-P10-2 (g): P10 tur cümlesi, pilot sırasıyla — 1. satır isabet + tembel (`k5-c1`), 2. satır ortalama fark + 15 gün
 * uzaklığı (`k5-c2`; pilot `dec(…, 2)` iki ondalık), sonra turun hükmü (karnedeki ROUND WON satırının cümlesi). Yalnız
 * tur KAPANDI'da (ROUND ölçülen); şablonlar ders metninde (`p10.json` › `sonucCumleleri`, C-P10).
 */
export function ikiliCumleleri(r: IkiliCumleSatirGirdisi): CumleSatiri[] {
  return [
    satir('isabet', { n: sayi(r.n), hits: sayi(r.hits) }),
    satir('tembel', { lazy: sayi(r.lazy) }),
    satir('fark', { gap: d('sayi', r.gap, 2) }),
    satir('kisa', { sh: d('sayi', r.sh, 2) }),
    satir(r.kazandi ? 'kazandi' : 'kazanilmadi'),
  ];
}

/** Şablondaki `{{ad}}` tutucuları (nöbet: her satırın değer anahtarı şablonun tutucularıyla birebir). */
export function sablonTutuculari(sablon: string): string[] {
  return [...sablon.matchAll(/\{\{([a-zA-Z0-9]+)\}\}/g)].map((m) => m[1]!).sort();
}

// ─── P16 (pilot `sentence(list)` P16-T106:802-809) ─────────────────────────

export interface P16CumleGirdisi {
  /** Turun sayılan (seçimli) kartları — pilot `list`. */
  sayilan: number;
  /** Puanlanan (yolu KARARSIZ değil). */
  puanlanan: number;
  isabet: number;
  tembel: { yol: string; isabet: number } | null;
  kararsiz: number;
  /** Seçilen ve piyasanın gittiği yolların sayısı, DOGRUDAN/GERI_TEST/DINLENME/BASARISIZ sırasıyla «a/b/c/d». */
  secilen: string;
  piyasa: string;
}

/**
 * Pilot iki cümlesi satırlara bölünür; anahtarlar ve yer tutucular `p16.json › sonucCumleleri` (C-P16): `puanlanan` {scored, n}
 * · `isabet` {hits} · `tembel` {path, lazy} (yalnız puanlanan varsa) · `kararsiz` {undecided} (yalnız varsa) · `dagilim`
 * {picked, market}. `path` yolun kısa adı (X63 `etiket`: `train:p16.yolKisa.<yol>`).
 */
export function p16Cumleleri(s: P16CumleGirdisi): CumleSatiri[] {
  const out: CumleSatiri[] = [satir('puanlanan', { scored: sayi(s.puanlanan), n: sayi(s.sayilan) }), satir('isabet', { hits: sayi(s.isabet) })];
  if (s.tembel) out.push(satir('tembel', { path: etiketDegeri(`train:p16.yolKisa.${s.tembel.yol}`), lazy: sayi(s.tembel.isabet) }));
  if (s.kararsiz > 0) out.push(satir('kararsiz', { undecided: sayi(s.kararsiz) }));
  out.push(satir('dagilim', { picked: metinDegeri(s.secilen), market: metinDegeri(s.piyasa) }));
  return out;
}

/** Tur bitmeden (sefer açık): cümle yerine `turBitmedi` {round} (C-P16). */
export function p16TurBitmedi(round: number): CumleSatiri[] {
  return [satir('turBitmedi', { round: sayi(round) })];
}

// ─── P17 (pilot `sentence(zs)` P17-T110:683-696) ─────────────────────────────

export interface P17CumleGirdisi {
  ok: number;
  n: number;
  retDondu: { a: number; b: number };
  kabulDonmedi: { a: number; b: number };
  /** Fitili `esik`%+ seviyeler (a/b) · gövdeli seviyeler (c/d); iki grup da doluysa. */
  fitil: { esik: number; a: number; b: number; c: number; d: number } | null;
  /** Fitil dalı yoksa: bir kez uğranan (a/b) · `many`+ ziyaretli (c/d); iki grup da doluysa. */
  ziyaret: { many: number; a: number; b: number; c: number; d: number } | null;
}

/**
 * Pilot iki cümlesi satırlara bölünür (pilot `slice(0,2)`: ilk cümle üç parça + en çok bir ikinci cümle iki parça); anahtarlar ve
 * yer tutucular `p17.json › sonucCumleleri` (C-P17): `isabet` {ok, n} · `retDondu` {a, b} · `kabulDonmedi` {a, b} · fitil dalı
 * `fitil` {wicky, a, b} + `govde` {c, d} · ziyaret dalı `ziyaretBir` {a, b} + `ziyaretCok` {many, c, d}.
 */
export function p17Cumleleri(s: P17CumleGirdisi): CumleSatiri[] {
  const out: CumleSatiri[] = [
    satir('isabet', { ok: sayi(s.ok), n: sayi(s.n) }),
    satir('retDondu', { a: sayi(s.retDondu.a), b: sayi(s.retDondu.b) }),
    satir('kabulDonmedi', { a: sayi(s.kabulDonmedi.a), b: sayi(s.kabulDonmedi.b) }),
  ];
  if (s.fitil) out.push(satir('fitil', { wicky: sayi(s.fitil.esik), a: sayi(s.fitil.a), b: sayi(s.fitil.b) }), satir('govde', { c: sayi(s.fitil.c), d: sayi(s.fitil.d) }));
  else if (s.ziyaret) out.push(satir('ziyaretBir', { a: sayi(s.ziyaret.a), b: sayi(s.ziyaret.b) }), satir('ziyaretCok', { many: sayi(s.ziyaret.many), c: sayi(s.ziyaret.c), d: sayi(s.ziyaret.d) }));
  return out;
}

/** Tur bitmeden: cümle yerine `turBitmedi` {round} (C-P17; `round` = tur boyu, bölge sayısı). */
export function p17TurBitmedi(round: number): CumleSatiri[] {
  return [satir('turBitmedi', { round: sayi(round) })];
}

// ─── P18 (pilot `sentence(list)` P18-T095:913-920) ───────────────────────────

export interface P18CumleGirdisi {
  /** Turun sayılan (KİLİTLİ) kartları — pilot `list` (çağrılı pencere). */
  sayilan: number;
  isabet: number;
  /** En sık ölçülen okuma (eşitlikte H → A → D → B) ve isabeti; sayılan yoksa null. */
  tembel: { okuma: string; isabet: number } | null;
  /** Seçilen ve piyasanın gösterdiği okumaların sayısı, H/A/D/B sırasıyla «a/b/c/d» (pilot `READS.map(n|m).join('/')`). */
  secilen: string;
  piyasa: string;
}

/**
 * Pilot iki cümlesi satırlara bölünür; anahtarlar ve yer tutucular `p18.json › sonucCumleleri` (C-P18): `isabet` {hits, n} ·
 * `tembel` {read, lazy} (yalnız sayılan varsa) · tembel üç hâli (C-P18 kabulü: geçti `tembelGecti` · eşit `tembelEsit` · altında
 * `tembelAlti`; `kazandi` katı) · `dagilim` {picked, market}. `read` okumanın adı (X63 `etiket`: `train:p18.okuma.<kod>`, kod H/A/D/B).
 */
export function p18Cumleleri(s: P18CumleGirdisi): CumleSatiri[] {
  const out: CumleSatiri[] = [satir('isabet', { hits: sayi(s.isabet), n: sayi(s.sayilan) })];
  if (s.tembel) {
    out.push(satir('tembel', { read: etiketDegeri(`train:p18.okuma.${s.tembel.okuma}`), lazy: sayi(s.tembel.isabet) }));
    out.push(satir(s.isabet > s.tembel.isabet ? 'tembelGecti' : s.isabet === s.tembel.isabet ? 'tembelEsit' : 'tembelAlti'));
  }
  // X63: dörder sayı aynen; harf dizisi `onEtiket` (pilot «H/A/D/B 3/4/2/0» · TR «U/E/A/D …»), dile göre istemcide.
  const okumaKisa = (v: string): CumleDegeri => ({ ...metinDegeri(v), onEtiket: 'train:p18.okumaKisa' });
  out.push(satir('dagilim', { picked: okumaKisa(s.secilen), market: okumaKisa(s.piyasa) }));
  return out;
}

/** Tur bitmeden: cümle yerine `turBitmedi` {round} (C-P18; `round` = sayılan kart hedefi). */
export function p18TurBitmedi(round: number): CumleSatiri[] {
  return [satir('turBitmedi', { round: sayi(round) })];
}
