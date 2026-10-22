/**
 * ═══════════════════════════════════════════════════════════════════════════
 * YEMİN PENCERESİ — THE VOW WINDOW · İÇERİK BİLDİRİMİ (2026-09-11)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ BU DOSYA BİR SERVİS DEĞİLDİR. Route yok · Prisma yazımı yok · socket yok ·
 *   LFA'ya tek satır dokunuş yok. İÇERİK + KURAL + SAF YASA bildirir; nöbeti
 *   `tests/icerik/yemin-penceresi-nobet.test.ts`.
 *
 * ═══ 🔴 NİYE DÖRDÜNCÜ BİR YEMİN DEĞİL — BU HAT ZATEN İNMİŞTİ ═══════════════
 * Bu turun brief'i "beyan edilen ceza" adında YENİ bir sistem istedi. Depoda
 * ÖLÇÜLDÜ: hattın iki parçası ZATEN CANLI ve brief'in üç yemini + seviye
 * kadranı ZATEN HÜKME BAĞLANMIŞ:
 *
 *   · `src/content/ciplak-zincir/ciplak-zincir.icerik.ts`
 *       – "üç slotu boş oynarım"  = BARE CHAIN · durum GECTI
 *       – "combo'yu yakmam"       = noUlti    · REDDEDILDI (kanıtını yer)
 *       – "tek parmakla oynarım"  = oneFinger · REDDEDILDI (sunucuda sinyal yok)
 *       – "−/+ ceza seviyesi"     = KOPYALANMAYACAKLAR (TME "SAYMA YOK")
 *   · `src/content/agirlik-kapisi/agirlik-kapisi.icerik.ts`
 *       – beş yasalı kapı (`agirligiTart`); bu turda tartılan iki yeni aday da
 *         DÜŞTÜ (`GECEN_ADAY_SAYISI = 0`).
 *   · Brief'in "Duruş Kanıtı" adı TUTULMUŞ (`creditStandProof`), "Sınav"
 *     TUTULMUŞ (`kavsak.katalog.ts`), "Puan/Score" ALINMAZ (çiğ skor o adı
 *     taşıyor; ikinci bir skor "skor satın alınamaz" sorusunu davet eder).
 *
 * Bunları tekrar yazmak "aynı gerçeğin iki kopyası" olurdu — bu deponun
 * defalarca ödediği kusur sınıfı. Geriye TEK bir üretilmemiş parça kaldı ve o
 * parçayı iki kardeş dosya KENDİ PARK'larında adıyla yazmıştı:
 *
 *   **Yemin var, kapı var — YEMİNİN OKUNDUĞU PENCERE YOK.**
 *
 * ═══ 🔴 VE PARK'IN GEREKÇESİ ÖLÇÜMLE DÜŞTÜ (bu dosyanın varlık sebebi) ═════
 * Kardeş PARK (`acilisGoruntusuDepolama`) şöyle diyordu: *"Bugün seans durumu
 * LFA Redis anahtarlarında yaşıyor — oraya yazmak LFA state'ine dokunmaktır
 * (DONUK). Alternatif yeni bir tablodur = şema göçü."*
 *
 * O gerekçe **BİR SEANS** birimi varsaydığı için doğruydu. Birim SEANS DEĞİL:
 * sunucuda seans YOKTUR — `lfa.socket.ts` yalnız `handleLFAAction` +
 * `resendPendingDrop` dışa açar; başlangıç/bitiş/disconnect kancası yok.
 * Gerçek birim OMEGATSU DÖNGÜSÜDÜR. Ve döngünün iki ucu **AYNI KAPANIŞTA**
 * yaşıyor:
 *
 *     if (response.isOmegatsuTriggered) {        ← AÇILIŞ UCU (senkron)
 *         setTimeout(async () => { … }, LFA_CONFIG.OMEGATSU_PHASE_MS);
 *     }                                          ← KAPANIŞ UCU (+3700 ms)
 *
 * Açılışta okunan bir değer kapanışta ZATEN elde. ⇒ Açılış görüntüsü için
 * **depolama GEREKMEZ**: ne LFA state'ine yazma, ne yeni tablo, ne göç.
 * Kardeşin PARK'ı bu ölçümle KAPANIR (hüküm orada, ölçüm burada).
 *
 * ═══ AD — NİYE "PENCERE", NİYE ÖTEKİLER DEĞİL ══════════════════════════════
 * "THE STANDING/DURUŞ" · "THE OATH" · "SINAV" · "PUAN" tutulmuş (yukarıda).
 * "İKİ UÇ" da ALINAMAZ: kardeş nöbetin YASA-4 adı (`İKİ UÇ OKUNUR`) — bir
 * yasanın adı bir sistemin adı olamaz, aynı ekranda iki şeyi gösterir.
 * "vow" yalnız namespace olarak yaşıyor (`vow.bareChain`), görünen ad değil.
 * ⇒ Kanonik ad **THE VOW WINDOW**; sunucu + iOS'ta sıfır çakışma (ölçüldü).
 */

// ⚠ KASITLI BAĞ (kopya DEĞİL): kanal sözlüğü, görsel dil token'ları, yasak
//   sözlükler ve ekonomik sıfırlar bu depoda TEK yerde yaşar. İkinci bir kopya
//   "aynı gerçeğin iki kopyası" olurdu. Kaynak değişirse bu bağ DERLEME
//   HATASIYLA düşer — sessizce değil.
import {
  KANALLAR,
  KAZANIM_TOKENLARI,
  SATIN_ALIM_TOKENLARI,
  CEZA,
  EKONOMIK_ETKI,
  ETKI_ALANLARI,
  YASAK_ACILIYET,
  YASAK_CARPAN,
  YASAK_REFERANS_IP,
  YASAK_SAKINLESTIRME,
  YASAK_TUTULMUS_AD,
  CENTIK_ANAHTARI,
  CENTIK_DEGERI,
  type KazanimKanali,
  type KusanimGoruntusu,
} from '../ciplak-zincir/ciplak-zincir.icerik';

export {
  KANALLAR,
  KAZANIM_TOKENLARI,
  SATIN_ALIM_TOKENLARI,
  CEZA,
  EKONOMIK_ETKI,
  ETKI_ALANLARI,
  YASAK_ACILIYET,
  YASAK_CARPAN,
  YASAK_REFERANS_IP,
  YASAK_SAKINLESTIRME,
  YASAK_TUTULMUS_AD,
  CENTIK_ANAHTARI,
  CENTIK_DEGERI,
};
export type { KazanimKanali, KusanimGoruntusu };

/** Pencere kardeşleriyle AYNI kanalda yaşar: LFA combo — Omegatsu zinciri. */
export const KANAL: KazanimKanali = 'LFA_COMBO';

/** Kardeş bildirimler — tekil gerçeğin adresi. Pencere onları TEKRAR ETMEZ. */
export const KARDES_BILDIRIMLER: readonly string[] = [
  'src/content/ciplak-zincir/ciplak-zincir.icerik.ts',
  'src/content/agirlik-kapisi/agirlik-kapisi.icerik.ts',
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 1. ÇAPALAR — sembolle, satırla değil (satır kayar, sembol kalır)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * `metin` rolü NİYE VAR: bu pencerenin dayanaklarının bir kısmı bir TS
 * sembolü değil, bir Redis ANAHTAR ÖNEKİ ya da bir config anahtarıdır.
 * Onları "tanım/çağrı" diye aramak yanlış soru olurdu.
 */
export type CapaRolu = 'tanim' | 'cagri' | 'metin';

export interface Capa {
  dosya: string;
  sembol: string;
  rol: CapaRolu;
  /** Bu çapa NEYİ kanıtlıyor — boş olamaz. */
  kanit: string;
  /** Bayrak arkasında mı — `null` = bayraksız (doğrudan açık). */
  bayrak: string | null;
}

/**
 * ⚠ VARLIK SORGUSU KÖRDÜR: her sembol nöbette "dosyada geçiyor mu" diye
 * DEĞİL, YORUMLAR AYIKLANDIKTAN sonra ve ROLÜYLE aranır.
 */
export const KANAL_KANITI: readonly Capa[] = [
  {
    dosya: 'src/sockets/wssOnline.ts',
    sembol: 'handleLFAAction',
    rol: 'cagri',
    kanit: "case 'lfa:action' girişi — etrafında HİÇBİR flag guard'ı yok.",
    bayrak: null,
  },
  {
    dosya: 'src/features/lfa/lfa.socket.ts',
    sembol: 'isOmegatsuTriggered',
    rol: 'metin',
    kanit: 'Pencerenin AÇILIŞ ucu — senkron, setTimeout kurulmadan önce.',
    bayrak: null,
  },
  {
    dosya: 'src/features/lfa/lfa.config.ts',
    sembol: 'OMEGATSU_PHASE_MS',
    rol: 'metin',
    kanit: 'Pencerenin GENİŞLİĞİ — kopyalanmaz, okunur (nöbet pariteyi sınar).',
    bayrak: null,
  },
  {
    dosya: 'src/features/lfa/lfa.service.ts',
    sembol: 'getEquippedItemEffects',
    rol: 'tanim',
    kanit: "userItemEquipment{gameSlug:'lfa'} + userBadge{slot:1} — iki uçta da okunan iki tablo.",
    bayrak: null,
  },
  {
    dosya: 'src/features/quest/quest.service.ts',
    sembol: 'tickQuest',
    rol: 'tanim',
    kanit: 'Ödül yüzeyi — pencere kapanınca kayıt bu rayın YANINA düşer, rayı OYNATMADAN.',
    bayrak: 'QUESTS_ENABLED',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 2. PENCERE — iki uç, tek kapanış
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Pencerenin genişliği. ⚠ BU SAYI BİR KOPYA DEĞİL BİR AYNADIR: nöbet
 * `lfa.config.ts` içindeki `OMEGATSU_PHASE_MS` ile BİREBİR eşitliği sınar.
 * Motor o sayıyı değiştirdiği gün bu bildirim KIRMIZI yanar — sessizce
 * ayrışmaz.
 */
export const PENCERE_MS = 3700 as const;

export type UcAdi = 'ACILIS' | 'KAPANIS';

export interface PencereUcu {
  ad: UcAdi;
  /** Uç, kodun HANGİ anında yaşıyor. */
  an: string;
  /** Uç, tap yolunda mı — `true` ise gecikme oyuncuya değer. */
  tapYolunda: boolean;
  /** Bu uçta `await` edilir mi (tap gecikmesi doğurur mu). */
  beklenir: boolean;
  gerekce: string;
}

/**
 * 🔴 AÇILIŞ UCU BEKLENMEZ — VE BU BİR ÜSLUP DEĞİL BİR MALİYET KARARI.
 *
 * Kuşanım sayımı Postgres'e gider; dosyanın KENDİ ölçümü bu sorgunun
 * bandını yazıyor (`getEquippedItemEffects` ~30-60 ms, PASS 31 notu). O
 * gecikmeyi Omegatsu tap'ine `await` ile eklemek, faz başlangıcını
 * geciktirirdi — yani ölçülmüş bir maliyeti oyuncunun EN KRİTİK tap'ine
 * yüklemek olurdu.
 *
 * ⇒ Açılış sorgusu açılış ANINDA BAŞLATILIR, `setTimeout` içinde (3700 ms
 *   sonra) BEKLENİR. Tap'e eklenen gecikme: bir Promise kurulumu.
 *
 * ⚠ ARTIK YARIŞ (dürüstçe): sorgu açılışta gönderilir ama ~onlarca ms sonra
 *   çözülür. O aralıkta kuşanımını söken oyuncu "çıplak" okunabilir — ama o
 *   oyuncu fazın GERİ KALANINI gerçekten çıplak oynamıştır, yani yeminin
 *   ÖZÜ korunur. Kazanılan bir şey yoktur; bu yüzden aralık kapatılmaz,
 *   İLAN EDİLİR.
 */
export const UCLAR: readonly PencereUcu[] = [
  {
    ad: 'ACILIS',
    an: "lfa.socket.ts · isOmegatsuTriggered dalı, setTimeout KURULMADAN önce",
    tapYolunda: true,
    beklenir: false,
    gerekce:
      'Sorgu açılış anında BAŞLAR, kapanışta beklenir. Tap yoluna eklenen ' +
      'gecikme bir Promise kurulumudur; ölçülmüş 30-60 ms DB bandı Omegatsu ' +
      "tap'ine YÜKLENMEZ.",
  },
  {
    ad: 'KAPANIS',
    an: 'aynı kapanışın setTimeout gövdesi (+OMEGATSU_PHASE_MS)',
    tapYolunda: false,
    beklenir: true,
    gerekce:
      'Gövde zaten drop/quest/season/event/order tick\'lerinin koştuğu yer; ' +
      'okuma o sınıfa KATILIR, yeni bir ray açmaz.',
  },
];

/** Üçüncü bir uç YOKTUR — pencere iki uçla tanımlıdır. */
export const UC_SAYISI = 2 as const;

// ═══════════════════════════════════════════════════════════════════════════
// 3. ARMA — yemin PENCEREDEN ÖNCE kurulur, pencerenin İÇİNDE değil
// ═══════════════════════════════════════════════════════════════════════════

/**
 * 🔴 ARMA LFA STATE'İNE DOKUNMAZ — VE BUNUN CANLI EMSALİ AYNI DOSYADADIR.
 *
 * DONUK olan şey `lfa:state:{uid}` HASH'idir (lfa.redis.ts `getKey`,
 * WATCH/MULTI ile korunur). O hash'e yeni alan eklemek mekaniğe dokunmaktır.
 * Ama `lfa.socket.ts` ZATEN o hash'in DIŞINDA, kendi ayrı anahtarını
 * yazıyor — ve ikinci bir emsal `lfa.flag-sebep.ts`te:
 *
 *   · `lfa:pending_drop:{uid}`  (PENDING_DROP_KEY, EX 300)
 *   · `lfa:flag_reason:{uid}`   (FLAG_SEBEP_KEY)
 *
 * Arma anahtarı BU AİLENİN üçüncü üyesidir: aynı Redis, BAŞKA anahtar,
 * mekaniğe sıfır temas. Şema göçü YOK, yeni tablo YOK.
 */
export const ARMA_ANAHTAR_ONEKI = 'lfa:vow_armed:' as const;

/** DONUK hash'in öneki — arma anahtarı bununla BAŞLAYAMAZ (nöbet sınar). */
export const DOKUNULMAZ_ONEK = 'lfa:state:' as const;

/** Canlı emsaller — nöbet bu iki anahtarın GERÇEKTEN var olduğunu sınar. */
export const EMSAL_ANAHTARLAR: readonly Capa[] = [
  {
    dosya: 'src/features/lfa/lfa.socket.ts',
    sembol: 'PENDING_DROP_KEY',
    rol: 'tanim',
    kanit: 'lfa:pending_drop:{uid} — state hash DIŞINDA, TTL ile, aynı modülde.',
    bayrak: null,
  },
  {
    dosya: 'src/features/lfa/lfa.flag-sebep.ts',
    sembol: 'FLAG_SEBEP_KEY',
    rol: 'tanim',
    kanit: 'lfa:flag_reason:{uid} — yazan redis.ts, okuyan socket.ts; ad TEK yerde.',
    bayrak: null,
  },
];

/**
 * 🔴 ARMA, KAPANMAYAN ZİNCİRLE TÜKETİLMEZ.
 *
 * Emsalin kendi dersi (2026-08-22, `lfa.drop.deliver.deferred`): bekleyen
 * drop anahtarı KOŞULSUZ siliniyordu ve soket kapalıysa oyuncu kazandığını
 * hiç öğrenemiyordu. Aynı kusur burada şu şekli alırdı: oyuncu yemini arar,
 * bağlantı düşer, zincir kapanmaz — ve arma yine de yanar. Oyuncu için bu
 * SESSİZ BİR KAYIPTIR (verdiği söz, hiç okunmadan harcanır).
 *
 * ⇒ Arma YALNIZ bir hüküm YAZILDIYSA tüketilir. Zincir kapanmadıysa anahtar
 *   kendi TTL'i boyunca bekler.
 */
export const ARMA_TTL_SN = 900 as const; // 15 dk — bir sonraki zinciri kapsar

export type ArmaSonu =
  | 'HUKUM_YAZILDI'
  | 'KUSANIM_DEGISTI'
  | 'ZINCIR_KAPANMADI'
  | 'OKUNAMADI';

/**
 * Arma YALNIZ oyuncuya bir CÜMLE ulaştıysa tüketilir — emsalin kendi dersi
 * ("silme yalnız teslim edildiyse"). İki sonda cümle ulaşır: hüküm yazıldı
 * (tutuldu/tutulmadı, ikisi de ekranda söylenir) ve kuşanım pencere içinde
 * değişti (ORTA_UC_KIRILDI cümlesi). Ötekilerde ekranda hiçbir şey yoktur;
 * o hâlde anahtar TTL'iyle bekler.
 */
export const ARMA_TUKETEN_SONLAR: readonly ArmaSonu[] = [
  'HUKUM_YAZILDI',
  'KUSANIM_DEGISTI',
] as const;

/** Arma tüketilir mi — saf yasa, yorum değil. */
export function armaTuketilirMi(son: ArmaSonu): boolean {
  return ARMA_TUKETEN_SONLAR.includes(son);
}

// ═══════════════════════════════════════════════════════════════════════════
// 4. ORTA UÇ — kapatılmayan delik, ÖLÇÜLMÜŞ boğazıyla
// ═══════════════════════════════════════════════════════════════════════════

/**
 * İki uç okumak, uçların ARASINDA olanı görmez: açılıştan hemen sonra
 * kuşanıp kapanıştan hemen önce söken oyuncu iki uçta da çıplak okunur.
 * Kardeş bildirim bunu `kusanimSeami` adıyla PARK etmişti.
 *
 * 🔬 ÖLÇÜM (bu turda, `grep -n` ile sayıldı): seam'in DÖRT çağrı yeri var ve
 *    hepsi TEK BİR boğazdan geçiyor — `invalidateEquippedEffectsCache`
 *    (lfa.service.ts'te tanımlı; `user.item.service.ts` :1033 · :1076 ve
 *    `v3-badge/badge.service.ts` :213 · :273 çağırır). Yani kapatma maliyeti
 *    "iki paylaşımlı dosyada dört yer" DEĞİL, tek boğazda bir işarettir:
 *    arma anahtarını `KUSANIM_DEGISTI` ile düşürmek.
 *
 * ⚠ VE ROZET DOSYASININ YOLU ÖLÇÜLDÜ, TAHMİN EDİLMEDİ: `features/badge/`
 *   DEĞİL `features/v3-badge/`. İlk yazımımda tahmin etmiştim ve nöbet onu
 *   ENOENT ile düşürdü — yol uydurmak bu deponun bilinen kusur sınıfıdır.
 *
 * ⚠ BU TURDA KAPATILMADI ve sebebi zaman değil MANDATO: boğaz bir SERVİS
 *   dosyasıdır, bu kalem bir İÇERİK bildirimidir ("①②③ kapanmadan tek satır
 *   kod yazılmaz"). Delik İLAN EDİLİR; ilan edilmeyen delik sessiz kayıptır.
 */
export const ORTA_UC = {
  ad: 'ORTA UÇ',
  adEN: 'THE MIDDLE',
  kapatildi: false,
  bogaz: 'invalidateEquippedEffectsCache',
  bogazDosyasi: 'src/features/lfa/lfa.service.ts',
  cagiranlar: [
    'src/features/user/item/user.item.service.ts',
    'src/features/v3-badge/badge.service.ts',
  ] as readonly string[],
  /**
   * Ölçülmüş çağrı sayısı (import satırları hariç, `grep -n`).
   * 2026-10-08 (KARAR 67, dal `sk-u1u5-ekonomi`): `user.item.service.ts`te
   * envanter kavşakları (transfer · tüketim · kazanım) tek yardımcıdan
   * (`envanterDegisti`) boğazı çağırır → o dosyada 3 (equip · unequip ·
   * yardımcı), `badge.service.ts`te 2 = **5**.
   */
  cagriSayisi: 5,
  kapatmaMaliyeti: 'tek boğazda bir işaret (arma → KUSANIM_DEGISTI)',
  nedenBuTurdaDegil:
    'Boğaz bir SERVİS dosyasıdır; bu kalem içerik bildirimidir. Kod, içerik ' +
    'kapandıktan sonra yazılır.',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 5. MALİYET — kim ödüyor, ne kadar, kaç kere
// ═══════════════════════════════════════════════════════════════════════════

/**
 * 🔴 ARMASIZ OYUNCU HİÇBİR ŞEY ÖDEMEZ. Pencere yalnız arma anahtarı VARSA
 * açılır; anahtar Redis'te yoksa hiçbir sorgu doğmaz. Bu, "ölçülmeden maliyet
 * eklenmez" kuralının sunucu eksenindeki karşılığıdır: maliyet tüm nüfusa
 * değil, YALNIZ o maliyeti kendi eliyle isteyen oyuncuya düşer.
 */
export const MALIYET = {
  /** Arma yoksa: sıfır. Redis GET zaten pencere kapanışında bir kez. */
  armasizSorgu: 0,
  /** Armalı döngü başına ek sayım sorgusu (açılış + kapanış). */
  armaliSorgu: 2,
  /** Tap yoluna eklenen BEKLEME. */
  tapYolundaBeklemeMs: 0,
  /** Kaç kere: Omegatsu başına 1 döngü (fazın kendisi 3700 ms). */
  dongudeKere: 1,
  dayanak:
    'getEquippedItemEffects DB bandı dosyanın kendi ölçümünde 30-60 ms ' +
    "(PASS 31 notu); bu yüzden açılış ucu await EDİLMEZ.",
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 6. SAF YASA — pencere okunur mu, hüküm yazılır mı
// ═══════════════════════════════════════════════════════════════════════════

export interface PencereOkumasi {
  /** Arma anahtarı bulundu mu (oyuncu yemini KENDİ kurdu mu). */
  armaVar: boolean;
  /** Zincir gerçekten kapandı mı (kapanış ucu koştu mu). */
  zincirKapandi: boolean;
  /** Açılış ucunun sonucu. */
  acilis: KusanimGoruntusu | null;
  /** Kapanış ucunun sonucu. */
  kapanis: KusanimGoruntusu | null;
  /** Uçlar arasında kuşanım değişti mi (ORTA UÇ boğazı işaretlerse). */
  ortaUcKirildi: boolean;
}

export type PencereSonucu =
  | { okundu: true; hukum: 'TUTULDU'; centik: typeof CENTIK_DEGERI }
  | { okundu: true; hukum: 'TUTULMADI'; sebep: OkunmamaSebebi }
  | { okundu: false; sebep: OkunmamaSebebi };

export type OkunmamaSebebi =
  | 'ARMA_YOK'
  | 'ZINCIR_KAPANMADI'
  | 'UC_EKSIK'
  | 'ACILISTA_KUSANILI'
  | 'KAPANISTA_KUSANILI'
  | 'ORTA_UC_KIRILDI';

const bos = (g: KusanimGoruntusu): boolean =>
  g.kusanilanSayisi === 0 && g.rozetPasifi === null;

/**
 * ⚠ SIRA KEYFİ DEĞİL: önce oyuncunun KENDİ beyanı (arma), sonra okunacak bir
 * şey olup olmadığı (zincir + uçlar), en sonda hüküm. Olmayan bir pencere
 * hakkında "tutuldu mu" diye sormak, olmayan şeye hüküm vermektir.
 *
 * ⚠ VE HİÇBİR DAL SESSİZ DEĞİL: her `false` bir SEBEP taşır. Susmak bir
 *   kayıptır — oyuncu "niye saymadı" sorusunu kendi kendine yanlış cevaplar.
 */
export function pencereyiOku(o: PencereOkumasi): PencereSonucu {
  if (!o.armaVar) return { okundu: false, sebep: 'ARMA_YOK' };
  if (!o.zincirKapandi) return { okundu: false, sebep: 'ZINCIR_KAPANMADI' };
  if (o.acilis === null || o.kapanis === null) {
    return { okundu: false, sebep: 'UC_EKSIK' };
  }
  if (o.ortaUcKirildi) {
    return { okundu: true, hukum: 'TUTULMADI', sebep: 'ORTA_UC_KIRILDI' };
  }
  if (!bos(o.acilis)) {
    return { okundu: true, hukum: 'TUTULMADI', sebep: 'ACILISTA_KUSANILI' };
  }
  if (!bos(o.kapanis)) {
    return { okundu: true, hukum: 'TUTULMADI', sebep: 'KAPANISTA_KUSANILI' };
  }
  return { okundu: true, hukum: 'TUTULDU', centik: CENTIK_DEGERI };
}

/** Okumanın sonu — armanın tüketilip tüketilmeyeceğini bu belirler. */
export function armaSonu(sonuc: PencereSonucu): ArmaSonu {
  if (!sonuc.okundu) {
    return sonuc.sebep === 'ZINCIR_KAPANMADI' ? 'ZINCIR_KAPANMADI' : 'OKUNAMADI';
  }
  if (sonuc.hukum === 'TUTULMADI' && sonuc.sebep === 'ORTA_UC_KIRILDI') {
    return 'KUSANIM_DEGISTI';
  }
  return 'HUKUM_YAZILDI';
}

// ═══════════════════════════════════════════════════════════════════════════
// 7. ÖLÇÜM NOTU — kapıya giden, hüküm VERMEYEN bir sayı
// ═══════════════════════════════════════════════════════════════════════════

/**
 * ⚠ BU DOSYA HÜKÜM VERMEZ. Ağırlık adaylarının hükmü `agirlik-kapisi`
 * dosyasındadır (tek gerçek kaynak). Burada YALNIZ o kapının elinde
 * olmayan bir ÖLÇÜM kaydedilir — kapı bir sonraki turda okusun diye.
 *
 * `heldRate` (TUTULAN TEMPO) kapıdan YASA-3 ile düşmüştü: "tavanın tabanı
 * yok". Bu turda ikinci ve DAHA SERT bir sebep ölçüldü:
 *
 *   Tavan adayı `BIYOLOJIK_TAVAN_TEK_PARMAK = 35` (lfa.redis.ts).
 *   Canlı `peak_aps` değerleri: **6 ve 11** (aynı dosyanın kendi kanıtı,
 *   The Reader'ın iki hesabı).
 *   ⇒ Tavan, canlı nüfusun zirvesinin ÜÇ KATININ üzerinde. Yani kısıt
 *     KİMSEYİ BAĞLAMIYOR: taban yazılsa bile yemin, hiçbir davranış
 *     değiştirmeden tutulurdu.
 *
 * "Bağlamayan kısıt" bir zorluk değildir; zorluk sahte olamaz.
 */
export const OLCUM_NOTU = {
  aday: 'heldRate',
  hukmunAdresi: 'src/content/agirlik-kapisi/agirlik-kapisi.icerik.ts',
  tavanAdayi: 35,
  canliZirveler: [6, 11] as readonly number[],
  kaynak: 'src/features/lfa/lfa.redis.ts',
  sonuc: 'BAGLAMAYAN_KISIT',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 8. METİNLER — EN kanonik, TR paritesi
// ═══════════════════════════════════════════════════════════════════════════

export type MetinRolu =
  | 'AD'
  | 'ARMA_SATIRI'
  | 'ARMALI'
  | 'LORE'
  | 'MANTRA'
  | 'BOS_DURUM';

export interface IcerikParcasi {
  kimlik: string;
  rol: MetinRolu;
  enMetin: string;
  /** TR paritesi. `null` YALNIZ doktrin damgası/mantra için ([K] istisnası). */
  trMetin: string | null;
  kanal: KazanimKanali;
  /** Görsel token. brandGold YALNIZ KAZANILANA (çentik/mantra). */
  token: string;
  satilir: false;
}

export const METINLER: readonly IcerikParcasi[] = [
  {
    kimlik: 'ad',
    rol: 'AD',
    enMetin: 'THE VOW WINDOW',
    trMetin: 'YEMİN PENCERESİ',
    kanal: 'LFA_COMBO',
    token: 'brandMuted',
    satilir: false,
  },
  {
    kimlik: 'armaSatiri',
    rol: 'ARMA_SATIRI',
    enMetin: 'Say it before the chain. The chain is the witness.',
    trMetin: 'Zincirden önce söyle. Tanık zincirin kendisi.',
    kanal: 'LFA_COMBO',
    token: 'brandMuted',
    satilir: false,
  },
  {
    kimlik: 'armali',
    rol: 'ARMALI',
    enMetin: 'Set. Your next chain will be read at both ends.',
    trMetin: 'Kuruldu. Sıradaki zincirin iki ucundan okunacak.',
    kanal: 'LFA_COMBO',
    token: 'brandMuted',
    satilir: false,
  },
  {
    kimlik: 'lore',
    rol: 'LORE',
    enMetin:
      'A promise made after the fact is not a promise, it is a story. So the ' +
      'window opens before you touch anything and closes when the chain ' +
      'closes — and both ends are read, because one end can be arranged. ' +
      'Nothing you type enters this record. Only what the server watched.',
    trMetin:
      'Sonradan verilen söz söz değil, anlatıdır. Bu yüzden pencere sen ' +
      'hiçbir şeye dokunmadan açılır ve zincir kapanınca kapanır — ve iki ' +
      'ucundan birden okunur, çünkü tek uç ayarlanabilir. Bu kayda yazdığın ' +
      'hiçbir şey girmez. Yalnız sunucunun gördüğü girer.',
    kanal: 'LFA_COMBO',
    token: 'brandMuted',
    satilir: false,
  },
  {
    // [K] — doktrin damgası, ÇEVRİLMEZ. Emsal: NOT YET · DAY ONE mantraları.
    kimlik: 'mantra',
    rol: 'MANTRA',
    enMetin: 'SAY IT FIRST, OR IT DOES NOT COUNT.',
    trMetin: null,
    kanal: 'LFA_COMBO',
    token: 'brandGold',
    satilir: false,
  },
  {
    kimlik: 'bosDurum',
    rol: 'BOS_DURUM',
    // ZeroLaw.notYet dili — teselli değil, dürüst hâl.
    enMetin: 'NOT YET — there is nothing here you could put down.',
    trMetin: 'HENÜZ DEĞİL — burada bırakabileceğin bir şey yok.',
    kanal: 'LFA_COMBO',
    token: 'brandMuted',
    satilir: false,
  },
];

/**
 * SEBEP METİNLERİ — sessiz dal YOKTUR. Hiçbiri sakinleştirme dili kullanmaz;
 * hepsi ÖLÇÜYÜ söyler, ölçünün KENDİSİNİ değil.
 */
export const SEBEP_METNI: Record<OkunmamaSebebi, { en: string; tr: string }> = {
  ARMA_YOK: {
    en: 'No vow was set before this chain. Nothing was read.',
    tr: 'Bu zincirden önce kurulmuş bir yemin yok. Hiçbir şey okunmadı.',
  },
  ZINCIR_KAPANMADI: {
    en: 'The chain did not close. Your vow is still set.',
    tr: 'Zincir kapanmadı. Yeminin hâlâ kurulu.',
  },
  UC_EKSIK: {
    en: 'One end of the window could not be read. Nothing is claimed.',
    tr: 'Pencerenin bir ucu okunamadı. Hiçbir şey iddia edilmiyor.',
  },
  ACILISTA_KUSANILI: {
    en: 'You were carrying when the window opened.',
    tr: 'Pencere açılırken kuşanılıydın.',
  },
  KAPANISTA_KUSANILI: {
    en: 'You were carrying when the chain closed.',
    tr: 'Zincir kapanırken kuşanılıydın.',
  },
  ORTA_UC_KIRILDI: {
    en: 'Gear changed inside the window. The two ends no longer describe one run.',
    tr: 'Pencerenin içinde teçhizat değişti. İki uç artık tek bir koşuyu anlatmıyor.',
  },
};

// ═══════════════════════════════════════════════════════════════════════════
// 9. HAREKET — ÖLÇÜLMEMİŞ MALİYET EKLENMEZ
// ═══════════════════════════════════════════════════════════════════════════

/**
 * (a) KARE BÜTÇESİ: ÖLÇÜLMEDİ ⇒ ms UYDURULMAZ (`kareButcesiMs: null`,
 *     `durum: PARK-OLCUM`). Yayına yalnız PROPERTY_ONLY sınıfı girer: yeni
 *     görünüm YOK, yeni çizim katmanı YOK, layout geçersizleştirmesi YOK,
 *     blur/shadow/Canvas YOK. Ekranda ZATEN duran arma satırının ZATEN var
 *     olan iki özelliği (opacity + foregroundColor) enterpolasyona girer.
 *     Yeni bir maliyet SINIFI açılmadığı için yasak ihlal edilmez; bir MS
 *     SAYISI da uydurulmaz.
 * (b) REDUCE MOTION: `RDLMotion.honest(..., travel: false)` — yol alan
 *     hareket YOK; kapalıyken de AYNI geçiş kalır, yalnız anlıktır.
 *     Dürüst hâl BOŞLUK DEĞİLDİR: arma satırı yerinde durur, "Set." cümlesi
 *     görünür, yalnız renk/opaklık SNAP eder.
 * (c) YAŞAM DÖNGÜSÜ: `repeatForever` YOK ⇒ durdurulacak döngü yok;
 *     `onDisappear` gerektiren bir kalem DOĞMAZ. (Kural yine de yazılı:
 *     bu hatta repeatForever doğarsa onDisappear + disablesAnimations ZORUNLU.)
 * (d) KUTLAMA YOK: pencerenin kapanışı bir kazanım ANI değil bir KAYIT anıdır;
 *     çentik zaten kardeş hattın sicil satırıdır. Kutlama TETİKLERİ bu turda
 *     BAŞKA BİR AJANDA (çakışma listesi) — izole ses/overlay "celebration
 *     routing" yasasını kırardı (achievement host kanon).
 */
export const HAREKET = {
  olay: 'arma satırının durum değişimi (kurulu ↔ kurulu değil)',
  kapi: 'RDLMotion.honest',
  token: 'RDLMotion.state',
  travel: false,
  sinif: 'PROPERTY_ONLY' as const,
  animeEdilenOzellikler: ['opacity', 'foregroundColor'] as const,
  yeniCizimKatmani: 0,
  olculdu: false,
  durum: 'PARK-OLCUM' as const,
  kareButcesiMs: null as number | null,
  kareButcesiGerekce:
    'Ana iş parçacığı tabanı (8.33 ms bütçe, 120Hz ProMotion, iPhone Air) bu ' +
    'turda ÖLÇÜLMEDİ. Ölçülmemiş maliyet EKLENMEZ; bu yüzden ms yazılmaz ve ' +
    'hareket yeni maliyet sınıfı açmayan tek sınıfta bırakılır.',
  repeatForever: false,
  onDisappearGerekli: false,
  reduceMotionHali:
    'Satır YERİNDE KALIR ve "Set." cümlesi GÖRÜNÜR; yalnız geçiş anlıktır ' +
    '(SNAP). Gizleme/boşluk YOK — dürüst hâl, eksik hâl değildir.',
  kutlama: 'YOK',
  hamAnimasyonYasak: 'withAnimation(.easeInOut(duration:)) — Reduce Motion kapısını atlar',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 10. YÜZEY — nereye düşer, kaç dokunuş, boş durumu ne der
// ═══════════════════════════════════════════════════════════════════════════

/**
 * 🔴 ARMA LFA EKRANINDA DEĞİL. Sistem LFA'nın ETRAFINA kurulur, İÇİNE değil:
 * tap zone'a yeni jest/öğe ASLA (iki revert geçmişi). Arma, ödül yüzeyinin —
 * günlük görev panosunun — bir satırıdır; LFA ekranı yalnız SALT-OKUR bir
 * durum şeridi gösterir (dokunulamaz, jest taşımaz).
 */
export interface Dokunus {
  sira: number;
  ne: string;
  hedefPt: number;
  voiceOverRolu: 'DUGME' | 'METIN';
  etiketEN: string;
  etiketTR: string;
}

export const YUZEY = {
  armaYuzeyi: 'günlük görev panosu (quest) — ödül yüzeyiyle AYNI yer',
  okumaYuzeyi: 'zincir kapanış kartı — kardeş hattın çentik satırı',
  lfaEkraninda: 'SALT-OKUR durum şeridi; jest YOK, dokunulamaz',
  tapZoneSembolu: 0,
} as const;

/** Ana ekrandan armaya: İKİ dokunuş. Seviye kadranı YOK (bkz. KOPYALANMAYACAKLAR). */
export const DOKUNUSLAR: readonly Dokunus[] = [
  {
    sira: 1,
    ne: 'Görevler panosunu aç',
    hedefPt: 44,
    voiceOverRolu: 'DUGME',
    etiketEN: 'Quests',
    etiketTR: 'Görevler',
  },
  {
    sira: 2,
    ne: 'Yemin satırını kur (arm)',
    hedefPt: 44,
    voiceOverRolu: 'DUGME',
    etiketEN: 'Set vow: bare chain',
    etiketTR: 'Yemini kur: çıplak zincir',
  },
];

export const DOKUNUS_SAYISI = 2 as const;
export const MIN_HEDEF_PT = 44 as const;

/**
 * BOŞ DURUM — sessiz değil. İki ayrı boşluk vardır ve İKİSİ DE cümle taşır:
 *  · Verecek şeyi olmayan oyuncu → `bosDurum` ("NOT YET …")
 *  · Arma kurulmamış zincir      → `SEBEP_METNI.ARMA_YOK`
 */
export const BOS_DURUM_METNI = 'bosDurum' as const;

/**
 * 🔴 KAZANILAN ≠ SATIN ALINAN. Bu hatta satılan HİÇBİR ŞEY yok, ama ayrım
 * yine de token'la çakılır: brandGold YALNIZ kazanılmışa (mantra + çentik).
 * Arma satırının kendisi bir kazanım DEĞİLDİR — nötr kalır.
 */
export const ALTIN_TASIYAN_ROLLER: readonly MetinRolu[] = ['MANTRA'] as const;
export const SATILAN_OGE_SAYISI = 0 as const;

// ═══════════════════════════════════════════════════════════════════════════
// 11. PARK — kapalı kapıların GEREKÇESİ (sebepsiz park YOK)
// ═══════════════════════════════════════════════════════════════════════════

export interface ParkKalemi {
  kimlik: string;
  ne: string;
  /** Niye bu turda inmedi — ÖLÇÜLMÜŞ sebep, "zaman yoktu" DEĞİL. */
  sebep: string;
}

export const PARK: readonly ParkKalemi[] = [
  {
    kimlik: 'ortaUcKancasi',
    ne: 'Uçlar arasında kuşanım değişirse armayı düşüren işaret.',
    sebep:
      'Boğaz ÖLÇÜLDÜ ve TEKİL (invalidateEquippedEffectsCache); maliyet bir ' +
      'işarettir. Ama boğaz bir SERVİS dosyasıdır ve bu kalem bir İÇERİK ' +
      'bildirimidir — kod, içerik kapandıktan sonra yazılır. Delik İLAN ' +
      'EDİLDİ (ORTA_UC), gizlenmedi.',
  },
  {
    kimlik: 'ikinciYemin',
    ne: 'Pencereye ikinci bir yemin (tempo/derinlik) eklemek.',
    sebep:
      'Kapı YASA-3 taban ister; canlı taban YOK (peak_aps zirveleri 6 ve 11, ' +
      'n=2 — dağılım değil). Üstelik bu turda ikinci bir ölüm belgesi ' +
      'ölçüldü: tavan 35, canlı zirvenin üç katı ⇒ BAĞLAMAYAN KISIT. Eşik ' +
      'uydurulmaz; gerçek faz tap dağılımı ölçülene kadar kapalı.',
  },
  {
    kimlik: 'iosYuzeyDosyasi',
    ne: 'iOS tarafında arma satırının Swift yüzeyi + .strings çiftleri.',
    sebep:
      'Kardeş hattın iOS paketi (ContentPacks/ciplak-zincir) ZATEN inmiş ve ' +
      'yüzey nöbeti (ciplak-zincir-yuzey-nobet) o dosyaları çiviliyor. Arma ' +
      'satırı o paketin BİR SATIRIDIR; ayrı bir paket açmak aynı yüzeyin ' +
      'ikinci kopyasını doğururdu. Sunucu kanonu burada kapandı; iOS satırı ' +
      'kardeş pakete EKLENİR (yeni paket DEĞİL).',
  },
  {
    kimlik: 'kareButcesi',
    ne: 'Arma satırı geçişinin ms cinsinden kare bütçesi.',
    sebep:
      'PARK-OLCUM: ana iş parçacığı tabanı bu turda ölçülmedi. Ölçülmemiş ' +
      'maliyet EKLENMEZ — depo aynı kararı üç ayrı kalemde verdi. Hareket ' +
      'yeni maliyet sınıfı açmayan PROPERTY_ONLY sınıfında bırakıldı.',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 12. KOPYALANMAYACAKLAR — neyi ALMADIK ve NİYE
// ═══════════════════════════════════════════════════════════════════════════

export interface Kopyalanmayan {
  ne: string;
  niye: string;
}

export const KOPYALANMAYACAKLAR: readonly Kopyalanmayan[] = [
  {
    ne: 'Referansın "−/+ ile ceza SEVİYESİ" kadranı ve seviyeye bağlı ödül.',
    niye:
      'İki kez düşer: (a) sayısal ceza merdiveni TME\'nin "SAYMA YOK" ' +
      'kuralını çiğner — kardeş bildirim bunu ZATEN hükme bağladı, çentik ' +
      '0→1\'dir; (b) seviyeye bağlı ödül zorluğu bir ÜRÜNE çevirir ve ' +
      '"skor satın alınamaz" ile "zorluk satılamaz" yasalarını birden kırar.',
  },
  {
    ne: 'Referansın sayısal savaş modifier\'ları (dost birimin ATK\'sını düşüren kısıtlar).',
    niye:
      'LFA mekaniği DONUK: combo/drop/tier/sıralama/quantum/pasif ' +
      'formüllerine dokunulmaz. Bizim yemin, oyuncunun KENDİ kullandığı ' +
      'kaynağa dair bir beyandır; motora sıfır temas — pencere LFA\'nın ' +
      'ETRAFINDA yaşar. Ekonomik etki dört alanda da SIFIRDIR.',
  },
  {
    ne: '"Zorluğu düşür, aynı ödülü al" (Modify Challenge) ve zorluğu atlatan jeton/telafi.',
    niye:
      'Zorluk gizlenemez ve SATILAMAZ (T10: zorluk gece bekçisidir). ' +
      'Erteleme kolaylığı da satılmaz — streak freeze / telafi jetonu YOK.',
  },
  {
    ne: 'İstemcinin "kısıtlı oynadım" beyanını kabul eden bir uç.',
    niye:
      'TME route mührü herhangi bir attestation ucunu KALICI OLARAK ' +
      'yasaklar; her girdi sunucunun kendi yazdığı satırdan doğar. ' +
      'Doğrulanmamış zorluk SAHTE zorluktur.',
  },
  {
    ne: 'Referansın özel isimleri (karakter · şehir · hamle · ikonografi).',
    niye:
      'IP asla alınmaz; alınan şey MEKANİZMA ve İLKE. Emsal: LFA Laser — ' +
      'authentic uyarlama, kopyalama değil.',
  },
];
