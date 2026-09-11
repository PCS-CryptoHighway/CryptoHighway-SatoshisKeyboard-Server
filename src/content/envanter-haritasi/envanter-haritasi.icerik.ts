/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ENVANTER HARİTASI — THE MAP · İÇERİK BİLDİRİMİ (2026-09-11 · F21.6 · yeni-sistem)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ BU DOSYA BİR SERVİS DEĞİLDİR. Route yok · Prisma yok · socket yok · LFA'ya
 *   tek satır dokunuş yok. MEKANİZMA zaten canlı ve başka dosyalarda:
 *     · kanal defteri + çözücü  → `features/user/item/kanal-haritasi.ts`
 *     · kart kurulumu (saf)     → `features/user/item/envanter-haritasi.kurulum.ts`
 *     · uç nokta                → `GET /users/:id/items/harita` (canlı e5e02f5)
 *   Bu dosya o mekanizmanın ÜSTÜNE oyuncunun OKUDUĞU şeyi bildirir: ad · mantra
 *   · lore · iskelet dizeleri (EN kanonik + TR) · kazanım eğrisi · gün-0 tablosu
 *   · kopyalanmayacaklar · yasak sözlükler. Yüzey + hareket kardeş dosyada
 *   (`envanter-haritasi.yuzey.ts`). Nöbet: `tests/icerik/envanter-haritasi-nobet.test.ts`
 *   (YASA-12…23; YASA-1…11 `tests/item/envanter-kanal-nobeti.test.ts`te mekanizmayı çiviler).
 *
 * ═══ İLKE ════════════════════════════════════════════════════════════════════
 * Her eşya kendi KANALINI kendi künyesinde yazar. Envanter bir depo olmaktan
 * çıkıp oynanmamış alt sistemlerin haritasına döner: sahip OLUNMAYAN kalem
 * gizlenmez, görünür durur ve ŞARTINI söyler. Kanalı olmayan içerik ölü
 * içeriktir — bu yüzden buradaki HER metin parçası kapalı kümeden bir kanal
 * adı taşır ve o kanal sunucuda CANLI bir yazıcıya çapalıdır (YASA-12).
 *
 * ═══ KANAL — İKİ CANLI KAZANIM YOLU (kod yazılmadı, ölçüldü) ════════════════
 *   LFA_DROP   (birincil) — `lfa.socket.ts` `resolveDrop(userId, dropTier)`:
 *              `isOmegatsuTriggered` bloğunda, ETRAFINDA HİÇBİR BAYRAK YOK
 *              (`grep "flags\." src/features/lfa/*.ts` → 0). İz: `EARNED_DROP`.
 *   RANK_SLICE (ikincil)  — `run-worker.ts` `startLFALeaderboardRewardWorker();`
 *              koşulsuz; günlük/haftalık/aylık 00:00 UTC; `withoutBots`.
 *              İz: `EARNED_RANK`.
 *   Ödeme kanalları (TERMINAL_CARAVAN · SUB_DELIVERY · CASH_SKU) bu yüzeyde
 *   yalnız SÖYLENİR, satılmaz; listenin SONUNDA ve NÖTR dururlar.
 *   Karanlık kanallar (QUEST_REWARD · SEASON_TIER · EVENT_TRACK) VAAT EDİLMEZ:
 *   `PHASE_FLAG_SEED` `enabled: false` doğurur; bayrak açıldığı gün satır
 *   sunucudan kendiliğinden belirir — burada hatırlanacak bir şey YOKTUR.
 *
 * ═══ SATIŞ: YOK ═════════════════════════════════════════════════════════════
 * Harita bir EŞYA değil bir YÜZEYdir ve 0. günden herkese görünür: katalogu
 * gizlemek "zorluk gizlenemez" hükmünü çiğnerdi. KAZANILAN şey ekran değil
 * HÜCREdir — her hücre yalnız canlı bir kanalın gerçekten teslim ettiği eşyayla
 * dolar. Satın alınabilir öğe sayısı: SIFIR (`SATIN_ALINABILIR_OGE`).
 *
 * ═══ AYNA — iOS ile TEK GERÇEK ══════════════════════════════════════════════
 * iOS tarafı (`Localization/{en,tr}.lproj/Harita.strings` · `HaritaMetin.swift`
 * · `HaritaSozlugu`) bu dosyayla BİREBİR aynı olmak zorundadır; YASA-13 iki
 * tabloyu anahtar + değer düzeyinde eşitler. İkinci bir gerçek YOKTUR.
 *
 * ═══ 🔴 YAN BULGU — DOKUNULMADI, RAPORLANDI ═════════════════════════════════
 * `lfa.config.ts` `Basic: 1.00 // 100%` yorumu YALAN: `calculateDrop` zarı
 * `Math.random() * 100` ile atar, yani 1.00 = %1. Kazanım eğrisi burada
 * KODDAN hesaplanır, yorumdan değil ([[feedback_yorum_kodu_taklit_eder]]).
 * LFA DONUK; dosyaya dokunulmadı.
 */

import * as fs from 'fs';
import * as path from 'path';

import { LFA_CONFIG } from '../../features/lfa/lfa.config';
import {
  HARITA_METINLERI,
  ItemGercegi,
  KANAL_DEFTERI,
  KanalId,
  KanalSatiri,
  HaritaBaglami,
  TEMEL_HAVUZ_KODLARI,
  TIER_GRANT_KODLARI,
  VENDOR_KODLARI,
  VarisYuzeyi,
  kanallariCoz,
  kazanimYolu,
  renkRolu,
} from '../../features/user/item/kanal-haritasi';

// ═══════════════════════════════════════════════════════════════════════════
// 1. KİMLİK — kanonik ad (EN) · TR paritesi · tür · satış
// ═══════════════════════════════════════════════════════════════════════════

export const KIMLIK = {
  slug: 'envanter-haritasi',
  /** Oyuncuya görünen kanonik ad — EN. `harita.title` ile AYNI dize. */
  ad: 'THE MAP',
  adTR: 'HARİTA',
  tur: 'YUZEY',
  /** Bir eşya değil bir yüzey; satılmaz. */
  satilir: false,
  /** 0. günden görünür — katalogu gizlemek zorluğu gizlemektir. */
  gun0Gorunur: true,
} as const;

/** Bu yüzeyde satın alınabilir öğe sayısı. Sıfır; ve sıfır kalır. */
export const SATIN_ALINABILIR_OGE = 0 as number;

// ═══════════════════════════════════════════════════════════════════════════
// 2. KANAL — kapalı küme; her metin parçası buradan bir ad taşır
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Yüzeyin KENDİ kazanım kanalları — `KANAL_DEFTERI`nin `talep: 'ACIK'` +
 * `kazanimYolu: true` alt kümesi. Karanlık kanal (bayrak) ya da ödeme kanalı
 * bir içerik parçasının kanalı OLAMAZ: kanalsız içerik ölü, karanlık kanal
 * tamamlanamaz bir vaattir.
 */
export type YuzeyKanali = 'LFA_DROP' | 'RANK_SLICE';

export const YUZEY_KANALLARI: readonly YuzeyKanali[] = ['LFA_DROP', 'RANK_SLICE'] as const;

/** Birincil kanal — ilk brandGold hücre buradan dolar. */
export const BIRINCIL_KANAL: YuzeyKanali = 'LFA_DROP';

export interface KanalKaniti {
  kanal: YuzeyKanali;
  /** Kanalı ÇAĞIRAN yüzey (varlık ≠ rol: tanım yetmez, çağrı gerekir). */
  cagriDosyasi: string;
  cagriSembolu: string;
  /** İzi YAZAN tanım. */
  tanimDosyasi: string;
  tanimSembolu: string;
  /** Yazılan iz — `KANAL_DEFTERI[kanal].izYazar` ile aynı olmak zorunda. */
  iz: string;
  /** Bayrak arkasında mı — ikisi de `null`: bayraksız, koşulsuz. */
  bayrak: string | null;
}

export const KANAL_KANITI: readonly KanalKaniti[] = [
  {
    kanal: 'LFA_DROP',
    cagriDosyasi: 'src/features/lfa/lfa.socket.ts',
    cagriSembolu: 'resolveDrop(userId, dropTier)',
    tanimDosyasi: 'src/features/lfa/lfa.drop.ts',
    tanimSembolu: 'resolveTieredDrop',
    iz: 'EARNED_DROP',
    bayrak: null,
  },
  {
    kanal: 'RANK_SLICE',
    cagriDosyasi: 'src/workers/run-worker.ts',
    cagriSembolu: 'startLFALeaderboardRewardWorker();',
    tanimDosyasi: 'src/workers/lfa-leaderboard-reward.worker.ts',
    tanimSembolu: 'grantRewardItem',
    iz: 'EARNED_RANK',
    bayrak: null,
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 3. GÖRSEL DİL — kazanılan ≠ satın alınan, TOKEN düzeyinde
// ═══════════════════════════════════════════════════════════════════════════

/**
 * KAZANIM tarafının tek token'ı. `brandGold` = `Color.swift`
 * `static let brandGold = Color(hex: "FFD700")`. Kanıt rozeti, kazanım
 * satırı metni ve 2pt fitil YALNIZ bununla boyanır.
 */
export const KAZANIM_TOKENLARI: readonly string[] = ['brandGold'] as const;

/**
 * ÖDEME tarafı NÖTR kalır — altın YOK. `colorTextDark` bir Assets colorset'idir
 * (`Colors/color-text-dark.colorset`), `dimmed()` `Color.swift`te yaşayan
 * modifier (`opacity(0.60)`). ⚠ `brandMuted` / `surfaceNeutral` BİLEREK
 * YOK: iOS'ta tanımlı değiller (kül-rafı ölçümü, 2026-09-11) — ölü bir token
 * adına dönmek kanıt dilini kazara boşa boyar.
 */
export const ODEME_TOKENLARI: readonly string[] = ['colorTextDark'] as const;

/** iOS'ta VAR olduğu nöbetle sınanan her token ve nerede yaşadığı. */
export interface TokenKaynagi {
  token: string;
  /** `colorSwift` → `static let <token>` · `colorset` → `Colors/<kebab>.colorset` · `fonksiyon` → `func <token>(`. */
  kaynak: 'colorSwift' | 'colorset' | 'fonksiyon';
  rol: 'KAZANIM' | 'ODEME' | 'ISKELET' | 'KAPI';
}

export const TOKEN_KAYNAKLARI: readonly TokenKaynagi[] = [
  { token: 'brandGold', kaynak: 'colorSwift', rol: 'KAZANIM' },
  { token: 'colorTextDark', kaynak: 'colorset', rol: 'ODEME' },
  { token: 'dimmed', kaynak: 'fonksiyon', rol: 'ODEME' },
  { token: 'colorSurfaceDark2', kaynak: 'colorset', rol: 'ISKELET' },
  { token: 'brandCyan', kaynak: 'colorSwift', rol: 'KAPI' },
];

// ═══════════════════════════════════════════════════════════════════════════
// 4. MANTRA + LORE — doktrin damgaları [K], EN kanonik
// ═══════════════════════════════════════════════════════════════════════════

export interface Mantra {
  kimlik: string;
  /** EN kanonik; çevrilmez ([K]). Ekrana basılmaz — dosyanın ve haritanın dilidir. */
  en: string;
  tr: null;
  kanal: YuzeyKanali;
  /** Doktrin damgası ALTIN giyer — kazanılmış bir cümledir, satılmış değil. */
  token: string;
  ekranaBasilir: false;
}

/**
 * İki damga iOS `HaritaSozlugu` ile BİREBİR aynı (YASA-13). Yeni damga
 * eklemek iki tarafı birden taşımaktır; tek tarafa eklenen damga yalandır.
 */
export const MANTRALAR: readonly Mantra[] = [
  {
    kimlik: 'MANTRA',
    en: 'EVERY PIECE NAMES ITS ROAD.',
    tr: null,
    kanal: 'LFA_DROP',
    token: 'brandGold',
    ekranaBasilir: false,
  },
  {
    kimlik: 'MANTRA_YURUYUS',
    en: 'THE ROAD IS NAMED. THE WALK IS YOURS.',
    tr: null,
    kanal: 'LFA_DROP',
    token: 'brandGold',
    ekranaBasilir: false,
  },
];

export interface Lore {
  kimlik: string;
  en: string;
  tr: string;
  kanal: YuzeyKanali;
  /** Lore açıklamadır, kanıt değil — nötr. */
  token: string;
}

/**
 * Ton: TME. Zorluk bir bedel değil bir MÜLKİYET KANITIDIR. Cümleler teselli
 * etmez, yön söyler. "Sakinleştirme" dili YASAK (YASA-21).
 */
export const LORE: readonly Lore[] = [
  {
    kimlik: 'kilitYok',
    en:
      'There is no lock on the map. A lock says closed; the map says this way through. ' +
      'A piece you do not hold is not a gap. It is a direction.',
    tr:
      'Haritada kilit yok. Kilit "kapalı" der; harita "buradan geçilir" der. ' +
      'Elinde olmayan parça bir eksik değil. Bir yön.',
    kanal: 'LFA_DROP',
    token: 'colorTextDark',
  },
  {
    kimlik: 'yolOnceYazilir',
    en:
      'The road is written on every piece before you walk it. ' +
      'What you earn is not the map. It is the cell.',
    tr:
      'Yol, sen yürümeden önce her parçanın üstüne yazılır. ' +
      'Kazandığın şey harita değil. Hücredir.',
    kanal: 'LFA_DROP',
    token: 'colorTextDark',
  },
  {
    kimlik: 'ikiDil',
    en:
      'Two roads never share a colour. What the chain hands you carries gold. ' +
      'What the wallet hands you carries none.',
    tr:
      'İki yol asla aynı rengi paylaşmaz. Zincirin verdiği altın taşır. ' +
      'Cüzdanın verdiği taşımaz.',
    kanal: 'RANK_SLICE',
    token: 'colorTextDark',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 5. İSKELET DİZELERİ — 25 anahtar · EN kanonik · TR pariteli · iOS aynası
// ═══════════════════════════════════════════════════════════════════════════

export type IskeletRolu =
  | 'BASLIK'
  | 'ALT_BASLIK'
  | 'SAYAC'
  | 'KART'
  | 'KATLAMA'
  | 'A11Y_KATLAMA'
  | 'BOS_DURUM'
  | 'DUSUS'
  | 'A11Y_IPUCU';

export interface IskeletMetni {
  /** `Harita.strings` anahtarı — iOS ile BİREBİR (YASA-13). */
  anahtar: string;
  rol: IskeletRolu;
  en: string;
  tr: string;
  kanal: YuzeyKanali;
  /** İskelet chrome'dur: ne kazanım ne satış — altın giymez. */
  token: string;
  satilir: false;
}

const iskelet = (
  anahtar: string,
  rol: IskeletRolu,
  en: string,
  tr: string,
  kanal: YuzeyKanali = 'LFA_DROP',
): IskeletMetni => ({ anahtar, rol, en, tr, kanal, token: 'colorTextDark', satilir: false });

/**
 * ⚠ KANAL ADI / MEKANİZMA CÜMLESİ / BOŞ HÂL CÜMLESİ BURADA YOKTUR ve olamaz:
 * o cümleleri sunucu türetir (`KANAL_DEFTERI` · `HARITA_METINLERI`), istemci
 * yankılar. Burası yalnız İSKELETTİR: başlık · sayaç · "+N" · boş durum ·
 * düşüş notu · VoiceOver ipuçları. Oran · kademe adı · geri sayım · "son şans"
 * bu tabloya GİREMEZ (YASA-21).
 */
export const ISKELET: readonly IskeletMetni[] = [
  iskelet('harita.title', 'BASLIK', 'THE MAP', 'HARİTA'),
  iskelet(
    'harita.subtitle',
    'ALT_BASLIK',
    'Every piece names its road. Nothing here is hidden.',
    'Her parça yolunu söyler. Burada hiçbir şey saklı değil.',
  ),
  iskelet('harita.count.held', 'SAYAC', '%@ OF %@ HELD', '%@ / %@ ELDE'),
  iskelet('harita.count.unheld', 'SAYAC', '%@ ON THE MAP · %@', 'HARİTADA %@ · %@'),
  iskelet(
    'harita.count.none',
    'SAYAC',
    '%@ ON THE MAP · NONE HELD YET',
    'HARİTADA %@ · HENÜZ HİÇBİRİ ELDE DEĞİL',
  ),
  iskelet('harita.card.unheld', 'KART', 'NOT HELD', 'ELDE DEĞİL'),
  iskelet('harita.more', 'KATLAMA', '+%@ MORE ROADS', '+%@ YOL DAHA'),
  iskelet('harita.less', 'KATLAMA', 'FEWER ROADS', 'DAHA AZ YOL'),
  iskelet(
    'harita.a11y.more',
    'A11Y_KATLAMA',
    'Shows every road for this piece',
    'Bu parçanın tüm yollarını gösterir',
  ),
  iskelet('harita.a11y.less', 'A11Y_KATLAMA', 'Hides the extra roads', 'Fazla yolları gizler'),
  iskelet('harita.empty.title', 'BOS_DURUM', 'EVERY POSITION IS HELD', 'HER MEVKİ ELDE'),
  iskelet(
    'harita.empty.body',
    'BOS_DURUM',
    'Nothing on the map is unheld. What remains is Quantum Reforge: levels, not pieces.',
    'Haritada elde olmayan parça kalmadı. Kalan şey Quantum Reforge: parça değil, seviye.',
  ),
  iskelet('harita.empty.cta', 'BOS_DURUM', 'OPEN QUANTUM REFORGE', "QUANTUM REFORGE'U AÇ"),
  iskelet(
    'harita.failed.title',
    'DUSUS',
    'THE MAP DID NOT LOAD · SHOWING THE CATALOG',
    'HARİTA YÜKLENMEDİ · KATALOG GÖSTERİLİYOR',
  ),
  iskelet('harita.failed.cta', 'DUSUS', 'READ THE MAP AGAIN', 'HARİTAYI YENİDEN OKU'),
  iskelet('harita.a11y.opens.LFA', 'A11Y_IPUCU', 'Opens Laser Focus Again', "Laser Focus Again'i açar"),
  iskelet(
    'harita.a11y.opens.LEADERBOARD',
    'A11Y_IPUCU',
    'Opens the leaderboard',
    'Sıralama tahtasını açar',
    'RANK_SLICE',
  ),
  iskelet('harita.a11y.opens.TERMINAL', 'A11Y_IPUCU', 'Opens the Terminal caravan', 'Terminal kervanını açar'),
  iskelet('harita.a11y.opens.SUBSCRIPTION', 'A11Y_IPUCU', 'Opens subscriptions', 'Abonelikleri açar'),
  iskelet(
    'harita.a11y.opens.STORE',
    'A11Y_IPUCU',
    "Opens the Terminal caravan's cash shelf",
    'Terminal kervanının nakit rafını açar',
  ),
  iskelet('harita.a11y.opens.QUESTS', 'A11Y_IPUCU', 'Opens the daily quest', 'Günlük görevi açar'),
  iskelet('harita.a11y.opens.SEASON', 'A11Y_IPUCU', 'Opens the Highway Pass', "Highway Pass'i açar"),
  iskelet('harita.a11y.opens.EVENTS', 'A11Y_IPUCU', 'Opens live events', 'Canlı etkinlikleri açar'),
  iskelet(
    'harita.a11y.opens.YOK',
    'A11Y_IPUCU',
    'No destination. This road cannot be walked from here',
    'Varış yok. Bu yol buradan yürünmez',
  ),
];

/** VoiceOver ipucu anahtarı — her `VarisYuzeyi` için `harita.a11y.opens.<YÜZEY>`. */
export const IPUCU_ONEKI = 'harita.a11y.opens.' as const;

/** Defterdeki bütün varış yüzeyleri (`YOK` dâhil) — ELLE yazılmaz, defterden çıkar. */
export function varisYuzeyleri(): readonly VarisYuzeyi[] {
  const kume = new Set<VarisYuzeyi>(['YOK']);
  for (const tanim of Object.values(KANAL_DEFTERI)) kume.add(tanim.yuzey);
  return [...kume].sort();
}

// ═══════════════════════════════════════════════════════════════════════════
// 6. KAZANIM EĞRİSİ — KODDAN hesaplanır, yorumdan değil
// ═══════════════════════════════════════════════════════════════════════════

/**
 * `LFAWaterfallService.calculateDrop`un aynası (lfa.waterfall.ts):
 *   her kademe: `Math.min(base * combo * 0.0001 + base, 100)`
 *   zar: `Math.random() * 100`  ⇒ tabanlar YÜZDE PUANIDIR (1.00 = %1).
 * Herhangi bir kademenin düşme olasılığı (yüzde) = kademelerin toplamı, 100'de
 * tavanlanır. LFA_CONFIG buradan OKUNUR, yeniden yazılmaz.
 */
export const COMBO_BONUS_CARPANI = 0.0001 as const;
export const KADEME_TAVANI_YUZDE = 100 as const;
export const COMBO_TAVANI = 1_000_000_000_000 as const;

export function dususOlasiligiYuzde(harcananCombo: number): number {
  const combo = Math.min(Math.max(0, harcananCombo), COMBO_TAVANI);
  let toplam = 0;
  for (const taban of Object.values(LFA_CONFIG.BASE_DROP_RATES)) {
    toplam += Math.min(taban * combo * COMBO_BONUS_CARPANI + taban, KADEME_TAVANI_YUZDE);
  }
  return Math.min(toplam, KADEME_TAVANI_YUZDE);
}

/** Beklenen Omegatsu sayısı (ortalama) = 1 / p. */
export function beklenenOmegatsu(harcananCombo: number): number {
  const p = dususOlasiligiYuzde(harcananCombo) / 100;
  return p >= 1 ? 1 : 1 / p;
}

/** Medyan Omegatsu sayısı = ln 0,5 / ln(1 − p). */
export function medyanOmegatsu(harcananCombo: number): number {
  const p = dususOlasiligiYuzde(harcananCombo) / 100;
  return p >= 1 ? 1 : Math.ceil(Math.log(0.5) / Math.log(1 - p));
}

export interface EgriNoktasi {
  harcananCombo: number;
  olasilikYuzde: number;
  beklenen: number;
  medyan: number;
}

/** Eğrinin okunan noktaları — hepsi hesap, hiçbiri elle sayı. */
export const EGRI_NOKTALARI_COMBO: readonly number[] = [0, 10_000, 100_000, 500_000, 990_000] as const;

export function kazanimEgrisi(): readonly EgriNoktasi[] {
  return EGRI_NOKTALARI_COMBO.map(harcananCombo => ({
    harcananCombo,
    olasilikYuzde: dususOlasiligiYuzde(harcananCombo),
    beklenen: beklenenOmegatsu(harcananCombo),
    medyan: medyanOmegatsu(harcananCombo),
  }));
}

/**
 * EMİNİM / EMİN DEĞİLİM — açıkça.
 *   EMİNİM: mekanizma ve formül (kod kanıtlı, yukarıda aynalanmış).
 *   EMİN DEĞİLİM: oyuncunun Omegatsu başına harcadığı combo dağılımı — prod
 *   ölçümü bu makineden alınmaz (prod SSH Reader kapısı). Bu yüzden tek bir
 *   "N. gün" DEĞİL bir eğri verilir; uydurma eşik yazılmaz.
 * İlk brandGold HÜCRE = ilk LFA düşüşü. Sıralama dilimi hücresi: ilk top-100
 * girilen günlük tahta kapanışı (00:00 UTC) — biyolojik oyuncu ≤100 ise 1. gün.
 */
export const EGRI_NOTU = {
  eminim: 'mekanizma + formül — calculateDrop aynası, LFA_CONFIG.BASE_DROP_RATES okunur',
  eminDegilim: 'Omegatsu başına harcanan combo dağılımı — prod ölçümü Reader kapısı; eşik uydurulmaz',
  ilkHucre: 'LFA_DROP — ilk düşüş; sıralama dilimi 1. gün mümkün (top-100, 00:00 UTC)',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 7. GÜN-0 HARİTASI — konfig kataloğundan TÜRETİLİR, elle yazılmaz
// ═══════════════════════════════════════════════════════════════════════════

/** Konfig kataloğunun bir kalemi — kanonik seed hattından okunur. */
export interface KatalogKalemi extends ItemGercegi {
  name: string;
  /** `item.seed.json` ya da `start.ts#seedMasterItems`. */
  kaynak: 'item.seed.json' | 'start.ts#seedMasterItems';
}

/** `consumable` alanı YOKSA Prisma varsayılanı `false`tur (`schema.prisma` `@default(false)`). */
const CONSUMABLE_VARSAYILAN = false;

function seedSatiriOku(ham: unknown): { itemCode: string; name: string; consumable: boolean; status: string } | null {
  // `as` ile DARALTILMAZ — cast denetlemez, susturur ([[feedback_cast_iddiadir]]).
  if (typeof ham !== 'object' || ham === null) return null;
  const kayit: Record<string, unknown> = { ...ham };
  const itemCode = kayit.itemCode;
  const name = kayit.name;
  const status = kayit.status;
  const consumable = kayit.consumable;
  if (typeof itemCode !== 'string' || itemCode.length === 0) return null;
  if (typeof name !== 'string') return null;
  if (typeof status !== 'string') return null;
  return {
    itemCode,
    name,
    status,
    consumable: typeof consumable === 'boolean' ? consumable : CONSUMABLE_VARSAYILAN,
  };
}

/**
 * Kanonik seed hattı İKİ parçadır ve ikisi de OKUNUR, hiçbiri elle kopyalanmaz:
 *   · `src/seed/item.seed.json`            — 20 kalem (JSON)
 *   · `src/seed/start.ts#seedMasterItems`  — 6 kalem (master + iki scroll),
 *     export edilmeyen `const masterItems = [...]` gövdesi KAYNAK METNİ olarak
 *     okunur (emsal: `tests/lfa/lfa-freeze.test.ts`; `grant-catalog.test.ts`
 *     bu hattı "kanonik" diye kilitler).
 * Yeni bir kalem eklendiğinde bu tablo KENDİLİĞİNDEN öğrenir.
 */
export function konfigKatalogu(kok: string = path.resolve(__dirname, '..', '..', '..')): KatalogKalemi[] {
  const kalemler: KatalogKalemi[] = [];

  const jsonYolu = path.join(kok, 'src/seed/item.seed.json');
  const ham: unknown = JSON.parse(fs.readFileSync(jsonYolu, 'utf8'));
  if (!Array.isArray(ham)) throw new Error(`SEED_SEKLI_BOZUK: ${jsonYolu} bir dizi değil`);
  for (const satir of ham) {
    const okunan = seedSatiriOku(satir);
    if (okunan) kalemler.push({ ...okunan, kaynak: 'item.seed.json' });
  }

  const startYolu = path.join(kok, 'src/seed/start.ts');
  const kaynak = fs.readFileSync(startYolu, 'utf8');
  const blok = /const masterItems = \[([\s\S]*?)\n\s*\];/.exec(kaynak);
  if (!blok) throw new Error(`MASTER_BLOGU_YOK: ${startYolu} içinde 'const masterItems = [' bulunamadı`);
  const kalemDeseni = /itemCode:\s*'([A-Z0-9_]+)'[\s\S]*?name:\s*'([^']*)'[\s\S]*?consumable:\s*(true|false)/g;
  let eslesme: RegExpExecArray | null;
  while ((eslesme = kalemDeseni.exec(blok[1])) !== null) {
    kalemler.push({
      itemCode: eslesme[1],
      name: eslesme[2],
      consumable: eslesme[3] === 'true',
      // `create: { ...item, status: 'ACTIVE' }` — seedMasterItems hepsini ACTIVE doğurur.
      status: 'ACTIVE',
      kaynak: 'start.ts#seedMasterItems',
    });
  }

  return kalemler;
}

/**
 * GÜN-0 BAĞLAMI: karanlık bayrakların üçü de KAPALI (`PHASE_FLAG_SEED`
 * `enabled: false`), veri üyelikleri BOŞ (0. günde canlı kervan penceresi /
 * görev / sezon ödülü ÖLÇÜLMEMİŞTİR ⇒ vaat edilmez). Bilinmeyen bayrak
 * fail-closed'dur; burada açıkça `false` yazılması okunabilirlik içindir.
 */
export const GUN0_BAGLAMI: HaritaBaglami = {
  bayraklar: { QUESTS_ENABLED: false, SEASON_ENABLED: false, EVENTS_ENABLED: false },
  veriUyelikleri: {},
};

export interface Gun0Satiri {
  itemCode: string;
  name: string;
  consumable: boolean;
  kaynak: KatalogKalemi['kaynak'];
  /** Sıra SUNUCUNUN: kazanım önce, ödeme sonda. */
  kanallar: readonly KanalSatiri[];
  /** Kanal id'leri — okunaklı özet. */
  kanalIdleri: readonly KanalId[];
  kazanimSayisi: number;
  odemeSayisi: number;
  /** Hiç yolu yok — kart dürüst boş durumu gösterir. */
  yolsuz: boolean;
}

/** Gün-0 haritası — her satır `kanallariCoz`un çıktısıdır; ikinci bir karar yoktur. */
export function gun0Haritasi(kok?: string): Gun0Satiri[] {
  return konfigKatalogu(kok).map(kalem => {
    const kanallar = kanallariCoz(kalem, GUN0_BAGLAMI);
    return {
      itemCode: kalem.itemCode,
      name: kalem.name,
      consumable: kalem.consumable,
      kaynak: kalem.kaynak,
      kanallar,
      kanalIdleri: kanallar.map(k => k.id),
      kazanimSayisi: kanallar.filter(k => k.kazanim).length,
      odemeSayisi: kanallar.filter(k => !k.kazanim).length,
      yolsuz: kanallar.length === 0,
    };
  });
}

/**
 * Vakum kapısı: kanonik hat iki parçadır (20 + 6). Tablo bunun altına
 * düşerse derivasyon KÖR olmuştur (dosya taşındı / desen kırıldı) — "boş
 * liste = başarı" bir vakum başarısıdır ([[feedback_vakum_basari]]).
 */
export const GUN0_EN_AZ_SATIR = 26 as const;

/**
 * Kanal defterinin okunur tablosu — 9 kanal, hepsi `KANAL_DEFTERI`nden.
 * Kolonlar: talep · yol cinsi · renk · yüzey · üyelik kaynağı · üretici.
 */
export interface KanalTablosuSatiri {
  id: KanalId;
  ad: string;
  adTr: string;
  talep: string;
  kazanim: boolean;
  renk: string;
  yuzey: VarisYuzeyi;
  uyelik: string;
  uretici: string;
  kartaCikar: boolean;
}

export function kanalTablosu(): readonly KanalTablosuSatiri[] {
  return Object.values(KANAL_DEFTERI).map(tanim => ({
    id: tanim.id,
    ad: tanim.en.ad,
    adTr: tanim.tr.ad,
    talep: tanim.talep,
    kazanim: kazanimYolu(tanim),
    renk: renkRolu(tanim),
    yuzey: tanim.yuzey,
    uyelik: tanim.uyelik,
    uretici: tanim.uretici,
    /** Bugün karta çıkabilir mi: yalnız `ACIK`. Bayrak → bayrak gününde; kohort → asla. */
    kartaCikar: tanim.talep === 'ACIK',
  }));
}

/** Konfig'ten bilinen kod evreni — üç türetilmiş kümenin birliği (elle liste yok). */
export function konfigKodEvreni(): ReadonlySet<string> {
  return new Set<string>([...TEMEL_HAVUZ_KODLARI, ...VENDOR_KODLARI, ...TIER_GRANT_KODLARI]);
}

// ═══════════════════════════════════════════════════════════════════════════
// 8. DÜRTÜ YOK — rozet baskısı, kilit, geri sayım: SIFIR
// ═══════════════════════════════════════════════════════════════════════════

/** Referans tek ekranda 20+ kırmızı "!" basıyor. Bu haritada: 0. */
export const KIRMIZI_ROZET_SAYISI = 0 as number;
/** Bekleyen-iş rozeti YALNIZ talep edilebilir kazanımda basılır; bu yüzeyde öyle bir kazanım yok: 0. */
export const TALEP_EDILEBILIR_KAZANIM = 0 as number;
/** Kilit ikonu: 0 — kilit "kapalı" der, biz ŞART söyleriz. */
export const KILIT_IKONU_SAYISI = 0 as number;
/** Geri sayım / ölüm saati: 0 — `CASH_SKU` penceresi kapanınca satır sessizce düşer. */
export const GERI_SAYIM_SAYISI = 0 as number;

// ═══════════════════════════════════════════════════════════════════════════
// 9. KOPYALANMAYACAKLAR — referanstan ALMADIKLARIMIZ ve NİYE
// ═══════════════════════════════════════════════════════════════════════════

export interface Kopyalanmayan {
  kimlik: string;
  /** Referansta ne vardı. */
  ne: string;
  /** Neden almadık — hüküm adıyla. */
  neden: string;
  hukum: string;
}

export const KOPYALANMAYACAKLAR: readonly Kopyalanmayan[] = [
  {
    kimlik: 'shopAyniListede',
    ne: "'Shop' satırı kazanım satırlarıyla AYNI listede, AYNI dille gösteriliyor.",
    neden:
      'Ödeme kanalı listenin SONUNDA ve NÖTR durur, kazanım kanalı brandGold; sıra ve ' +
      'renk sunucuda `kazanimYolu`ndan türetilir, istemci yeniden karar vermez.',
    hukum: 'KAZANILAN ve SATIN ALINAN asla aynı görsel dili paylaşmaz',
  },
  {
    kimlik: 'kirmiziRozetBaskisi',
    ne: 'Tek ekranda 20+ kırmızı "!" rozeti (ref. 17).',
    neden:
      'Bekleyen-iş rozeti bir bilgi değil bir DÜRTÜDÜR; yalnız gerçekten talep ' +
      'edilebilir kazanımda basılır ve bu yüzeyde öyle bir kazanım yoktur (0).',
    hukum: 'sahte aciliyet yok · dürtü bilgi değildir',
  },
  {
    kimlik: 'oranKademeIddiasi',
    ne: 'Kanalın yanında oran / kademe iddiası ("bu eşya X kademesinden gelir").',
    neden:
      '`resolveTieredDrop` önce kademeyi sonra havuzdan rastgele eşyayı çeker; her ' +
      'eşya her kademede düşebilir, cümle bugün YANLIŞ olur. Kart yalnız KANAL söyler.',
    hukum: 'iddia doğruluğu · oran iddiası yok (YASA-7)',
  },
  {
    kimlik: 'kilitIkonu',
    ne: 'Kilit ikonu ve "LOCKED" dili.',
    neden: 'Kilit "kapalı"yı söyler; biz ŞARTI söyleriz. Silüet + "NOT HELD" + yol.',
    hukum: 'zorluk gizlenemez — [[user_zorluk_gece_bekcisi]]',
  },
  {
    kimlik: 'paketYonlendirmesi',
    ne: '"Şu paketten çıkar" yönlendirmesi ve kart-açılış nadirlik sinematiği.',
    neden: 'Ödeme kanalı yalnız söylenir, satılmaz; açılış töreni bir kıtlık dürtüsüdür.',
    hukum: 'loot box/gacha yok · sahte kıtlık yok · whale-avı yok',
  },
  {
    kimlik: 'ozelIsimler',
    ne: 'Referansın özel isimleri · ikonografisi · hamle adları.',
    neden: 'Alınan tek şey MEKANİZMADIR: nesne kendi kanalını taşır ve kanal gezilebilir.',
    hukum: 'kopyalama değil ilke-çıkarma',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 10. YASAK SÖZLÜKLER — metin metin sınanır (YASA-21)
// ═══════════════════════════════════════════════════════════════════════════

/** Sahte aciliyet. Geri sayım / "son şans" dili yasak. */
export const YASAK_ACILIYET: readonly string[] = [
  'last chance', 'son şans', 'son sans',
  'limited time', 'sınırlı süre', 'sinirli sure',
  'expires', 'süresi doluyor', 'suresi doluyor',
  'hurry', 'acele et',
  'countdown', 'geri sayım', 'geri sayim',
  'only today', 'sadece bugün', 'sadece bugun',
  'ends in', 'kalan süre',
];

/** Oran / kademe iddiası. Kart yalnız KANAL söyler. */
export const YASAK_ORAN_KADEME: readonly string[] = [
  '%', 'percent', 'yüzde',
  'primal', 'ancient', 'paragon',
  'chance to', 'şansı', 'guaranteed drop', 'garantili düşüş',
];

/** Sakinleştirme dili. Zorluk bir bedel değil bir MÜLKİYET KANITIDIR. */
export const YASAK_SAKINLESTIRME: readonly string[] = [
  "don't worry", 'dont worry', 'no pressure', 'take it easy', 'relax', 'take your time',
  'merak etme', 'endişelenme', 'endiselenme', 'acele etme', 'rahat ol',
  'kolay', 'zorlanma',
];

/** Kilit dili — almadık. */
export const YASAK_KILIT: readonly string[] = [
  'locked', 'unlock', 'kilitli', 'kilidi aç', 'kilidini aç',
];

/** Referans IP'si / referans etiketi. Mekanizma alınır, ad ASLA. */
export const YASAK_REFERANS_IP: readonly string[] = [
  'how to obtain', 'shop', 'obtain from',
];

/** Bu yüzeyin bütün OYUNCU metinleri (EN+TR) — nöbet tek yerden tarar. */
export function tumMetinler(): readonly string[] {
  const cikti: string[] = [];
  for (const m of ISKELET) cikti.push(m.en, m.tr);
  for (const l of LORE) cikti.push(l.en, l.tr);
  for (const m of MANTRALAR) cikti.push(m.en);
  for (const grup of Object.values(HARITA_METINLERI)) {
    cikti.push(grup.en.ad, grup.en.satir, grup.tr.ad, grup.tr.satir);
  }
  for (const tanim of Object.values(KANAL_DEFTERI)) {
    cikti.push(tanim.en.ad, tanim.en.satir, tanim.tr.ad, tanim.tr.satir);
  }
  return cikti;
}
