/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ENVANTER HARİTASI — THE MAP · YÜZEY + HAREKET SÖZLEŞMESİ (2026-09-11)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ BU DOSYA BİR SERVİS DEĞİLDİR. Route yok · Prisma yok · socket yok · LFA'ya
 *   dokunuş yok. `envanter-haritasi.icerik.ts` İÇERİĞİ bildirir; bu dosya onun
 *   üstüne oyuncunun GÖRDÜĞÜ hâli bildirir: hangi yüzey · kaç dokunuş · boş
 *   durum · 44pt · VoiceOver · token ayrımı · hareket (RDLMotion yolu · kare
 *   bütçesi · Reduce Motion · yaşam döngüsü). Her satır iOS diskindeki gerçek
 *   dosyalara SEMBOLLE çapalıdır; nöbet (YASA-16…20) onları yorumsuz gövdede arar.
 *
 * ═══ ÜÇ KARAR — ÖLÇÜMLE, ÜSLUPLA DEĞİL ═════════════════════════════════════
 *
 * 1. YÜZEY = MEVCUT ENVANTER LİSTESİ (`Inventory.swift`), yeni ekran DEĞİL.
 *    Eski "CATALOG · N LOCKED" ızgarasının YERİNE `HaritaBolumu` gelir
 *    (`remainingCatalogSection`); düşüşte eski ızgara + bunu SÖYLEYEN not.
 *    Profil → Envanter = 2 dokunuş; kart zaten açık ekranda (0); kanal satırı
 *    3. ve SON dokunuş → varış yüzeyi. `LFAPlayView.swift`e (tap zone) HİÇBİR
 *    şey girmez — iki revert emsali.
 *
 * 2. HAREKET = SNAP, ve bu bir tercih değil ÖLÇÜMÜN HÜKMÜ.
 *    `karne/perf-taban-2026-08-22/OLCUM.md` (build 360 · iPhone Air): taban VAR
 *    ve KIRMIZI — min 107 fps (kapı ≥110 ✗) · hitch ORT 14,5 ms/s (kapı ≤5 ✗).
 *    Envanter/Profil sahnesi tabloda HİÇ YOK (ölçülen: Terminal · kök; LFA
 *    Play OLCULEMEDI). Kırmızı ve eksik tabana ölçülmemiş maliyet eklenmez:
 *    canlı varsayılan SNAP; üç efekt tam spesiyle PARK'ta (a·b·c taşır);
 *    ölçüm gelince bayrak değil BU DOSYA döner. Kare bütçesi (ms) uydurulmaz.
 *
 * 3. TESLİMAT DÜRÜST: kod iOS DİSKİNDE var, HEAD'de ve telefonda YOK.
 *    iOS HEAD 89a04723 (TestFlight 364) `ls-tree` → 0 "Harita" dosyası;
 *    yüzey bir commit + bir build uzakta. Nöbet YASA-20 bu iddiayı git'ten
 *    OKUR: dosya HEAD'e girdiği gün `iOSHead: false` yalan olur ve kırmızı yanar.
 */

import fs from 'fs';
import path from 'path';
import {
  ISKELET,
  KAZANIM_TOKENLARI,
  ODEME_TOKENLARI,
  TOKEN_KAYNAKLARI,
  type YuzeyKanali,
} from './envanter-haritasi.icerik';

export { KAZANIM_TOKENLARI, ODEME_TOKENLARI, TOKEN_KAYNAKLARI };

/**
 * iOS deposunun kökü — nöbet çapaları buradan okunur. Yoksa nöbet KIRMIZI
 * yanar; "dosya yok → geç" bir vakum başarısı olurdu.
 */
export const IOS_KOK: string = iosKokunuBul();

/**
 * #404 · Kök sırası pre-push kancasıyla AYNI (`tools/hooks/pre-push`, `NOBET_IOS`):
 * `CHW_IOS_KOK` → `CRYPTOHIGHWAY_IOS_KOK` → `CHW_IOS_DIR` → proje kökündeki kardeş
 * `IOS/` klasörü. Eski son çare (başka kullanıcının ev dizinindeki bayat kopya) 11-20'de
 * üç sahte ayna kırmızısı verdi (#388); kaldırıldı. Hiçbiri yoksa açık hata.
 */
export function iosKokunuBul(
  ortam: Record<string, string | undefined> = process.env,
  depoKoku: string = path.resolve(__dirname, '../../..'),
  varMi: (yol: string) => boolean = (yol) => fs.existsSync(yol),
): string {
  const degisken = ortam.CHW_IOS_KOK || ortam.CRYPTOHIGHWAY_IOS_KOK || ortam.CHW_IOS_DIR;
  if (degisken) return degisken;
  const kardes = path.join(path.dirname(depoKoku), 'IOS');
  if (varMi(kardes)) return kardes;
  throw new Error(
    `IOS_KOKU_YOK: CHW_IOS_KOK / CRYPTOHIGHWAY_IOS_KOK / CHW_IOS_DIR verilmedi ve kardeş klasör yok (${kardes}). ` +
      'Ayna nöbeti güncel iOS deposunu okur: CHW_IOS_KOK=<iOS sk ağacı> ver.',
  );
}

/** Bu dosyanın tüm parçaları tek kanaldan gelir; `string` tutulur ki nöbet ÇALIŞMA ZAMANINDA sınasın. */
const KANAL_YUZEY: string = 'LFA_DROP';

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
  /** Bölümün yaşadığı ekran — MEVCUT envanter listesi. Yeni ekran yok. */
  dosya: string;
  /** Bölümün bağlandığı yer + deponun okunması. */
  baglanti: readonly YuzeyCipasi[];
  /** Kart dosyası — renk kanunu, 44pt, düğme dallanması, ölçüm borcu. */
  kart: readonly YuzeyCipasi[];
  /** Saf hesap — katlama tavanı, sıra korunur. */
  hesap: readonly YuzeyCipasi[];
  /** Model — iki birlik sunucunun aynası. */
  model: readonly YuzeyCipasi[];
  /** Metin kapısı — mantra + tablo adı. */
  metin: readonly YuzeyCipasi[];
  /** Servis — mevcut uç, yeni uç YOK. */
  servis: YuzeyCipasi;
  /** Tap zone — bu dosyaya HİÇBİR ŞEY girmez. */
  tapZone: { dosya: string; dokunulmaz: true; yasakSembol: string };
  konum: string;
}

export const YUZEY: YuzeyBildirimi = {
  dosya: 'CryptoHighway/View/Main/Profile/ProfileSubViews/Inventory.swift',
  baglanti: [
    {
      dosya: 'CryptoHighway/View/Main/Profile/ProfileSubViews/Inventory.swift',
      sembol: 'remainingCatalogSection',
      rol: 'KUYRUK — eski kilitli ızgaranın yerinde; ad korundu (kilitli_vitrin_guard iki kapıyı bu sembolden ölçer)',
    },
    {
      dosya: 'CryptoHighway/View/Main/Profile/ProfileSubViews/Inventory.swift',
      sembol: 'HaritaBolumu(',
      rol: 'BÖLÜM — kartlar burada çizilir',
    },
    {
      dosya: 'CryptoHighway/View/Main/Profile/ProfileSubViews/Inventory.swift',
      sembol: 'harita.oku()',
      rol: 'OKUMA — 5 dk TTL, fetchIfStale ritmi; düşüş dürüst',
    },
    {
      dosya: 'CryptoHighway/View/Main/Profile/ProfileSubViews/Inventory.swift',
      sembol: 'EnvanterHaritasiStore()',
      rol: 'DEPO — kartlar nil (okunmadı) ≠ boş dizi (boş katalog)',
    },
  ],
  kart: [
    {
      dosya: 'CryptoHighway/Components/Inventory/HaritaKarti.swift',
      sembol: 'enum HaritaRenkKanunu',
      rol: 'RENK KANUNU — brandGold yalnız burada, yalnız .brandGold dalında',
    },
    {
      dosya: 'CryptoHighway/Components/Inventory/HaritaKarti.swift',
      sembol: 'kanal.varis.acikMi',
      rol: 'DÜĞME DALLANMASI — açık yüzey Button, YOK yüzey değil',
    },
    {
      dosya: 'CryptoHighway/Components/Inventory/HaritaKarti.swift',
      sembol: '.frame(minHeight: 44',
      rol: 'HEDEF — 44 normalize EDİLMEZ (HIG mutlak)',
    },
    {
      dosya: 'CryptoHighway/Components/Inventory/HaritaKarti.swift',
      sembol: '.contentShape(Rectangle())',
      rol: 'HEDEF — tüm satır dokunulabilir',
    },
    {
      dosya: 'CryptoHighway/Components/Inventory/HaritaKarti.swift',
      sembol: '.accessibilityAddTraits(.isButton)',
      rol: 'VOICEOVER — tap jesti DÜĞME der',
    },
    {
      dosya: 'CryptoHighway/Components/Inventory/HaritaKarti.swift',
      sembol: 'HaritaMetin.t(',
      rol: 'METİN — iskelet dizeleri tablodan, literal yok',
    },
  ],
  hesap: [
    {
      dosya: 'CryptoHighway/Components/Inventory/HaritaHesap.swift',
      sembol: 'GORUNEN_TAVAN = 2',
      rol: 'KATLAMA — en çok iki satır, kalanı "+N"',
    },
    {
      dosya: 'CryptoHighway/Components/Inventory/HaritaHesap.swift',
      sembol: '.prefix(GORUNEN_TAVAN)',
      rol: 'SIRA KORUNUR — prefix alır, sorted/reversed bilmez',
    },
  ],
  model: [
    {
      dosya: 'CryptoHighway/Model/EnvanterHaritasi.swift',
      sembol: 'enum HaritaKanalId',
      rol: 'AYNA — sunucu KanalId birliği',
    },
    {
      dosya: 'CryptoHighway/Model/EnvanterHaritasi.swift',
      sembol: 'enum HaritaYuzeyi',
      rol: 'AYNA — sunucu VarisYuzeyi birliği; rota haritası TEK yerde (yurut)',
    },
  ],
  metin: [
    {
      dosya: 'CryptoHighway/Components/Inventory/HaritaMetin.swift',
      sembol: 'enum HaritaSozlugu',
      rol: 'MANTRA — doktrin damgaları [K], ekrana basılmaz',
    },
    {
      dosya: 'CryptoHighway/Components/Inventory/HaritaMetin.swift',
      sembol: 'static let tablo = "Harita"',
      rol: 'TABLO — Harita.strings; Localizable.strings çakışma yüzeyi sıfırlandı',
    },
  ],
  servis: {
    dosya: 'CryptoHighway/Service/BackendService/EnvanterHaritasiService.swift',
    sembol: '/items/harita',
    rol: 'UÇ — mevcut GET /users/:id/items/harita; yeni uç açılmaz',
  },
  tapZone: {
    dosya: 'CryptoHighway/View/Main/Game/LFAPlayView.swift',
    dokunulmaz: true,
    yasakSembol: 'Harita',
  },
  konum:
    'Envanter listesi kuyruğu: CODEX bölümünün ALTINDA, eski "CATALOG · N LOCKED" ' +
    'ızgarasının YERİNDE. Boş envanterde de çizilir (İÇ-A1 deseni).',
};

// ═══════════════════════════════════════════════════════════════════════════
// 2. TESLİMAT — diskte VAR, HEAD'de ve telefonda YOK (dürüst çekince)
// ═══════════════════════════════════════════════════════════════════════════

export interface TeslimatBildirimi {
  /** Dosyalar iOS diskinde duruyor mu. */
  diskte: true;
  /** iOS HEAD'inde (commit) var mı — nöbet `git ls-tree` ile OKUR. */
  iOSHead: boolean;
  /** Telefondaki derlemede var mı — HEAD'de yoksa telefonda da yoktur. */
  telefonda: boolean;
  /** Ölçülen HEAD (bayat dedektörü için kayıt). */
  olculenHead: string;
  sebep: string;
}

export const TESLIMAT: TeslimatBildirimi = {
  diskte: true,
  iOSHead: true,
  telefonda: true,
  olculenHead: '26d7e769',
  sebep:
    'TESLIM EDILDI (2026-09-12). HEAD 26d7e769 ls-tree -> 8 Harita dosyasi ' +
    '(HaritaKarti/HaritaHesap/HaritaMetin/EnvanterHaritasi/EnvanterHaritasiStore/' +
    'EnvanterHaritasiService + Harita.strings EN/TR). TestFlight 380 yuklendi ve ' +
    'ayni derleme telefona kuruldu. Onceki bildirim HEAD 89a04723 (TestFlight 364) ' +
    'olcumune dayaniyordu ve BAYATLADI; nobetin YASA-20 dali tam bunun icin var: ' +
    'iddia gitten OKUNUR, elle yazilan bir yokluk cumlesi bir gun sessizce yalan olur.',
};

// ═══════════════════════════════════════════════════════════════════════════
// 3. DOKUNUŞ — kaç dokunuşta, hangi jestle
// ═══════════════════════════════════════════════════════════════════════════

export interface DokunusBildirimi {
  /** Profil → Envanter. */
  haritayaUlasma: number;
  /** Kart zaten açık ekranda — ek dokunuş yok. */
  kartaUlasma: number;
  /** Kanal satırına dokunmak: 3. ve SON dokunuş, varış yüzeyine götürür. */
  kanalSatiri: number;
  toplamVarisaKadar: number;
  /** "+N MORE ROADS" — yerinde açılır, ekran değişmez. */
  katlama: number;
  /** İzinli jestler — tap dışında hiçbir şey; tap zone'a hiçbir jest. */
  jestler: readonly string[];
}

export const DOKUNUS: DokunusBildirimi = {
  haritayaUlasma: 2,
  kartaUlasma: 0,
  kanalSatiri: 1,
  toplamVarisaKadar: 3,
  katlama: 1,
  jestler: ['tap'],
};

// ═══════════════════════════════════════════════════════════════════════════
// 4. ERİŞİLEBİLİRLİK — ≥44pt, VoiceOver DÜĞME der, YOK yüzey düğme DEĞİL
// ═══════════════════════════════════════════════════════════════════════════

export interface ErisilebilirlikBildirimi {
  /** Hedef alanı — HIG tabanı 44pt; altına inmez, normalize edilmez. */
  minHedefPt: number;
  normalizeEdilmez: true;
  contentShape: string;
  /** Açık yüzeyli kanal satırı native Button ⇒ DÜĞME. */
  trait: string;
  /** `yuzey == YOK` satırı düğme DEĞİLDİR — gitmediği yere düğme konmaz. */
  yokYuzeyDugmeDegil: true;
  /** Etiket biçimi: "<AD>. <cümle>". */
  etiketBicimi: string;
  /** İpucu anahtarı: `harita.a11y.opens.<YÜZEY>` — her yüzey için iki tabloda. */
  ipucuOneki: string;
  cocuklar: string;
  /** Punto tek kapıdan (`HaritaTip`): Dynamic Type ile büyür. */
  dinamikTipKapisi: string;
}

export const ERISILEBILIRLIK: ErisilebilirlikBildirimi = {
  minHedefPt: 44,
  normalizeEdilmez: true,
  contentShape: 'Rectangle',
  trait: 'isButton',
  yokYuzeyDugmeDegil: true,
  etiketBicimi: '<AD>. <cümle>',
  ipucuOneki: 'harita.a11y.opens.',
  cocuklar: 'combine',
  dinamikTipKapisi: 'HaritaTip',
};

// ═══════════════════════════════════════════════════════════════════════════
// 5. HAREKET — RDLMotion yolu · kare bütçesi · Reduce Motion · yaşam döngüsü
// ═══════════════════════════════════════════════════════════════════════════

/** RDLMotion.swift'teki token değerleri — AYNA; nöbet dosyayı okuyup eşitler. */
export const RDL_TOKENLARI = {
  reveal: 0.22,
  state: 0.14,
  tapIn: 0.08,
  tapOutResponse: 0.22,
  tapOutDamping: 0.7,
  stagger: 0.035,
  staggerCap: 6,
  arrive: 0.45,
  /** `honest()` Reduce Motion altında yol alan hareketi buna indirir. */
  honestKisaltma: 0.12,
} as const;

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

export interface TabanOzeti {
  dosya: string;
  build: number;
  minFps: number;
  hitchMsS: string;
  /** Envanter/Profil sahnesi ölçüm tablosunda var mı — YOK; bayat dedektörü. */
  sahneTablodaVar: boolean;
  sahneDeseni: RegExp;
}

/** Taban bugün ne diyor — sayılar OLCUM.md'den; değişirse bu bildirim bayatlar ve nöbet söyler. */
export const TABAN_OZETI: TabanOzeti = {
  dosya: 'karne/perf-taban-2026-08-22/OLCUM.md',
  build: 360,
  minFps: 107,
  hitchMsS: '14,5',
  sahneTablodaVar: false,
  sahneDeseni: /envanter|inventory|profil/i,
};

const DAYANAK =
  'karne/perf-taban-2026-08-22/OLCUM.md — Envanter/Profil sahnesi tabloda YOK; ölçülen ' +
  'taban KIRMIZI (build 360 · min 107 fps · hitch 14,5 ms/s; kapı 110 / 5). Park efektleri ' +
  'BLOK B: yalnız cihazda önce/sonra örneğiyle iner; cihaz Reader\'da.';

export interface MevcutDokunusHissi {
  /** Deponun kanıtlı basılı-bırak hissi — VAR, yeni maliyet DEĞİL. */
  yol: string;
  kaynakDosya: string;
  tapIn: number;
  tapOutResponse: number;
  tapOutDamping: number;
  yeniMaliyet: false;
}

export interface HareketBildirimi {
  /** Bugün cihazda ÇALIŞAN hâl. Ölçüm yokken SNAP dışında bir şey olamaz. */
  canliVarsayilan: string;
  /** Kart dosyasındaki literal — dururken hiçbir animasyon sembolü giremez. */
  olcumBorcuLiterali: string;
  /** Kartta bugün 0 animasyon; nöbet yorumsuz gövdede sayar. */
  kartAnimasyonSayisi: number;
  repeatForever: boolean;
  onDisappear: string;
  reduceMotion: { gorunen: string; bosluk: boolean };
  mevcutDokunus: MevcutDokunusHissi;
  /** akici() 120 Hz ister (FrameRatePump) — parklıyken çağrılmaz. */
  frameRatePump: boolean;
  kareButcesi: KareButcesi;
}

export const HAREKET: HareketBildirimi = {
  canliVarsayilan: 'SNAP',
  olcumBorcuLiterali: 'ÖLÇÜM BORCU',
  kartAnimasyonSayisi: 0,
  repeatForever: false,
  onDisappear: 'GEREKMEZ — sürekli animasyon yok; "+N" snap eder, tek kare bile animasyon çizilmez',
  reduceMotion: {
    gorunen:
      'SEVK EDİLEN HÂLİN AYNISI: "+N" dokununca satırlar kaymadan, tam opaklıkta, tam ' +
      'metinle belirir. Boşluk değil, dürüst hâl. Efekt indiğinde de Reduce Motion hâli bu kalır.',
    bosluk: false,
  },
  mevcutDokunus: {
    yol: 'LFAPressStyle',
    kaynakDosya: 'CryptoHighway/Components/Common/LFAPressStyle.swift',
    tapIn: RDL_TOKENLARI.tapIn,
    tapOutResponse: RDL_TOKENLARI.tapOutResponse,
    tapOutDamping: RDL_TOKENLARI.tapOutDamping,
    yeniMaliyet: false,
  },
  frameRatePump: false,
  kareButcesi: { olculdu: false, ms: null, dayanak: DAYANAK, karar: 'PARK-OLCUM' },
};

/** Ölçüm yoksa cihazda çalışan tek şey metnin DEĞİŞMESİDİR. */
export function hareketKarari(h: HareketBildirimi): 'SNAP' | 'RDL' {
  if (!h.kareButcesi.olculdu) return 'SNAP';
  if (h.kareButcesi.karar !== 'EKLENDI') return 'SNAP';
  return 'RDL';
}

export interface ParkliEfekt {
  kimlik: string;
  ne: string;
  /** RDLMotion üzerinden; doğrudan withAnimation(.easeInOut(duration:)) YASAK. */
  yol: string;
  token: keyof typeof RDL_TOKENLARI;
  /** Yol alan hareket mi — honest() Reduce Motion'da yalnız bunu kısaltır. */
  travel: boolean;
  reduceMotion: string;
  repeatForever: boolean;
  /** repeatForever ise ZORUNLU: onDisappear durdurur + disablesAnimations snap. */
  yasamDongusu: string;
  /** Bu yüzeyde mi, kardeş yüzeyde mi. */
  yuzey: string;
  kareButcesi: KareButcesi;
}

/**
 * Her efekt (a) bütçe (b) Reduce Motion (c) yaşam döngüsü taşır; ölçülmediği
 * için ÜÇÜ DE PARK'ta. "Muhtemelen ucuz" bu depoda yasak bir cümledir —
 * maliyet SINIFI ucuz görünür (gölge/blur/gradyan/Canvas/parçacık YOK; metin,
 * 2pt fitil, 0,5pt çizgi, 40pt ikon) ama sayı yok; sayı olmadan efekt girmez.
 */
export const PARKLI_EFEKTLER: readonly ParkliEfekt[] = [
  {
    kimlik: 'katlamaAcilisi',
    ne: '"+N MORE ROADS" açılışı — gizli satırların akordiyon belirişi',
    yol: 'RDLMotion.akici(RDLMotion.reveal) { acik.toggle() }',
    token: 'reveal',
    travel: true,
    reduceMotion:
      'honest() 0,12 s çapraz-geçişe indirir; satırlar KAYMADAN tam opaklıkta belirir — boşluk değil',
    repeatForever: false,
    yasamDongusu: 'tek atım; onDisappear gerekmez',
    yuzey: 'HaritaKarti.swift · katlamaDugmesi',
    kareButcesi: { olculdu: false, ms: null, dayanak: DAYANAK, karar: 'PARK-OLCUM' },
  },
  {
    kimlik: 'satirVarisi',
    ne: 'kanal satırlarının kademeli varışı (kart ilk çizildiğinde)',
    yol: 'RDLMotion.honest(RDLMotion.reveal.delay(RDLMotion.staggerDelay(index)))',
    token: 'stagger',
    travel: true,
    reduceMotion: 'gecikme sıfır, satırlar aynı anda tam metinle — dürüst hâl',
    repeatForever: false,
    yasamDongusu: 'tek atım; tavan 6 × 35 ms = 210 ms, panelin kendi kaymasının içinde biter',
    yuzey: 'HaritaKarti.swift · kanalSatiri',
    kareButcesi: { olculdu: false, ms: null, dayanak: DAYANAK, karar: 'PARK-OLCUM' },
  },
  {
    kimlik: 'kanitMuhruTaramasi',
    ne: 'sahip olunan kopyada brandGold kanıt mührüne tek geçişlik altın tarama (sweep)',
    yol: 'RDLMotion.honest(RDLMotion.arrive)',
    token: 'arrive',
    travel: true,
    reduceMotion: 'tarama YOK — mühür sabit brandGold; rozet yine okunur (boşluk değil)',
    repeatForever: false,
    yasamDongusu: 'tek atım, mühür ilk belirdiğinde; kutlama TETİĞİ başka ajanda (achievement host kanon) — izole ses YOK',
    yuzey: 'KokenMuhru (kardeş yüzey — liste satırı); harita elde olanı ikinci kez basmaz',
    kareButcesi: {
      olculdu: false,
      ms: null,
      dayanak: DAYANAK + ' Tarama YENİ bir çizim sınıfıdır (hareketli maske); kırmızı tabanda açılmaz.',
      karar: 'PARK-OLCUM',
    },
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 6. GÖRSEL DİL — kazanılan ≠ satın alınan (bu yüzeyde satılan HİÇBİR şey yok)
// ═══════════════════════════════════════════════════════════════════════════

export interface YuzeyTokeni {
  oge: string;
  token: string;
  /** 'KAZANIM' altın giyer; 'ODEME' ve 'ISKELET' nötr. */
  dil: 'KAZANIM' | 'ODEME' | 'ISKELET';
  gerekce: string;
}

export const YUZEY_TOKENLARI: readonly YuzeyTokeni[] = [
  { oge: 'kanalSatiri.kazanim.metin', token: 'brandGold', dil: 'KAZANIM', gerekce: 'kazanım yolu — kanıt dili' },
  { oge: 'kanalSatiri.kazanim.fitil', token: 'brandGold', dil: 'KAZANIM', gerekce: '2pt fitil — yalnız kazanım satırında' },
  { oge: 'kanitRozeti', token: 'brandGold', dil: 'KAZANIM', gerekce: 'sahip olunan kopyada EARNED_* mührü (kardeş yüzey)' },
  { oge: 'kanalSatiri.odeme.metin', token: 'colorTextDark', dil: 'ODEME', gerekce: 'dimmed() — fitil YOK, hairline ayırıcı, listenin SONUNDA' },
  { oge: 'kart.ad', token: 'colorTextDark', dil: 'ISKELET', gerekce: 'künye' },
  { oge: 'kart.notHeld', token: 'colorTextDark', dil: 'ISKELET', gerekce: '"NOT HELD" — nötr durum, kilit değil' },
  { oge: 'bosDurum.cumle', token: 'colorTextDark', dil: 'ISKELET', gerekce: 'sunucunun cümlesi, nötr, dokunulmaz' },
  { oge: 'baslik', token: 'colorTextDark', dil: 'ISKELET', gerekce: 'THE MAP + sayaç' },
  { oge: 'katlama', token: 'colorTextDark', dil: 'ISKELET', gerekce: '"+N MORE ROADS"' },
  { oge: 'hepsiElde.cta', token: 'brandCyan', dil: 'ISKELET', gerekce: 'kapı düğmesi — Quantum Reforge; ne kazanım ne satış' },
];

// ═══════════════════════════════════════════════════════════════════════════
// 7. BOŞ DURUMLAR — hiçbiri sessiz değil
// ═══════════════════════════════════════════════════════════════════════════

export interface BosDurumBildirimi {
  kimlik: string;
  /** Hangi hâl. */
  ne: string;
  /** Metnin kaynağı: iskelet anahtarları ya da sunucu `HARITA_METINLERI` anahtarı. */
  kaynak: 'ISKELET' | 'SUNUCU';
  anahtarlar: readonly string[];
  /** Kapı (CTA) var mı — varsa hangi rota. */
  kapi: string | null;
  kanal: YuzeyKanali;
}

export const BOS_DURUMLAR: readonly BosDurumBildirimi[] = [
  {
    kimlik: 'gun0Sayac',
    ne: '0. gün — elde hiçbir şey yok; sayaç sayı yerine kelime konuşur (ZERO LAW)',
    kaynak: 'ISKELET',
    anahtarlar: ['harita.count.none'],
    kapi: null,
    kanal: 'LFA_DROP',
  },
  {
    kimlik: 'hepsiElde',
    ne: 'her mevki elde — harita boş; kalan şey Quantum Reforge (parça değil, seviye)',
    kaynak: 'ISKELET',
    anahtarlar: ['harita.empty.title', 'harita.empty.body', 'harita.empty.cta'],
    kapi: 'router.pushQuantumForge()',
    kanal: 'LFA_DROP',
  },
  {
    kimlik: 'dusus',
    ne: 'harita okunamadı — eski kilitli ızgara + bunu SÖYLEYEN not + yeniden oku',
    kaynak: 'ISKELET',
    anahtarlar: ['harita.failed.title', 'harita.failed.cta'],
    kapi: 'harita.oku(zorla: true)',
    kanal: 'LFA_DROP',
  },
  {
    kimlik: 'kartYolsuz',
    ne: 'kalem hiçbir canlı havuzda değil — kart boş bırakılmaz, ŞART söyler',
    kaynak: 'SUNUCU',
    anahtarlar: ['yolsuz'],
    kapi: null,
    kanal: 'LFA_DROP',
  },
  {
    kimlik: 'kartYalnizOdeme',
    ne: 'yalnız ödeme yolu — kazanım yokluğu SÖYLENİR, ima edilmez',
    kaynak: 'SUNUCU',
    anahtarlar: ['yalnizOdeme'],
    kapi: null,
    kanal: 'LFA_DROP',
  },
  {
    kimlik: 'kartKokensiz',
    ne: 'sahip olunan ama izi UNKNOWN — kanıt uydurulmaz, kayıtsızlık açıkça söylenir',
    kaynak: 'SUNUCU',
    anahtarlar: ['kokensiz'],
    kapi: null,
    kanal: 'LFA_DROP',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 8. YARDIMCILAR — nöbetin okuduğu saf fonksiyonlar
// ═══════════════════════════════════════════════════════════════════════════

/** İskelet anahtarı var mı — bildirim ile içerik tek kaynaktan. */
export function iskeletAnahtariVar(anahtar: string): boolean {
  return ISKELET.some(m => m.anahtar === anahtar);
}

/** Bu yüzeyin kanalı — nöbet çalışma zamanında kapalı kümede olduğunu sınar. */
export function yuzeyKanali(): string {
  return KANAL_YUZEY;
}

/** VoiceOver etiketi — "<AD>. <cümle>" tek öğe; ad büyük harfe çevrilir. */
export function erisilebilirlikEtiketi(ad: string, cumle: string): string {
  return `${ad.toUpperCase()}. ${cumle}`;
}

/** Açık yüzeyli satır DÜĞMEDİR; YOK yüzey değildir. */
export function satirDugmeMi(yuzey: string): boolean {
  return yuzey !== 'YOK';
}
