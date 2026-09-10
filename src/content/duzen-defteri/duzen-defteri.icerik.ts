/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DÜZEN DEFTERİ — THE ARRAY · İÇERİK + SAF YASA BİLDİRİMİ (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ BU DOSYA BİR SERVİS DEĞİLDİR. Route yok · Prisma yazımı yok · socket yok ·
 *   şema göçü yok · LFA'ya tek satır dokunuş yok. İÇERİK + KURAL + SAF
 *   ÇÖZÜCÜ bildirir; `tests/icerik/duzen-defteri-nobet.test.ts` okur.
 *   Ev üslubu emsali: `src/content/ciplak-zincir/ciplak-zincir.icerik.ts`.
 *
 * İLKE — "Aynı nesnelerden İKİNCİ MERTEBE bir nesne doğar."
 *   Kuşandığın parçalar birinci mertebedir. KOMBİNASYONUN KENDİSİ —
 *   adlandırılmış, saklanmış, geri kurulabilir hâli — ikinci mertebedir.
 *   Tek yeni parça üretilmeden katalog büyür; büyüyen şey oyuncunun KENDİ
 *   yazdığı defterdir.
 *
 * ⚠ İKİNCİ MERTEBE BİR ŞEY VERMEZ. Düzen hatırlar, KARAR VERMEZ ve hiçbir
 *   alanda (skor · combo · drop · sıralama · para) bir birim üretmez. Verseydi
 *   "düzeni satın al, skoru al" kapısı açılırdı — bu deponun yapısal olarak
 *   imkânsız kıldığı şey (`pay-to-win yapısal imkânsız`).
 *
 * ═══ AD — NİYE "DURUŞ" DEĞİL ══════════════════════════════════════════════
 * Bu kalem "duruş hafızası" adıyla geldi. AD ALINAMAZ, ölçüldü:
 *   · "THE STANDING / DURUŞ" TUTULMUŞ → `prisma model TmeStandAttempt`
 *     (schema.prisma) + `tme.service.ts` (`openStandAttempt` ·
 *     `creditStandProof`) + `FeatureFlag` açıklaması *"THE STANDING — duruş
 *     defteri"*. Üstelik BAŞKA BİR ALAN: Terminal LIMIT emirleri.
 *   · Komşu adların hepsi de dolu: "THE OATH" (iOS onboarding töreni) ·
 *     "GRIP" (`hat-ocagi` BUSHIDO düğümü *UNSHAKEN GRIP*) · "THE HAND"
 *     (*THE HAND THAT WAITS*) · "TUTUŞ" (`kayit-salonu` *UZUN TUTUŞ*) ·
 *     "SET" (item set / badge set) · "ORDER" (Doctrine Orders + market
 *     emirleri) · "HABIT" (iOS streak sözlüğü) · "POSTURE" (tme.service
 *     lore satırı) · "PRESET"/"LOADOUT" (referansın kendi kelimesi).
 * ⇒ Kanonik ad **THE ARRAY** · TR pariteси **DÜZEN**. Ölçüldü: iki depoda da
 *   (sunucu + iOS) "THE ARRAY" için SIFIR isabet; "düzen" hiçbir feature'a
 *   ait değil (yalnız `düzenlilik`/`düzensizlik` gibi başka kelimelerin
 *   içinde geçiyor). İki anlamı da işe yarıyor: dizilme DÜZENİ + kuşanılan
 *   (arrayed) hâl.
 *
 * ═══ SUBSTRAT — HAYAL DEĞİL, İKİ TAHTA CANLI ══════════════════════════════
 *   · `prisma/schema.prisma` → `model UserItemEquipment`
 *     `@@unique([userId, gameSlug, slot])` — bir tahtada bir yuvada bir parça.
 *   · `user.item.service.ts` → `equipUserItem` yuva kapısı 1..3
 *     (*"Only slots 1, 2, 3 are valid"*), `unequipUserItem` satırı SİLER.
 *   · İki gameSlug de canlı ve iOS ikisini de kuşanıyor:
 *     `LFAService.swift` → `/users/{id}/items/equipped/lfa` ve
 *     `/users/{id}/items/equipped/crypto`.
 *   · "Klavye kuşanması" ayrı bir sistem DEĞİL: `KEYBOARD` item'ı
 *     `gameSlug:'crypto'` yuva 1'de yaşıyor (`deployment.service.ts`
 *     `KEYBOARD_ITEM_CODE`; `early-user-reward.service.ts` auto-equip'i de
 *     oraya yazıyor). Yani üç şey tek substrattır.
 *
 * ═══ ANAHTAR — NİYE `userItemId` DEĞİL, `itemCode + seviye` ════════════════
 * Kaydedilen şey SATIR KİMLİĞİ olsaydı, refine/sarf sonrası satır değişince
 * düzen sessizce ölürdü (VAKUM BAŞARI: "kuruldu" der, hiçbir şey kurulmaz).
 * Şema zaten doğru anahtarı taşıyor: `@@unique([userId, itemId, level])`.
 * Düzen o anahtarı saklar; çözüm anında oyuncunun envanterine bakar. Parça
 * yoksa yuva BOŞ görünür — ve boş yuva MAĞAZAYA DEĞİL kazanım yoluna çıkar.
 */

// ⚠ KASITLI BAĞ (kopya DEĞİL): kazanım kanalları, varış yüzeyleri ve rengin
//   TÜRETİMİ bu depoda TEK yerde yaşar — `kanal-haritasi.ts`. İkinci bir
//   kopya açmak "aynı gerçeğin iki kopyası" olurdu; bu depo o kusuru üç ayrı
//   yerde ödedi. Kaynak değişirse bu bağ DERLEME HATASIYLA düşer, sessizce
//   ayrışmaz. (Modül SAFTIR: prisma/redis/ağ importu yok — ölçüldü.)
import {
  KANAL_DEFTERI,
  renkRolu,
  type KanalId,
  type RenkRolu,
  type VarisYuzeyi,
} from '../../features/user/item/kanal-haritasi';

export { KANAL_DEFTERI, renkRolu };
export type { KanalId, RenkRolu, VarisYuzeyi };

// ═══════════════════════════════════════════════════════════════════════════
// 1. AD + KANAL — bu hattın iki kapısı, ikisi de CANLI ve BAYRAKSIZ
// ═══════════════════════════════════════════════════════════════════════════

/** EN kanonik ad. TR paritesi `AD_TR`. Tutulmuş adlar `YASAK_TUTULMUS_AD`da. */
export const AD_EN = 'THE ARRAY';
export const AD_TR = 'DÜZEN';

/**
 * Bu hattın kullandığı kanallar — `kanal-haritasi.ts`in KAPALI sözlüğünden.
 * İkisi de bugün `talep:'ACIK'` · `bayrak:null` · `kazanimYolu:true`.
 * Nöbet bunu deftere BAKARAK sınar, buradaki cümleye değil.
 */
export const KULLANILAN_KANALLAR: readonly KanalId[] = ['LFA_DROP', 'RANK_SLICE'];

/**
 * Sembolle çapalı kanal kanıtı (satır kayar, sembol kalır). Nöbet her
 * halkayı YORUMLARI AYIKLAYARAK arar — yorum kodu taklit eder.
 */
export interface Halka {
  /** Repo köküne göre dosya. `ios:` öneki iOS deposunu işaret eder. */
  dosya: string;
  /** Aranan sembol — VARLIK değil, TANIM ya da ÇAĞRI rolüyle. */
  sembol: string;
  rol: string;
  /** Bayrak arkasında mı — `null` = bayraksız. */
  bayrak: string | null;
}

export const SUBSTRAT_KANITI: readonly Halka[] = [
  {
    dosya: 'prisma/schema.prisma',
    sembol: 'UserItemEquipment',
    rol: 'kuşanımın TEK gerçeği — (userId, gameSlug, slot) tekil',
    bayrak: null,
  },
  {
    dosya: 'src/features/user/item/user.item.service.ts',
    sembol: 'equipUserItem',
    rol: 'yuva kapısı 1..3 — düzenin geri kurulacağı yol',
    bayrak: null,
  },
  {
    dosya: 'src/features/lfa/lfa.socket.ts',
    sembol: 'registerIdentityMasteryTick',
    rol: 'zincir tamamlanma yolu — BİRİNCİ düzenin sayacının komşusu',
    bayrak: null,
  },
  {
    dosya: 'src/features/user/item/identity-mastery.service.ts',
    sembol: 'GILD_THRESHOLD',
    rol: 'deponun KENDİ kalibre ettiği veteran eşiği (25) — sayı uydurulmadı',
    bayrak: null,
  },
  {
    dosya: 'src/workers/lfa-leaderboard-reward.worker.ts',
    sembol: 'startLFALeaderboardRewardWorker',
    rol: 'haftalık tahta kapanışı — İKİNCİ düzenin kanıtı (cron canlı)',
    bayrak: null,
  },
  {
    dosya: 'src/workers/run-worker.ts',
    sembol: 'startLFALeaderboardRewardWorker',
    rol: 'ÇAĞRI yüzeyi — varlık ≠ rol; worker gerçekten kuruluyor',
    bayrak: null,
  },
  {
    dosya: 'ios:CryptoHighway/Service/BackendService/LFAService.swift',
    sembol: 'equipCryptoItem',
    rol: 'İKİNCİ tahta gerçek — iOS crypto yuvalarını da bu API ile kuşanıyor',
    bayrak: null,
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 2. TAHTALAR + YUVALAR — substratın birebir aynası
// ═══════════════════════════════════════════════════════════════════════════

/** `gameSlug` — bugün CANLI olan iki tahta. Üçüncüsü YOK (TERMINAL mühürlü). */
export type Tahta = 'lfa' | 'crypto';
export const TAHTALAR: readonly Tahta[] = ['lfa', 'crypto'] as const;

/** `equipUserItem` kapısı: *"Only slots 1, 2, 3 are valid — slot 0 does not exist."* */
export const YUVA_NOLARI: readonly number[] = [1, 2, 3] as const;

/** Bir düzenin TAŞIYABİLECEĞİ en çok yuva. 2 tahta × 3 yuva. */
export const YUVA_TAVANI = TAHTALAR.length * YUVA_NOLARI.length;

export interface YuvaKaydi {
  tahta: Tahta;
  yuva: number;
  /** Parçanın KİMLİĞİ — satır kimliği DEĞİL (bkz. başlık: anahtar seçimi). */
  itemCode: string;
  /** `UserItem.level` — `@@unique([userId, itemId, level])`nin üçüncü ayağı. */
  seviye: number;
}

export interface Duzen {
  /** Oyuncunun KENDİ yazdığı ad. Oyun ad ÖNERMEZ (bkz. `ORNEK_ADLAR`). */
  ad: string;
  yuvalar: readonly YuvaKaydi[];
}

/** Oyuncunun envanterindeki bir kopya — çözücünün tek girdisi. */
export interface SahipOlunan {
  itemCode: string;
  seviye: number;
  userItemId: string;
}

// ═══════════════════════════════════════════════════════════════════════════
// 3. AÇILIŞ — SATILMAZ. İki sıra, iki KAZANIM kanıtı.
// ═══════════════════════════════════════════════════════════════════════════

/**
 * BİRİNCİ SIRA eşiği. Sayı UYDURULMADI: `identity-mastery.service.ts`
 * `GILD_THRESHOLD = 25` — deponun zaten kalibre ettiği "veteran" eşiği.
 * Nöbet o dosyayı OKUR ve bu sayının onunla aynı olduğunu sınar; ayrışırsa
 * kırmızı yanar (elle yazılmış ikinci bir gerçek doğmasın).
 *
 * Süre dayanağı (ölçüm, tahmin değil): bir zincir ≈ 6,1 sn —
 * `lfa.config.ts` `OMEGATSU_PHASE_MS: 3700` + `DECAY_WINDOW_MS: 1900` +
 * ~0,5 sn teslim; iOS `DropMultiplierLockedOverlayHost.swift` aynı üç sayıyı
 * yazıyor. 25 × 6,1 sn ≈ 2,5 dk SAF zincir penceresi ⇒ araya Ultimate'a
 * kadar combo kurma girdiğinde bağlı bir oyuncu için 1-3 odaklı seans.
 * Bir HAFTALIK DUVAR DEĞİL; ilk günlerde kazanılabilir.
 */
export const ZINCIR_ESIGI = 25;

/**
 * İKİNCİ SIRA eşiği: haftalık LFA tahtasında ilk 100.
 * Dayanak `lfa-leaderboard-reward.worker.ts` `REWARD_TABLE` — en geniş
 * kazanım şeridi `{ rankStart: 26, rankEnd: 100 }`. Nöbet worker'ı okuyup
 * `rankEnd: 100` bandının HÂLÂ orada olduğunu sınar.
 * Cron pazartesi 00:00 UTC ⇒ en erken ilk haftanın sonunda.
 */
export const SIRA_ESIGI = 100;

/** Bir düzen sırasının açılma kanıtı. İkisi de KAZANIM; üçüncü tür YOK. */
export interface SiraKapisi {
  sira: number;
  kanal: KanalId;
  /** Açılış kanıtının cinsi — `SATIN_ALIM` bu kümede YOKTUR (yapısal). */
  kanit: 'ZINCIR' | 'SIRALAMA';
  esik: number;
  /** Bu sıra hangi para birimiyle alınabilir — `null` = HİÇBİRİ. */
  fiyat: null;
}

export const SIRA_KAPILARI: readonly SiraKapisi[] = [
  { sira: 1, kanal: 'LFA_DROP', kanit: 'ZINCIR', esik: ZINCIR_ESIGI, fiyat: null },
  { sira: 2, kanal: 'RANK_SLICE', kanit: 'SIRALAMA', esik: SIRA_ESIGI, fiyat: null },
];

/**
 * ÜÇÜNCÜ SIRA ÜRETİLMEDİ — sebebi `PARK`ta yazılı ve ÖLÇÜLMÜŞ bir sebeptir.
 * Bu sayı `SIRA_KAPILARI`ndan TÜRER; elle yazılmaz.
 */
export const ACIK_SIRA_SAYISI = SIRA_KAPILARI.length;

/** Sayacın okunacağı anahtar. Kendi satırında doğar — mühürlü defterden DEĞİL. */
export const SAYAC_ANAHTARI = 'array.chainCount';

/**
 * 🔴 YASAK KAYNAKLAR — sayaç bunlardan OKUNAMAZ.
 *  · `lfa.peakCombo` / `lfa.bestScore` → `user-record.service.ts` MÜHÜRLÜ
 *    (20.46) ve o defterin 3. kuralı: *"EKONOMİYE DOKUNMAZ … rekorla ödül
 *    verilmez"*. Düzen sırasını rekordan okumak o mührü deler.
 *  · `gildedAt` / `masteryCount` → yalnız `BUSHIDO_`/`TEMPEST_`/`TETSU_`
 *    takılıyken artar ve doktrin KOSTÜMLERİ satılabilir ⇒ paraya komşu bir
 *    kapı doğardı ("kostümü al, sırayı aç").
 */
export const YASAK_SAYAC_KAYNAKLARI: readonly string[] = [
  'lfa.peakCombo',
  'lfa.bestScore',
  'gildedAt',
  'masteryCount',
];

// ═══════════════════════════════════════════════════════════════════════════
// 4. EKONOMİK ETKİ — DÖRT ALAN DA SIFIR
// ═══════════════════════════════════════════════════════════════════════════

export type EtkiAlani = 'skor' | 'combo' | 'drop' | 'siralama' | 'para';

export const ETKI_ALANLARI: readonly EtkiAlani[] = [
  'skor', 'combo', 'drop', 'siralama', 'para',
] as const;

/** Düzen hatırlar. Hiçbir alanda bir birim üretmez. */
export const EKONOMIK_ETKI: Readonly<Record<EtkiAlani, number>> = {
  skor: 0,
  combo: 0,
  drop: 0,
  siralama: 0,
  para: 0,
};

/** Bu hattın hiçbir parçası hiçbir para biriminde satılmaz — P1X ve Gold dahil. */
export const SATILABILIR = false;

/** Oyun senin yerine dizmez (referansın "Auto Deploy"u ALINMADI). */
export const OTOMATIK_KURULUM = false;

// ═══════════════════════════════════════════════════════════════════════════
// 5. SAF ÇÖZÜCÜ — DB yok, ağ yok, yan etki yok
// ═══════════════════════════════════════════════════════════════════════════

export type BosSebebi =
  /** Parça hiç yok — envanterde o `itemCode` yok. */
  | 'PARCA_YOK'
  /** Parça var ama kaydedilen KADEMEDE değil (refine yerinden oynattı). */
  | 'SEVIYE_KAYDI';

export type YuvaDurumu =
  | { hal: 'DOLU'; kayit: YuvaKaydi; userItemId: string }
  | {
      hal: 'BOS';
      kayit: YuvaKaydi;
      sebep: BosSebebi;
      /** Boş yuvanın çıktığı KAZANIM kanalı — mağaza DEĞİL. */
      kanal: KanalId;
      /** Varış yüzeyi. `'STORE'` bu hatta YAPISAL OLARAK imkânsızdır. */
      yuzey: VarisYuzeyi;
    };

/**
 * Boş yuvanın yolu. TEK kaynak `KANAL_DEFTERI` — satır burada KOPYALANMAZ,
 * oradan okunur. `LFA_DROP` seçilir çünkü eksik parçanın doğduğu havuz odur.
 */
export function bosYuvaYolu(): { kanal: KanalId; yuzey: VarisYuzeyi } {
  const kanal = KANAL_DEFTERI.LFA_DROP;
  return { kanal: kanal.id, yuzey: kanal.yuzey };
}

/**
 * Düzeni oyuncunun envanterine karşı çözer. HİÇBİR ŞEY SEÇMEZ: kayıtta ne
 * yazıyorsa onu arar, bulamazsa yuvayı BOŞ bırakır. En yakın parçayı
 * koymak "oyunun senin yerine kurması"dır ve bu hatta yasaktır.
 */
export function duzenCoz(
  duzen: Duzen,
  envanter: readonly SahipOlunan[],
): YuvaDurumu[] {
  const yol = bosYuvaYolu();
  return duzen.yuvalar.map((kayit): YuvaDurumu => {
    const tamEslesme = envanter.find(
      (e) => e.itemCode === kayit.itemCode && e.seviye === kayit.seviye,
    );
    if (tamEslesme) {
      return { hal: 'DOLU', kayit, userItemId: tamEslesme.userItemId };
    }
    const kodVar = envanter.some((e) => e.itemCode === kayit.itemCode);
    return {
      hal: 'BOS',
      kayit,
      sebep: kodVar ? 'SEVIYE_KAYDI' : 'PARCA_YOK',
      kanal: yol.kanal,
      yuzey: yol.yuzey,
    };
  });
}

export interface KurulumKarnesi {
  kurulan: number;
  bosKalan: number;
  toplam: number;
  /** Kısmi kurulum GİZLENMEZ: boş kalan her yuva ADLI sebep taşır. */
  bosluklar: readonly { kayit: YuvaKaydi; sebep: BosSebebi }[];
}

/**
 * Kısmi kurulum SERBESTTİR ve SÖYLENİR. Reddetmek oyuncuya kararı yeniden
 * verdirirdi; sessizce kurmak SESSİZ KAYIP olurdu. İkisi de yasak.
 */
export function kurulumKarnesi(durumlar: readonly YuvaDurumu[]): KurulumKarnesi {
  const bosluklar = durumlar
    .filter((d): d is Extract<YuvaDurumu, { hal: 'BOS' }> => d.hal === 'BOS')
    .map((d) => ({ kayit: d.kayit, sebep: d.sebep }));
  return {
    kurulan: durumlar.length - bosluklar.length,
    bosKalan: bosluklar.length,
    toplam: durumlar.length,
    bosluklar,
  };
}

export interface AcilisKaniti {
  /** Tamamlanmış Omegatsu zinciri sayısı — KENDİ satırından. */
  zincirSayisi: number;
  /** En iyi haftalık tahta sırası; hiç girmediyse `null`. */
  haftalikSira: number | null;
}

/**
 * Kaç düzen sırası açık. Para HİÇ girmez: fonksiyonun imzasında abonelik,
 * VIP, sezon ya da bakiye YOKTUR — bu bir tercih değil bir YAPI.
 */
export function acikSiraSayisi(kanit: AcilisKaniti): number {
  let acik = 0;
  if (kanit.zincirSayisi >= ZINCIR_ESIGI) acik += 1;
  if (kanit.haftalikSira !== null && kanit.haftalikSira <= SIRA_ESIGI) acik += 1;
  return acik;
}

export type AdKusuru = 'BOS_AD' | 'COK_UZUN' | 'TUTULMUS_AD';

/** Oyuncunun yazabileceği en uzun ad. */
export const AD_TAVANI = 24;

export type AdHukmu = { gecerli: true } | { gecerli: false; kusur: AdKusuru };

/**
 * Oyuncunun yazdığı ad. Oyun ad ÖNERMEZ; yalnız sistemin KAZANILMIŞ kanıt
 * etiketlerini taklit eden adı reddeder (kazanılan ≠ yazılan).
 */
export function duzenAdiGecerliMi(ad: string): AdHukmu {
  const t = ad.trim();
  if (t.length === 0) return { gecerli: false, kusur: 'BOS_AD' };
  if (t.length > AD_TAVANI) return { gecerli: false, kusur: 'COK_UZUN' };
  const kucuk = t.toLocaleLowerCase('en-US');
  for (const tutulmus of YASAK_TUTULMUS_AD) {
    if (kucuk.includes(tutulmus)) return { gecerli: false, kusur: 'TUTULMUS_AD' };
  }
  return { gecerli: true };
}

// ═══════════════════════════════════════════════════════════════════════════
// 6. METİNLER — EN kanonik, TR parite. Ton: TME.
// ═══════════════════════════════════════════════════════════════════════════

export type MetinRolu = 'BASLIK' | 'TANIM' | 'MANTRA' | 'KILIT' | 'DURUM' | 'EYLEM';

export interface IcerikParcasi {
  kimlik: string;
  rol: MetinRolu;
  enMetin: string;
  /** TR paritesi. Doktrin damgaları/mantralar EN kalır ⇒ `null`. */
  trMetin: string | null;
  kanal: KanalId;
  /** Görsel dil — `renkRolu()` TÜRETİR, elle yazılmaz. */
  token: RenkRolu;
  satilir: false;
  yuzey: string;
}

/** Rengi kanalın CİNSİNDEN türet — ikinci bir renk alanı yazılmaz. */
const altin = (kanal: KanalId): RenkRolu => renkRolu(KANAL_DEFTERI[kanal]);

export const METINLER: readonly IcerikParcasi[] = [
  {
    kimlik: 'baslik',
    rol: 'BASLIK',
    enMetin: AD_EN,
    trMetin: AD_TR,
    kanal: 'LFA_DROP',
    token: altin('LFA_DROP'),
    satilir: false,
    yuzey: 'Activity › Equipment › The Array',
  },
  {
    kimlik: 'tanim',
    rol: 'TANIM',
    enMetin:
      'A saved array is not a shortcut. It is a decision you already made, ' +
      'kept exactly where you left it — gaps included.',
    trMetin:
      'Kaydedilmiş bir düzen kısayol değildir. Zaten verdiğin bir karardır; ' +
      'bıraktığın yerde durur — boşluklarıyla birlikte.',
    kanal: 'LFA_DROP',
    token: altin('LFA_DROP'),
    satilir: false,
    yuzey: 'Activity › Equipment › The Array',
  },
  {
    kimlik: 'mantra',
    rol: 'MANTRA',
    enMetin: 'THE ARRAY KEEPS. IT NEVER CHOOSES.',
    trMetin: null,
    kanal: 'LFA_DROP',
    token: altin('LFA_DROP'),
    satilir: false,
    yuzey: 'Activity › Equipment › The Array',
  },
  {
    kimlik: 'mantra.sira1',
    rol: 'MANTRA',
    enMetin: 'TWENTY-FIVE CLOSED CHAINS OPENED THIS ROW.',
    trMetin: null,
    kanal: 'LFA_DROP',
    token: altin('LFA_DROP'),
    satilir: false,
    yuzey: 'Activity › Equipment › The Array › Row 1',
  },
  {
    kimlik: 'mantra.sira2',
    rol: 'MANTRA',
    enMetin: 'THE BOARD CLOSED WITH YOUR NAME ON IT.',
    trMetin: null,
    kanal: 'RANK_SLICE',
    token: altin('RANK_SLICE'),
    satilir: false,
    yuzey: 'Activity › Equipment › The Array › Row 2',
  },
  {
    kimlik: 'kilit.sira1',
    rol: 'KILIT',
    enMetin: 'The first row opens at twenty-five closed chains. Nothing else opens it.',
    trMetin: 'İlk sıra yirmi beş kapanmış zincirde açılır. Başka hiçbir şey açmaz.',
    kanal: 'LFA_DROP',
    token: altin('LFA_DROP'),
    satilir: false,
    yuzey: 'Activity › Equipment › The Array › Row 1',
  },
  {
    kimlik: 'kilit.sira2',
    rol: 'KILIT',
    enMetin:
      'The second row opens on the weekly board, top one hundred. Rank is raw ' +
      'taps on the server; no item and no subscription moves it.',
    trMetin:
      'İkinci sıra haftalık tahtada, ilk yüzde açılır. Sıralama sunucudaki çiğ ' +
      'vuruştur; ne bir eşya ne bir abonelik onu oynatır.',
    kanal: 'RANK_SLICE',
    token: altin('RANK_SLICE'),
    satilir: false,
    yuzey: 'Activity › Equipment › The Array › Row 2',
  },
  {
    kimlik: 'bos.defter',
    rol: 'DURUM',
    enMetin:
      'You have not written an array yet. Carry something into a session, then ' +
      'keep the shape you chose.',
    trMetin:
      'Henüz bir düzen yazmadın. Bir seansa bir şey kuşanarak gir, sonra ' +
      'seçtiğin şekli sakla.',
    kanal: 'LFA_DROP',
    token: altin('LFA_DROP'),
    satilir: false,
    yuzey: 'Activity › Equipment › The Array (empty)',
  },
  {
    kimlik: 'eylem.kaydet',
    rol: 'EYLEM',
    enMetin: 'SAVE WHAT YOU ARE CARRYING',
    trMetin: 'KUŞANDIĞINI KAYDET',
    kanal: 'LFA_DROP',
    token: altin('LFA_DROP'),
    satilir: false,
    yuzey: 'Activity › Equipment › The Array',
  },
  {
    kimlik: 'eylem.kur',
    rol: 'EYLEM',
    enMetin: 'SET THIS AGAIN',
    trMetin: 'YENİDEN KUR',
    kanal: 'LFA_DROP',
    token: altin('LFA_DROP'),
    satilir: false,
    yuzey: 'Activity › Equipment › The Array › Row',
  },
];

/** Boş yuva + kısmi kurulum metinleri. Her dal ADLI ve İKİ DİLLİ. */
export const BOSLUK_METNI: Readonly<
  Record<BosSebebi, { en: string; tr: string }>
> = {
  PARCA_YOK: {
    en: 'Empty socket. This piece is not in your hands yet.',
    tr: 'Boş yuva. Bu parça henüz elinde değil.',
  },
  SEVIYE_KAYDI: {
    en: 'This piece moved. The array holds the rung it was saved at.',
    tr: 'Bu parça yerinden oynadı. Düzen, kaydedildiği kademeyi tutuyor.',
  },
};

/**
 * Kısmi kurulum karnesi — SAYIYLA söylenir, yuvarlanmaz. `{k}` kurulan,
 * `{t}` toplam. Sessiz kayıp yok: boş kalan yuva ekranda ADLI durur.
 */
export const KURULUM_METNI = {
  tam: { en: '{k} of {t} set.', tr: '{t} yuvanın {k} tanesi kuruldu.' },
  kismi: {
    en: '{k} of {t} set. The rest stayed empty — they are not in your hands.',
    tr: '{t} yuvanın {k} tanesi kuruldu. Kalanı boş kaldı — elinde değiller.',
  },
} as const;

/**
 * Boş defterde gösterilen ÖRNEK ADLAR. Bunlar bir düzen DEĞİLDİR: hiçbiri
 * parça taşımaz, hiçbiri tek dokunuşla kurulamaz. Oyun sana hazır bir düzen
 * VERMEZ — adın nasıl bir şey olabileceğini gösterir, o kadar.
 */
export interface OrnekAd {
  en: string;
  tr: string;
  /** Yapısal kanıt: örnek adın parçası YOKTUR. */
  yuvalar: readonly [];
}

export const ORNEK_ADLAR: readonly OrnekAd[] = [
  { en: 'Morning array', tr: 'Sabah düzeni', yuvalar: [] },
  { en: 'Long session', tr: 'Uzun seans', yuvalar: [] },
  { en: 'Market day', tr: 'Market günü', yuvalar: [] },
];

// ═══════════════════════════════════════════════════════════════════════════
// 7. YASAK SÖZLÜKLER
// ═══════════════════════════════════════════════════════════════════════════

/** Sahte aciliyet. Düzenin süresi YOKTUR — geri sayım dili giremez. */
export const YASAK_ACILIYET: readonly string[] = [
  'last chance', 'son şans', 'son sans',
  'limited time', 'sınırlı süre', 'sinirli sure',
  'expires', 'süresi doluyor', 'suresi doluyor',
  'hurry', 'acele et',
  'countdown', 'geri sayım', 'geri sayim',
  'only today', 'sadece bugün', 'sadece bugun',
];

/** Sakinleştirme dili. Zorluk bir bedel değil bir MÜLKİYET KANITIDIR. */
export const YASAK_SAKINLESTIRME: readonly string[] = [
  "don't worry", 'dont worry', 'no pressure', 'take it easy', 'relax',
  'merak etme', 'endişelenme', 'endiselenme', 'acele etme', 'rahat ol',
];

/** Çarpan/ödül dili. Düzenin karşılığı YALNIZ hatırlamaktır. */
export const YASAK_CARPAN: readonly string[] = [
  'multiplier', 'bonus', 'boost', 'score boost',
  'çarpan', 'carpan', 'ödül çarpanı', 'odul carpani',
];

/** Mağaza dili. Boş yuva mağazaya ÇIKMAZ — kazanım yoluna çıkar. */
export const YASAK_MAGAZA: readonly string[] = [
  'buy', 'purchase', 'store', 'shop', 'unlock now', 'upgrade to',
  'satın al', 'satin al', 'mağaza', 'magaza', 'hemen aç',
];

/** "Oyun senin yerine kurar" dili. Ustalığın kanıtını silen sözlük. */
export const YASAK_OTOMATIK: readonly string[] = [
  'auto deploy', 'auto-deploy', 'auto equip', 'auto-equip', 'optimize',
  'optimal', 'best setup', 'recommended', 'for you',
  'otomatik kur', 'en iyi dizilim', 'senin için', 'senin icin', 'önerilen',
];

/** Referans IP'si. Mekanizma alınır, özel isim/ürün adı ASLA. */
export const YASAK_REFERANS_IP: readonly string[] = [
  'preset', 'loadout', 'quick deploy', 'formation slot',
];

/** Tutulmuş adlar — kanonik isim sözlüğü tekilliği (ölçüldü, bkz. başlık). */
export const YASAK_TUTULMUS_AD: readonly string[] = [
  'the standing', 'duruş defteri', 'durus defteri', 'the oath',
  'unshaken grip', 'the hand that waits', 'uzun tutuş', 'uzun tutus',
];

/** Nöbetin oyuncu metinlerinde taradığı TÜM sözlükler. */
export const YASAK_SOZLUKLER: readonly (readonly string[])[] = [
  YASAK_ACILIYET,
  YASAK_SAKINLESTIRME,
  YASAK_CARPAN,
  YASAK_MAGAZA,
  YASAK_OTOMATIK,
  YASAK_REFERANS_IP,
  YASAK_TUTULMUS_AD,
];

/** Oyuncunun GÖRDÜĞÜ her metin — tek toplama noktası. */
export function tumOyuncuMetinleri(): string[] {
  const cikti: string[] = [];
  for (const m of METINLER) {
    cikti.push(m.enMetin);
    if (m.trMetin) cikti.push(m.trMetin);
  }
  for (const b of Object.values(BOSLUK_METNI)) cikti.push(b.en, b.tr);
  for (const k of Object.values(KURULUM_METNI)) cikti.push(k.en, k.tr);
  for (const o of ORNEK_ADLAR) cikti.push(o.en, o.tr);
  for (const u of UX) cikti.push(u.bosDurumEN, u.bosDurumTR);
  return cikti;
}

// ═══════════════════════════════════════════════════════════════════════════
// 8. HAREKET — hepsi RDLMotion sözlüğünden, hepsi SÜREKSİZ
// ═══════════════════════════════════════════════════════════════════════════

/**
 * ⚠ ÖLÇÜLMEDEN MALİYET EKLENMEZ. Bu hat YENİ bir maliyet SINIFI açmaz:
 * her kalem `RDLMotion`da ZATEN yaşayan bir token'ın tek seferlik
 * kullanımıdır (opaklık/ölçek), sürekli çizim YOKTUR. Parlama · nefes ·
 * parçacık PARK edildi — 8.33 ms tabanı bugün ölçülmedi.
 */
export interface HareketKalemi {
  kimlik: string;
  /** `RDLMotion.swift`te TANIM olarak yaşayan token adı. */
  token: string;
  /** `RDLMotion.honest(...)` mi `akici(...)` mı — doğrudan withAnimation YOK. */
  kapi: 'honest' | 'akici';
  /** Ana iş parçacığı bütçesi (ms) ve NEYE dayandığı. */
  kareButcesiMs: number;
  dayanak: string;
  /** Reduce Motion açıkken ne GÖRÜNÜR — boşluk değil, dürüst hâl. */
  reduceMotionHali: string;
  /** Ne zaman başlar, ne zaman DURUR. */
  yasamDongusu: string;
  /** Sürekli çizim (repeatForever / TimelineView) — bu hatta YASAK. */
  surekliCizim: false;
}

export const HAREKET: readonly HareketKalemi[] = [
  {
    kimlik: 'satir.varis',
    token: 'reveal',
    kapi: 'akici',
    kareButcesiMs: 220,
    dayanak:
      'RDLMotion.reveal = easeOut(0.22) — repoda zaten "satır belirişi" için ' +
      'yaşayan token. Tek satırda opaklık + 6pt kayma; yeni maliyet sınıfı ' +
      'değil, mevcut token\'ın ikinci call-site\'ı.',
    reduceMotionHali:
      'honest() travel=true olduğu için 0.12 s çapraz geçişe iner: satır ' +
      'KAYMADAN belirir. Boşluk yok — ad ve "3/3" sayısı ilk kareden itibaren okunur.',
    yasamDongusu:
      'Kayıt commit edildiğinde BİR kez koşar, 220 ms sonra biter. Tekrar yok, ' +
      'onDisappear gerekmez (sonlu animasyon).',
    surekliCizim: false,
  },
  {
    kimlik: 'yuva.kademeli',
    token: 'stagger',
    kapi: 'akici',
    kareButcesiMs: 70,
    dayanak:
      'RDLMotion.stagger = 0.035 s, staggerCap = 6. Bu hatta EN ÇOK 3 yuva ' +
      'aynı anda dolar ⇒ gecikme 0/35/70 ms. RDLMotion\'ın kendi aritmetiği: ' +
      '0.035 × 6 = 210 ms panelin 0.34 s kaymasının İÇİNDE biter — iki ' +
      'animasyon değil TEK jest.',
    reduceMotionHali:
      'Kademe SIFIRLANIR (hepsi aynı anda dolar) ve honest() geçişi 0.12 s\'ye ' +
      'iner. Kurulan yuva sayısı yine METİNLE söylenir; sıra bilgisi ' +
      'hareketle taşınmaz.',
    yasamDongusu:
      '"YENİDEN KUR" dokunuşunda başlar, en geç 70 ms + 220 ms sonra biter. ' +
      'Ekran kapanırsa animasyon kendi süresiyle sonlanır; kalıcı iş bırakmaz.',
    surekliCizim: false,
  },
  {
    kimlik: 'kilit.durum',
    token: 'state',
    kapi: 'honest',
    kareButcesiMs: 140,
    dayanak:
      'RDLMotion.state = easeInOut(0.14) — renk/opaklık durumu. Kilitli sıra ' +
      'açıldığında yalnız renk rolü değişir (nötr → brandGold). Yol alan ' +
      'hareket YOK ⇒ travel=false ile Reduce Motion\'da AYNEN kalır (HIG ayrımı).',
    reduceMotionHali:
      'Aynen görünür: bu geçiş yol almaz, yalnız renk/opaklıktır. Kısaltmak ' +
      'kanıt rozetini titrek gösterirdi.',
    yasamDongusu:
      'Sıra açıldığı AN bir kez; 140 ms sonra biter. Rozet sonrasında STATİKTİR ' +
      '(kanıt nefes almaz — kazanılmış şey dikkat dilenmez).',
    surekliCizim: false,
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 9. UX — yüzey · dokunuş · boş durum · erişilebilirlik
// ═══════════════════════════════════════════════════════════════════════════

export interface UXKalemi {
  kimlik: string;
  yuzey: string;
  /** Activity'den kaç dokunuş. Tavan 2 — üçüncü dokunuş bir gömme kusurudur. */
  dokunusSayisi: number;
  /** Hedef alanı (pt). Taban 44. */
  hedefAlaniPt: number;
  /** Tap jesti VoiceOver'a NE der. */
  voiceOver: string;
  voiceOverRolu: 'DUGME' | 'METIN';
  bosDurumEN: string;
  bosDurumTR: string;
  /** Görsel dil — kazanılan altın, geri kalan NÖTR. */
  token: RenkRolu;
}

export const UX: readonly UXKalemi[] = [
  {
    kimlik: 'giris',
    yuzey: 'Activity › Equipment (LFAEquipmentSection\'ın hemen altı)',
    dokunusSayisi: 1,
    hedefAlaniPt: 56,
    voiceOver: 'The Array. Your saved arrays. Button.',
    voiceOverRolu: 'DUGME',
    bosDurumEN:
      'No array yet. The first row opens at twenty-five closed chains.',
    bosDurumTR: 'Henüz düzen yok. İlk sıra yirmi beş kapanmış zincirde açılır.',
    token: 'notr',
  },
  {
    kimlik: 'satir',
    yuzey: 'Activity › Equipment › The Array › Row',
    dokunusSayisi: 2,
    hedefAlaniPt: 60,
    voiceOver: 'Morning array. 3 of 3 ready. Sets your boards again. Button.',
    voiceOverRolu: 'DUGME',
    bosDurumEN: 'This row is empty. Save what you are carrying.',
    bosDurumTR: 'Bu sıra boş. Kuşandığını kaydet.',
    token: 'notr',
  },
  {
    kimlik: 'yuva',
    yuzey: 'Activity › Equipment › The Array › Row › Socket',
    dokunusSayisi: 2,
    hedefAlaniPt: 44,
    voiceOver: 'Empty socket. Opens the LFA path. Button.',
    voiceOverRolu: 'DUGME',
    bosDurumEN: 'Empty socket. This piece is not in your hands yet.',
    bosDurumTR: 'Boş yuva. Bu parça henüz elinde değil.',
    token: 'notr',
  },
  {
    kimlik: 'kanit',
    yuzey: 'Activity › Equipment › The Array › Row header',
    dokunusSayisi: 1,
    hedefAlaniPt: 44,
    voiceOver: 'Earned row. Twenty-five closed chains. Text.',
    voiceOverRolu: 'METIN',
    bosDurumEN: 'Locked. Twenty-five closed chains opens it.',
    bosDurumTR: 'Kilitli. Yirmi beş kapanmış zincir açar.',
    token: 'brandGold',
  },
];

/**
 * Boş yuvanın satırı BURADA YAZILMAZ — `KANAL_DEFTERI`den okunur. İkinci bir
 * kopya "aynı gerçeğin iki kopyası" olurdu ve biri sessizce bayatlardı.
 */
export const BOS_YUVA_SATIR_KAYNAGI = 'KANAL_DEFTERI' as const;

// ═══════════════════════════════════════════════════════════════════════════
// 10. PARK — kapalı kapıların ÖLÇÜLMÜŞ gerekçesi (sebepsiz park YOK)
// ═══════════════════════════════════════════════════════════════════════════

export interface ParkKalemi {
  kimlik: string;
  ne: string;
  sebep: string;
}

export const PARK: readonly ParkKalemi[] = [
  {
    kimlik: 'ucuncuSira',
    ne: 'Üçüncü düzen sırası (adayın önerisi: "sezonun ÜCRETSİZ rayı").',
    sebep:
      'Bugün KANITLANAMIYOR. `kanal-haritasi.ts` `SEASON_TIER` kanalı ' +
      'bayrak arkasında; prod bayrak durumu bu makineden ölçülemedi ' +
      '(.env DATABASE_URL lokal test kutusuna bakıyor, prod SSH engelli). ' +
      'Bayrak AÇIK ölçüldüğü GÜN eklenir — önce değil. Bugün üretilirse ' +
      'açıldığı gün tamamlanamayan bir vaat olur.',
  },
  {
    kimlik: 'depolama',
    ne: 'Düzeni saklayan tablo + route (`ArrayRecord` şeması, CRUD uçları).',
    sebep:
      'Şema göçü bu kalemin mandatosu dışında ve `UserItemEquipment` ' +
      'PAYLAŞILAN bir yüzey (çakışma listesi). Saf yasa + çözücü indi, ' +
      'plumbing inmedi; emsal `ciplak-zincir` PARK\'ı.',
  },
  {
    kimlik: 'sayacSatiri',
    ne: '`array.chainCount` sayacının kendi satırı.',
    sebep:
      'Sayaç KENDİ satırında doğmalı (emsal `masteryCount`) ama o da bir şema ' +
      'göçüdür. Mühürlü kaynaklardan okuma YASAK olarak çivilendi ' +
      '(`YASAK_SAYAC_KAYNAKLARI`); yanlış kapı bu turda KAPANDI, doğru kapı ' +
      'açılmadı.',
  },
  {
    kimlik: 'acilisToreni',
    ne: 'Sıra açıldığında oynayacak kutlama.',
    sebep:
      'Kutlama TETİKLERİ şu anda BAŞKA BİR AJANDA (LFA drop · Omegatsu kartı · ' +
      'Quantum Reforge · paket teslimi · günlük dönüş). İzole overlay/ses ' +
      'eklemek "celebration routing" yasasını kırardı — achievement host kanon. ' +
      'Bu turda açılış `kilit.durum` renk geçişiyle görünür.',
  },
  {
    kimlik: 'parlama',
    ne: 'Kanıt rozetinde brandGold parlama/nefes.',
    sebep:
      'PARK-OLCUM: sürekli çizim YENİ bir maliyet sınıfıdır ve 8.33 ms ana ' +
      'iş parçacığı tabanı (iPhone Air, 120 Hz) BUGÜN ölçülmedi. Ölçülmemiş ' +
      'maliyet EKLENMEZ. Ayrıca kanıt dikkat dilenmez: rozet STATİKTİR.',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 11. KOPYALANMAYACAKLAR — neyi ALMADIK ve NİYE
// ═══════════════════════════════════════════════════════════════════════════

export interface Kopyalanmayan {
  ne: string;
  niye: string;
}

export const KOPYALANMAYACAKLAR: readonly Kopyalanmayan[] = [
  {
    ne: '"Auto Deploy" — oyunun senin yerine EN İYİ dizilimi kurması.',
    niye:
      'Kendi düzenini oyunun kurması USTALIĞIN KANITINI SİLER. Bizde çözücü ' +
      'hiçbir şey seçmez: kayıtta ne yazıyorsa onu arar, bulamazsa yuva BOŞ ' +
      'kalır (`OTOMATIK_KURULUM = false`, `duzenCoz` en yakın parçayı KOYMAZ).',
  },
  {
    ne: 'Slot sayısının satılabilir bir kalem olması (referansta 30 ekranın ' +
      '18\'i kısmen kilitli, 1\'i doğrudan ödeme arkası).',
    niye:
      '"Erteleme kolaylığı satılamaz"ın kardeşi: düzen hafızası bir KOLAYLIK ' +
      'ürünüdür; ödeyene ayrıcalık olarak verilirse streak-freeze ile aynı ' +
      'sınıfa düşer. İki sıra da KAZANIM kanıtıyla açılır, `fiyat: null`.',
  },
  {
    ne: 'Düzenin çarpan/stat vermesi (kayıtlı dizilime bağlı bonus).',
    niye:
      '"Düzeni satın al, skoru al" kapısı açılırdı. Beş etki alanı da SIFIR; ' +
      'düzen yalnız HATIRLAR.',
  },
  {
    ne: 'Hazır gelen isimlendirilmiş düzenler (starter preset paketi).',
    niye:
      'Kanalı olmayan içerik ölü içeriktir ve hazır düzen oyuncunun defterini ' +
      'oyunun yazması demektir. `ORNEK_ADLAR` yapısal olarak BOŞTUR ' +
      '(`yuvalar: []`) — ad örneğidir, düzen değil.',
  },
  {
    ne: 'Referansın kelimeleri: "preset" · "loadout" · "quick deploy".',
    niye:
      'Mekanizma alınır, özel isim ve ürün adı ASLA. `YASAK_REFERANS_IP` ' +
      'bunları oyuncu metinlerinden yapısal olarak dışlar.',
  },
];
