/**
 * SK I18N · TR onay uygulaması (Blok 127, 2026-10-09; KARAR 81 c)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Neden: `i18n.onaysiz.tr` defterinde 71 satır vardı (Blok 104 boards 31 +
 * kesimKayit 25 · Blok 113 paket 12 + ors 2 · Blok 118 `events:soru`). Yazan
 * onaylamaz; Blok 124 (yazmayan taze göz, `DENETIM-TR-ONAY-2026-10-09.md`
 * §A–§D) 70'ini okudu: 68 ONAY, 2 DÜZELT. Bu dilim okumayı UYGULAR, onay
 * vermez: ONAY'lar listeden çıkar, DÜZELT'lerin önerilen TR'si yazılır ve
 * yazılan satır listede KALIR (sonraki okuma çıkarır). `events:soru` 124'ün
 * okuduğu ağaçta (b59befa4) yoktu → listede kalır.
 *
 *   O1 defterde 124'ün ONAY'ı 0; iki DÜZELT + `events:soru` yazıldığında
 *      defterdeydi, Blok 140 okudu (ONAY), Blok 146 çıkardı → defterde değil
 *      (sonraki dilimlerin yazdığı yeni satır deftere girebilir — onu bu nöbet kırmaz)
 *   O2 onay okunan cümleyi bağlar: 68 satırın TR'si 124'ün okuduğu cümleyle
 *      bayt bayt aynı (bugün ya da ileride TR değişirse satır deftere geri
 *      girmelidir — değişen onaylı satır kırmızıdır)
 *   O3 DÜZELT-1 `boards:kulvar.play` TR "Kripto piyasası" — aynı rol tek söz:
 *      `kesimKayit:kulvar.play` "Fun · kripto piyasası" ile aynı; boards +
 *      kesimKayit TR'de "CryptoMarket" 0 (iOS Classic modül adı başka rol)
 *   O4 DÜZELT-2 `boards:sirada` TR "{{p1}} SIRALANDI" — EN sayımdır ("12
 *      ranked"); TR "12 SIRADA" sıra numarası okunur → yalın "SIRADA" 0
 *   O5 yazan onaylamaz: değişen iki satırı yazan (127) değil okuyan (Blok 140)
 *      onayladı; TR = 140'ın okuduğu cümle (`i18n-tr-onay-140.test.ts` P2)
 *
 * Kaynak: `DENETIM-TR-ONAY-2026-10-09.md` (Blok 124, Fable 5.1 · High,
 * orkestra local_b0792b2c). Okunan cümle tablosu aşağıda, denetim
 * tablolarının TR sütunu; bu dilimin taban ağacıyla (a527bcc7) fark 0.
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const EV = path.join(KOK, 'src/content/sk/i18n');
const MANIFEST = path.join(KOK, 'src/content/sk/index.json');

const oku = (dil: 'en' | 'tr', g: string): Record<string, string> =>
  JSON.parse(fs.readFileSync(path.join(EV, dil, `${g}.json`), 'utf8'));
const tr = (b: string) => {
  const i = b.indexOf(':');
  return oku('tr', b.slice(0, i))[b.slice(i + 1)];
};
const onaysiz = (): string[] => JSON.parse(fs.readFileSync(MANIFEST, 'utf8')).i18n.onaysiz?.tr ?? [];

/** Blok 124 ONAY (68): anahtar → okunan TR cümle. */
// Blok 438-S (KARAR 123 S2 devamı): `boards:katil.arena` «battle royale» → «Royale maçı»; 124'ün okuduğu cümle tarihçe,
// bugünkü bayt bu tablodan (ek391 onaysız defteri; yeni onay okuması çıkarır).
const SONRA_438: Record<string, string> = { 'boards:katil.arena': 'Burada görünmek için bir düello ya da Royale maçı bitir.' };

export const ONAY_124: ReadonlyArray<readonly [string, string]> = [
  ["boards:grup.ranked", "RANKED · KEYS"],
  ["boards:grup.fun", "FUN"],
  ["boards:grup.odulsuz", "ÖDÜLSÜZ"],
  ["boards:kulvar.tradeAvg", "İşlem PnL ortalaması"],
  ["boards:kulvar.account", "Hesap %"],
  ["boards:kulvar.team", "Takım"],
  ["boards:kulvar.arcade", "Arcade"],
  ["boards:kulvar.manip", "Manipülasyon"],
  ["boards:kulvar.lfa", "LFK"],
  ["boards:kulvar.mergeFall", "Merge Fall"],
  ["boards:kulvar.arena", "PvP Arena"],
  ["boards:kulvar.volume", "Hacim"],
  ["boards:kulvar.winRate", "Kazanma oranı"],
  ["boards:donem.gunluk", "GÜNLÜK"],
  ["boards:donem.haftalik", "HAFTALIK"],
  ["boards:donem.aylik", "AYLIK"],
  ["boards:donem.tumZamanlar", "TÜM ZAMANLAR"],
  // Blok 166 çoğul: `boards:puan` → `puan_one` + `puan_other`; okunan cümle `_other`da bayt bayt
  // (TR one = other; yeni `_one` satırı yazanındır → onaysiz.tr, `tr-dilim-166` C4).
  ["boards:puan_other", "{{p1}} puan"],
  ["boards:odul.h2oGold", "{{p1}} H2O · {{p2}} gold"],
  ["boards:katil.ranked", "Burada görünmek için bir Ranked işlem kapat."],
  ["boards:katil.play", "Burada görünmek için Fun'da işlem yap."],
  ["boards:katil.arcade", "Burada görünmek için bir Arcade turu oyna."],
  ["boards:katil.manip", "Burada görünmek için manipülasyon modunda bir pozisyon kapat ya da bir token sat."],
  ["boards:katil.lfa", "Burada görünmek için bir LFK koşusu ya da odak seansı bitir."],
  ["boards:katil.mergeFall", "Burada görünmek için bir Merge Fall oyunu bitir."],
  ["boards:katil.arena", "Burada görünmek için bir düello ya da battle royale bitir."],
  ["boards:kurulmamis", "BU KULVAR ŞU AN ÇALIŞMIYOR"], // #399 · DENETIM-TR-ONAY-231 satır 4
  ["boards:tahtaYok", "SUNUCU BU KULVAR İÇİN TABLO TUTMUYOR"],
  ["boards:okunamadi", "SUNUCUNUN CEVABI OKUNAMADI"],
  ["kesimKayit:kayitlarAcik", "· KAZANAN KAYITLARI HER KESİMDEN SONRA AÇILIR"],
  ["kesimKayit:baslik", "KESİM ÖDÜLLERİ"],
  ["kesimKayit:keys", "KAZANILAN KEYS"],
  ["kesimKayit:h2o", "KAZANILAN H2O"],
  ["kesimKayit:gold", "KAZANILAN GOLD"],
  ["kesimKayit:h2oDeger", "{{p1}} H2O"],
  ["kesimKayit:goldDeger", "{{p1}} gold"],
  ["kesimKayit:enIyi", "EN İYİ SIRA"],
  ["kesimKayit:yok", "henüz kesim yok"],
  ["kesimKayit:odulYok", "Bu kez ödüllü bir ilk 100'de sıran yok."],
  ["kesimKayit:h2oArti", "+{{p1}} H2O"],
  ["kesimKayit:goldArti", "+{{p1}} gold"],
  ["kesimKayit:kulvar.tradeAvg", "Ranked · işlem PnL ortalaması"],
  ["kesimKayit:kulvar.account", "Ranked · hesap %"],
  ["kesimKayit:kulvar.team", "Ranked · takım"],
  ["kesimKayit:kulvar.play", "Fun · kripto piyasası"],
  ["kesimKayit:kulvar.arcade", "Fun · Arcade"],
  ["kesimKayit:kulvar.manip", "Fun · manipülasyon modu"],
  ["kesimKayit:kulvar.lfa", "Fun · LFK"],
  ["kesimKayit:kulvar.mergeFall", "Fun · Merge Fall"],
  ["kesimKayit:kulvar.arena", "Fun · PvP Arena"],
  ["kesimKayit:kulvar.weeklyTradeAvg", "Haftalık · işlem PnL ortalaması"],
  ["kesimKayit:kulvar.weeklyAccount", "Haftalık · hesap %"],
  ["kesimKayit:kulvar.monthlyTradeAvg", "Aylık · işlem PnL ortalaması"],
  ["kesimKayit:kulvar.monthlyAccount", "Aylık · hesap %"],
  ["paket:blurb.cosmetic", "Tuş kapakları, animasyonlar, rozetler, çerçeveler ve profil resimleri."],
  ["paket:ad.scroll", "Scroll Paketi"],
  ["paket:ad.cosmetic", "Kozmetik Paketi"],
  ["paket:oran.scroll.copy-1", "1 Copy Scroll"],
  ["paket:oran.scroll.copy-3", "3 Copy Scroll"],
  ["paket:oran.scroll.boost-1", "1 Boost Scroll"],
  ["paket:oran.scroll.boost-2", "2 Boost Scroll"],
  ["paket:oran.scroll.boost-5", "5 Boost Scroll"],
  ["paket:oran.cosmetic.common", "Sıradan kozmetik"],
  ["paket:oran.cosmetic.rare", "Nadir kozmetik"],
  ["paket:oran.cosmetic.epic", "Destansı kozmetik"],
  ["paket:oran.cosmetic.relic", "Kalıntı kozmetik"],
  ["ors:engel.copyyok", "Copy Scroll kalmadı. Bir Scroll paketi aç."],
  ["ors:engel.boostyok", "Boost Scroll kalmadı. Onsuz vur ya da bir Scroll paketi aç."],
];
export const DUZELT_124 = { 'boards:kulvar.play': 'Kripto piyasası', 'boards:sirada': '{{p1}} SIRALANDI' } as const;
/** 124'ün okuduğu ağaçtan sonra doğan onaysız satır (Blok 118). */
export const SONRADAN = ['events:soru'] as const;

describe('SK i18n · TR onay uygulaması (Blok 127, KARAR 81 c)', () => {
  it('O1 · defterde 124 ONAY\'ı 0; iki DÜZELT + events:soru Blok 140 okudu, defterde değil', () => {
    expect(ONAY_124.length).toBe(68);
    const d = onaysiz();
    expect(ONAY_124.map(([b]) => b).filter((b) => d.includes(b))).toEqual([]);
    expect([...Object.keys(DUZELT_124), ...SONRADAN].filter((b) => d.includes(b))).toEqual([]);
  });

  it('O2 · onay okunan cümleyi bağlar: 68 onaylı satır deftere değil, okunan TR\'ye eşit', () => {
    const d = onaysiz();
    const ayrisan = ONAY_124.filter(([b, okunan]) => d.includes(b) || tr(b) !== (SONRA_438[b] ?? okunan)).map(([b, okunan]) => `${b}: «${tr(b)}» (okunan «${SONRA_438[b] ?? okunan}»)${d.includes(b) ? ' · defterde' : ''}`);
    expect(ayrisan).toEqual([]);
  });

  it('O3 · kulvar.play TR "Kripto piyasası" = kesimKayit kardeşi; TR\'de CryptoMarket 0', () => {
    expect(tr('boards:kulvar.play')).toBe(DUZELT_124['boards:kulvar.play']);
    expect(tr('kesimKayit:kulvar.play').toLocaleLowerCase('tr')).toBe(`fun · ${tr('boards:kulvar.play').toLocaleLowerCase('tr')}`);
    const cm = ['boards', 'kesimKayit'].flatMap((g) => Object.entries(oku('tr', g)).filter(([, v]) => /cryptomarket/i.test(v)).map(([k]) => `${g}:${k}`));
    expect(cm).toEqual([]);
  });

  it('O4 · sirada TR sayım okunur: "{{p1}} SIRALANDI"; yalın "SIRADA" 0', () => {
    expect(oku('en', 'boards').sirada).toBe('{{p1}} RANKED');
    expect(tr('boards:sirada')).toBe(DUZELT_124['boards:sirada']);
    expect(/\bSIRADA\b/.test(tr('boards:sirada'))).toBe(false);
  });

  it('O5 · yazan onaylamaz: değişen iki satırı okuyan (Blok 140) onayladı, TR okunan cümle', () => {
    for (const b of Object.keys(DUZELT_124)) expect([b, onaysiz().includes(b), tr(b)]).toEqual([b, false, DUZELT_124[b as keyof typeof DUZELT_124]]);
  });
});
