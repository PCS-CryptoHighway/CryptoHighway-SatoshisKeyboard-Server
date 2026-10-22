/**
 * ONAY 42 ÇAPASI (Blok 318 · `DENETIM-TR-ONAY-42-SERVER-2026-10-15.md` §A/§L · 11/11 ONAY)
 * ════════════════════════════════════════════════════════════════════════════════
 *
 * Onay 42'nin okuduğu 11 TR satırı başka gözün ONAYLADIĞI bayttadır. Bu satırların hiçbiri
 * bir "onaysız" defterinde durmuyordu (seed / Gün Defteri / Sefer / Çıplak Zincir için defter
 * yok — §L "defter yok"); çıkarılacak satır 0. Çapa onaylı listeyi çiviler: satır değişirse
 * yeni bayt yeni onay ister (gevşetme yok — `toBe`, alt dize değil).
 *
 *  O1 ONAYLI BAYT — 11 satırın her biri kaynağında onay 42 baytıyla birebir.
 *  O2 ONAYSIZ 0 — bu dalın 318 satırları için bekleyen onay listesi boş.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { METINLER, RITIM_TANIMLARI, SESSIZ_KAYIP } from '../../src/content/gun-defteri/gun-defteri.icerik';

const KOK = join(__dirname, '../..');
const oku = (yol: string) => readFileSync(join(KOK, yol), 'utf-8');
const DIZE = `'(?:[^'\\\\\\n]|\\\\.)*'|"(?:[^"\\\\\\n]|\\\\.)*"`;
const coz = (lit: string) => lit.slice(1, -1).replace(/\\(['"\\])/g, '$1');
const anahtar = (yol: string, ad: string) => {
  const m = oku(yol).match(new RegExp(`\\b${ad}:\\s*(${DIZE})`));
  if (!m) throw new Error(`${yol}: ${ad} yok`);
  return coz(m[1]);
};

/** Onay 42 §A — 11 satır, bayt bayt. */
const ONAYLI: Array<[string, () => unknown, unknown]> = [
  ['#1 ITEM_TR.APS_MASTER', () => anahtar('src/seed/content-translation.seed.ts', 'APS_MASTER'),
    'Her APS vuruşun kombosuna +%100 ekler. APS tavanı eşya seviyesine eşittir.'],
  ['#2 ITEM_TR.OMEGATSU_MASTER', () => anahtar('src/seed/content-translation.seed.ts', 'OMEGATSU_MASTER'),
    'Omegatsu içinde zincir eşya seviyesi kadar katlanır, en az 1x.'],
  ['#3 ITEM_TR.FIRE_MASTER', () => anahtar('src/seed/content-translation.seed.ts', 'FIRE_MASTER'),
    "Her 10 APS bir fire yığını ekler. Her fire yığını 0,1 sn'de bir +1 kombo ekler. Ömür 100 sn."],
  ['#4 ITEM_TR.ATACK_MASTER', () => anahtar('src/seed/content-translation.seed.ts', 'ATACK_MASTER'),
    'Her vuruş eşya seviyesi başına +1 kombo taşır.'],
  ['#5 ITEM_TR.PRISM_REFRACTOR', () => anahtar('src/seed/content-translation.seed.ts', 'PRISM_REFRACTOR'),
    "Omegatsu faz tabanı 10x'ten eşya seviyesi başına +1x yükselir."],
  ['#6 kota-doldu-hxp.trMetin', () => METINLER.find(m => m.kimlik === 'kota-doldu-hxp')?.trMetin,
    "Koşuların sayılmaya devam ediyor: skor, Sanal $ ve düşüş etkilenmiyor. Yalnız HXP sonraki güne kalıyor; o gün 00:00 UTC'de açılıyor."],
  ['#7 SESSIZ_KAYIP.etkilenmeyenlerTr', () => [...SESSIZ_KAYIP.etkilenmeyenlerTr], ['skor', '$', 'düşüş']],
  ['#8 GUN.trSaat', () => RITIM_TANIMLARI.find(r => r.ritim === 'GUN')?.trSaat, "00:00 UTC'de döner."],
  ['#9 HAFTA.trSaat', () => RITIM_TANIMLARI.find(r => r.ritim === 'HAFTA')?.trSaat, "Pazartesi 00:00 UTC'de döner."],
  ['#10 notaKarsilik.tr', () => {
    const s = oku('src/content/ciplak-zincir/ciplak-zincir.yuzey.ts');
    const i = s.indexOf("kimlik: 'notaKarsilik'");
    return coz(s.slice(i).match(new RegExp(`\\btr:\\s*(${DIZE})`))![1]);
  }, 'Skor yok, kombo yok, düşüş yok, sıra yok. Geri gelen bir kayıttır.'],
  // KARAR 124 (Blok 408): iki «parça» → teçhizat; yeni bayt onay 95 okur.
  // Blok 417: onay 98 §L «günlük» düştü (bd509ec9ddc8).
  ['#11 sefer bosDurumTr', () => anahtar('src/features/sefer/sefer.icerik.ts', 'bosDurumTr'),
    "Sefere yollayacak teçhizat yok. Yol yalnız kazandığını alır: LFA'da düşen ya da tablonun ödediği teçhizat."],
];

/** Onay bekleyen 318 satırı. Onay 42 sonrası BOŞ; yeni satır eklenirse buraya girer ve okunur. */
const ONAYSIZ_318: string[] = [];

describe('Blok 318 — onay 42 çapası (11/11 ONAY)', () => {
  it.each(ONAYLI)('O1 — %s onaylı baytla birebir', (_ad, al, beklenen) => {
    expect(al()).toEqual(beklenen);
  });

  it('O2 — onaysız 318 satırı 0; onaylı liste tam 11', () => {
    expect(ONAYSIZ_318).toEqual([]);
    expect(ONAYLI.length).toBe(11);
  });
});
