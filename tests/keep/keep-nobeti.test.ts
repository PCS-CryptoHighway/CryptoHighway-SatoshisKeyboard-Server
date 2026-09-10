/**
 * THE KEEP NÖBETİ — toplama hattının yasaları.
 *
 * ═══ NİYE VAR ══════════════════════════════════════════════════════════════
 * Bu hat, oyunun en kolay çürüyen yerine dokunuyor: bir koleksiyon rayı, bir
 * kez "küçük bir kolaylık" eklendiğinde sessizce bir gelir musluğuna döner.
 * Kurallar bu dosyada YAZILI değil ÇİVİLİ olsun diye nöbet önce yazıldı.
 *
 * Ve kuralın YORUMDA durması bir kapı değildir: bu depoda "kodun kendi yorumu
 * kusuru zaten yazıyordu" cümlesi defalarca geçti. Bir yorum boşluğu anlatır,
 * kapatmaz.
 *
 * ═══ YASALARIN ADI ════════════════════════════════════════════════════════
 *  K0 · VAKUM        — katalog gerçekten dolu mu (boş liste her kuralı geçer)
 *  K1 · KANALSIZ İÇERİK YOK
 *  K2 · KAZANILAN ≠ SATIN ALINAN
 *  K3 · GERİ SAYIM YOK
 *  K4 · TAVAN GÖRÜNÜR, EŞİK ARTAR
 *  K5 · İLK BASAMAKLAR RELİK BEKLEMEZ
 *  K6 · KOZMETİK ÖDER, PARA ÖDEMEZ
 *  K7 · ÖDÜL BİR `Item` SATIRI OLAMAZ
 *  K8 · KENDİ DEDUPE ANAHTARI
 *  K9 · ÖLÇÜLMEDEN MALİYET EKLENMEZ
 *  K10 · LFA DONUK
 *  K11 · TR PARİTESİ
 */

import {
  KEEP_ADI,
  KEEP_ALINMAYANLAR,
  KEEP_BASAMAKLARI,
  KEEP_BOS_DURUM,
  KEEP_HAREKETLERI,
  KEEP_KAYNAKLARI,
  KEEP_LORE,
  KEEP_MANTRA,
  KEEP_UX,
} from '../../src/features/keep/keep.katalogu';
import {
  GERI_SAYIM_SOZLUGU,
  KEEP_DEDUPE_ONEKI,
  YABANCI_DEDUPE_ONEKLERI,
  YASAK_ODUL_BIRIMLERI,
  acikBasamak,
  geriSayimDiliVarMi,
  ilkBasamaklarRelikBeklemedenAcilirMi,
  kalanPuan,
  keepDedupeAnahtari,
  keepTavani,
  sonrakiBasamak,
} from '../../src/features/keep/keep.hatti';

/** Ölçülen basamak sayısı — sayı DEĞİŞİRSE bu nöbet bilerek kırılır. */
const BEKLENEN_BASAMAK = 8;
/** Ölçülen kaynak sayısı (FIRST_CHAIN · TEN_CHAINS · GILD · FIRST_RELIC · SET_SEALED). */
const BEKLENEN_KAYNAK = 5;
/** Kanıt bir CÜMLE olmalı; "var" ya da "sonra" bir kanıt değildir. */
const MIN_KANIT = 40;

/** Oyuncunun GÖRDÜĞÜ tüm metinler — geri sayım/para taraması bunları gezer. */
function oyuncuMetinleri(): { yer: string; metin: string }[] {
  const cikti: { yer: string; metin: string }[] = [
    { yer: 'KEEP_ADI', metin: KEEP_ADI },
    { yer: 'KEEP_MANTRA', metin: KEEP_MANTRA },
    { yer: 'KEEP_LORE', metin: KEEP_LORE },
    { yer: 'BOS_DURUM.en', metin: KEEP_BOS_DURUM.en },
    { yer: 'BOS_DURUM.tr', metin: KEEP_BOS_DURUM.tr },
  ];
  for (const b of KEEP_BASAMAKLARI) {
    cikti.push({ yer: `basamak ${b.sira}.karoAdi`, metin: b.karoAdi });
    cikti.push({ yer: `basamak ${b.sira}.satirEn`, metin: b.satirEn });
    cikti.push({ yer: `basamak ${b.sira}.satirTr`, metin: b.satirTr });
  }
  for (const k of KEEP_KAYNAKLARI) {
    cikti.push({ yer: `kaynak ${k.kod}.ad`, metin: k.ad });
  }
  return cikti;
}

describe('THE KEEP — toplama hattı nöbeti', () => {
  // ───────────────────────────────────────────────────────────────────────
  it('K0 · VAKUM — katalog dolu; boş liste her kuralı sessizce geçerdi', () => {
    expect(KEEP_BASAMAKLARI.length).toBe(BEKLENEN_BASAMAK);
    expect(KEEP_KAYNAKLARI.length).toBe(BEKLENEN_KAYNAK);
    expect(KEEP_HAREKETLERI.length).toBeGreaterThan(0);
    expect(KEEP_ALINMAYANLAR.length).toBeGreaterThan(0);
    expect(oyuncuMetinleri().length).toBeGreaterThan(BEKLENEN_BASAMAK * 3);
    // Sözlüğün kendisi de boş olamaz — boş sözlük K3'ü vakuma düşürürdü.
    expect(GERI_SAYIM_SOZLUGU.length).toBeGreaterThan(5);
  });

  // ───────────────────────────────────────────────────────────────────────
  it('K1 · KANALSIZ İÇERİK YOK — her kaynak ve her basamak bir kazanım kanalı adı taşır', () => {
    const kanalsiz: string[] = [];
    for (const k of KEEP_KAYNAKLARI) {
      if (!k.kanal.trim()) kanalsiz.push(`kaynak ${k.kod}`);
      if (k.kanit.trim().length < MIN_KANIT) kanalsiz.push(`kaynak ${k.kod} (kanıt zayıf)`);
    }
    for (const b of KEEP_BASAMAKLARI) {
      if (!b.kanal.trim()) kanalsiz.push(`basamak ${b.sira}`);
    }
    expect(kanalsiz).toEqual([]);
  });

  it('K1b · her basamağın kanalı GERÇEK bir kaynağın kanalıdır (uydurma kanal yok)', () => {
    const gercekKanallar = KEEP_KAYNAKLARI.map(k => k.kanal);
    const uydurma = KEEP_BASAMAKLARI.filter(
      b => !b.kanal.split('·').some(p => gercekKanallar.some(g => g.includes(p.trim()))),
    ).map(b => `basamak ${b.sira}: ${b.kanal}`);
    expect(uydurma).toEqual([]);
  });

  // ───────────────────────────────────────────────────────────────────────
  it('K2 · KAZANILAN ≠ SATIN ALINAN — kanıt-rozeti brandGold, satın alınan NÖTR', () => {
    expect(KEEP_UX.kazanilanToken).toBe('Color.brandGold');
    expect(KEEP_UX.satinAlinanToken).not.toBe(KEEP_UX.kazanilanToken);
    expect(KEEP_UX.satinAlinanToken.toLowerCase()).not.toContain('gold');
  });

  // ───────────────────────────────────────────────────────────────────────
  it('K3 · GERİ SAYIM YOK — hiçbir oyuncu metni "son şans" dili taşımaz', () => {
    const kirli = oyuncuMetinleri()
      .filter(m => geriSayimDiliVarMi(m.metin))
      .map(m => m.yer);
    expect(kirli).toEqual([]);
    expect(KEEP_UX.geriSayim).toBe(false);
    // Tek meşru rozet BEKLEYEN ÖDÜL rozetidir — kazanılmış hak, süreli baskı değil.
    expect(KEEP_UX.bekleyenOdulRozeti).toBe(true);
  });

  it('K3b · yasağı İLAN eden cümle yasağa takılmaz (kör kelime nöbeti kendi mantrasını öldürürdü)', () => {
    // Mantra "NOTHING HERE EXPIRES" der; ham kelime taraması bunu yakalardı.
    expect(KEEP_MANTRA.toLowerCase()).toContain('expires');
    expect(geriSayimDiliVarMi(KEEP_MANTRA)).toBe(false);
    // Ama gerçek bir baskı cümlesi YAKALANIR — istisna bir delik değil.
    expect(geriSayimDiliVarMi('LAST CHANCE — the rung expires tonight')).toBe(true);
  });

  // ───────────────────────────────────────────────────────────────────────
  it('K4 · TAVAN GÖRÜNÜR, EŞİK ARTAR — sıra ardışık, eşik kesin artan, tavan durur', () => {
    const siralar = KEEP_BASAMAKLARI.map(b => b.sira);
    expect(siralar).toEqual(Array.from({ length: BEKLENEN_BASAMAK }, (_, i) => i + 1));

    const artmayan: string[] = [];
    for (let i = 1; i < KEEP_BASAMAKLARI.length; i++) {
      if (KEEP_BASAMAKLARI[i].esik <= KEEP_BASAMAKLARI[i - 1].esik) {
        artmayan.push(`basamak ${KEEP_BASAMAKLARI[i].sira}`);
      }
    }
    expect(artmayan).toEqual([]);

    expect(KEEP_UX.tavanGorunur).toBe(true);
    const tavan = keepTavani();
    expect(tavan).toBe(KEEP_BASAMAKLARI[KEEP_BASAMAKLARI.length - 1].esik);
    // Tavanda DURUR — sarmaz, yeni basamak uydurmaz.
    expect(sonrakiBasamak(tavan)).toBeNull();
    expect(kalanPuan(tavan)).toBe(0);
    expect(acikBasamak(tavan)?.sira).toBe(BEKLENEN_BASAMAK);
  });

  it('K4b · hedef HEP AÇIK — tavana giden yol hiçbir puanda kapanmaz', () => {
    for (let p = 0; p <= keepTavani(); p++) {
      const s = sonrakiBasamak(p);
      if (p < keepTavani()) {
        expect(s).not.toBeNull();
        expect(kalanPuan(p)).toBeGreaterThan(0);
      }
    }
    // Sıfır puan: ZeroLaw — açık basamak YOK, çağıran taraf KELİME basar.
    expect(acikBasamak(0)).toBeNull();
    expect(KEEP_BOS_DURUM.zeroLawKelimesi).toBe('NOT YET');
  });

  // ───────────────────────────────────────────────────────────────────────
  it('K5 · İLK BASAMAKLAR RELİK BEKLEMEZ — ilk relik ≈ 903 Omegatsu (ölçüldü)', () => {
    expect(ilkBasamaklarRelikBeklemedenAcilirMi(3)).toBe(true);
    // 1. basamak İLK SEANS: ilk tamamlanan zincir yeter.
    expect(KEEP_BASAMAKLARI[0].esik).toBe(1);
    const ilk = KEEP_KAYNAKLARI.find(k => k.kod === 'FIRST_CHAIN');
    expect(ilk?.besleyici).toBe('ZINCIR');
    expect(ilk?.puan).toBe(1);
  });

  it('K5b · alt basamaklar ZİNCİR, üst basamaklar SAHİPLİK ile beslenir (ters kurulamaz)', () => {
    const zincirKanallari = KEEP_KAYNAKLARI.filter(k => k.besleyici === 'ZINCIR').map(k => k.kanal);
    const altUcu = KEEP_BASAMAKLARI.filter(b => b.sira <= 3);
    const ters = altUcu
      .filter(b => !zincirKanallari.some(kn => b.kanal.includes(kn.split(' —')[0])))
      .map(b => `basamak ${b.sira}`);
    expect(ters).toEqual([]);
  });

  // ───────────────────────────────────────────────────────────────────────
  it('K6 · KOZMETİK ÖDER, PARA ÖDEMEZ — hiçbir basamak para birimi taşımaz', () => {
    const paraliBasamak: string[] = [];
    for (const b of KEEP_BASAMAKLARI) {
      if (b.tur !== 'KOZMETIK') paraliBasamak.push(`basamak ${b.sira} tur=${b.tur}`);
      const govde = `${b.karoAdi} ${b.satirEn} ${b.satirTr} ${b.kanal}`.toUpperCase();
      for (const birim of YASAK_ODUL_BIRIMLERI) {
        if (govde.includes(birim)) paraliBasamak.push(`basamak ${b.sira} → ${birim}`);
      }
    }
    expect(paraliBasamak).toEqual([]);
  });

  it('K6b · basamak nesnesi FİYAT alanı taşımaz (satılamazlık bir alan boşluğudur)', () => {
    const fiyatImzalari = ['fiyat', 'price', 'cost', 'sku', 'usd', 'gold', 'p1x'];
    const kirli: string[] = [];
    for (const b of KEEP_BASAMAKLARI) {
      for (const anahtar of Object.keys(b)) {
        if (fiyatImzalari.some(f => anahtar.toLowerCase().includes(f))) {
          kirli.push(`basamak ${b.sira}.${anahtar}`);
        }
      }
    }
    expect(kirli).toEqual([]);
  });

  // ───────────────────────────────────────────────────────────────────────
  it('K7 · ÖDÜL BİR `Item` SATIRI OLAMAZ — yoksa GOLD çifti kendiliğinden açılır', () => {
    // Gerekçe ÖLÇÜLDÜ: lfa.drop.ts → ensureTradePairForItem, düşen HER Item
    // için techNetwork.upsert ile GOLD çifti açıyor. Karo Item olsaydı
    // Terminal'de Gold'la ALINABİLİR olurdu ve "satılmaz" sessizce çökerdi.
    const itemOlanlar = KEEP_BASAMAKLARI.filter(b => b.itemSatiri).map(b => `basamak ${b.sira}`);
    expect(itemOlanlar).toEqual([]);

    // Ve basamak nesnesinde item kimliği TAŞINMAZ.
    const itemAnahtari = KEEP_BASAMAKLARI.flatMap(b =>
      Object.keys(b)
        .filter(a => a.toLowerCase().includes('item') && a !== 'itemSatiri')
        .map(a => `basamak ${b.sira}.${a}`),
    );
    expect(itemAnahtari).toEqual([]);
  });

  // ───────────────────────────────────────────────────────────────────────
  it('K8 · KENDİ DEDUPE ANAHTARI — sezon/quest boru hattı TÜKETİLMEZ', () => {
    const anahtar = keepDedupeAnahtari('u1', 'GILD', 'ui-42');
    expect(anahtar.startsWith(`${KEEP_DEDUPE_ONEKI}:`)).toBe(true);
    for (const yabanci of YABANCI_DEDUPE_ONEKLERI) {
      expect(anahtar.startsWith(`${yabanci}:`)).toBe(false);
    }
  });

  it('K8b · anahtar KULLANICI + ÖZNE başınadır — satır başına değil', () => {
    // Aynı kullanıcı, aynı özne → AYNI anahtar (ikinci kez ödenmez).
    expect(keepDedupeAnahtari('u1', 'GILD', 'ui-42')).toBe(keepDedupeAnahtari('u1', 'GILD', 'ui-42'));
    // Farklı özne → farklı anahtar (ikinci yaldız hakkı yenmez).
    expect(keepDedupeAnahtari('u1', 'GILD', 'ui-42')).not.toBe(
      keepDedupeAnahtari('u1', 'GILD', 'ui-43'),
    );
    // Farklı kullanıcı → farklı anahtar (biri ötekinin hakkını kilitleyemez).
    expect(keepDedupeAnahtari('u1', 'GILD', 'ui-42')).not.toBe(
      keepDedupeAnahtari('u2', 'GILD', 'ui-42'),
    );
    // Farklı kaynak, aynı özne → farklı anahtar.
    expect(keepDedupeAnahtari('u1', 'GILD', 'x')).not.toBe(
      keepDedupeAnahtari('u1', 'FIRST_RELIC', 'x'),
    );
  });

  it('K8c · her kaynağın dedupe ÖZNESİ yazılıdır (örtük özne bir UNUTMADIR)', () => {
    const ozneisiz = KEEP_KAYNAKLARI.filter(k => k.ozneAciklamasi.trim().length < 10).map(k => k.kod);
    expect(ozneisiz).toEqual([]);
  });

  // ───────────────────────────────────────────────────────────────────────
  it('K9 · ÖLÇÜLMEDEN MALİYET EKLENMEZ — ölçülmemiş efekt PARK edilir', () => {
    const kacak: string[] = [];
    for (const h of KEEP_HAREKETLERI) {
      if (h.butceSinifi === 'OLCULMEDI' && h.durum !== 'PARK-OLCUM') {
        kacak.push(`${h.ad}: ölçülmemiş ama ${h.durum}`);
      }
      if (!h.butceDayanagi.trim()) kacak.push(`${h.ad}: bütçe dayanağı yok`);
      if (!h.reduceMotion.trim()) kacak.push(`${h.ad}: Reduce Motion hâli yok`);
      if (!h.yasamDongusu.trim()) kacak.push(`${h.ad}: yaşam döngüsü yok`);
    }
    expect(kacak).toEqual([]);
  });

  it('K9b · hareket RDL yolundan geçer — doğrudan withAnimation YASAK', () => {
    const kacak = KEEP_HAREKETLERI.filter(
      h =>
        h.rdlYolu.includes('withAnimation(') ||
        !(h.rdlYolu.includes('RDLMotion') || h.rdlYolu.includes('AchievementCelebrationOverlay')),
    ).map(h => h.ad);
    expect(kacak).toEqual([]);
  });

  it('K9c · repeatForever varsa onDisappear + disablesAnimations ZORUNLU', () => {
    const kacak = KEEP_HAREKETLERI.filter(
      h => h.repeatForever && !(h.onDisappear && h.disablesAnimations),
    ).map(h => h.ad);
    expect(kacak).toEqual([]);
  });

  // ───────────────────────────────────────────────────────────────────────
  it('K10 · LFA DONUK — hiçbir kaynak LFA mekaniğine yazmaz', () => {
    const yazanlar = KEEP_KAYNAKLARI.filter(k => k.lfayaYazar).map(k => k.kod);
    expect(yazanlar).toEqual([]);
    // Besleyici sözlüğü kapalıdır — üçüncü bir besleyici icat edilemez.
    const yabanciBesleyici = KEEP_KAYNAKLARI.filter(
      k => k.besleyici !== 'ZINCIR' && k.besleyici !== 'SAHIPLIK',
    ).map(k => k.kod);
    expect(yabanciBesleyici).toEqual([]);
  });

  // ───────────────────────────────────────────────────────────────────────
  it('K11 · TR PARİTESİ — oyuncuya görünen normal metnin TR karşılığı vardır', () => {
    const eksik: string[] = [];
    for (const b of KEEP_BASAMAKLARI) {
      if (!b.satirTr.trim()) eksik.push(`basamak ${b.sira}: TR yok`);
      if (b.satirTr.trim() === b.satirEn.trim()) eksik.push(`basamak ${b.sira}: TR = EN (çeviri yok)`);
    }
    if (!KEEP_BOS_DURUM.tr.trim()) eksik.push('boş durum: TR yok');
    expect(eksik).toEqual([]);
  });

  it('K11b · doktrin damgası ve karo ADLARI EN kalır ([K] — ad bir KİMLİKTİR)', () => {
    // Mantra ASCII/EN; Türkçe’ye özgü harf taşımaz.
    expect(/[çğıöşüÇĞİÖŞÜ]/.test(KEEP_MANTRA)).toBe(false);
    const trHarfliAd = KEEP_BASAMAKLARI.filter(b => /[çğıöşüÇĞİÖŞÜ]/.test(b.karoAdi)).map(
      b => b.karoAdi,
    );
    expect(trHarfliAd).toEqual([]);
  });

  // ───────────────────────────────────────────────────────────────────────
  it('K12 · KOPYALANMAYACAKLAR gerekçesiyle yazılıdır (gerekçesiz kayıt kapıdan geçmez)', () => {
    const gerekcesiz = KEEP_ALINMAYANLAR.filter(a => a.niye.trim().length < MIN_KANIT).map(a => a.ne);
    expect(gerekcesiz).toEqual([]);
  });
});
