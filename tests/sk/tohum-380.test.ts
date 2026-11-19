/**
 * Blok 380 · iOS 267/269 deneme satırları Server i18n evinde (2026-10-22)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Neden: iOS 267 (üst çubuk deneme çipi) ve 269 (deneme sinemaları) 27 `sk.*`
 * anahtarını iOS'ta doğurdu; Server tohumuna hiç girmediler (hiçbir Server
 * dalında `i18n/en/deneme.json` yoktu). iOS `ayna.py --i18n` onları «FAZLA —
 * Server'a taşınmalı» diye yazar; Server `i18n-tohum-ayna` A1–A4 kırmızı kalır
 * (iOS Blok 378 ölçümü). Ev Server'dır (KARAR 16 · ANDROID-MIMARI-NOTU §3.2):
 * satırlar iOS `sk` 07948ab5'ten bayt bayt tohumlanır.
 *
 *   T1 27 anahtar EN ve TR katalogda (bar 3 · deneme 22 · terminal 2)
 *   T2 TR değeri başka gözün onayladığı bayt (Server biçimi, `{{pN}}`):
 *      deneme 22 → onay 27 §A + onay 28 (iOS `sk_deneme_toreni_guard` ONAYLI_TR)
 *      terminal 2 → onay 21 §B (iOS `grafik_cevrimdisi_guard`)
 *      bar 3 → onay 21 §C (web `tr/appbar.json` trial* ile bayt bayt)
 *   T3 hiçbiri `i18n.onaysiz.tr` ya da `i18n.bekleyen.tr` defterinde değil
 *      (yazan onaylamaz, KARAR 81 c: onay iOS'ta zaten verildi; Server yeni
 *      satır doğurmadı). Değer değişirse T2 kırmızı → satır yeni okumaya döner.
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const EV = path.join(KOK, 'src/content/sk/i18n');
const MANIFEST = path.join(KOK, 'src/content/sk/index.json');

const json = (p: string) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {});

/** Onaylı TR baytı, Server biçimi (iOS `%@`/`%d` → `{{p1}}`, ikinci yer tutucu `{{p2}}`). */
const ONAYLI_TR: Record<string, string> = {
  'bar:trial': 'DENEME',
  'bar:trial.ends': 'DENEME BİTİYOR',
  'bar:trial.aria': 'İlk 30 dakikan',
  'deneme:acilim.aria': '{{p1}} deneme klavyesi açıldı',
  'deneme:acilim.replay': 'DENEME TEKRARI · BEŞ DAKİKA',
  'deneme:acilim.dakika': '{{p1}}. DAKİKA · DENEME KLAVYESİ AÇILDI',
  'deneme:acilim.kalan': 'Yalnız Fun modülleri · {{p1}} kaldı',
  'deneme:acilim.kusan': 'Kuşan',
  'deneme:acilim.sonra': 'Sonra',
  'deneme:bitis.baslik': 'Deneme biter',
  'deneme:bitis.besdakika': 'BEŞ DAKİKA DOLDU',
  'deneme:bitis.dakika30': '30. DAKİKA',
  'deneme:bitis.aiarti': "Geri mi istiyorsun? Reforge et. Standard'ın şimdiden +{{p1}}.",
  'deneme:bitis.aisifir': "Geri mi istiyorsun? Reforge et. Standard'ın +0'da bekliyor.",
  'deneme:bitis.orsagit': "Quantum Reforge'a git",
  'deneme:bitis.devam': 'Oynamaya devam et',
  'deneme:bitis.kendin': 'Kendi klavyelerin olduğu gibi kalır.',
  'deneme:kusan.kapali': 'Terminal şu an kapalı.', // #399 · DENETIM-TR-ONAY-231 satır 7
  'deneme:gorunum.standard': 'Solmuş plastik, ışık yok.',
  'deneme:gorunum.paragon': 'Metal bir kenar ve tuşların arasında soluk bir amber ışıltı.',
  'deneme:gorunum.ancient': 'Yıpranmış koyu metal, sabit bir ışık.',
  'deneme:gorunum.legendary': 'Metale kazınmış kod satırları; ışık satırların içinden okunur.',
  'deneme:gorunum.ancient-legendary': 'Aynı satırlar koyu metale işlenmiş; oyuklardan sabit, güçlü bir ışık gelir.',
  'deneme:gorunum.primal': 'Çatlaklardan kalp atışı gibi atan bir ışık.',
  'deneme:gorunum.pal': 'İçindekini zor tutuyor; her ek yerinden kor sızıyor.',
  'terminal:grafik.sonGorulen': 'ÇEVRİMDIŞI · son görülen {{p1}} · {{p2}} önce',
  'terminal:sonGorulenOnce': 'son görülen {{p1}} · {{p2}} önce',
};

const ANAHTARLAR = Object.keys(ONAYLI_TR);
const bol = (a: string) => {
  const i = a.indexOf(':');
  return [a.slice(0, i), a.slice(i + 1)] as const;
};
const deger = (dil: 'en' | 'tr', a: string): string | undefined => {
  const [grup, k] = bol(a);
  return json(path.join(EV, dil, `${grup}.json`))[k];
};

describe('Blok 380 · iOS 267/269 deneme satırları Server i18n evinde', () => {
  it('T1 27 anahtar EN ve TR katalogda (bar 3 · deneme 22 · terminal 2)', () => {
    expect(ANAHTARLAR).toHaveLength(27);
    const eksik = ANAHTARLAR.flatMap((a) =>
      (['en', 'tr'] as const).filter((d) => typeof deger(d, a) !== 'string').map((d) => `${d}/${a}`),
    );
    expect(eksik).toEqual([]);
  });

  it('T2 TR değeri onaylı bayt (onay 21 §B/§C · 27 §A · 28)', () => {
    const farkli = ANAHTARLAR.filter((a) => deger('tr', a) !== ONAYLI_TR[a]).map(
      (a) => `${a}: ${JSON.stringify(deger('tr', a))} ≠ ${JSON.stringify(ONAYLI_TR[a])}`,
    );
    expect(farkli).toEqual([]);
  });

  it('T3 onaysız ve bekleyen defterlerinde yok', () => {
    const { onaysiz, bekleyen } = json(MANIFEST).i18n;
    expect(ANAHTARLAR.filter((a) => onaysiz.tr.includes(a))).toEqual([]);
    expect(ANAHTARLAR.filter((a) => bekleyen.tr.includes(a))).toEqual([]);
  });
});
