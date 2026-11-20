/**
 * Train i18n sayım nöbeti — DB'SİZ, pre-push BEŞİNCİ KAPI'da (2026-11-14, orkestra 196adbbb «A olur»)
 *
 * NİYE: 11-13'te X200 `train:p18.siradaki`'yi ekledi; sayım kayması (P18 55 ≠ 54) push'tan geçti ve sk'de taban kırmızısı
 * oldu — sayımı tutan `sk-train-k` / `sk-train-etiket` Prisma'ya uzandığı için DB'siz kapıya giremiyordu (ölçüldü:
 * yalıtımda 140 sn + asılı süreç). Bu dosya YALNIZ dosya okur (`fs` + `crypto`; `src` modülü yüklemez) → < 5 sn, süreç
 * kendiliğinden kapanır. İki süit aynen kalır; buradaki iddialar onların sayım/mühür satırlarının push-anı kopyasıdır.
 *
 *  N1 — EN ve TR train.json aynı anahtar kümesi; sayı = manifest `i18n.grup.train` = SAYI (anahtar ekleyen bu satırı
 *       ve manifesti birlikte günceller — `node tools/sk-icerik/i18n-tohum.mjs`).
 *  N2 — onaysız TR defteri (`i18n.onaysiz.tr`, `i18n.bekleyen.tr`) train anahtarı TAŞIMAZ (onaysız anahtar push'a çıkmaz).
 *  N3 — ön ek sayım tablosu (kalıp/ders başına): bir dersin anahtarı eklenir/silinirse hangi ders olduğu görünür.
 *  N4 — Onay mühürleri (sha256[:12] of JSON [[anahtar, değer], …], `sk-train-etiket` ile aynı formül ve aynı kümeler):
 *       Onay 243 (P18 54) · Onay 280 (`p18.siradaki`) · Onay 235 (P16 56); P18 toplamı 55.
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

const KOK = path.join(__dirname, '../..');
const oku = (d: string) => JSON.parse(fs.readFileSync(path.join(KOK, `src/content/sk/i18n/${d}/train.json`), 'utf8')) as Record<string, string>;
const EN = oku('en');
const TR = oku('tr');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/index.json'), 'utf8')) as {
  i18n: { grup: Record<string, number>; onaysiz: { tr: string[] }; bekleyen: { tr: string[] } };
};
const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
const muhur = (j: Record<string, string>, anahtarlar: string[]) => sha(JSON.stringify(anahtarlar.map((k) => [k, j[k]])));

/** Train anahtar sayısı (2026-11-14, sk 08caa31a). */
const SAYI = 972;

/** Ön ek (ilk nokta öncesi) başına anahtar sayısı. */
const ON_EK_TABLOSU: Record<string, number> = {
  bolum: 6, durum: 13, etiket: 20, eylem: 2, hata: 11, ikiplan: 35, kart: 36, kok: 2, likidite: 1,
  p01: 21, p02: 22, p03: 47, p04: 36, p05: 49, p07: 38, p08: 31, p09: 86, p10: 64, p11: 40, p12: 56, p14: 75, p15: 54,
  p16: 62, p17: 64, p18: 62, push: 2, tasfiye: 7, yayma: 24, yol: 5, zamanaYayma: 1,
};

// Kümeler `sk-train-etiket` ile birebir (E · onay 243 / 280 / 235).
const p18Kumesi = (j: Record<string, string>) =>
  Object.keys(j).filter((k) => k.startsWith('p18.') && !k.startsWith('p18.sure.') && !k.startsWith('p18.olay.') && k !== 'p18.void.offline' && k !== 'p18.okumaKisa' && k !== 'p18.siradaki').sort();
const P16_1N = new Set(['p16.kapanisNotu', 'p16.okunuyor', 'p16.kararYok', 'p16.kararMumu', 'p16.cagri.satir', 'p16.karakter.bekliyor']);
const p16Kumesi = (j: Record<string, string>) => Object.keys(j).filter((k) => k.startsWith('p16.') && !P16_1N.has(k)).sort();

describe('Train i18n sayım nöbeti (DB\'siz)', () => {
  it('N1 EN = TR anahtar kümesi; sayı = manifest grubu = SAYI', () => {
    expect(Object.keys(TR).sort()).toEqual(Object.keys(EN).sort());
    expect([Object.keys(EN).length, MANIFEST.i18n.grup.train]).toEqual([SAYI, SAYI]);
  });

  it('N2 onaysız / bekleyen TR defteri train anahtarı taşımaz', () => {
    expect(MANIFEST.i18n.onaysiz.tr.filter((k) => k.startsWith('train:'))).toEqual([]);
    expect(MANIFEST.i18n.bekleyen.tr.filter((k) => k.startsWith('train:'))).toEqual([]);
  });

  it('N3 ön ek sayım tablosu', () => {
    const say: Record<string, number> = {};
    for (const k of Object.keys(EN)) {
      const on = k.split('.')[0]!;
      say[on] = (say[on] ?? 0) + 1;
    }
    expect(say).toEqual(ON_EK_TABLOSU);
  });

  it('N4 Onay mühürleri: 243 (P18 54) · 280 (p18.siradaki) · 235 (P16 56); P18 toplamı 55', () => {
    const p18 = p18Kumesi(TR);
    expect(p18Kumesi(EN)).toEqual(p18);
    expect(p18).toHaveLength(54);
    expect([muhur(TR, p18), muhur(EN, p18)]).toEqual(['e4ac35ac34f9', 'b82e76072f36']);
    expect([muhur(TR, ['p18.siradaki']), muhur(EN, ['p18.siradaki'])]).toEqual(['128247e7e55f', '9d246d2f6ba8']);
    expect([...p18, 'p18.siradaki'].filter((k) => k in TR)).toHaveLength(55);
    const p16 = p16Kumesi(TR);
    expect(p16Kumesi(EN)).toEqual(p16);
    expect(p16).toHaveLength(56);
    expect([muhur(TR, p16), muhur(EN, p16)]).toEqual(['2a9cf8892345', 'b9546ab19246']);
  });
});
