/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ÇIPLAK ZİNCİR — BARE CHAIN · YÜZEY + HAREKET SÖZLEŞMESİ (2026-09-11)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ BU DOSYA BİR SERVİS DEĞİLDİR. Route yok · Prisma yok · socket yok · LFA'ya
 *   tek satır dokunuş yok. `ciplak-zincir.icerik.ts` (48b44e5, mühürlü 8 yasa)
 *   İÇERİĞİ bildirir; bu dosya onun ÜSTÜNE oyuncunun GÖRDÜĞÜ hâli bildirir:
 *   hangi yüzey · kaç dokunuş · boş durum · 44pt · VoiceOver · token ayrımı ·
 *   hareket (RDLMotion yolu · kare bütçesi · Reduce Motion · yaşam döngüsü).
 *   Nöbeti: `tests/icerik/ciplak-zincir-yuzey-nobet.test.ts` (YASA-9…17).
 *
 * ⚠ ORKESTRATÖR SLUG'I `durus-yemini`dir; kanonik ad **BARE CHAIN** kaldı —
 *   "DURUŞ/THE STANDING" ve "THE OATH" tutulu (bkz. icerik.ts başlığı).
 *   Bu dosya o kararı YENİDEN vermez, ona bağlanır.
 *
 * ═══ ÜÇ KARAR — ÖLÇÜMLE, ÜSLUPLA DEĞİL ═════════════════════════════════════
 *
 * 1. YÜZEY = LFA EKİPMAN EKRANI (LFAGame.swift), oyun alanı DEĞİL.
 *    Yeminin maddesi kuşanım durumudur; kuşanım o ekranda yönetilir
 *    (`LFAItemEquipSection` → `unequipItem(slot:)`), PLAY de oradadır.
 *    Satır PLAY'in ÜSTÜNE konur; `LFAPlayView.swift`e (tap zone) HİÇBİR ŞEY
 *    girmez — iki revert emsali.
 *
 * 2. UYGUNLUK ÇANTAYI OKUR, YALNIZ SIRTI DEĞİL. icerik.ts'in
 *    `yeminGosterilirMi(kusanim)` fonksiyonu "şu an bir şey TAŞIYOR mu"
 *    sorusuna cevaptır. Ama yemin tam da taşımayı BIRAKINCA yürürlüğe girer:
 *    oyuncu son eşyayı söktüğü an satır kaybolsaydı, "ÇIPLAK — bu zincir
 *    sayılır" hâli hiç çizilemezdi ve ilk-10k oyuncusunun GÜN-0 eşiği
 *    (FIRE_MASTER çantada, sırtta değil) yalan olurdu. Bu yüzden satır
 *    durumu İKİ kaynaktan doğar: sırt (`equippedItems` + `badgeSlot`) ve
 *    çanta (`availableItems`). icerik.ts'e DOKUNULMADI; bu dosya onu BİLEŞTİRİR.
 *
 * 3. HAREKET PARK-ÖLÇÜM. iOS deposunun tek kare-hızı tabanı
 *    (`karne/perf-taban-2026-08-22/OLCUM.md`) Terminal ve kök yığınını ölçtü;
 *    LFA Play satırları (7–9) OLCULEMEDI (HUD açıkken örnek 0) ve ölçülen
 *    taban ZATEN KIRMIZI (hitch 13–15 ms/s, kapı ≤ 5). Ölçülmemiş maliyet eklenmez: canlı
 *    varsayılan SNAP'tir (metin değişir, animasyon yok); geçiş efekti tam
 *    spesiyle PARK'ta durur ve ölçüm gelince bayrak değil BU DOSYA döner.
 */

import {
  KANALLAR,
  KAZANIM_TOKENLARI,
  SATIN_ALIM_TOKENLARI,
  METINLER,
  CENTIK_ANAHTARI,
  YASAK_ACILIYET,
  YASAK_SAKINLESTIRME,
  YASAK_CARPAN,
  YASAK_REFERANS_IP,
  YASAK_TUTULMUS_AD,
  yeminGosterilirMi,
  type KazanimKanali,
  type KusanimGoruntusu,
} from './ciplak-zincir.icerik';

export {
  KANALLAR,
  KAZANIM_TOKENLARI,
  SATIN_ALIM_TOKENLARI,
  YASAK_ACILIYET,
  YASAK_SAKINLESTIRME,
  YASAK_CARPAN,
  YASAK_REFERANS_IP,
  YASAK_TUTULMUS_AD,
};
export type { KazanimKanali, KusanimGoruntusu };

/**
 * iOS deposunun kökü — nöbet çapaları (PLAY · LFAItemEquipSection ·
 * RDLMotion.state süresi · perf tabanı) buradan okunur. Yoksa nöbet KIRMIZI
 * yanar; "dosya yok → geç" bir vakum başarısı olurdu.
 */
export const IOS_KOK: string =
  process.env.CRYPTOHIGHWAY_IOS_KOK ?? (process.env.CHW_IOS_KOK ?? '/Users/ustareader/Documents/CryptoHighwayIOS');

/**
 * Bu dosyanın tüm parçaları TEK kanaldan gelir. `string` olarak tutulur ki
 * nöbet üyeliği ÇALIŞMA ZAMANINDA sınasın (tip sistemi tek başına mutasyonu
 * derlenemez kılar; derlenmeyen mutasyon kanıt değildir).
 */
const KANAL_YUZEY: string = 'LFA_COMBO';

// ═══════════════════════════════════════════════════════════════════════════
// 1. YÜZEY — nereye düşer (sembolle çapalı; satır kayar, sembol kalır)
// ═══════════════════════════════════════════════════════════════════════════

export interface YuzeyCipasi {
  /** iOS deposu köküne göre dosya. */
  dosya: string;
  /** Nöbetin yorumları ayıklayıp aradığı sembol. */
  sembol: string;
  rol: string;
}

export interface YuzeyBildirimi {
  /** Satırın yaşayacağı ekran — LFA EKİPMAN ekranı, oyun alanı değil. */
  dosya: string;
  /** PLAY — satır bunun hemen ÜSTÜNDE durur; PLAY tek birincil eylem kalır. */
  play: YuzeyCipasi;
  /** Kuşanım kartı — sökme fiili satırın hemen üstündeki bu bileşende. */
  komsu: YuzeyCipasi;
  /** Satırın okuduğu VM sembolleri (sırt · çanta · rozet · sökme). */
  vm: readonly YuzeyCipasi[];
  konum: string;
  /** Tap zone — bu dosyaya HİÇBİR ŞEY girmez. */
  tapZone: { dosya: string; dokunulmaz: true; yasakSembol: string };
  /** Çentiğin oyuncuya döndüğü boru — YENİ uç yok, mevcut rekor borusu. */
  kayitYuzeyi: { boru: YuzeyCipasi; anahtar: string; satir: string };
  /** Bu turda bağlandı mı — HAYIR; sebep ölçülmüş. */
  bagli: false;
  bagliDegilSebebi: string;
}

export const YUZEY: YuzeyBildirimi = {
  dosya: 'CryptoHighway/View/Main/Game/LFAGame.swift',
  play: {
    dosya: 'CryptoHighway/View/Main/Game/LFAGame.swift',
    sembol: 'router.pushLFAPlay()',
    rol: 'PLAY — oyunun kendisine giriş; satır bunun ÜSTÜNDE',
  },
  komsu: {
    dosya: 'CryptoHighway/View/Main/Game/LFAGame.swift',
    sembol: 'LFAItemEquipSection()',
    rol: 'üç LFA slotu — sökme fiili burada, aynı ekranda',
  },
  vm: [
    {
      dosya: 'CryptoHighway/ViewModel/LFAViewModel.swift',
      sembol: 'equippedItems',
      rol: 'SIRT — kuşanılı eşyalar (userItemEquipment{gameSlug:lfa} aynası)',
    },
    {
      dosya: 'CryptoHighway/ViewModel/LFAViewModel.swift',
      sembol: 'availableItems',
      rol: 'ÇANTA — kuşanılabilir sahiplik (GÜN-0 eşiğinin gerçek kaynağı)',
    },
    {
      dosya: 'CryptoHighway/ViewModel/LFAViewModel.swift',
      sembol: 'badgeSlot(forSlot:',
      rol: 'ROZET — slot 1 pasifi (userBadge{slot:1}.selectedPassive aynası)',
    },
    {
      dosya: 'CryptoHighway/ViewModel/LFAViewModel.swift',
      sembol: 'unequipItem(slot:',
      rol: 'SÖKME — yemini tutma fiili; yeni fiil icat edilmez',
    },
  ],
  konum:
    'ScrollView (skor · ekipman · rozet kartları) ALTI · koleksiyon köprüsü ' +
    '(`equip.collection.bridge`) ÜSTÜ · PLAY tek birincil eylem kalır',
  tapZone: {
    dosya: 'CryptoHighway/View/Main/Game/LFAPlayView.swift',
    dokunulmaz: true,
    yasakSembol: 'BareChain',
  },
  kayitYuzeyi: {
    boru: {
      dosya: 'CryptoHighway/Service/RekorDefteri.swift',
      sembol: '/users/me/records',
      rol: 'hesabın rekor defteri — çentik bu borudan iner, yeni uç açılmaz',
    },
    anahtar: CENTIK_ANAHTARI,
    satir:
      'Sicil satırı (KazanimSiciliView / SicilKaidesi) — bağlama turunda; ' +
      'o dosyalar bugün BAŞKA ajanda (çakışma listesi)',
  },
  bagli: false,
  bagliDegilSebebi:
    'Sunucu tarafı açılış görüntüsü depolaması PARK (icerik.ts PARK · ' +
    "acilisGoruntusuDepolama) ve `vow.bareChain` REKOR_ANAHTARLARI'na henüz " +
    'girmedi. Doğrulanamayan yemini seçtiren bir satır SAHTE bir söz olurdu; ' +
    'satır ancak defter yazabildiği gün bağlanır.',
};

// ═══════════════════════════════════════════════════════════════════════════
// 2. SATIR DURUMU — saf yasa (sırt + çanta)
// ═══════════════════════════════════════════════════════════════════════════

/** Çanta görüntüsü — `LFAViewModel.availableItems.count` aynası. */
export interface CantaGoruntusu {
  /** Kuşanılabilir sahiplik sayısı (sırttakiler dâhil olabilir; fark etmez). */
  kusanilabilirSahiplik: number;
}

export type SatirDurumu = 'GIZLI' | 'TASIYOR' | 'CIPLAK';

/**
 * TASIYOR  — sırtta bir şey var: yemin YÜRÜRLÜKTE DEĞİL, satır bunu söyler.
 * CIPLAK   — sırt boş, çantada verecek şey var: yemin yürürlükte.
 * GIZLI    — ne sırtta ne çantada: verecek şeyi olmayana yemin gösterilmez
 *            (icerik.ts YASA-6 — bedava zorluk kanıtı sahte zorluktur).
 *
 * Öncelik TASIYOR'dadır: çanta dolu olsa da sırt doluysa yemin yoktur.
 */
export function satirDurumu(canta: CantaGoruntusu, kusanim: KusanimGoruntusu): SatirDurumu {
  if (yeminGosterilirMi(kusanim)) return 'TASIYOR';
  if (canta.kusanilabilirSahiplik > 0) return 'CIPLAK';
  return 'GIZLI';
}

// ═══════════════════════════════════════════════════════════════════════════
// 3. DOKUNUŞ — kaç dokunuşta, hangi jestle
// ═══════════════════════════════════════════════════════════════════════════

export interface DokunusBildirimi {
  /** Satırı görmek için ek navigasyon — oyuncu PLAY'e basmadan önce ZATEN orada. */
  satiriGorme: number;
  /** Yemini tutmak = sökmek; aynı ekran, slot başına bir dokunuş. */
  yeminiTutma: { navigasyon: number; slotBasina: number; fiil: string };
  /** Yemin notunu (lore · doğrulama · karşılık) açmak. */
  notaAcma: number;
  /** İzinli jestler — tap dışında hiçbir şey; tap zone'a hiçbir jest. */
  jestler: string[];
}

export const DOKUNUS: DokunusBildirimi = {
  satiriGorme: 0,
  yeminiTutma: {
    navigasyon: 0,
    slotBasina: 1,
    fiil: 'LFAItemEquipSection → unequipItem(slot:) — satırın hemen üstünde',
  },
  notaAcma: 1,
  jestler: ['tap'],
};

// ═══════════════════════════════════════════════════════════════════════════
// 4. ERİŞİLEBİLİRLİK — ≥44pt, VoiceOver DÜĞME der
// ═══════════════════════════════════════════════════════════════════════════

export interface ErisilebilirlikBildirimi {
  /** Hedef alanı — HIG tabanı 44pt; altına inmez. */
  minHedefPt: number;
  /** Tüm satır dokunulabilir; boşluklar ölü alan değil. */
  contentShape: string;
  /** Tap jesti VoiceOver'a DÜĞME demeli. */
  trait: string;
  /** Satır tek öğe olarak okunur: ad + durum. */
  cocuklar: string;
  /** Dinamik tip: punto sabitlenmez. */
  dinamikTip: boolean;
}

export const ERISILEBILIRLIK: ErisilebilirlikBildirimi = {
  minHedefPt: 44,
  contentShape: 'Rectangle',
  trait: 'isButton',
  cocuklar: 'combine',
  dinamikTip: true,
};

// ═══════════════════════════════════════════════════════════════════════════
// 5. HAREKET — RDLMotion yolu · kare bütçesi · Reduce Motion · yaşam döngüsü
// ═══════════════════════════════════════════════════════════════════════════

export interface KareButcesi {
  /** Bu sahnede ana iş parçacığı ÖLÇÜLDÜ mü. */
  olculdu: boolean;
  /** Ölçüldüyse ms; ölçülmediyse null — uydurma sayı YOK. */
  ms: number | null;
  /** Neye dayanarak — dosya yolu ZORUNLU. */
  dayanak: string;
  /** ölçülmedi ⇒ PARK-OLCUM; başka bir şey yazılamaz. */
  karar: string;
}

export interface HareketBildirimi {
  tetik: string;
  /** RDLMotion üzerinden; doğrudan withAnimation(.easeInOut(duration:)) YASAK. */
  yol: string;
  token: string;
  /** RDLMotion.swift'teki token süresi — nöbet dosyayı okuyup doğrular. */
  tokenSuresiMs: number;
  /** travel:false = yalnız opaklık; Reduce Motion altında HIG'e göre kalır. */
  travel: boolean;
  reduceMotion: { gorunen: string; bosluk: boolean };
  repeatForever: boolean;
  onDisappear: string;
  kareButcesi: KareButcesi;
  /** Bugün cihazda ÇALIŞAN hâl. Ölçüm yokken SNAP dışında bir şey olamaz. */
  canliVarsayilan: string;
  /** akici() 120 Hz ister (FrameRatePump) — parklıyken çağrılmaz. */
  frameRatePump: boolean;
}

export const HAREKET: HareketBildirimi = {
  tetik: 'satır durumu TASIYOR ↔ CIPLAK (aynı ekranda sök/tak sonrası)',
  yol: 'RDLMotion.honest(RDLMotion.state, travel: false)',
  token: 'state',
  tokenSuresiMs: 140,
  travel: false,
  reduceMotion: {
    gorunen:
      'aynı 140 ms opaklık geçişi — yol alan hareket yok; RDLMotion.honest ' +
      'travel:false HIG ayrımını uygular (opaklık/renk kalır, yol alan iner)',
    bosluk: false,
  },
  repeatForever: false,
  onDisappear: 'GEREKMEZ — sürekli animasyon yok; tek atımlık geçiş kendi süresinde biter',
  kareButcesi: {
    olculdu: false,
    ms: null,
    dayanak:
      'karne/perf-taban-2026-08-22/OLCUM.md — LFA Play satırları (7–9) OLCULEMEDI ' +
      '(HUD açıkken örnek 0); ölçülen sahneler (Terminal · kök) zaten KIRMIZI ' +
      '(hitch 13–15 ms/s, kapı ≤ 5)',
    karar: 'PARK-OLCUM',
  },
  canliVarsayilan: 'SNAP',
  frameRatePump: false,
};

/** Ölçüm yoksa cihazda çalışan tek şey metnin DEĞİŞMESİDİR. */
export function hareketKarari(h: HareketBildirimi): 'SNAP' | 'CROSSFADE' {
  if (!h.kareButcesi.olculdu) return 'SNAP';
  if (h.kareButcesi.karar !== 'EKLENDI') return 'SNAP';
  return 'CROSSFADE';
}

export interface ParkliEfekt {
  kimlik: string;
  ne: string;
  yol: string;
  token: string;
  travel: boolean;
  reduceMotion: string;
  repeatForever: boolean;
  /** repeatForever ise ZORUNLU: onDisappear durdurur + disablesAnimations snap. */
  yasamDongusu: string;
  kareButcesi: KareButcesi;
}

/**
 * Her efekt (a) bütçe (b) Reduce Motion (c) yaşam döngüsü taşır; ölçülmediği
 * için ÜÇÜ DE PARK'ta. "Muhtemelen ucuz" bu depoda yasak bir cümledir.
 */
export const PARKLI_EFEKTLER: readonly ParkliEfekt[] = [
  {
    kimlik: 'durumGecisi',
    ne: 'TASIYOR ↔ CIPLAK satır metninin opaklık geçişi',
    yol: 'RDLMotion.honest(RDLMotion.state, travel: false)',
    token: 'state',
    travel: false,
    reduceMotion: 'aynı 140 ms opaklık geçişi (travel:false — HIG: opaklık kalır)',
    repeatForever: false,
    yasamDongusu: 'tek atım; onDisappear gerekmez',
    kareButcesi: {
      olculdu: false,
      ms: null,
      dayanak: 'karne/perf-taban-2026-08-22/OLCUM.md — LFA Play satırları OLCULEMEDI (örnek 0)',
      karar: 'PARK-OLCUM',
    },
  },
  {
    kimlik: 'centikVarisi',
    ne: 'Sicil satırında çentiğin İLK belirişi',
    yol: 'RDLMotion.honest(RDLMotion.reveal)',
    token: 'reveal',
    travel: true,
    reduceMotion: 'travel:true ⇒ honest() 0.12 s çapraz-geçişe indirir; satır yine görünür',
    repeatForever: false,
    yasamDongusu: 'tek atım; kutlama TETİĞİ başka ajanda (achievement host kanon) — izole ses YOK',
    kareButcesi: {
      olculdu: false,
      ms: null,
      dayanak: 'karne/perf-taban-2026-08-22/OLCUM.md — Sicil sahnesi tabloda hiç YOK',
      karar: 'PARK-OLCUM',
    },
  },
  {
    kimlik: 'centikNefesi',
    ne: 'Çentik rozetinin brandGold nefesi (idle)',
    yol: 'RDLMotion.honest(.easeInOut(duration: RDLMotion.breathPeriod / 2).repeatForever(autoreverses: true), travel: false)',
    token: 'breathPeriod',
    travel: false,
    reduceMotion: 'nefes YOK — sabit brandGold; rozet yine okunur (boşluk değil)',
    repeatForever: true,
    yasamDongusu:
      'onDisappear ile durdurulur + Transaction(disablesAnimations) ile snap; ' +
      'ekran dışında tek kare bile çizilmez',
    kareButcesi: {
      olculdu: false,
      ms: null,
      dayanak:
        'karne/perf-taban-2026-08-22/OLCUM.md — SÜREKLİ çizim yeni bir maliyet ' +
        'sınıfıdır; taban KIRMIZI iken açılmaz',
      karar: 'PARK-OLCUM',
    },
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 6. GÖRSEL DİL — kazanılan ≠ satın alınan (bu yüzeyde satılan HİÇBİR şey yok)
// ═══════════════════════════════════════════════════════════════════════════

export interface YuzeyTokeni {
  oge: string;
  /** Satır NÖTR; yalnız ÇENTİK (kazanılan) altın giyer. */
  token: string;
  gerekce: string;
}

export const YUZEY_TOKENLARI: readonly YuzeyTokeni[] = [
  { oge: 'satir.TASIYOR', token: 'brandMuted', gerekce: 'durum bildirimi — ne kazanım ne satış' },
  { oge: 'satir.CIPLAK', token: 'brandMuted', gerekce: 'yemin yürürlükte ama henüz KANIT değil' },
  { oge: 'nota.lore', token: 'brandMuted', gerekce: 'açıklama' },
  { oge: 'nota.mantra', token: 'brandGold', gerekce: 'doktrin damgası — icerik.ts ile aynı' },
  { oge: 'sicil.tutuldu', token: 'brandGold', gerekce: 'KAZANILAN kanıt — tek altın giyen yer' },
  { oge: 'sicil.bekliyor', token: 'brandMuted', gerekce: 'kanıt yok — altın yok' },
];

/** Bu yüzeyde satın alınabilir öğe sayısı. Sıfır; ve sıfır kalır. */
export const SATIN_ALINABILIR_OGE = 0 as number;

// ═══════════════════════════════════════════════════════════════════════════
// 7. METİNLER — yüzeyin kendi dizeleri (içerik dizeleri icerik.ts'ten gelir)
// ═══════════════════════════════════════════════════════════════════════════

export type YuzeyMetinRolu =
  | 'DURUM_TASIYOR'
  | 'ERISIM_IPUCU'
  | 'NOTA_DOGRULAMA'
  | 'NOTA_KARSILIK'
  | 'SICIL_BEKLIYOR';

export interface YuzeyMetni {
  kimlik: string;
  rol: YuzeyMetinRolu;
  en: string;
  tr: string;
  kanal: KazanimKanali;
  token: string;
  satilir: false;
}

export const YUZEY_METINLERI: readonly YuzeyMetni[] = [
  {
    kimlik: 'durumTasiyor',
    rol: 'DURUM_TASIYOR',
    en: 'Carrying. Unequip above and the chain closes bare.',
    tr: 'Kuşanılısın. Yukarıdan çıkar, zincir çıplak kapansın.',
    kanal: KANAL_YUZEY as KazanimKanali,
    token: 'brandMuted',
    satilir: false,
  },
  {
    kimlik: 'erisimIpucu',
    rol: 'ERISIM_IPUCU',
    en: 'Opens the vow note.',
    tr: 'Yemin notunu açar.',
    kanal: KANAL_YUZEY as KazanimKanali,
    token: 'brandMuted',
    satilir: false,
  },
  {
    kimlik: 'notaDogrulama',
    rol: 'NOTA_DOGRULAMA',
    en: 'Read by the server from what it already sees: the three slots and the badge passive. Nothing to declare.',
    tr: 'Sunucu zaten gördüğünden okur: üç yuva ve rozet pasifi. Beyan edecek bir şey yok.',
    kanal: KANAL_YUZEY as KazanimKanali,
    token: 'brandMuted',
    satilir: false,
  },
  {
    kimlik: 'notaKarsilik',
    rol: 'NOTA_KARSILIK',
    en: 'No score, no combo, no drop, no rank. What comes back is a record.',
    tr: 'Skor yok, kombo yok, düşüş yok, sıra yok. Geri gelen bir kayıttır.',
    kanal: KANAL_YUZEY as KazanimKanali,
    token: 'brandMuted',
    satilir: false,
  },
  {
    kimlik: 'sicilBekliyor',
    rol: 'SICIL_BEKLIYOR',
    en: 'Not yet closed bare.',
    tr: 'Henüz çıplak kapanmadı.',
    kanal: KANAL_YUZEY as KazanimKanali,
    token: 'brandMuted',
    satilir: false,
  },
];

const icerikMetni = (kimlik: string): { en: string; tr: string } => {
  const m = METINLER.find((x) => x.kimlik === kimlik);
  if (!m) throw new Error(`ICERIK_METNI_YOK: ${kimlik}`);
  return { en: m.enMetin, tr: m.trMetin ?? m.enMetin };
};

const yuzeyMetni = (kimlik: string): { en: string; tr: string } => {
  const m = YUZEY_METINLERI.find((x) => x.kimlik === kimlik);
  if (!m) throw new Error(`YUZEY_METNI_YOK: ${kimlik}`);
  return { en: m.en, tr: m.tr };
};

/**
 * Satırın her GÖRÜNEN durumu adlı, boş olmayan bir metin taşır. GIZLI satır
 * ÇİZİLMEZ (null) — ama boş bırakılmaz: Sicil yüzeyi o oyuncuya `acilmadi`
 * cümlesini söyler ("A vow needs something to give up.").
 */
export function durumMetni(d: SatirDurumu): { en: string; tr: string } | null {
  if (d === 'TASIYOR') return yuzeyMetni('durumTasiyor');
  if (d === 'CIPLAK') return icerikMetni('yeminSatiri');
  return null;
}

/** Sicil satırının metni: çentik varsa TUTULDU (altın), yoksa duruma göre. */
export function sicilMetni(centikVar: boolean, d: SatirDurumu): { en: string; tr: string; token: string } {
  if (centikVar) return { ...icerikMetni('tutuldu'), token: 'brandGold' };
  if (d === 'GIZLI') return { ...icerikMetni('acilmadi'), token: 'brandMuted' };
  return { ...yuzeyMetni('sicilBekliyor'), token: 'brandMuted' };
}

/** VoiceOver etiketi — "AD. durum" tek öğe; GIZLI'de öğe yoktur. */
export function erisilebilirlikEtiketi(d: SatirDurumu, dil: 'en' | 'tr'): string | null {
  const durum = durumMetni(d);
  if (!durum) return null;
  const ad = icerikMetni('ad');
  return `${ad[dil]}. ${durum[dil]}`;
}

// ═══════════════════════════════════════════════════════════════════════════
// 8. BAĞLAMA REÇETESİ — sırayla; hiçbiri bu turda değil, hepsi gerekçeli
// ═══════════════════════════════════════════════════════════════════════════

export interface BaglamaAdimi {
  sira: number;
  ne: string;
  nerede: string;
  /** Niye bu turda değil — ÖLÇÜLMÜŞ sebep. */
  sebep: string;
}

export const BAGLAMA_RECETESI: readonly BaglamaAdimi[] = [
  {
    sira: 1,
    ne: 'Açılış kuşanım görüntüsünü seans boyunca saklayan depolama',
    nerede: 'sunucu — LFA Redis anahtarları DIŞINDA bir yer',
    sebep:
      'LFA Redis state DONUK; yeni tablo = şema göçü. icerik.ts PARK · ' +
      'acilisGoruntusuDepolama — karar bu kalemin mandatosu dışında.',
  },
  {
    sira: 2,
    ne: "`vow.bareChain` → REKOR_ANAHTARLARI beşinci anahtar (0→1, GREATEST)",
    nerede: 'src/features/user/user-record.service.ts + tests/user/rekor-defteri.test.ts',
    sebep: '1. adım olmadan anahtar yazılamaz; tek başına eklemek ölü anahtar olurdu.',
  },
  {
    sira: 3,
    ne: 'Zincir kapanışında iki uç okunup çentiğin yazılması',
    nerede: 'lfa.socket.ts isOmegatsuTriggered dalı — mevcut fire-and-forget kancaların yanına',
    sebep: 'LFA dosyasına dokunuş: ayrı karar; hata taşmayan kanca deseni orada var.',
  },
  {
    sira: 4,
    ne: 'BareChain satırının LFAGame.swift\'e montajı (ScrollView altı · köprü üstü)',
    nerede: YUZEY.dosya,
    sebep: 'Sunucu defteri yazamıyorken satır sahte söz olur (YUZEY.bagliDegilSebebi).',
  },
  {
    sira: 5,
    ne: 'Sicil satırı — çentik varsa TUTULDU (brandGold), yoksa bekliyor/acilmadi',
    nerede: 'KazanimSiciliView / SicilKaidesi',
    sebep: 'Dosyalar bugün BAŞKA ajanda (çakışma listesi); RekorDefteri borusu hazır.',
  },
];
