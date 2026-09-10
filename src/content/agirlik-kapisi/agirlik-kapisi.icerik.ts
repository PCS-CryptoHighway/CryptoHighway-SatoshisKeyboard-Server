/**
 * ═══════════════════════════════════════════════════════════════════════════
 * AĞIRLIK KAPISI — THE WEIGHT GATE · İÇERİK BİLDİRİMİ (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ BU DOSYA BİR SERVİS DEĞİLDİR. Route yok · Prisma yazımı yok · socket yok ·
 *   LFA'ya tek satır dokunuş yok. İÇERİK + KURAL + SAF YASA bildirir; nöbeti
 *   `tests/icerik/agirlik-kapisi-nobet.test.ts`.
 *
 * ═══ NİYE BU DOSYA VAR — VE NİYE İKİNCİ BİR YEMİN DEĞİL ════════════════════
 * Bu turda "beyan edilen ceza" hattının BİRİNCİ yemini ZATEN indi:
 * `src/content/ciplak-zincir/ciplak-zincir.icerik.ts` (BARE CHAIN). O dosya
 * bir yemini geçirdi, ikisini ÖLÇÜMLE reddetti ve reddin gerekçesini yazdı.
 *
 * Aynı hatta İKİNCİ BİR YEMİN ARANDI ve iki aday da ÖLÇÜMLE DÜŞTÜ (aşağıda,
 * mekanizmalarıyla). Düşen adayı yine de yazmak "kanalsız içerik" olurdu;
 * hattı ikinci bir kopyayla tekrarlamak ise bu deponun defalarca ödediği
 * kusur sınıfıdır (aynı gerçeğin iki kopyası). Geriye tek dürüst üretim kaldı:
 *
 *   **Yeminin kendisi değil, YEMİNİ TARTAN KAPI.**
 *
 * Kapı beş ADLI yasadır. Her yeni "daha az yaparak kanıtla" önerisi bu
 * kapıdan geçer; geçemeyen öneri ÜRETİLMEZ ve oyuncuya SEBEBİYLE kapanır.
 * Yasalar bir yorum değil bir FONKSİYONDUR (`agirligiTart`): yorum kusuru
 * ANLATIR, kapı KAPATIR.
 *
 * ═══ 🔴 İKİ ÖLÇÜM — İKİ ÖLÜM BELGESİ ═══════════════════════════════════════
 *
 * ① İNCE ZİNCİR (consumed_combo tavanı) — "ULTI'yi az combo ile at."
 *    `LFA_CONFIG.DECAY_WINDOW_MS` = 1900 ve **`src/` içinde HİÇBİR ÇAĞRISI
 *    YOKTUR** (lfa-freeze nöbetinin kendi ölçümü de bunu yazıyor). Yani combo
 *    sunucuda ÇÜRÜMEZ: Ultimate yakana kadar tekdüze artar. Omegatsu fazında
 *    ise her tap combo'yu `phaseBaseMul × streakMul × omegatsuItemMul` ile
 *    çarparak ekler. Sonuç: bir fazı GERÇEKTEN oynayan oyuncunun bir sonraki
 *    `consumed_combo` değeri zorunlu olarak BÜYÜKTÜR. Mutlak bir tavanı
 *    tutmanın tek yolu FAZI HİÇ OYNAMAMAKTIR — yani yeminin başarı koşulu,
 *    kanıtını doğuran etkinliği yok eder. (Kardeş dosyanın "ULTI YOK"
 *    reddiyle AYNI SINIF, BAŞKA MEKANİZMA.)
 *
 * ② TUTULAN TEMPO (peak_aps tavanı) — "zirvemi tek parmağın bandında tut."
 *    `peak_aps` Omegatsu tetiklendiği an **0'a döner** ve YALNIZ faz
 *    süresince güncellenir. Dolayısıyla faz boyunca HİÇ dokunmayan oyuncunun
 *    `peak_aps` değeri 0'dır ve 0 HER tavanın altındadır: yemin HİÇBİR ŞEY
 *    YAPMADAN tutulur. Kurtarmanın tek yolu bir TABAN (asgari çaba) yazmaktı;
 *    canlı hiçbir sabit o tabanı vermiyor, elle yazılan taban ise UYDURMA
 *    EŞİKTİR. ⇒ Bu ölümden bir YASA doğdu: **tavanın tabanı yoksa yemin
 *    bedavadır.**
 *
 * ═══ AD ════════════════════════════════════════════════════════════════════
 * "THE STANDING / DURUŞ" (tme.service `creditStandProof`) ve "THE OATH"
 * (iOS onboarding töreni) TUTULMUŞ adlardır — kardeş dosya ikisini de
 * ölçtü. "SINAV" da tutulmuştur: `kavsak.katalog.ts` sezon çatalının gişe
 * sınavı. Ve "PUAN/SCORE" alınmaz: sıralamanın çiğ skoru zaten o adı
 * taşıyor, ikinci bir skor "skor satın alınamaz" sorusunu davet eder.
 * ⇒ Kanonik ad **THE WEIGHT GATE**; iki depoda da sıfır çakışma (ölçüldü).
 */

// ⚠ KASITLI BAĞ (kopya DEĞİL): kanal sözlüğü, görsel dil token'ları ve yasak
//   sözlükler bu depoda TEK yerde yaşar. İkinci bir kopya açmak "aynı
//   gerçeğin iki kopyası" olurdu. Kaynak dosya değişirse bu bağ DERLEME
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
  YEMINLER,
  type KazanimKanali,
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
  YEMINLER,
};
export type { KazanimKanali };

/** Kapı, kardeş yeminle AYNI kanalda yaşar: LFA combo — Omegatsu zinciri. */
export const KANAL: KazanimKanali = 'LFA_COMBO';

/** Kardeş bildirim — tekil gerçeğin adresi. Kapı onu TEKRAR ETMEZ, ANAR. */
export const KARDES_BILDIRIM =
  'src/content/ciplak-zincir/ciplak-zincir.icerik.ts' as const;

// ═══════════════════════════════════════════════════════════════════════════
// 1. ÇAPALAR — sembolle, satırla değil (satır kayar, sembol kalır)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * `metin` rolü NİYE VAR: bu kapının dayanaklarının bir kısmı bir TS sembolü
 * değil, Redis alan ADIDIR (`peak_aps`, `consumed_combo`). Onları
 * "tanım/çağrı" diye aramak yanlış soru olurdu; doğru soru "yorumlar
 * ayıklandıktan sonra kodun içinde geçiyor mu"dur.
 */
export type CapaRolu = 'tanim' | 'cagri' | 'metin';

export interface Capa {
  /** Depo köküne göre yol. `ios` deposu ayrı köktedir. */
  depo: 'sunucu' | 'ios';
  dosya: string;
  sembol: string;
  rol: CapaRolu;
  /** Bu çapa NEYİ kanıtlıyor — boş olamaz. */
  kanit: string;
}

// ═══════════════════════════════════════════════════════════════════════════
// 2. KAPININ BEŞ YASASI — sıralı, adlı, saf
// ═══════════════════════════════════════════════════════════════════════════

export type YasaKodu =
  | 'OLCU_SUNUCUNUN'
  | 'KANITINI_YOK_ETMEZ'
  | 'TAVANIN_TABANI'
  | 'BEDAVA_ROZET_YOK'
  | 'TEK_OKUMA_KOR';

export interface KapiYasasi {
  kod: YasaKodu;
  /** Sıra ÖNEMLİDİR: aday İLK takıldığı yasada durur. */
  sira: number;
  adEN: string;
  adTR: string;
  /** Yasanın cümlesi — EN kanonik. */
  cumleEN: string;
  cumleTR: string;
  /** Yasayı DOĞURAN ölçüm. "Böyle olsun" değil, "böyle ölçüldü". */
  mekanizma: string;
  capalar: readonly Capa[];
}

export const KAPI_YASALARI: readonly KapiYasasi[] = [
  {
    kod: 'OLCU_SUNUCUNUN',
    sira: 1,
    adEN: 'THE MEASURE IS THE SERVER’S',
    adTR: 'ÖLÇÜ SUNUCUNUNDUR',
    cumleEN:
      'A vow is weighed only by a line the server wrote itself. Saying you did it is not doing it.',
    cumleTR:
      'Bir yemin yalnız sunucunun kendi yazdığı satırla tartılır. "Yaptım" demek yapmak değildir.',
    mekanizma:
      'LFA yükü YALNIZ iki alan taşır (LFActionPayloadSchema: action + ' +
      'timestamp). Parmak sayısı, dokunuş kimliği, "kısıtlı oynadım" beyanı ' +
      'için hiçbir alan YOKTUR ve açılamaz: TME route mührü herhangi bir ' +
      'attestation ucunu KALICI OLARAK yasaklar. Ayırt etmek için tap ' +
      'zone\'a yeni jest/telemetri gerekirdi — iki revert geçmişli yasak.',
    capalar: [
      {
        depo: 'sunucu',
        dosya: 'src/features/lfa/lfa.types.ts',
        sembol: 'LFActionPayloadSchema',
        rol: 'tanim',
        kanit: 'İstemciden gelen yükün TAM yüzeyi — iki alan.',
      },
      {
        // 2026-09-11: çapa `tme.route.ts` başlığındaki YORUMA bakıyordu; yorum
        // kanıt değildir (belge kodu taklit eder) ve nöbet onu haklı olarak
        // düşürüyordu. Mühür CANLI bir testte yaşar: `POST /tme/hold` 404.
        depo: 'sunucu',
        dosya: 'tests/tme/tme.route.test.ts',
        sembol: 'YAZMA UCU YOK',
        rol: 'metin',
        kanit: 'Attestation ucu kalıcı olarak yasak — mühür canlı testte: POST /tme/hold 404.',
      },
    ],
  },
  {
    kod: 'KANITINI_YOK_ETMEZ',
    sira: 2,
    adEN: 'IT DOES NOT EAT ITS OWN PROOF',
    adTR: 'KENDİ KANITINI YEMEZ',
    cumleEN:
      'If keeping the vow means the chain is never really played, the vow destroyed the very thing that proves it.',
    cumleTR:
      'Yemini tutmak zincirin gerçekten oynanmaması demekse, yemin kendini kanıtlayan şeyi yok etmiştir.',
    mekanizma:
      'Combo sunucuda ÇÜRÜMEZ: DECAY_WINDOW_MS tanımlıdır ama src/ içinde ' +
      'hiçbir çağrısı yoktur; combo yalnız Ultimate ile düşer. Omegatsu ' +
      'fazında ise her tap combo\'yu faz çarpanıyla ekler (applyComboBonus ' +
      'girdisi consumed_combo). Dolayısıyla fazı oynayan oyuncunun bir ' +
      'sonraki consumed_combo değeri ZORUNLU OLARAK büyür; mutlak bir combo ' +
      'tavanını tutmanın tek yolu fazı hiç oynamamaktır.',
    capalar: [
      {
        depo: 'sunucu',
        dosya: 'src/features/lfa/lfa.config.ts',
        sembol: 'DECAY_WINDOW_MS',
        // 2026-09-11: `tanim` DEĞİL — sembol `LFA_CONFIG` nesnesinin bir ANAHTARI
        // (`DECAY_WINDOW_MS: 1900`), bağımsız bir bildirim değil; nöbetin tanım
        // deseni (function/const/let…) onu haklı olarak bulamıyordu.
        rol: 'metin',
        kanit: 'LFA_CONFIG anahtarı burada; ÇAĞRISI hiçbir yerde yok (YASA-K4 tarar).',
      },
      {
        depo: 'sunucu',
        dosya: 'src/features/lfa/lfa.waterfall.ts',
        sembol: 'applyComboBonus',
        rol: 'tanim',
        kanit: 'Drop oranını consumed_combo ile büyüten canlı formül.',
      },
      {
        depo: 'sunucu',
        dosya: 'src/features/lfa/lfa.redis.ts',
        sembol: 'consumed_combo',
        rol: 'metin',
        kanit: 'Ultimate anında yazılan tek gerçek kaynak.',
      },
    ],
  },
  {
    kod: 'TAVANIN_TABANI',
    sira: 3,
    adEN: 'A CEILING NEEDS A FLOOR',
    adTR: 'TAVANIN TABANI OLMALI',
    cumleEN:
      'A vow to do less must not be winnable by doing nothing. Without a floor it is a free badge, and a free badge is fake difficulty.',
    cumleTR:
      'Daha az yapma yemini, hiçbir şey yapmayarak kazanılabiliyorsa yemin değildir. Tabansız tavan bedava bir rozettir; bedava rozet sahte zorluktur.',
    mekanizma:
      'peak_aps Omegatsu tetiklendiği an 0\'a döner ve YALNIZ faz süresince ' +
      'güncellenir. Faz boyunca hiç dokunmayan oyuncunun değeri 0\'dır ve 0 ' +
      'her tavanın altındadır. Tabanı verecek canlı bir sabit YOK: elle ' +
      'yazılan taban uydurma eşiktir (eşik uydurulmaz). Taban ancak gerçek ' +
      'faz tap dağılımı ÖLÇÜLÜNCE türetilebilir — bkz. PARK.',
    capalar: [
      {
        depo: 'sunucu',
        dosya: 'src/features/lfa/lfa.redis.ts',
        sembol: 'peak_aps',
        rol: 'metin',
        kanit: 'Alanın kendisi — tetikte sıfırlanır, fazda güncellenir.',
      },
      {
        depo: 'sunucu',
        dosya: 'src/features/lfa/lfa.redis.ts',
        sembol: 'BIYOLOJIK_TAVAN_TEK_PARMAK',
        rol: 'tanim',
        kanit:
          'Tek parmağın canlı bandı — bir TAVAN adayı var, TABAN adayı yok.',
      },
    ],
  },
  {
    kod: 'BEDAVA_ROZET_YOK',
    sira: 4,
    adEN: 'NOTHING TO GIVE, NOTHING TO PROVE',
    adTR: 'VERECEK ŞEYİ OLMAYANA YEMİN YOK',
    cumleEN:
      'A vow is offered only to a player whose own record proves they could break it.',
    cumleTR:
      'Yemin, yalnız kendi kaydı onu kırabileceğini gösteren oyuncuya açılır.',
    mekanizma:
      'Kuşanılabilir hiçbir şeyi olmayan oyuncuya "boş oyna" yemini BEDAVA ' +
      'bir rozettir. Kapı bu yüzden oyuncunun KENDİ yazılı kaydını ister: ' +
      'kuşanım için getEquippedItemEffects\'in okuduğu iki tablo, tempo/combo ' +
      'için REKOR_ANAHTARLARI kapalı kümesindeki yüksek-su işaretleri. ' +
      'Kaydı olmayan oyuncuya satır GÖSTERİLMEZ — vaat de edilmez.',
    capalar: [
      {
        depo: 'sunucu',
        dosya: 'src/features/lfa/lfa.service.ts',
        sembol: 'getEquippedItemEffects',
        rol: 'tanim',
        kanit: "userItemEquipment{gameSlug:'lfa'} + userBadge{slot:1}.",
      },
      {
        depo: 'sunucu',
        dosya: 'src/features/user/user-record.service.ts',
        sembol: 'REKOR_ANAHTARLARI',
        rol: 'tanim',
        kanit: 'lfa.peakCombo · lfa.bestScore — kalıcı, sunucu yazar.',
      },
    ],
  },
  {
    kod: 'TEK_OKUMA_KOR',
    sira: 5,
    adEN: 'ONE READ IS BLIND',
    adTR: 'TEK OKUMA KÖRDÜR',
    cumleEN:
      'Absence across a window cannot be proved by a single look at the end. Two ends, or no claim.',
    cumleTR:
      'Bir pencere boyunca YOKLUK, sonuna tek bakışla kanıtlanamaz. Ya iki uç okunur ya iddia edilmez.',
    mekanizma:
      'UserItemEquipment yalnız createdAt taşır (updatedAt YOK) ve kuşanım ' +
      'sökülünce SATIR SİLİNİR. Yani kapanışa bakan tek okuma, baştan sona ' +
      'çıplak koşanla son tap\'ten önce söken oyuncuyu AYIRT EDEMEZ. Kardeş ' +
      'bildirim bu yüzden açılış görüntüsünü tip düzeyinde zorunlu kılar; ' +
      'onu SAKLAYAN depolama bu hatta PARK\'tadır (aşağıda çözümü yazılı).',
    capalar: [
      {
        depo: 'sunucu',
        dosya: 'prisma/schema.prisma',
        sembol: 'UserItemEquipment',
        rol: 'tanim',
        kanit: 'Şema: createdAt var, updatedAt yok.',
      },
    ],
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 3. SAF KAPI — yorum değil FONKSİYON
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Bir ağırlık adayının ÖLÇÜLEBİLİR özellikleri. Hepsi "ölçüldü mü" sorusuna
 * cevap verir; hiçbiri bir görüş değildir.
 */
export interface AgirlikAdayi {
  kimlik: string;
  adEN: string;
  adTR: string;
  /** Vazgeçilen şeyin SUNUCUDA yazılı kaynağı (alan/sorgu adı). Yoksa null. */
  olcuKaynagi: string | null;
  /** Başarı koşulu, kanıtı doğuran etkinliği yok ediyor mu? */
  kanitiniYokEder: boolean;
  /** "Daha az yap" yemini mi — yani bir TAVAN mı taşıyor? */
  tavanYemini: boolean;
  /** Tavanın altında bir ÇABA TABANI var mı (canlı kaynaktan türetilmiş)? */
  tabanVar: boolean;
  /** Oyuncunun kırabileceğini gösteren KENDİ kaydı okunuyor mu? */
  kayitKapisiVar: boolean;
  /** Pencere boyunca YOKLUK iddiası taşıyor mu? */
  yoklukIddiasi: boolean;
  /** Yokluk iddiası varsa AÇILIŞ ucu da okunuyor mu? */
  acilisUcuOkunur: boolean;
}

export type KapiSonucu =
  | { gecti: true }
  | { gecti: false; yasa: YasaKodu };

/**
 * Adayı yasalardan SIRAYLA geçirir ve İLK takıldığı yasada durur.
 *
 * ⚠ Sıra keyfi değil: ölçüsü olmayan bir yemin (yasa 1) hakkında "tabanı var
 * mı" diye sormak, olmayan bir şeye hüküm vermektir. Kapı önce VARLIĞI,
 * sonra ANLAMI, sonra ADALETİ, en sonda İSPATI sorar.
 */
export function agirligiTart(aday: AgirlikAdayi): KapiSonucu {
  if (!aday.olcuKaynagi) return { gecti: false, yasa: 'OLCU_SUNUCUNUN' };
  if (aday.kanitiniYokEder) return { gecti: false, yasa: 'KANITINI_YOK_ETMEZ' };
  if (aday.tavanYemini && !aday.tabanVar) {
    return { gecti: false, yasa: 'TAVANIN_TABANI' };
  }
  if (!aday.kayitKapisiVar) return { gecti: false, yasa: 'BEDAVA_ROZET_YOK' };
  if (aday.yoklukIddiasi && !aday.acilisUcuOkunur) {
    return { gecti: false, yasa: 'TEK_OKUMA_KOR' };
  }
  return { gecti: true };
}

/** Kapının yasası — kod ile tanım arasında tek yön. */
export function yasayiBul(kod: YasaKodu): KapiYasasi {
  const y = KAPI_YASALARI.find(k => k.kod === kod);
  if (!y) throw new Error(`BİLİNMEYEN YASA: ${kod}`);
  return y;
}

// ═══════════════════════════════════════════════════════════════════════════
// 4. TARTILANLAR — bu turda kapıdan geçirilen adaylar
// ═══════════════════════════════════════════════════════════════════════════

/**
 * ⚠ KARDEŞ YEMİNLER BURADA TEKRAR EDİLMEZ. `bareChain` · `noUlti` ·
 * `oneFinger` hükümleri `ciplak-zincir.icerik.ts` içindedir ve tek gerçek
 * kaynak orasıdır. Burada YALNIZ bu turda YENİ tartılan iki aday durur.
 */
export const TARTILANLAR: readonly AgirlikAdayi[] = [
  {
    kimlik: 'thinChain',
    adEN: 'THE THIN CHAIN',
    adTR: 'İNCE ZİNCİR',
    olcuKaynagi: 'consumed_combo (lfa.redis.ts)',
    kanitiniYokEder: true,
    tavanYemini: true,
    tabanVar: false,
    kayitKapisiVar: true,
    yoklukIddiasi: false,
    acilisUcuOkunur: false,
  },
  {
    kimlik: 'heldRate',
    adEN: 'THE HELD RATE',
    adTR: 'TUTULAN TEMPO',
    olcuKaynagi: 'peak_aps (lfa.redis.ts)',
    kanitiniYokEder: false,
    tavanYemini: true,
    tabanVar: false,
    kayitKapisiVar: true,
    yoklukIddiasi: false,
    acilisUcuOkunur: false,
  },
];

/** Bu turda kapıdan GEÇEN aday sayısı — sıfır, ve bu bir sonuçtur. */
export const GECEN_ADAY_SAYISI = 0 as const;

// ═══════════════════════════════════════════════════════════════════════════
// 5. METİNLER — EN kanonik, TR paritesi
// ═══════════════════════════════════════════════════════════════════════════

export type MetinRolu = 'AD' | 'LORE' | 'MANTRA' | 'KAPANMA' | 'BOS_DURUM';

export interface IcerikParcasi {
  kimlik: string;
  rol: MetinRolu;
  enMetin: string;
  /** TR paritesi. `null` YALNIZ doktrin damgası/mantra için ([K] istisnası). */
  trMetin: string | null;
  kanal: KazanimKanali;
  /** Görsel token. brandGold YALNIZ KAZANILANA — kapı bir kazanım DEĞİLDİR. */
  token: string;
  satilir: false;
}

export const METINLER: readonly IcerikParcasi[] = [
  {
    kimlik: 'ad',
    rol: 'AD',
    enMetin: 'THE WEIGHT GATE',
    trMetin: 'AĞIRLIK KAPISI',
    kanal: 'LFA_COMBO',
    token: 'textSecondary',
    satilir: false,
  },
  {
    kimlik: 'lore',
    rol: 'LORE',
    enMetin:
      'Anyone can promise to carry more. The gate asks the other question: ' +
      'was anything actually put down? A vow that costs nothing is not a ' +
      'vow, it is a decoration. So every weight is weighed before it is ' +
      'offered, and the ones that weigh nothing are never shown to you.',
    trMetin:
      'Herkes daha fazlasını taşımaya söz verebilir. Kapı öteki soruyu ' +
      'sorar: gerçekten bir şey bırakıldı mı? Hiçbir şeye mal olmayan yemin ' +
      'yemin değil, süstür. Bu yüzden her ağırlık sunulmadan önce tartılır; ' +
      'tartıda ağırlığı çıkmayan sana hiç gösterilmez.',
    kanal: 'LFA_COMBO',
    token: 'textSecondary',
    satilir: false,
  },
  {
    // [K] — doktrin damgası, ÇEVRİLMEZ.
    kimlik: 'mantra',
    rol: 'MANTRA',
    enMetin: 'WEIGH IT BEFORE YOU WEAR IT.',
    trMetin: null,
    kanal: 'LFA_COMBO',
    token: 'textSecondary',
    satilir: false,
  },
  {
    kimlik: 'bosDurum',
    rol: 'BOS_DURUM',
    // ZeroLaw.notYet ile AYNI dil — teselli değil, dürüst hâl.
    enMetin: 'NOT YET — no weight here is heavy enough for you.',
    trMetin: 'HENÜZ DEĞİL — buradaki hiçbir ağırlık sana ağır gelmiyor.',
    kanal: 'LFA_COMBO',
    token: 'textSecondary',
    satilir: false,
  },
];

/**
 * KAPANMA METİNLERİ — sessiz kapanma YOKTUR.
 *
 * Bir yemin gösterilmiyorsa oyuncu NİYE gösterilmediğini görür. Susmak bir
 * kayıptır: oyuncu "bende niye yok" sorusunu kendi kendine yanlış cevaplar.
 * ⚠ Hiçbiri sakinleştirme dili KULLANMAZ ("merak etme" yok); hepsi ölçüyü
 * söyler.
 */
export const KAPANMA_METNI: Record<YasaKodu, { en: string; tr: string }> = {
  OLCU_SUNUCUNUN: {
    en: 'This one cannot be measured here. Nothing you type counts as proof.',
    tr: 'Bu ölçülemiyor. Yazdığın hiçbir şey kanıt sayılmaz.',
  },
  KANITINI_YOK_ETMEZ: {
    en: 'Keeping this one would mean never playing the chain. There would be nothing left to read.',
    tr: 'Bunu tutmak zinciri hiç oynamamak olurdu. Okunacak bir şey kalmazdı.',
  },
  TAVANIN_TABANI: {
    en: 'This one can be kept by doing nothing. A vow that costs nothing is not offered.',
    tr: 'Bu, hiçbir şey yapmadan tutulabilir. Bedeli olmayan yemin sunulmaz.',
  },
  BEDAVA_ROZET_YOK: {
    en: 'Your record does not show you could break this one yet. A vow needs something to give up.',
    tr: 'Kaydın bunu kırabileceğini henüz göstermiyor. Bir yemin, vazgeçilecek bir şey ister.',
  },
  TEK_OKUMA_KOR: {
    en: 'This one can only be read at the end, and the end alone cannot tell the two runs apart.',
    tr: 'Bu yalnız sonda okunabiliyor; son ise iki koşuyu birbirinden ayıramıyor.',
  },
};

// ═══════════════════════════════════════════════════════════════════════════
// 6. HAREKET — ÖLÇÜLMEMİŞ MALİYET EKLENMEZ
// ═══════════════════════════════════════════════════════════════════════════

/**
 * (a) KARE BÜTÇESİ: ölçülmedi ⇒ ms UYDURULMAZ (`kareButcesiMs: null`) ve
 *     yalnız PROPERTY_ONLY sınıfı hareket yayına girer: yeni görünüm YOK,
 *     yeni çizim katmanı YOK, layout geçersizleştirmesi YOK, blur/shadow/
 *     Canvas YOK. Ekranda ZATEN duran satırın ZATEN var olan iki özelliği
 *     (opacity + foregroundColor) enterpolasyona girer. Yeni bir maliyet
 *     SINIFI açılmadığı için yasak ihlal edilmez; bir MS SAYISI da
 *     uydurulmaz.
 * (b) REDUCE MOTION: `RDLMotion.honest(..., travel: false)` — yol alan
 *     hareket YOK, dolayısıyla Reduce Motion açıkken de AYNI geçiş kalır.
 *     Dürüst hâl bir BOŞLUK değildir: kapanma cümlesi yerinde durur, yalnız
 *     rengi/opaklığı değişir.
 * (c) YAŞAM DÖNGÜSÜ: `repeatForever` YOK ⇒ durdurulacak döngü de yok;
 *     `onDisappear` gerektiren bir kalem doğmaz.
 * (d) KUTLAMA YOK: kapı bir kazanım anı değildir. Kutlama TETİKLERİ bu turda
 *     başka bir hattadır; izole ses/overlay "celebration routing" yasasını
 *     kırardı (achievement host kanon).
 */
export const KAPI_HAREKETI = {
  /** Tek hareket: kapanma cümlesinin belirmesi/sönmesi. */
  olay: 'kapanma cümlesinin durum değişimi',
  token: 'RDLMotion.state',
  kapi: 'RDLMotion.honest',
  travel: false,
  sinif: 'PROPERTY_ONLY' as const,
  animeEdilenOzellikler: ['opacity', 'foregroundColor'] as const,
  yeniCizimKatmani: 0,
  kareButcesiMs: null,
  kareButcesiGerekce:
    'Ana iş parçacığı tabanı (8.33 ms bütçe, iPhone Air) bu turda ' +
    'ÖLÇÜLMEDİ. Ölçülmemiş maliyet EKLENMEZ; bu yüzden ms yazılmaz ve ' +
    'hareket yeni maliyet sınıfı açmayan tek sınıfta bırakılır.',
  repeatForever: false,
  onDisappearGerekli: false,
  reduceMotionHali:
    'Cümle YERİNDE KALIR; yalnız opaklık/renk geçişi olur. Boşluk bırakan ' +
    'bir gizleme YOK — dürüst hâl, eksik hâl değildir.',
  kutlama: 'YOK',
  capalar: [
    {
      depo: 'ios' as const,
      dosya: 'CryptoHighway/Extensions&Enums/RDLMotion.swift',
      sembol: 'RDLMotion',
      rol: 'tanim' as const,
      kanit: 'Tek hareket sözlüğü.',
    },
    {
      depo: 'ios' as const,
      dosya: 'CryptoHighway/Extensions&Enums/RDLMotion.swift',
      sembol: 'honest',
      rol: 'tanim' as const,
      kanit: 'Tek Reduce Motion kapısı.',
    },
  ] as readonly Capa[],
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 7. UX — hangi yüzey, kaç dokunuş, boş durum
// ═══════════════════════════════════════════════════════════════════════════

/**
 * ⚠ OYUN ALANININ İÇİNE HİÇBİR ŞEY KONMAZ. Tap zone'a yeni jest ASLA
 * (iki revert emsali). Kapı, yeminin GÖSTERİLDİĞİ yüzeyde yaşar: günlük
 * görev şeridi — `QuestStripView` (Activity ekranı, QUESTS_ENABLED canlı).
 * Kardeş yemin satırı da orada duracaktır; kapı o satırın ÜSTÜNDEKİ karardır.
 */
export const KAPI_UX = {
  yuzey: 'Activity → günlük görev şeridi (QuestStripView)',
  yuzeyCapasi: {
    depo: 'ios' as const,
    dosya: 'CryptoHighway/NewComponents/Activity/QuestStripView.swift',
    sembol: 'QuestStripView',
    rol: 'tanim' as const,
    kanit: 'Yeminin gösterildiği canlı şerit — yeni ekran açılmaz.',
  } as Capa,
  /** Ekran zaten açıksa: satır GÖRÜNÜR durumdadır, karar tek dokunuştur. */
  dokunusSayisi: 1,
  /** Kapalı yemin için dokunuş YOKTUR — kapanma cümlesi satırın kendisidir. */
  kapaliYeminDokunusu: 0,
  hedefAlaniPt: 44,
  hedefAlaniYontemi: 'contentShape(Rectangle()) — nötr alan, kaymaz',
  voiceOverTrait: '.isButton',
  voiceOverKapaliHal:
    'Kapalı yemin satırı DÜĞME DEĞİLDİR: trait verilmez, kapanma cümlesi ' +
    'metin olarak okunur (dokunulamayan şeyi düğme diye duyurmak yalandır).',
  bosDurumKaynagi: 'ZeroLaw.notYet',
  /** Kazanılan ile satın alınan AYNI dili konuşmaz. */
  kazanimTokeni: 'brandGold',
  satinAlimTokeni: 'textSecondary',
  kapiTokeni: 'textSecondary',
  kapiTokeniGerekce:
    'Kapı bir KAZANIM DEĞİLDİR — bir karardır. brandGold yalnız kazanılana ' +
    'ait; kapının cümlesi altın giyerse oyuncu kapanmayı bir ödül sanır.',
  eklenenSatisYuzeyi: 0,
  geriSayim: false,
  sonSansDili: false,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 8. PARK — kapalı kapıların GEREKÇESİ + ÇÖZÜMÜ
// ═══════════════════════════════════════════════════════════════════════════

export interface ParkKalemi {
  kimlik: string;
  ne: string;
  /** Niye bu turda inmedi — ÖLÇÜLMÜŞ sebep. */
  sebep: string;
  /** Kilidi açacak ÖLÇÜM ya da tasarım — boş olamaz (sebepsiz park yok). */
  cozum: string;
}

export const PARK: readonly ParkKalemi[] = [
  {
    kimlik: 'cabaTabani',
    ne: 'Tavan yeminlerinin ÇABA TABANI (asgari gerçek oynama ölçüsü).',
    sebep:
      'Canlı hiçbir sabit tabanı vermiyor; elle yazılan taban UYDURMA ' +
      'EŞİKTİR. Tabansız tavan da bedava rozettir (YASA-3).',
    cozum:
      'Gerçek faz tap dağılımı ölçülmeli: Omegatsu fazı boyunca yazılan ' +
      'score (çiğ tap) değerlerinin YÜZDELİKLERİ — ham ortalama DEĞİL. ' +
      'Taban o dağılımdan TÜRETİLİR; ölçülene kadar tavan yemini ÜRETİLMEZ.',
  },
  {
    kimlik: 'acilisUcuDepolamasi',
    ne: 'Yokluk yeminlerinin AÇILIŞ ucunu saklayan depolama.',
    sebep:
      'Kardeş bildirim bunu PARK etti; ölçülen iki seçenek de kapalıydı: ' +
      'LFA Redis anahtarına yazmak LFA state\'ine dokunmaktır (DONUK), yeni ' +
      'tablo ise şema göçüdür.',
    cozum:
      'ÜÇÜNCÜ SEÇENEK ÖLÇÜLDÜ VE AÇIK: LFA state anahtarının DIŞINDA ayrı ' +
      'bir Redis ad alanı (yemin ad alanı), yeni bir servis tarafından ' +
      'yazılır ve karne anında OKUNUR. LFA state şeması değişmez, göç ' +
      'gerekmez, LFA matematiğine tek satır dokunulmaz. Emsal desen aynı ' +
      'kancada zaten yaşıyor: Omegatsu tamamlanmasına asılı fire-and-forget ' +
      'tick\'ler (quest · sezon · etkinlik · order). Bu park bir ' +
      'İMKÂNSIZLIK değil, bir SIRA meselesidir.',
  },
  {
    kimlik: 'centikAnahtari',
    ne: 'Yemin çentiğinin kalıcı defter anahtarı.',
    sebep:
      'REKOR_ANAHTARLARI KAPALI bir kümedir (lfa.peakCombo · lfa.bestScore · ' +
      'ceremony.firstFall · ceremony.firstEdge) ve yemin anahtarı içinde ' +
      'YOKTUR. Kümeye anahtar eklemek "bilinçli karar + test" ister ve o ' +
      'dosya bu hattın TEK sahibi olmadığı bir paylaşımlı yüzeydir.',
    cozum:
      'Hat inerken anahtar TEK SEFERDE eklenir (kardeş yeminle birlikte), ' +
      'kendi testiyle. Bu dosya anahtarı İDDİA ETMEZ, yokluğunu YAZAR.',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 9. KOPYALANMAYACAKLAR — neyi ALMADIK ve NİYE
// ═══════════════════════════════════════════════════════════════════════════

export interface Kopyalanmayan {
  ne: string;
  niye: string;
}

export const KOPYALANMAYACAKLAR: readonly Kopyalanmayan[] = [
  {
    ne: '"−/+ ile ceza SEVİYESİ" kadranı (referansın kademeli zorluk ayarı).',
    niye:
      'İki ayrı sebeple ALINMADI. (a) Kardeş bildirim bu kararı ZATEN verdi ' +
      've gerekçesi yazılı: sayısal ceza merdiveni TME\'nin "SAYMA YOK" ' +
      'kuralını çiğner; yemin bir SEÇİMDİR, kadran değil. Kayda geçmiş bir ' +
      'kararı ölçmeden ezmek bu deponun yasak listesindedir. (b) Ölçüm de ' +
      'aynı yeri gösterdi: bir kademe ancak oyuncunun KENDİ kaydına göre ' +
      'ağırdır; her kademe kendi kayıt kapısını isterdi ve kadran pratikte ' +
      '"açık/kapalı"ya çökerdi.',
  },
  {
    ne: 'Zorluğu düşürüp AYNI ödülü almak ("Modify Challenge" deseni).',
    niye:
      'Zorluk gizlenemez. Ödül zorluğa göre değişmiyorsa zorluk bir SÜSTÜR; ' +
      'değişiyorsa zorluk bir ÜRÜNDÜR. Bizde yeminin karşılığı YALNIZ ' +
      'tanımadır ve dört etki alanı da SIFIRDIR.',
  },
  {
    ne: 'Zorluğu atlatan jeton · telafi hakkı · "yeniden dene" satışı.',
    niye:
      'Zorluk satılamaz ve erteleme kolaylığı satılamaz. Kapı ücretsizdir, ' +
      'deneme sayısı sınırsızdır, düşmenin bedeli yalnız zamandır.',
  },
  {
    ne: 'Seçilen zorluğun SIRALAMAYA giren bir puana dönüşmesi.',
    niye:
      'Skor satın alınamaz ve LFA sıralaması DONUK. Kapının ürettiği tek ' +
      'şey bir KARARDIR: yemin gösterilir ya da sebebiyle kapanır.',
  },
  {
    ne: 'Referansın özel isimleri (karakter · şehir · hamle · ikonografi).',
    niye:
      'IP asla alınmaz; alınan şey MEKANİZMA ve İLKE. Emsal: LFA Laser — ' +
      'authentic uyarlama, kopyalama değil.',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 10. TÜM OYUNCU METİNLERİ — nöbetin tek girişi
// ═══════════════════════════════════════════════════════════════════════════

/** Oyuncunun GÖREBİLECEĞİ her dize. Yasak sözlük taraması bunun üstünde koşar. */
export function tumOyuncuMetinleri(): string[] {
  const parcalar: string[] = [];
  for (const m of METINLER) {
    parcalar.push(m.enMetin);
    if (m.trMetin) parcalar.push(m.trMetin);
  }
  for (const y of KAPI_YASALARI) {
    parcalar.push(y.adEN, y.adTR, y.cumleEN, y.cumleTR);
  }
  for (const k of Object.values(KAPANMA_METNI)) {
    parcalar.push(k.en, k.tr);
  }
  return parcalar;
}
