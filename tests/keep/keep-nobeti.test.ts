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
 *  K12 · KOPYALANMAYACAKLAR GEREKÇELİ
 *  K13 · SATIN ALINAMAZLIK KAPISI  — SAHİPLİK kaynağı EARNED_ONLY; kapı TEK
 *        kaynaktan (`kazanilmisMi`) okunur; GRANT_SUB/PURCHASED yazmaz; kapı
 *        sembolleri CANLI kodda TANIM + ÇAĞRI rolüyle var (ikinci tur ①/③)
 *  K14 · 22 SAYAÇ ↔ KASA          — her iOS başarımı ya BAĞLI ya YAZILI
 *        gerekçeyle dışarıda; bağlı olan gerçek bir kaynağa çıkar
 *
 * ⚠ K5, ikinci ölçüm turunda (2026-09-10) YENİDEN YAZILDI: eski hâli yaldızı
 *   "salt zincir" sayıyor ve 3 kimlik parçası sahipliğini VARSAYIYORDU.
 *   Artık ÖLÇER: ilk iki basamak hiçbir sahiplik olmadan, üçüncüsü TEK yaldızla.
 */

import fs from 'fs';
import path from 'path';

import {
  KEEP_ADI,
  KEEP_ALINMAYANLAR,
  KEEP_BASAMAKLARI,
  KEEP_BOS_DURUM,
  KEEP_HAREKETLERI,
  KEEP_KAYNAKLARI,
  KEEP_LORE,
  KEEP_MANTRA,
  KEEP_SAYAC_BAGI,
  KEEP_UX,
} from '../../src/features/keep/keep.katalogu';
import {
  GERI_SAYIM_SOZLUGU,
  KEEP_DEDUPE_ONEKI,
  YABANCI_DEDUPE_ONEKLERI,
  YASAK_ODUL_BIRIMLERI,
  acikBasamak,
  geriSayimDiliVarMi,
  ilkBasamaklarSaltZincirleAcilirMi,
  kalanPuan,
  kazanimKapisiGecerMi,
  keepDedupeAnahtari,
  keepTavani,
  saltZincirPuani,
  sonrakiBasamak,
  ucuncuBasamakIlkYaldizlaAcilirMi,
} from '../../src/features/keep/keep.hatti';
import { KAZANIM_SIRASI, kazanilmisMi } from '../../src/features/user/item/kazanim';

/** Ölçülen basamak sayısı — sayı DEĞİŞİRSE bu nöbet bilerek kırılır. */
const BEKLENEN_BASAMAK = 8;
/** Ölçülen kaynak sayısı (FIRST_CHAIN · TEN_CHAINS · GILD · FIRST_RELIC · SET_SEALED · LINE_SEALED). */
const BEKLENEN_KAYNAK = 6;
/** iOS başarım sayısı — `AchievementsViewModel.swift` `id: "` isabeti (ölçüldü 2026-09-10). */
const BEKLENEN_SAYAC = 22;

const KOK = path.resolve(__dirname, '../..');

/** iOS'ta sayaç listesinin kaynağı (iOS kökünden göreli). */
const IOS_VM = 'CryptoHighway/ViewModel/AchievementsViewModel.swift';
type IosOrtam = Record<string, string | undefined>;
/** Ortamın verdiği iOS kökü (pre-push zinciri). */
function verilenIosKoku(env: IosOrtam): string | undefined {
  return env.CHW_IOS_KOK || env.CRYPTOHIGHWAY_IOS_KOK || env.CHW_IOS_DIR || undefined;
}
/**
 * iOS kökü. Sıra pre-push kancasıyla (ve `set-merdiveni-nobet`le) aynı:
 * CHW_IOS_KOK → CRYPTOHIGHWAY_IOS_KOK → CHW_IOS_DIR → depo kökünün kardeşi
 * (`IOS` · `CryptoHighwayIOS`). ⚠ 10-08 ölçüldü: eski sürüm ortamı okumuyor ve
 * iki/beş seviye yukarıda `CryptoHighwayIOS` arıyordu → bu düzende K14b HER
 * koşuda "atlandı" basıp yeşil geçiyordu. Ortam bir kök VERDİYSE ve orada ağaç
 * yoksa atlama değil KIRMIZI.
 */
function iosKoku(env: IosOrtam): string | undefined {
  const verilen = verilenIosKoku(env);
  if (verilen) {
    const tam = path.resolve(KOK, verilen);
    if (!fs.existsSync(path.join(tam, IOS_VM))) throw new Error(`iOS kökü verildi ama ağaç yok: ${tam}`);
    return tam;
  }
  const adaylar = [path.resolve(KOK, '..', 'IOS'), path.resolve(KOK, '..', 'CryptoHighwayIOS')];
  return adaylar.find((a) => fs.existsSync(path.join(a, IOS_VM)));
}
const oku = (goreli: string): string => fs.readFileSync(path.join(KOK, goreli), 'utf8');

/**
 * Yorumları söker — kusuru ANLATAN yorum kusurun metnini ALINTILAR
 * ([[feedback_yorum_kodu_taklit_eder]]); sembol nöbeti önce yorumu atar.
 */
const yorumsuz = (kaynak: string): string =>
  kaynak
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split('\n')
    .map(s => s.replace(/(^|[^:])\/\/.*$/, '$1'))
    .join('\n');

/** Kapı sembollerinin CANLI kodda TANIM + ÇAĞRI olarak yaşadığı yerler. */
const KAPI_KANITLARI: Record<string, { tanim: string; cagri: string }> = {
  kazanilmisMi: {
    tanim: 'src/features/user/item/kazanim.ts',
    cagri: 'src/features/leaderboard/leaderboard.service.ts',
  },
  relicSayilirMi: {
    tanim: 'src/features/user/item/kazanim.ts',
    cagri: 'src/features/tally/tally.service.ts',
  },
  unvanHesapla: {
    tanim: 'src/features/leaderboard/leaderboard.service.ts',
    cagri: 'src/features/showcase/seyirci/seyirci.cevap.ts',
  },
  registerIdentityMasteryTick: {
    tanim: 'src/features/user/item/identity-mastery.service.ts',
    cagri: 'src/features/lfa/lfa.socket.ts',
  },
  longestChainCount: {
    tanim: 'src/features/mission/mission.progress.service.ts',
    cagri: 'src/features/mission/mission.progress.service.ts',
  },
};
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
  it('K5 · İLK İKİ BASAMAK SALT ZİNCİRLE — sahiplik yok, relik yok, Gold yok (ilk relik ≈ 903 Omegatsu)', () => {
    // Salt zincir = ZINCIR besleyicili VE ön şartsız kaynaklar (yaldız GİRMEZ:
    // önce parça sahipliği ister). Eski nöbet burada 3 parça VARSAYIYORDU.
    expect(ilkBasamaklarSaltZincirleAcilirMi(2)).toBe(true);
    expect(saltZincirPuani()).toBeGreaterThanOrEqual(KEEP_BASAMAKLARI[1].esik);
    // 1. basamak İLK SEANS: ilk tamamlanan zincir yeter.
    expect(KEEP_BASAMAKLARI[0].esik).toBe(1);
    const ilk = KEEP_KAYNAKLARI.find(k => k.kod === 'FIRST_CHAIN');
    expect(ilk?.besleyici).toBe('ZINCIR');
    expect(ilk?.puan).toBe(1);
    expect(ilk?.onSart).toBeNull();
  });

  it('K5c · 3. BASAMAK = İLK YALDIZ — brief eğrisi 1 · 10 · 25; ön şart GİZLENMEZ', () => {
    expect(ucuncuBasamakIlkYaldizlaAcilirMi()).toBe(true);
    const gild = KEEP_KAYNAKLARI.find(k => k.kod === 'GILD');
    expect(gild?.besleyici).toBe('ZINCIR');
    // Yaldızın ön şartı (kimlik parçası sahipliği) YAZILI — "zorluk gizlenemez".
    expect((gild?.onSart ?? '').length).toBeGreaterThanOrEqual(MIN_KANIT);
    // Ve TEK yaldız yetmeli: iki yaldız isteyen bir eğri "25 zincir" vaadini bozar.
    expect(saltZincirPuani() + (gild?.puan ?? 0)).toBeGreaterThanOrEqual(KEEP_BASAMAKLARI[2].esik);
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

  // ───────────────────────────────────────────────────────────────────────
  it('K13 · SATIN ALINAMAZLIK KAPISI — her SAHİPLİK kaynağı EARNED_ONLY; abonelik/nakit/Gold satırı puan YAZMAZ', () => {
    // Ölçüm (ikinci tur ①): TIER_GRANTS[4].firstGrant.masters = APS+FIRE+OMEGATSU,
    // damga GRANT_SUB; setComplete kökene bakmaz. Kapı olmasaydı abonelik → basamak.
    const acikKapi = KEEP_KAYNAKLARI.filter(
      k => k.besleyici === 'SAHIPLIK' && k.kazanimKapisi !== 'EARNED_ONLY',
    ).map(k => k.kod);
    expect(acikKapi).toEqual([]);

    // Kapı DAVRANIŞI — tek kaynaktan (`kazanilmisMi`) okunur, kopya kural yok.
    const sahiplik = KEEP_KAYNAKLARI.filter(k => k.besleyici === 'SAHIPLIK');
    expect(sahiplik.length).toBeGreaterThan(0);
    for (const k of sahiplik) {
      for (const iz of ['GRANT_SUB', 'PURCHASED_CASH', 'PURCHASED_GOLD', 'UNKNOWN']) {
        expect(kazanimKapisiGecerMi(k, iz, false)).toBe(false);
      }
      for (const iz of ['EARNED_DROP', 'EARNED_RANK', 'EARNED_EVENT']) {
        expect(kazanimKapisiGecerMi(k, iz, false)).toBe(true);
      }
      // Sözlük dışı iz FAIL-CLOSED — tanınmayan bir köken "kazanılmış" sayılamaz.
      expect(kazanimKapisiGecerMi(k, 'BONUS', false)).toBe(false);
      // Kapı kanıtı ölçülmüş bir sembol taşır ve kanıt cümlesi onu anar.
      expect(k.kapiKaniti.trim().length).toBeGreaterThan(0);
      expect(k.kanit).toContain(k.kapiKaniti);
    }
    // Sözlükle AYNI kafes: her EARNED_* geçer, hiçbir kazanılmamış geçmez.
    for (const iz of KAZANIM_SIRASI) {
      expect(kazanimKapisiGecerMi(sahiplik[0], iz, false)).toBe(kazanilmisMi(iz));
    }
  });

  it('K13d · FIRST_RELIC consumable SAYMAZ — çetele relic ailesiyle aynı kural (KARAR 126 c, Blok 413)', () => {
    const relic = KEEP_KAYNAKLARI.find(k => k.kod === 'FIRST_RELIC');
    expect(relic?.tuketilirHaric).toBe(true);
    expect(relic?.kapiKaniti).toBe('relicSayilirMi');
    if (!relic) return;
    // Kazanılmış GOLD/H2O (consumable) puan yazmaz; kazanılmış teçhizat yazar.
    for (const iz of ['EARNED_DROP', 'EARNED_RANK', 'EARNED_EVENT']) {
      expect(kazanimKapisiGecerMi(relic, iz, true)).toBe(false);
      expect(kazanimKapisiGecerMi(relic, iz, false)).toBe(true);
    }
    expect(kazanimKapisiGecerMi(relic, 'PURCHASED_GOLD', false)).toBe(false);
    // Süzgeç YALNIZ relic'te: öteki kaynaklar (set, hat, zincir, yaldız) eşya kodu saymaz.
    expect(KEEP_KAYNAKLARI.filter(k => k.tuketilirHaric).map(k => k.kod)).toEqual(['FIRST_RELIC']);
  });

  it('K13b · kapı sembolleri CANLI kodda TANIM + ÇAĞRI rolüyle yaşar (varlık ≠ rol; yorum sayılmaz)', () => {
    const eksik: string[] = [];
    for (const k of KEEP_KAYNAKLARI) {
      const kanit = KAPI_KANITLARI[k.kapiKaniti];
      if (!kanit) {
        eksik.push(`${k.kod}: '${k.kapiKaniti}' için kanıt yeri yok`);
        continue;
      }
      const tanimGovde = yorumsuz(oku(kanit.tanim));
      // TANIM rolü: `function X(` · `const X =` · Prisma alanı (`X: ` / `X:` şema-tarzı)
      const tanim = new RegExp(
        `(?:function\\s+${k.kapiKaniti}\\s*\\(|const\\s+${k.kapiKaniti}\\s*[=:]|${k.kapiKaniti}\\s*:)`,
      );
      if (!tanim.test(tanimGovde)) eksik.push(`${k.kod}: '${k.kapiKaniti}' TANIMI ${kanit.tanim} içinde yok`);
      // ÇAĞRI rolü: tanım dosyası dışında en az bir kullanım (aynı dosyaysa ≥2 geçiş).
      const cagriGovde = yorumsuz(oku(kanit.cagri));
      const gecis = (cagriGovde.match(new RegExp(`\\b${k.kapiKaniti}\\b`, 'g')) ?? []).length;
      const gerekli = kanit.cagri === kanit.tanim ? 2 : 1;
      if (gecis < gerekli) eksik.push(`${k.kod}: '${k.kapiKaniti}' ÇAĞRISI ${kanit.cagri} içinde ${gecis} < ${gerekli}`);
    }
    expect(eksik).toEqual([]);
  });

  it('K13c · LINE_SEALED sunucunun KÖKENLİ hat hesabını okur — beşin beşi de kazanılmış (kural kopyalanmaz)', () => {
    const hat = KEEP_KAYNAKLARI.find(k => k.kod === 'LINE_SEALED');
    expect(hat?.besleyici).toBe('SAHIPLIK');
    expect(hat?.kapiKaniti).toBe('unvanHesapla');
    expect(hat?.enFazla).toBe(3); // IDENTITY_SETS = 3 hat (STILL HAND · STORMBORN · UNBROKEN)
    // Canlı kural: `earned` yalnız `every(... kazanilan.has(c))` ise true.
    const govde = yorumsuz(oku('src/features/leaderboard/leaderboard.service.ts'));
    expect(govde).toMatch(/earned:\s*set\.codes\.every\(/);
    expect((govde.match(/IDENTITY_SETS/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });

  // ───────────────────────────────────────────────────────────────────────
  it('K14 · 22 SAYAÇ ↔ KASA — her başarım ya BAĞLI ya YAZILI gerekçeyle dışarıda', () => {
    expect(KEEP_SAYAC_BAGI.length).toBe(BEKLENEN_SAYAC);
    expect(new Set(KEEP_SAYAC_BAGI.map(s => s.id)).size).toBe(BEKLENEN_SAYAC);

    const kaynakKodlari = new Set(KEEP_KAYNAKLARI.map(k => k.kod));
    const kusur: string[] = [];
    let bagli = 0;
    for (const s of KEEP_SAYAC_BAGI) {
      if (s.bag === 'BAGLI') {
        bagli++;
        if (!kaynakKodlari.has(s.kaynak)) kusur.push(`${s.id}: uydurma kaynak ${s.kaynak}`);
        if (s.not.trim().length < 10) kusur.push(`${s.id}: bağ notu yok`);
      } else if (s.gerekce.trim().length < MIN_KANIT) {
        kusur.push(`${s.id}: gerekçe bir CÜMLE değil`);
      }
    }
    expect(kusur).toEqual([]);
    // Kasa boş bir vaat değil: zincir tabanı İLK KEZ bir kasaya bağlı.
    expect(bagli).toBeGreaterThanOrEqual(2);
    expect(KEEP_SAYAC_BAGI.find(s => s.id === 'combat-first-omegatsu')?.bag).toBe('BAGLI');
    expect(KEEP_SAYAC_BAGI.find(s => s.id === 'combat-chains-10')?.bag).toBe('BAGLI');
    // Para ve skor sayaçları kasaya GİREMEZ (yasa: para saymaz, skora bakmaz).
    for (const id of ['wealth-p1x-1m', 'wealth-p1x-1b', 'wealth-gold-1k', 'combat-aps-30', 'combat-aps-50']) {
      expect(KEEP_SAYAC_BAGI.find(s => s.id === id)?.bag).toBe('BAGLANMAZ');
    }
  });

  it('K14b · sayaç listesi iOS kaynağının AYNASI (iOS kökü varsa birebir; yoksa sayı çivili)', () => {
    // Çapraz depo: sunucu testi iOS ağacına BAĞIMLI olamaz (CI'da yok). Kök
    // bulunursa birebir ölçülür; bulunmazsa yukarıdaki 22 çivisi kalır ve bu
    // dal atlandığı GÖRÜNÜR (sessiz vakum değil). Kök sırası: `iosKoku`.
    const kok = iosKoku(process.env);
    const verilen = verilenIosKoku(process.env);
    // Ortam bir kök verdiyse atlama YOK: verilen kök ölçülmeden yeşil denmez.
    if (verilen) expect(kok).toBe(path.resolve(KOK, verilen));
    const iosVm = kok ? path.join(kok, IOS_VM) : undefined;
    if (!iosVm || !fs.existsSync(iosVm)) {
      expect(verilen).toBeUndefined();
      console.warn(`K14b atlandı — iOS ağacı bulunamadı (CHW_IOS_KOK yok; kardeş IOS/ · CryptoHighwayIOS/ yok)`);
      expect(KEEP_SAYAC_BAGI.length).toBe(BEKLENEN_SAYAC);
      return;
    }
    const swift = fs.readFileSync(iosVm, 'utf8');
    const iosIdler = Array.from(swift.matchAll(/id:\s*"([a-z0-9-]+)"/g)).map(m => m[1]).sort();
    const bizim = KEEP_SAYAC_BAGI.map(s => s.id).sort();
    expect(bizim).toEqual(iosIdler);
  });

  it('K14c · iOS kökü pre-push zinciriyle bulunur; verilen kök bozuksa KIRMIZI (atlama değil)', () => {
    const gecici = fs.mkdtempSync(path.join(require('os').tmpdir(), 'k14c-'));
    fs.mkdirSync(path.join(gecici, path.dirname(IOS_VM)), { recursive: true });
    fs.writeFileSync(path.join(gecici, IOS_VM), '');
    try {
      expect(iosKoku({ CHW_IOS_KOK: gecici })).toBe(gecici);
      expect(iosKoku({ CRYPTOHIGHWAY_IOS_KOK: gecici })).toBe(gecici);
      expect(iosKoku({ CHW_IOS_DIR: gecici })).toBe(gecici);
      // sıra: CHW_IOS_KOK önce
      expect(iosKoku({ CHW_IOS_KOK: gecici, CHW_IOS_DIR: '/yok' })).toBe(gecici);
      expect(() => iosKoku({ CHW_IOS_KOK: path.join(gecici, 'yok') })).toThrow(/iOS kökü verildi ama ağaç yok/);
      // ortamsız: depo kökünün kardeşi `IOS/` (bu düzen; CI'da yoksa ölçülmez, K14b çivisi kalır)
      const kardes = path.resolve(KOK, '..', 'IOS');
      if (fs.existsSync(path.join(kardes, IOS_VM))) expect(iosKoku({})).toBe(kardes);
    } finally {
      fs.rmSync(gecici, { recursive: true, force: true });
    }
  });
});
