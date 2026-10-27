/**
 * KANIT RAFLARI — kozmetik koleksiyonun TEK kanonik kaynağı.
 * (F21.6 hattı · kanit-kozmetikleri · 2026-09-10)
 *
 * ═══ NE ÜRETİYOR ═══════════════════════════════════════════════════════════
 * Kozmetik bu oyunda TEK bir raf değil ÜÇ BAĞIMSIZ RAFTIR. Her rafın kendi
 * `n/N` doluluk sayacı ve kendi BESLEYİCİSİ vardır; hiçbiri diğerinin
 * sayacını beslemez ve üçü de üç AYRI tabloya yaslanır:
 *
 *   ① REFORGE MARK ← refinement level          (UserItem.level)
 *   ② PERIOD SEAL  ← sıralama dönemi kapanışı  (LfaLeaderboard + dağıtım defteri)
 *   ③ GILD COUNT   ← Omegatsu zinciri          (UserItem.masteryCount / gildedAt)
 *
 * Aynı relic iki ayrı hatta koleksiyonlaşır (dövme izi ↔ yaldız) — böylece
 * kozmetik, GÜCÜ HİÇ KİRLETMEDEN kalıcı bir ilerleme ekseni olur.
 *
 * ═══ SIFIR YENİ SUNUCU YÜZEYİ ══════════════════════════════════════════════
 * 🔴 ÖLÇÜLDÜ (2026-09-10): bu koleksiyon için YENİ BİR UÇ NOKTA GEREKMİYOR.
 * Üç rafın ham verisi istemciye ZATEN gidiyor:
 *   · level / masteryCount / gildedAt → user.item.service.ts:81-82 → UserItem
 *   · sealed[] → statistics.service.ts getLfaSealedRanks → UserLeaderboardStatistics
 * Raflar bu iki yükten TÜRETİLİR. Yeni tablo yok, yeni route yok, yeni yazma
 * yok. Bu dosya VERİ değil SÖZLEŞME taşır: ad · metin · kanal · eşik · dil.
 *
 * ═══ LFA DONUK ═════════════════════════════════════════════════════════════
 * Üç rafın üçü de OKUR. Hiçbiri combo/drop/tier/sıralama/quantum/pasif
 * matematiğine dokunmaz, hiçbiri bir çarpan üretmez. Raf, LFA'nın ETRAFINDA
 * durur; İÇİNDE değil.
 *
 * ═══ SATILMAZ ══════════════════════════════════════════════════════════════
 * Hiçbir raf bir FİYAT taşımaz — bir EŞİK taşır. Bu dosyada `fiyat/price/
 * sku/cost/p1x` biçiminde bir alan bulunması nöbeti (YASA-K2) kırar.
 *
 * ═══ 🔴 DÜZELTME (2026-09-11) — ① FORGE MARK (bugün REFORGE MARK) ÖLÜ YAZILMIŞTI
 * Bu rafın ilk üç karosu "CARRY ONE BUSHIDO/TEMPEST/TETSU RELIC TO PARAGON"
 * diyordu ve kanal olarak "Quantum Reforge · <hat>" gösteriyordu. ÖLÇÜLDÜ:
 *   · `item.blueprint.ts` ITEM_BLUEPRINTS anahtarları 8 tanedir (ULTIMATE_MASTER
 *     · APS_MASTER · OMEGATSU_MASTER · FIRE_MASTER · ATACK_MASTER · REFINE_MASTER
 *     · KEYBOARD · PRISM_REFRACTOR); `grep -c "BUSHIDO_|TEMPEST_|TETSU_"` = 0.
 *   · `refinement.service.ts` `if (!ITEM_BLUEPRINTS[itemCode]) throw NOT_REFINEABLE`.
 *   ⇒ Adı yazılan kanal o karoyu ASLA açamazdı. Bir reliği level 10'a taşıyan
 *     tek yol tahta ödülüydü (sıra 4–10, 39 eşyadan rastgele; belirli hat ≈ %13)
 *     — yani "almadık" dediğimiz ÇEKİLİŞİN ta kendisi. Nöbet 38/38 yeşildi,
 *     çünkü sembolün VARLIĞINI sınıyordu, refine EDİLEBİLİRLİĞİNİ değil
 *     ("varlık sorgusu kördür").
 *
 * KARAR — üç şey, tek yön:
 *   1. Katalog iOS'a HİZALANDI (`KanitKozmetikleri.forgeBasamaklari` canlı ve
 *      doğru): karo = BASAMAK çerçevesi (Paragon +0 / Ancient +0 / Primal +0),
 *      parça-bağımsız. Basamağa ulaşan HER non-consumable çerçeveyi açar; altın
 *      çip yalnız kazanım izi `EARNED_*` olan parçaya (`kazanilmisMi`). Böylece
 *      tahta ödülü ve kademeli düşüş de DÜRÜST kanaldır: hangi parçanın düştüğü
 *      rastgele olsa da ÇERÇEVE basamakla belirlenir — çekiliş çerçeveyi
 *      seçmez, sıra/tier seçer.
 *   2. Relikleri blueprint'e eklemek YASAK YÖN: relik = stat'sız kostüm,
 *      blueprint = stat şeması ⇒ ocağa giren relik pay-to-win kapısıdır.
 *      Nöbet YASA-F2 bu yönü çiviler.
 *   3. Yeni yasa: kanalı "Quantum Reforge" olan her karonun `hedefKumesi`
 *      `Object.keys(ITEM_BLUEPRINTS)` ile kesişir ve ona ALT KÜME'dir
 *      (YASA-F1). Varlık değil, refine edilebilirlik sınanır.
 *
 * İKİ NÖBET:
 *   · tests/kozmetik/kanit-raflari.test.ts        (K1–K8, 2026-09-10)
 *   · tests/kozmetik/dovme-izi-refine-nobeti.test.ts (F1–F6, 2026-09-11)
 * Mutasyon: tools/kozmetik/kanit_raflari_mutasyon.py · dovme_izi_mutasyon.py
 */

/** Rafın görsel dili — kazanılan ile satın alınan ASLA aynı dili paylaşmaz. */
export type GorselDil = 'brandGold' | 'notr';

/** Kod çapası: iddianın kodda nerede ve HANGİ ROLLE durduğu. */
export interface KanalCapasi {
  /** Depo köküne göre yol. */
  dosya: string;
  /** Aranan sembol — yorumlar AYIKLANDIKTAN sonra aranır. */
  sembol: string;
  /** `tanim` = burada tanımlı · `cagri` = burada çağrılıyor/kullanılıyor. */
  rol: 'tanim' | 'cagri';
}

/** Kilitli karonun oyuncuya gösterdiği ŞART — boş olamaz. */
export interface KaroSarti {
  /** EN kanonik şart cümlesi (kilitli karoda görünür). */
  en: string;
  /** TR paritesi. */
  tr: string;
}

export interface RafKarosu {
  /** Kararlı kimlik — i18n anahtarı bundan türer. */
  kod: string;
  /** EN kanonik ad. */
  adEN: string;
  /** TR paritesi. */
  adTR: string;
  /** EN kanonik mantra — doktrin damgası, [K] çevrilmez. */
  mantraEN: string;
  /** Kilitliyken görünen şart. */
  sart: KaroSarti;
  /** Bu karoyu hangi kanal açar (raf kanalının alt kırılımı). */
  kanal: string;
  /** Kanalın kod çapası. */
  capalar: KanalCapasi[];
  /**
   * Kanalın TAŞIYABİLDİĞİ eşya kodları. Kanal adı "Quantum Reforge" içeriyorsa
   * ZORUNLU ve her üyesi `ITEM_BLUEPRINTS` anahtarı olmak zorunda (YASA-F1):
   * ocağın `NOT_REFINEABLE` attığı bir kodu buraya yazmak karoyu ÖLÜ yazmaktır —
   * adı yazılan kanal onu asla açamaz. Varlık değil, refine edilebilirlik.
   */
  hedefKumesi?: readonly string[];
  /** Karonun kendi eşiği — rafın eşiğinden farklı olabilir (basamak). */
  esik?: number;
  /** Eşiğin canlı sabit adı; nöbet kaynaktan okur, katalog kopyalayamaz (YASA-F4). */
  esikSembolu?: string;
}

export interface KanitRafi {
  kod: string;
  adEN: string;
  adTR: string;
  /** Rafın tek cümlelik EN açıklaması (başlık altı). */
  aciklamaEN: string;
  aciklamaTR: string;
  /** EN kanonik raf mantrası — [K], çevrilmez. */
  mantraEN: string;
  /** Rafın lore'u — TME tonu; zorluk bir bedel değil bir MÜLKİYET KANITI. */
  loreEN: string;
  loreTR: string;
  /** Besleyici kanalın ADI — boş olamaz (YASA-K1). */
  kanal: string;
  /** Kanalın kod çapaları — en az biri `tanim`, en az biri `cagri`. */
  capalar: KanalCapasi[];
  /** Rafın eşiği (sunucu gerçeği). Fiyat DEĞİL. */
  esik: number;
  /** Eşiğin canlı sabit adı — nöbet bu sabiti kaynaktan okuyup karşılaştırır. */
  esikSembolu: string;
  /** Eşik sabitinin yaşadığı dosya. */
  esikDosyasi: string;
  /** `n/N` sayacının N'i. */
  hedef: number;
  /** N'in NE olduğunu söyleyen tek cümle — payda uydurulamaz. */
  hedefGerekce: string;
  /** Kazanılan → brandGold. Satın alınan bu rafta YOK. */
  gorselDil: GorselDil;
  /** Yapısal: raf satın alınamaz. */
  satinAlinabilir: false;
  /** LFA'ya temas biçimi — üçü de yalnız OKUR. */
  lfaTemasi: 'okur';
  /**
   * İlk karonun düşmesi için ÖLÇÜLMÜŞ gün sayısı. Ölçülmediyse `null` —
   * ekrana ASLA yazılmaz (YASA-K7). Uydurma bir "N gün kaldı" oyuncuya
   * yalan söyler.
   */
  gunSayisi: number | null;
  /** Gün sayısının dayanağı ya da NEDEN ölçülemediği. */
  gunSayisiGerekce: string;
  /** Boş raf metni — teselli DEĞİL, dürüst hâl. */
  bosDurumEN: string;
  bosDurumTR: string;
  karolar: RafKarosu[];
  /**
   * Motoru OLMAYAN tasarım (DERSLER KARAR 117 c): ekrana inmez, `tumOyuncuMetinleri`ne girmez, sayaca girmez.
   * Silinmez (eksiltme yasak); açılması yeni ürün KARARI + motor (iOS/RN `yaldizRafi`) + "ilerle" ister.
   */
  kapiliTasarim?: KapiliTasarim;
}

/** Kapılı tasarım — adıyla "motoru yok" (DERSLER KARAR 117 c). */
export interface KapiliTasarim {
  durum: 'MOTORU_YOK';
  kararRef: string;
  gerekce: string;
  /** Tasarımın kendi paydası (canlı sayaç DEĞİL). */
  hedef: number;
  hedefGerekce: string;
  karolar: RafKarosu[];
}

/* ═════════════════════════════════════════════════════════════════════════
 * ① REFORGE MARK — REFORGE İZİ (Blok 498 · KARAR 136; eski ad FORGE MARK / DÖVME İZİ)
 * Besleyici: Quantum Reforge (garantili yol) + iki dürüst yan kanal.
 * Karo = BASAMAK çerçevesi, parça-bağımsız (iOS `forgeBasamaklari` aynası):
 *   Paragon +0 = STANDARD_MAX (10) · Ancient +0 = PARAGON_MAX (1010) ·
 *   Primal +0 = ANCIENT_MAX (11010).
 * Determinizm: level 0..9 arası ON adımın ONU da %100
 * (`calcBaseChance` → `if (level < STANDARD_MAX) return 100`); üstünde her
 * seviyede eşit-seviye kurban + 5 scroll = 100 (tests/refinement/garanti-yolu).
 * ⇒ Bu raf bir KUMAR rafı değildir; her basamağa garantili bir yol vardır.
 *
 * ÜÇ YAZAR, TEK ALAN (`UserItem.level`):
 *   · Quantum Reforge      → refinement.service.ts, yalnız ITEM_BLUEPRINTS (8)
 *   · LFA kademeli düşüş   → lfa.drop.ts TIER_LEVEL_MAP (Paragon 10 · Ancient
 *                            1010 · Primal 11010), relik havuz DIŞI, iz EARNED_DROP
 *   · Tahta ödülü          → lfa-leaderboard-reward.worker.ts REWARD_TABLE
 *                            (sıra 1 → 11010 · 2–3 → 1010 · 4–10 → 10), iz EARNED_RANK
 * Çerçeveyi BASAMAK açar; hangi parçanın geldiği rastgele olsa da çerçeve
 * rastgele değildir. Altın çip: kazanım izi `EARNED_*` (kazanim.ts
 * `kazanilmisMi`, iOS `KazanimIzi.rozetBasar` aynası). Gold'la alınıp
 * dövülen parça çerçeveyi AÇAR, çipi ALAMAZ — raf onu ELDE sayar (ELDE_DIL).
 * ═════════════════════════════════════════════════════════════════════════ */

/**
 * QUANTUM REFORGE'UN TAŞIYABİLDİĞİ KÜME — `ITEM_BLUEPRINTS` anahtarlarının
 * kataloğa YAZILMIŞ iddiası. Nöbet YASA-F1 bu listeyi canlı kaynakla EŞİTLER:
 * buraya ocağın tanımadığı bir kod (ör. bir relik) yazmak karoyu ÖLDÜRÜR ve
 * nöbeti kırar. Kopya değil iddia: iddia yanlışsa ekran yalan söyler.
 */
export const DOVME_HEDEF_KUMESI: readonly string[] = [
  'ULTIMATE_MASTER',
  'APS_MASTER',
  'OMEGATSU_MASTER',
  'FIRE_MASTER',
  'ATACK_MASTER',
  'REFINE_MASTER',
  'KEYBOARD',
  'PRISM_REFRACTOR',
] as const;

const FORGE_MARK: KanitRafi = {
  kod: 'forge_mark',
  adEN: 'REFORGE MARK',
  adTR: 'REFORGE İZİ',
  aciklamaEN: 'The frame follows where the piece stands. The proof follows where it came from.',
  aciklamaTR: 'Çerçeve parçanın durduğu yeri izler; kanıt geldiği yeri.',
  mantraEN: 'THE RUNG IS OPEN TO ANY PIECE. THE PROOF IS NOT.',
  loreEN:
    'A rung is a place, not a prize. Any piece that stands there opens the ' +
    'frame, even one that was never earned — the shelf does not pretend the ' +
    'rung is empty. What it will not do is call that piece proof. Proof is a ' +
    'record of origin: a chain that ended, a board that closed. Carry a piece ' +
    'like that up the rungs and the frame turns gold. Carry any other piece ' +
    'and the frame stays quiet. That is not an insult. It is the difference ' +
    'between standing somewhere and having walked there.',
  loreTR:
    'Basamak bir yerdir, ödül değil. Orada duran her parça çerçeveyi açar — ' +
    'hiç kazanılmamış olsa bile; raf, basamağın boş olduğunu iddia etmez. ' +
    'Yapmayacağı tek şey o parçaya kanıt demektir. Kanıt bir köken kaydıdır: ' +
    'biten bir zincir, kapanan bir tablo. Öyle bir parçayı basamaklara taşı, ' +
    'çerçeve altına döner. Başka herhangi bir parçayı taşı, çerçeve sessiz ' +
    'kalır. Bu bir hakaret değildir. Bir yerde durmakla oraya yürümüş olmak ' +
    'arasındaki farktır.',
  kanal: 'Quantum Reforge',
  capalar: [
    { dosya: 'src/features/refinement/refinement.service.ts', sembol: 'STANDARD_MAX', rol: 'tanim' },
    { dosya: 'src/features/refinement/refinement.service.ts', sembol: 'calcBaseChance', rol: 'tanim' },
    { dosya: 'src/app.ts', sembol: 'refinementRouter', rol: 'cagri' },
    { dosya: 'src/features/items/item.blueprint.ts', sembol: 'ITEM_BLUEPRINTS', rol: 'tanim' },
    { dosya: 'src/features/user/item/kazanim.ts', sembol: 'kazanilmisMi', rol: 'tanim' },
  ],
  esik: 10,
  esikSembolu: 'STANDARD_MAX',
  esikDosyasi: 'src/features/refinement/refinement.service.ts',
  hedef: 3,
  hedefGerekce:
    'Basamak sayısı — refinement.service.ts tier sınırları: STANDARD_MAX (10 = ' +
    'Paragon +0) · PARAGON_MAX (1010 = Ancient +0) · ANCIENT_MAX (11010 = Primal +0); ' +
    'iOS KanitKozmetikleri.forgeBasamaklari aynası. Çerçeve BASAMAK başınadır, ' +
    'parça ya da hat başına DEĞİL.',
  gorselDil: 'brandGold',
  satinAlinabilir: false,
  lfaTemasi: 'okur',
  gunSayisi: null,
  gunSayisiGerekce:
    'ÖLÇÜLEMEDİ: üç yazarın üçü de gün vermez. (a) Quantum Reforge: Paragon için ' +
    'Σ(1..10) = 55.000.000.000 P1X + 55 Gold + on eşit-seviye kurban ve sunucuda ' +
    'bir "P1X/koşu" sabiti YOK — birikim LFA skor tarafında oluşuyor; tek sunucu ' +
    'musluğu DAILY_STREAK_P1X_PER_DAY = 1000 (mission.progress.service.ts), asıl ' +
    'musluk değil. (b) Tablo ödülü: sıra 4–10 DAILY ⇒ en erken 2. gün AMA sıra bir ' +
    'garanti değil, rekabet sonucudur — koşula bağlı sayı ekrana gün diye yazılmaz. ' +
    '(c) Kademeli düşüş: tier zarı (LFA DONUK) — beklenen değer bu depoda ' +
    'ölçülmedi. Ölçülmemiş gün sayısı ekrana YAZILMAZ.',
  bosDurumEN: 'NO RUNG REACHED YET. THE FIRST TEN STEPS ARE ALREADY GUARANTEED.',
  bosDurumTR: 'HENÜZ BASAMAK YOK. İLK ON ADIM ZATEN GARANTİLİ.',
  karolar: [
    {
      kod: 'forge_mark_paragon',
      adEN: 'TEMPERED EDGE',
      adTR: 'SU VERİLMİŞ AĞIZ',
      mantraEN: 'TEN STEPS. NONE OF THEM A GAMBLE.',
      sart: {
        en: 'CARRY ONE EARNED PIECE TO PARAGON.',
        tr: "KAZANILMIŞ BİR PARÇAYI PARAGON'A TAŞI.",
      },
      kanal: 'Quantum Reforge · Paragon +0 | LFA kademeli düşüş · Paragon | Tablo ödülü · sıra 4–10',
      capalar: [
        { dosya: 'src/features/refinement/refinement.service.ts', sembol: 'STANDARD_MAX', rol: 'tanim' },
        { dosya: 'src/features/lfa/lfa.drop.ts', sembol: 'TIER_LEVEL_MAP', rol: 'tanim' },
        { dosya: 'src/workers/lfa-leaderboard-reward.worker.ts', sembol: 'REWARD_TABLE', rol: 'tanim' },
      ],
      hedefKumesi: DOVME_HEDEF_KUMESI,
      esik: 10,
      esikSembolu: 'STANDARD_MAX',
    },
    {
      kod: 'forge_mark_ancient',
      adEN: 'THOUSAND HEATS',
      adTR: 'BİN TAV',
      mantraEN: 'A THOUSAND HEATS. THE SAME HAND.',
      sart: {
        en: 'CARRY ONE EARNED PIECE TO ANCIENT.',
        tr: "KAZANILMIŞ BİR PARÇAYI ANCIENT'A TAŞI.",
      },
      kanal: 'Quantum Reforge · Ancient +0 | LFA kademeli düşüş · Ancient | Tablo ödülü · sıra 2–3',
      capalar: [
        { dosya: 'src/features/refinement/refinement.service.ts', sembol: 'PARAGON_MAX', rol: 'tanim' },
        { dosya: 'src/features/lfa/lfa.drop.ts', sembol: 'resolveTieredDrop', rol: 'tanim' },
        { dosya: 'src/workers/lfa-leaderboard-reward.worker.ts', sembol: 'grantRewardItem', rol: 'tanim' },
      ],
      hedefKumesi: DOVME_HEDEF_KUMESI,
      esik: 1010,
      esikSembolu: 'PARAGON_MAX',
    },
    {
      kod: 'forge_mark_primal',
      adEN: 'SETTLED IRON',
      adTR: 'OTURMUŞ DEMİR',
      mantraEN: 'THERE IS NO NEXT RUNG.',
      sart: {
        en: 'CARRY ONE EARNED PIECE TO PRIMAL.',
        tr: "KAZANILMIŞ BİR PARÇAYI PRIMAL'A TAŞI.",
      },
      kanal: 'Quantum Reforge · Primal +0 | LFA kademeli düşüş · Primal | Tablo ödülü · sıra 1',
      capalar: [
        { dosya: 'src/features/refinement/refinement.service.ts', sembol: 'ANCIENT_MAX', rol: 'tanim' },
        { dosya: 'src/workers/lfa-leaderboard-reward.worker.ts', sembol: 'kazanimIziniYukselt', rol: 'cagri' },
      ],
      hedefKumesi: DOVME_HEDEF_KUMESI,
      esik: 11010,
      esikSembolu: 'ANCIENT_MAX',
    },
  ],
};

/**
 * ELDE DİLİ — çerçeve AÇIK ama parça KAZANILMAMIŞ (yalnız forge rafında
 * mümkün: Gold'la alınmış ya da kökeni UNKNOWN parça basamağa ulaşmış).
 * Nötr: çip YOK, altın YOK, aşağılayan cümle YOK — satın alınan sessizdir.
 * iOS aynası: `eldeKaro` (Color.brandMuted) + `eldeSeridi` (kanit.held.rule).
 * Sayaç ELDE saymaz: n/N KANIT sayar (KanitRafDurumu.kazanilan).
 */
export const ELDE_DIL = {
  gorselDil: 'notr' as GorselDil,
  token: 'Color.brandMuted',
  kanitCipi: false,
  sayacaGirer: false,
  metinEN: 'Held, not earned.',
  metinTR: 'Elinde var; kazanılmadı.',
  voiceOverEN: '%@, held, not earned',
  voiceOverTR: '%@, elinde, kazanılmadı',
  kural:
    'Çerçeve açılır, çip doğmaz, sayaç saymaz. Kazanım izi kazanim.ts kazanilmisMi ' +
    '(EARNED_*) ile belirlenir; yükseltme izi TAŞIR, üretmez (refinement.service.ts ' +
    'acquisition: targetItem.acquisition).',
} as const;

/* ═════════════════════════════════════════════════════════════════════════
 * ② PERIOD SEAL — dönem mührü
 * Besleyici: sıralama dönemi KAPANIŞI. Mühür anı sunucudan gelir
 * (`LeaderboardRewardDistribution.processedAt`, yalnız COMPLETED*).
 *
 * 🔴 ADAY İDDİASI ÇÜRÜTÜLDÜ (2026-09-10 ölçümü): aday "bir sıralama
 * döneminde EŞİĞİ GEÇMEK" diyordu. KOD BÖYLE DEMİYOR. `getLfaSealedRanks`
 * kapanmış her dönem için satır döndürür; satır ise skorlanan HER koşuda
 * doğar (leaderboard.handler.ts `lfaLeaderboard.create`). Ödül tablosu
 * top-100'dür ama MÜHÜR ödül değildir — dönem düzeyinde bir defter damgasıdır.
 * ⇒ Metin bir eşik İDDİA ETMEZ. Derinliği SIRA sayısı taşır, uydurma bir
 * kapı değil. Sahte bir eşik yazmak "zorluk sahte olamaz" hükmünü kırardı.
 *
 * 🔴 12 BİR PAYDA DEĞİLDİR: `MUHUR_SAYISI = 12` bir GÖRÜNTÜLEME penceresidir.
 * "Son 12 dönem, sonra kaybolur" yazmak kaçırma korkusu satmaktır (YASA-K5).
 * ═════════════════════════════════════════════════════════════════════════ */
const PERIOD_SEAL: KanitRafi = {
  kod: 'period_seal',
  adEN: 'PERIOD SEAL',
  adTR: 'DÖNEM MÜHRÜ',
  aciklamaEN: 'A closed board keeps the number you left on it.',
  aciklamaTR: 'Kapanan tablo, üzerinde bıraktığın sayıyı saklar.',
  mantraEN: 'THE BOARD CLOSED. THE NUMBER STAYED.',
  loreEN:
    'A rank is a rumour while the board is open. It becomes a record the ' +
    'moment the period closes and the server writes the hour. You cannot ' +
    'edit it, you cannot repeat that day, and no wallet on earth reaches ' +
    'the date. The plate is not a reward for winning. It is the receipt of ' +
    'a day you actually showed up for.',
  loreTR:
    'Tablo açıkken bir sıra yalnızca bir söylentidir. Dönem kapanıp sunucu ' +
    'saati yazdığı an bir kayda dönüşür. Düzeltemezsin, o günü tekrar ' +
    'edemezsin, o tarihe hiçbir cüzdan ulaşamaz. Plaka kazanmanın ödülü ' +
    'değildir; gerçekten göründüğün bir günün makbuzudur.',
  kanal: 'Sıralama dönemi kapanışı',
  capalar: [
    { dosya: 'src/features/statistics/statistics.service.ts', sembol: 'getLfaSealedRanks', rol: 'tanim' },
    { dosya: 'src/features/statistics/statistics.service.ts', sembol: 'MUHUR_SAYISI', rol: 'tanim' },
    { dosya: 'src/workers/lfa-leaderboard-reward.worker.ts', sembol: 'leaderboardRewardDistribution', rol: 'cagri' },
  ],
  /** Kapanmış dönemin mühürlenmesi için gereken TEK şart: dağıtım COMPLETED. */
  esik: 1,
  esikSembolu: 'MUHUR_SAYISI',
  esikDosyasi: 'src/features/statistics/statistics.service.ts',
  hedef: 3,
  hedefGerekce:
    'Mühürlenebilir dönem TÜRÜ sayısı — statistics.service.ts KAPANAN_DONEMLER: ' +
    'DAILY · WEEKLY · MONTHLY. N, 12 DEĞİLDİR: 12 bir görüntüleme penceresidir.',
  gorselDil: 'brandGold',
  satinAlinabilir: false,
  lfaTemasi: 'okur',
  gunSayisi: 2,
  gunSayisiGerekce:
    'İlk DAILY mühür: ilk sıralanan koşudan sonraki 00:00 UTC dağıtımında düşer ' +
    "(lfa-leaderboard-reward.worker.ts; scheduler.ts LFA'yı `continue` ile atlar) " +
    '⇒ 2. gün. WEEKLY `yest.getUTCDay() === 0` ⇒ en geç 8. gün; MONTHLY ' +
    '`today.getUTCDate() === 1` ⇒ en geç 32. gün.',
  bosDurumEN: 'NO PERIOD HAS CLOSED ON YOU YET.',
  bosDurumTR: 'HENÜZ ÜZERİNDE KAPANMIŞ BİR DÖNEM YOK.',
  karolar: [
    {
      kod: 'period_seal_daily',
      adEN: 'DAY PLATE',
      adTR: 'GÜN PLAKASI',
      mantraEN: 'ONE DAY IS ENOUGH TO BE COUNTED.',
      sart: {
        en: 'BE ON THE BOARD WHEN A DAY CLOSES.',
        tr: 'BİR GÜN KAPANIRKEN TABLODA OL.',
      },
      kanal: 'DAILY dönem kapanışı',
      capalar: [
        { dosya: 'src/features/statistics/statistics.service.ts', sembol: 'KAPANAN_DONEMLER', rol: 'tanim' },
      ],
    },
    {
      kod: 'period_seal_weekly',
      adEN: 'WEEK PLATE',
      adTR: 'HAFTA PLAKASI',
      mantraEN: 'SEVEN DAYS DECIDE WHAT ONE DAY GUESSED.',
      sart: {
        en: 'BE ON THE BOARD WHEN A WEEK CLOSES.',
        tr: 'BİR HAFTA KAPANIRKEN TABLODA OL.',
      },
      kanal: 'WEEKLY dönem kapanışı',
      capalar: [
        { dosya: 'src/jobs/scheduler.ts', sembol: 'getUTCDay', rol: 'cagri' },
      ],
    },
    {
      kod: 'period_seal_monthly',
      adEN: 'MONTH PLATE',
      adTR: 'AY PLAKASI',
      mantraEN: 'A MONTH DOES NOT ASK HOW YOU FELT.',
      sart: {
        en: 'BE ON THE BOARD WHEN A MONTH CLOSES.',
        tr: 'BİR AY KAPANIRKEN TABLODA OL.',
      },
      kanal: 'MONTHLY dönem kapanışı',
      capalar: [
        { dosya: 'src/jobs/scheduler.ts', sembol: 'getUTCDate', rol: 'cagri' },
      ],
    },
  ],
};

/* ═════════════════════════════════════════════════════════════════════════
 * ③ GILD COUNT — yaldız sayacı
 * Besleyici: relic TAKILIYKEN tamamlanan Omegatsu zinciri.
 * Eşik: GILD_THRESHOLD = 25. Kalıcı (`gildedAt` null-guard'lı, idempotent).
 * Kodun kendi cümlesi: "yaldız SATIN ALINAMAZ — yalnız kullanımla kazanılır".
 * ═════════════════════════════════════════════════════════════════════════ */
const GILD_COUNT: KanitRafi = {
  kod: 'gild_count',
  // Ad iOS'un canlı rafına HİZALANDI (2026-09-11): kanit.shelf.gilt = "GILT GROUND".
  // Kod (`gild_count`) iç kimliktir, oyuncu görmez — T18 ayrımı.
  adEN: 'GILT GROUND',
  adTR: 'YALDIZ ZEMİNİ',
  aciklamaEN: 'Twenty-five chains finished while it was on you.',
  aciklamaTR: 'Üzerindeyken tamamlanmış yirmi beş zincir.',
  mantraEN: 'IT WAS NOT BOUGHT. IT WAS WORN OUT.',
  loreEN:
    'Gilding is not applied to a relic. It is taken out of one. Twenty-five ' +
    'chains have to end while the thing is on you, which means the count ' +
    'only moves in the middle of the loop, where nobody is watching and ' +
    'nothing is being announced. That is the whole point. A shelf full of ' +
    'gild is a shelf full of ordinary days you did not skip.',
  loreTR:
    'Yaldız bir relic üstüne eklenmez, ondan çıkarılır. Yirmi beş zincirin, o şey ' +
    'üzerindeyken bitmesi gerekir; yani sayaç yalnızca döngünün ortasında ' +
    'ilerler — kimsenin bakmadığı ve hiçbir şeyin duyurulmadığı yerde. ' +
    'Meselenin tamamı budur. Yaldızla dolu bir raf, atlamadığın sıradan ' +
    'günlerle dolu bir raftır.',
  kanal: 'Omegatsu zinciri',
  capalar: [
    { dosya: 'src/features/user/item/identity-mastery.service.ts', sembol: 'GILD_THRESHOLD', rol: 'tanim' },
    { dosya: 'src/features/user/item/identity-mastery.service.ts', sembol: 'registerIdentityMasteryTick', rol: 'tanim' },
    { dosya: 'src/features/lfa/lfa.socket.ts', sembol: 'registerIdentityMasteryTick', rol: 'cagri' },
  ],
  esik: 25,
  esikSembolu: 'GILD_THRESHOLD',
  esikDosyasi: 'src/features/user/item/identity-mastery.service.ts',
  hedef: 3,
  hedefGerekce:
    'Hat başına bir karo — 3 kimlik hattı (leaderboard.service.ts IDENTITY_SETS; iOS IdentitySet.allCases). ' +
    'Karo, hattın HERHANGİ bir parçası yaldızlıyken açılır (iOS/RN yaldizRafi, sayaç n / 3; DERSLER KARAR 117 a). ' +
    'Yaldız PARÇA (satır) başınadır, karo HAT başınadır.',
  gorselDil: 'brandGold',
  satinAlinabilir: false,
  lfaTemasi: 'okur',
  gunSayisi: 1,
  gunSayisiGerekce:
    'İlk yaldız: GILD_THRESHOLD = 25 zincir; günlük meydan okuma hedefleri ' +
    '50–100 zincir/gün (daily-challenge.config.ts targetScore: 50,60,80,70,90,100,50) ' +
    've daily-challenge.service.ts "recordActivity(\'EXECUTE\') her Omegatsu\'da" ' +
    "diyor ⇒ hedefini tutturan oyuncu 25'i EN HAFİF GÜNÜN YARISINDA geçer. " +
    "Ön koşul: takılı bir kimlik hattı relic'i.",
  bosDurumEN: 'NOT YET — EARNED IN USE.',
  bosDurumTR: 'HENÜZ DEĞİL — KULLANIMLA KAZANILIR.',
  // KARAR 117 (a): gösterilen koşul = canlı motor (iOS `KanitKozmetikleri.yaldizRafi` · RN `kanitKozmetikleri.ts`
  // `yaldizRafi`): hat başına bir karo, hattın HERHANGİ bir parçası yaldızlıysa açılır ("never closes").
  karolar: [
    {
      kod: 'gild_count_bushido',
      adEN: 'BUSHIDO WEAR',
      adTR: 'BUSHIDO AŞINMASI',
      mantraEN: 'FIVE QUIET THINGS, ALL OF THEM USED.',
      sart: {
        en: 'GILD ONE BUSHIDO RELIC.',
        tr: 'BİR BUSHIDO RELIC YALDIZLA.',
      },
      kanal: 'Omegatsu zinciri · BUSHIDO hattı',
      capalar: [
        { dosya: 'src/features/user/item/identity-mastery.service.ts', sembol: 'IDENTITY_PREFIXES', rol: 'tanim' },
      ],
    },
    {
      kod: 'gild_count_tempest',
      adEN: 'TEMPEST WEAR',
      adTR: 'TEMPEST AŞINMASI',
      mantraEN: 'NOISE IS CHEAP. REPETITION IS NOT.',
      sart: {
        en: 'GILD ONE TEMPEST RELIC.',
        tr: 'BİR TEMPEST RELIC YALDIZLA.',
      },
      kanal: 'Omegatsu zinciri · TEMPEST hattı',
      capalar: [
        { dosya: 'src/features/user/item/identity-mastery.service.ts', sembol: 'IDENTITY_PREFIXES', rol: 'tanim' },
      ],
    },
    {
      kod: 'gild_count_tetsu',
      adEN: 'TETSU WEAR',
      adTR: 'TETSU AŞINMASI',
      mantraEN: 'IRON DOES NOT ARGUE. IT OUTLASTS.',
      sart: {
        en: 'GILD ONE TETSU RELIC.',
        tr: 'BİR TETSU RELIC YALDIZLA.',
      },
      kanal: 'Omegatsu zinciri · TETSU hattı',
      capalar: [
        { dosya: 'src/features/user/item/identity-mastery.service.ts', sembol: 'IDENTITY_PREFIXES', rol: 'tanim' },
      ],
    },
  ],
  kapiliTasarim: {
    durum: 'MOTORU_YOK',
    kararRef: 'DERSLER KARAR 117 (c) · GILT-GROUND-KOSUL-MIMARI-NOTU.md §5',
    gerekce:
      'Hattın BEŞİ DE yaldızlı koşulunu ve ilk-yaldız (worn floor) karosunu hesaplayan motor yok: Server yaldızı ' +
      'satır başına yazar (identity-mastery.service.ts), karoyu yalnız iOS/RN "herhangi bir parça" kuralıyla ' +
      'hesaplar. Açmak yeni ürün KARARI + motor + "ilerle" ister (KARAR 117 b); canlı "never closes" sözü bozulmaz.',
    hedef: 15,
    hedefGerekce:
      'Yaldızlanabilir relic sayısı — 3 kimlik hattı × 5 parça (leaderboard.service.ts ' +
      'hat kod listeleri; iOS IdentitySet.codes ile birebir). Yaldız PARÇA başınadır.',
    karolar: [
      {
        kod: 'gild_count_worn_floor',
        adEN: 'THE WORN FLOOR',
        adTR: 'AŞINMIŞ ZEMİN',
        mantraEN: 'THE FLOOR REMEMBERS THE STANDING.',
        sart: {
          en: 'GILD ONE RELIC.',
          tr: 'BİR RELIC YALDIZLA.',
        },
        kanal: 'Omegatsu zinciri · ilk yaldız',
        capalar: [
          { dosya: 'src/features/user/item/user.item.service.ts', sembol: 'gildedAt', rol: 'cagri' },
        ],
      },
      {
        kod: 'gild_count_bushido_all_five',
        adEN: 'BUSHIDO WEAR',
        adTR: 'BUSHIDO AŞINMASI',
        mantraEN: 'FIVE QUIET THINGS, ALL OF THEM USED.',
        sart: {
          en: 'GILD ALL FIVE BUSHIDO RELICS.',
          tr: 'BUSHIDO HATTINDAN BEŞ RELIC YALDIZLA.',
        },
        kanal: 'Omegatsu zinciri · BUSHIDO hattı',
        capalar: [
          { dosya: 'src/features/user/item/identity-mastery.service.ts', sembol: 'IDENTITY_PREFIXES', rol: 'tanim' },
        ],
      },
      {
        kod: 'gild_count_tempest_all_five',
        adEN: 'TEMPEST WEAR',
        adTR: 'TEMPEST AŞINMASI',
        mantraEN: 'NOISE IS CHEAP. REPETITION IS NOT.',
        sart: {
          en: 'GILD ALL FIVE TEMPEST RELICS.',
          tr: 'TEMPEST HATTINDAN BEŞ RELIC YALDIZLA.',
        },
        kanal: 'Omegatsu zinciri · TEMPEST hattı',
        capalar: [
          { dosya: 'src/features/user/item/identity-mastery.service.ts', sembol: 'IDENTITY_PREFIXES', rol: 'tanim' },
        ],
      },
      {
        kod: 'gild_count_tetsu_all_five',
        adEN: 'TETSU WEAR',
        adTR: 'TETSU AŞINMASI',
        mantraEN: 'IRON DOES NOT ARGUE. IT OUTLASTS.',
        sart: {
          en: 'GILD ALL FIVE TETSU RELICS.',
          tr: 'TETSU HATTINDAN BEŞ RELIC YALDIZLA.',
        },
        kanal: 'Omegatsu zinciri · TETSU hattı',
        capalar: [
          { dosya: 'src/features/user/item/identity-mastery.service.ts', sembol: 'IDENTITY_PREFIXES', rol: 'tanim' },
        ],
      },
    ],
  },
};

/** Üç raf — sıra EKRAN sırasıdır (en hızlı besleyici en üstte). */
export const KANIT_RAFLARI: readonly KanitRafi[] = [GILD_COUNT, PERIOD_SEAL, FORGE_MARK] as const;

/**
 * Koleksiyonun kendi başlığı ve boş durumu.
 * Boş durum TESELLİ ETMEZ — "sakinleştirme" dili bu depoda nöbetlidir.
 */
export const KANIT_KOLEKSIYONU = {
  // Başlık · mantra · alt başlık iOS'un CANLI tablosuyla birebir
  // (en.lproj/Kanit.strings kanit.title / kanit.mantra / kanit.subtitle,
  // 2026-09-11 hizası). Aynı yüzeye iki mantra = tek mekaniğe iki ad (T18).
  adEN: 'PROOF COSMETICS',
  adTR: 'KANIT KOZMETİKLERİ',
  mantraEN: 'NOTHING HERE HAS A PRICE. EVERYTHING HERE HAS A THRESHOLD.',
  aciklamaEN: 'Three shelves. None for sale. Each fed by a different channel.',
  aciklamaTR: 'Üç raf. Hiçbiri satılık değil. Her birini ayrı bir kanal besler.',
  bosDurumEN: 'THREE EMPTY SHELVES. EACH ONE OPENS SOMEWHERE ELSE.',
  bosDurumTR: 'ÜÇ BOŞ RAF. HER BİRİ BAŞKA BİR YERDEN AÇILIR.',
} as const;

/**
 * iOS AYNASI — bu sözleşmenin canlı yüzeydeki adresleri (dosya + anahtar).
 * Nöbet burada iOS deposunu OKUMAZ (ayrı depo, ayrı nöbet:
 * CryptoHighwayIOS/tools/numbers/kanit_kozmetikleri_guard.py Y1–Y12); bu
 * harita insana ve ileride bir çapraz-nöbete adres verir, hüküm vermez.
 */
export const IOS_AYNASI = {
  sayfa: 'CryptoHighway/View/Main/Profile/ProfileSubViews/KanitKozmetikleriView.swift',
  yuzey: 'CryptoHighway/Components/Kanit/KanitRafiView.swift',
  kurucu: 'CryptoHighway/Components/Kanit/KanitKozmetikleri.swift',
  tablo: 'CryptoHighway/Localization/{en,tr}.lproj/Kanit.strings',
  rota: '.kanitKozmetikleri',
  rafAnahtarlari: {
    gild_count: 'kanit.shelf.gilt',
    period_seal: 'kanit.shelf.seal',
    forge_mark: 'kanit.shelf.forge',
  },
  forgeBasamaklari: 'KanitKozmetikleri.forgeBasamaklari (TierConstants.standardMax / paragonMax / ancientMax)',
  kanitSecici: 'KazanimIzi.rozetBasar (sunucu kazanilmisMi aynası)',
} as const;

/**
 * SATIN ALINANIN DİLİ — bu rafların YANINDA duran ama ASLA aynı dili
 * paylaşmayan tek şey: vitrin SLOT ADEDİ (Gold ile alınır,
 * cosmetic-purchase.service.ts `purchaseShowcaseSlot`). Burada yalnız
 * DİL sözleşmesi durur; satın alma akışına DOKUNULMAZ.
 */
export const SATIN_ALINAN_DIL = {
  /** Nötr — brandGold DEĞİL. */
  gorselDil: 'notr' as GorselDil,
  /** Yıldız/mühür glifi kullanılamaz. */
  glifYasak: ['★', '✦', 'seal', 'gild'] as const,
  aciklamaTR:
    'Satın alınan = vitrin SLOT ADEDİ. Nötr mono, brandGold yok, tören yok. ' +
    'Kazanılan = zemin · plaka · iz. Aynı ekranda buluşurlar, aynı dili ASLA paylaşmazlar.',
} as const;

/* ═════════════════════════════════════════════════════════════════════════
 * HAREKET SÖZLEŞMESİ — RDL üzerinden, ölçülmemiş maliyet EKLENMEZ.
 *
 * GÖNDERİLEN (ölçülü, yeni maliyet sınıfı YOK):
 *   · Varış: RDLMotion.reveal (easeOut 0.22) + RDLMotion.staggerDelay(i).
 *   · Animasyonlu özellik SINIFI: yalnız `opacity` + `offset(y:)`.
 *     Bu, aynı ekranda ZATEN gönderilmiş şeklin kendisidir
 *     (ItemStageView `heroIn`: .opacity + .offset(y:)).
 *   · Kademe aritmetiği RDLMotion’ın kendi yazılı hesabı:
 *     stagger 0.035 × staggerCap 6 = 210 ms, panelin 0.34 s’i İÇİNDE biter
 *     ⇒ iki animasyon değil TEK jest.
 *   · Düğüm bütçesi ÜST SINIRLI ve KÜÇÜK: canlı iOS üç RAF KARTINI kademeler
 *     (indeks 0/1/2 ⇒ 0/35/70 ms), karoları tek tek değil; düğüm başına 2 özellik.
 *     24, karo düzeyine inilse bile aşılmayacak tavandır (3 + 3 + 3 + 15).
 *   · Yeni gölge/blur/gradyan animasyonu YOK, yeni katman YOK, repeatForever YOK.
 *   · ⚠ ms RAKAMI İDDİA EDİLMİYOR: cihaz izi olmadan bir ms yazmak "muhtemelen
 *     ucuz" demektir. Bu turda hareket DEĞİŞMEDİ; yeni efekt PARK-OLCUM.
 *
 * PARK-OLCUM (eklenmedi):
 *   · Yaldızlı zeminde nefes/parıltı, mühür plakasında glow.
 *   · SEBEP: `glowShadow()` bir GÖLGE yeniden-çizimidir ve iPhone Air’de
 *     8.33 ms ana-iş-parçacığı bütçesine karşı TABAN ÖLÇÜMÜM YOK.
 *     "Muhtemelen ucuz" bu deponun yasak listesinde.
 *   · Park kalkarsa ZORUNLU: `.onDisappear { nefes = false }` +
 *     `.transaction { $0.disablesAnimations = true }` snap.
 *
 * REDUCE MOTION (dürüst hâl, boşluk DEĞİL):
 *   · RDLMotion.honest(...) travel animasyonu 0.12 s çapraz-geçişe indirir.
 *   · Kapalıyken karolar TAM OPAKLIKTA, y-kaymasız, kademesiz gelir.
 *     `n/N` sayacı, kilit şartı ve mantra AYNEN okunur — hiçbir bilgi
 *     hareketin ARKASINA saklanmaz.
 *
 * KUTLAMA: YOK — bilinçli.
 *   Kutlama tetikleri başka bir hattın elinde (çakışma listesi) VE doktrinen
 *   doğrusu da bu: PnLCelebrationOverlay DNA’sı DEĞER olayı içindir; kanıt
 *   rafı bir ödeme değil bir KAYITTIR. İzole ses = gürültü.
 *
 * LFA: tap zone’a jest EKLENMEZ. Raf LFA’nın ETRAFINDA durur.
 * ═════════════════════════════════════════════════════════════════════════ */
export const RAF_HAREKETI = {
  varisTokeni: 'RDLMotion.reveal',
  kademeTokeni: 'RDLMotion.staggerDelay',
  /** Reduce Motion KAPISI — her yol alan animasyon buradan geçer (iOS KanitRafiView canlı). */
  kapiTokeni: 'RDLMotion.honest',
  /** Canlı çağrı, iOS KanitRafiView.swift `.animation(_:value:)` — birebir. */
  canliCagri: 'RDLMotion.honest(RDLMotion.reveal.delay(RDLMotion.staggerDelay(indeks)))',
  kademeTavani: 6,
  kademeAdimiSn: 0.035,
  kademeToplamMs: 210,
  /** Kademeli gelen DÜĞÜM sayısı: üç RAF KARTI (karolar tek tek değil). */
  animasyonluDugum: 3,
  /** Kullanılan kademe: 0 / 35 / 70 ms ⇒ son kart 70 + 220 = 290 ms'de biter (< 340 panel). */
  kullanilanKademeMs: 70,
  varisBitisMs: 290,
  kaymaPt: 6,
  animasyonluOzellikler: ['opacity', 'offset'] as const,
  dugumUstSiniri: 24,
  repeatForever: false,
  /**
   * KARE BÜTÇESİ — ms RAKAMI İDDİA EDİLMİYOR (2026-09-11).
   * Bu turda iOS hareketine DOKUNULMADI: sözleşme canlı hâli yansıtır ve yeni
   * maliyet sınıfı eklemez. Dayanak, sayı değil SINIF: opacity + offset tek
   * atışlık; 290 ms sonra kare başına iş SIFIR; süregiden animasyon yok.
   * Taban (DURUM 2026-09-10, build 360): uygulama geneli hitch ORT 14,5 ms/s,
   * kapı 5 — KIRMIZI. Kırmızı tabana ölçülmemiş efekt EKLENMEZ; bu yüzey için
   * ayrı cihaz izi (iPhone Air · 120 Hz · 8,33 ms) alınmadan ms yazılmaz.
   */
  msIddiasi: null as number | null,
  msIddiasiGerekce:
    'Cihaz izi yok; iOS başlığı da aynı hükmü taşır ("ms RAKAMI İDDİA EDİLMİYOR"). ' +
    'Yeni efekt PARK-OLCUM; içerik ve UX parkta değil.',
  yasamDongusu:
    'onAppear: varildi=true + mühür kaydı okunur · onDisappear: varildi=false. ' +
    'Durdurulacak süregiden animasyon YOK (repeatForever yok).',
  parkEdilen: [
    'zemin nefesi',
    'plaka glow',
    'yeni kazanım altın süpürme (tek atış)',
    'kesik çizgili karoda nefes (breathPeriod 4.0 s)',
    'tier çerçevesinde parıltı',
  ] as const,
  parkSebebi:
    'glowShadow() gölge yeniden-çizimidir; kare-başına-iş sınıfı. 8.33 ms bütçesine ' +
    'karşı bu yüzeyin taban ölçümü YOK; uygulama tabanı zaten KIRMIZI (hitch 14,5 ms/s).',
  parkKalkarsaZorunlu:
    '.onDisappear { nefes = false } + .transaction { $0.disablesAnimations = true } snap.',
  reduceMotionHali:
    'Tam opaklık · y-kayması yok (azHareket ⇒ offset 0) · opaklık RDLMotion.honest ' +
    'kapısında 120 ms çapraz-geçiş. Sayaç, şart ve mantra aynen okunur — hareketin ' +
    'içinde hiçbir bilgi yoktur.',
  kutlama:
    'YOK — bilinçli. Raf bir ödül değil bir SİCİLDİR; yaldız ve mühür törenleri kendi ' +
    'host\'larında (AchievementCelebrationHost · lfa.seal.*). İzole ses = gürültü.',
  yasakCagri: 'withAnimation(.easeInOut(duration:))',
} as const;

/* ═════════════════════════════════════════════════════════════════════════
 * UX SÖZLEŞMESİ (iOS canlı hâliyle hizalı, 2026-09-11)
 *   YÜZEY   : Profil → PROOF COSMETICS satırı → kendi sayfası
 *             (KanitKozmetikleriView, rota .kanitKozmetikleri). Hiçbir kapının
 *             arkasında değil: boş raf da çizilir — hedefi saklamak zorluğu
 *             gizlemektir. (Vitrin SLOT satın alma akışına DOKUNULMAZ.)
 *   DOKUNUŞ : Profil'den 1 ⇒ üç raf + sayaçlar + her karo ŞARTIYLA açık.
 *             Karo bilgisine ek dokunuş YOK. Kilitli karo = DÜĞME ⇒ kapı
 *             (LFA / tahta / Quantum Reforge) = Profil'den 2. Üçüncü adım YOK;
 *             kazanılmış bir şeye üç adım uzaklık ulaşılabilirlik kusurudur (26.42).
 *   HEDEF   : Karo dokunma alanı ≥ 44×44 pt (minHeight: 44); karonun TAMAMI düğmedir.
 *   VOICEOVER: kilitli → .isButton + "<ad>, locked, <şart>" + ipucu (kapı nereye);
 *             kazanıldı → "<ad>, earned"; elde → "<ad>, held, not earned".
 *   BOŞ     : ZeroLaw.toTarget(N) — sıfır basmaz, HEDEF basar. Mühür kaydı
 *             okunamadıysa "0" değil "THE RECORD DID NOT ANSWER" (yokluk iddiası pahalı).
 *   DİL     : kazanılan → Color.brandGold YALNIZ kanıt çipi + açık zemin.
 *             elde (kazanılmamış ama basamakta) → Color.brandMuted, çip YOK.
 *             satın alınan (vitrin slot adedi) → mono, .white.opacity(0.4), aksan YOK.
 *   PUNTO   : KanitTip — Dynamic Type ile büyür; sabit punto 0.
 *   YASAK   : geri sayım · "son şans" · "yenilenir" · fiyat · para birimi glifi · CTA.
 * ═════════════════════════════════════════════════════════════════════════ */
export const RAF_UX = {
  /**
   * CANLI YÜZEY (iOS, 2026-09-10 inişi): Profil → PROOF COSMETICS satırı →
   * kendi sayfası `KanitKozmetikleriView` (rota `.kanitKozmetikleri`,
   * MainFlowRouter). CODEX altına montaj DÜŞÜNÜLDÜ, ölçüldü, vazgeçildi:
   * o dosya aynı dakikalarda kardeş hattın elindeydi (sayfa künyesi).
   */
  yuzey: 'Profil → PROOF COSMETICS satırı → KanitKozmetikleriView (rota .kanitKozmetikleri)',
  /** Profil'den 1 dokunuş ⇒ üç raf, üç sayaç, her karo ŞARTIYLA görünür. */
  dokunusRafaKadar: 1,
  /** Karo bilgisi (ad · basamak/sıra/zincir · şart) sayfada AÇIKTIR; ek dokunuş YOK. */
  dokunusKaroDetayina: 1,
  /** Sekme çubuğundan: Profil sekmesi + satır = 2. */
  dokunusSekmeCubugundan: 2,
  /** Kilitli karo = DÜĞME (≥44pt): kapıyı açar — LFA / tahta / Quantum Reforge. Profil'den 2. */
  dokunusKapiya: 2,
  hedefAlaniPt: 44,
  kazanilanDolgu: 'Color.brandGold',
  kazanilanYazi: 'Color.inkOnAccent',
  /** brandGold YALNIZ kanıt çipi + açık zemin (iOS kanitCipi · acikZemin; nöbet Y3). */
  brandGoldDogdugYer: ['kanitCipi', 'acikZemin'] as const,
  /** ELDE (çerçeve açık, kazanılmamış) — nötr, çip yok, cümle "Held, not earned." */
  eldeYazi: 'Color.brandMuted',
  satinAlinanYazi: 'Color.white.opacity(0.4)',
  bosDurumKaynagi: 'ZeroLaw.toTarget',
  /** Mühür kaydı okunamadıysa "0" BASILMAZ: kanit.record.silent / kanit.record.reading. */
  kayitOkunamadi: 'kanit.record.silent (THE RECORD DID NOT ANSWER) — sıfır bir yokluk iddiasıdır',
  voiceOverTrait: '.isButton',
  voiceOverEtiketleri: {
    kazanildi: 'kanit.a11y.earned — "%@, earned"',
    elde: 'kanit.a11y.held — "%@, held, not earned"',
    kilitli: 'kanit.a11y.locked — "%@, locked, <şart>"',
  },
  voiceOverIpucu: 'kanit.a11y.gate.{lfa,board,forge} — kapının nereye açıldığı',
  dinamikTip: 'KanitTip (UIFontMetrics; sabit punto 0 — nöbet Y12)',
  yasak: ['geri sayım', '"son şans"', '"yenilenir"', 'fiyat', 'para birimi glifi', 'CTA'] as const,
} as const;

/**
 * İNKÂR CÜMLELERİ — satış ailesinden bir kelimeyi taşımasına İZİN VERİLEN
 * tek küme, ve yalnız o kelimeyi REDDETMEK için.
 *
 * 🔴 BU LİSTE NEDEN VAR (nöbet beni bu dosyada yakaladı, 2026-09-10):
 * "satış kelimesi geçmesin" biçiminde düz bir yasak, *"NOTHING HERE IS FOR
 * SALE"* cümlesini de yasaklıyordu — yani doktrinin kendi cümlesini. Düz
 * yasağın oyuncuya maliyeti şudur: metin, söyleyebileceği en net şeyi
 * söyleyemez hâle gelir ve muğlaklığa kaçar.
 *
 * Ama muafiyet DOSYAYA değil CÜMLEYE verilir (mühür kapsamı dersi). Kural:
 * bir metin satış ailesinden bir kelime taşıyacaksa (a) BU LİSTEDE adıyla
 * duracak ve (b) içinde bir OLUMSUZLAMA işareti bulunacak. İki kapı birden.
 * Listeye "SALE TODAY" eklemek (a)'yı geçer, (b)'de düşer.
 */
export const INKAR_CUMLELERI: readonly string[] = [
  'NOTHING HERE HAS A PRICE. EVERYTHING HERE HAS A THRESHOLD.',
  'Three shelves. None for sale. Each fed by a different channel.',
  'IT WAS NOT BOUGHT. IT WAS WORN OUT.',
] as const;

/** Olumsuzlama işaretleri — inkâr cümlesinin GERÇEKTEN inkâr olduğunun sınavı. */
export const INKAR_ISARETLERI: readonly string[] = [
  'nothing', 'none', 'cannot', 'never', 'no price', 'not ',
  'yok', 'değil', 'alamaz', 'satılmaz', 'edemez', 'hiçbir',
] as const;

/** Nöbetin taradığı tüm oyuncu-görünür metinleri tek yerden verir. */
export function tumOyuncuMetinleri(): string[] {
  const parcalar: string[] = [
    KANIT_KOLEKSIYONU.adEN,
    KANIT_KOLEKSIYONU.adTR,
    KANIT_KOLEKSIYONU.mantraEN,
    KANIT_KOLEKSIYONU.aciklamaEN,
    KANIT_KOLEKSIYONU.aciklamaTR,
    KANIT_KOLEKSIYONU.bosDurumEN,
    KANIT_KOLEKSIYONU.bosDurumTR,
  ];
  for (const raf of KANIT_RAFLARI) {
    parcalar.push(
      raf.adEN, raf.adTR, raf.aciklamaEN, raf.aciklamaTR,
      raf.mantraEN, raf.loreEN, raf.loreTR, raf.bosDurumEN, raf.bosDurumTR,
    );
    for (const karo of raf.karolar) {
      parcalar.push(karo.adEN, karo.adTR, karo.mantraEN, karo.sart.en, karo.sart.tr);
    }
  }
  // ELDE şeridi de oyuncu görür — aynı nöbetten geçer.
  parcalar.push(ELDE_DIL.metinEN, ELDE_DIL.metinTR);
  return parcalar;
}
