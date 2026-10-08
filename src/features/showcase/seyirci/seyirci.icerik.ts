/**
 * ═══ THE WITNESS — vitrine SEYİRCİ (F21.6 · yeni sistem, LFA'nın ETRAFINDA) ══
 *
 * Vitrini değerli yapan şey BEDELİ değil SEYİRCİSİDİR. Bu modül o seyircinin
 * DİLİNİ taşır: adlar · mühürler · mantralar · boş durum · TR paritesi.
 *
 * ═══ NEDEN VAR — ÖLÇÜLMÜŞ SESSİZ KAYIP ══════════════════════════════════════
 * Ölçüm (bu commit, kaynak okunarak):
 *   · `showcase.route.ts` YALNIZ `get('/')` + `post('/')` taşıyor — yani vitrin
 *     uçtan uca KENDİNE kapalı; `/:userId` benzeri bir OKUMA ucu YOK.
 *   · `cosmetic-purchase.service.ts` → `SHOWCASE_SLOT_PRICE_GOLD = 1000` canlı
 *     ve gerçekten tahsil ediliyor.
 * ⇒ Oyuncu bugün GÖRÜNMEYEN bir rafa 1.000 Gold'la raf ekliyor. Ağırlık
 *   merdiveninin 1. basamağı (SESSİZ KAYIP): satılanın karşılığı hiç kimse
 *   tarafından görülemiyor. Bu modül o satışı BÜYÜTMEZ — karşılığını VAR EDER.
 *   (Slot satın alma akışına DOKUNULMAZ; burası yalnız OKUMA ucudur.)
 *
 * ═══ İÇERİK KURALI — KANALI OLMAYAN İÇERİK ÜRETİLMEZ ════════════════════════
 * Buradaki HER metin parçası bir KAZANIM KANALININ adını taşır (`kanal`), ve
 * her kanal DİSKTE bir kod kanıtına çapalıdır (`KANALLAR`). Bir metin, "oyuncu
 * bunu nasıl kazanır" sorusuna somut bir kanal adıyla cevap veremiyorsa
 * ÜRETİLMEZ — güzel olması onu kurtarmaz. Kanalsız içerik ölü içeriktir.
 * Nöbet: `tests/showcase/vitrine-seyirci.test.ts` (§KANAL).
 *
 * ═══ GÖRÜNÜRLÜK SATILMAZ ════════════════════════════════════════════════════
 * Vitrinin bir izleyiciye AÇILMASI hiçbir para birimiyle satılmaz. Tek kapı
 * sıralama dilimidir (`seyirci.kapi.ts`), skor satın alınamaz (anayasa),
 * dolayısıyla kapı da satın alınamaz. Gold yalnız RAF SAYISINI değiştirir —
 * KİMİN BAKTIĞINI değil.
 *
 * ═══ KOPYALANMAYANLAR (referanstan ALMADIĞIMIZ ve NİYE) ═════════════════════
 * ① Gezilebilir 2.5D lonca sahnesi (üyeler sahnede karakter, 8 tıklanabilir
 *    kapı) ALINMADI: ölçülmemiş bir sahne bütçesi ve bizde lonca YOK.
 * ② Referansın satırda açtığı alanlar ALINMADI: seviye · toplam güç · sunucu
 *    no · kadro · rozet sayısı. Bizim okuma ucumuz YALNIZ 3 relic + mühür +
 *    unvan verir; envanter · bakiye · e-posta ASLA.
 * ③ "Vitrini genişlet" bir MAĞAZA kalemi olarak alınmadı — görünürlük satılmaz.
 * ④ "Zone 1 Top 1" gibi bölge/sunucu özel adlandırmaları taşınmadı.
 * Alınan tek şey MEKANİZMA ve İLKEDİR: kozmetik, başkalarının göreceği sosyal
 * satırda taşınır.
 *
 * ⚠ EN KANONİKTİR. Doktrin damgaları/mantralar EN kalır (`damga: true` → `tr`
 *   NULL'dur ve bu bir eksiklik değil bir KURALDIR). Oyuncuya görünen normal
 *   metinlerin TR paritesi ZORUNLUDUR.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * YÜZEY SÖZLEŞMESİ (iOS · RDL) — bu ucun karşılığı ekranda nasıl durur
 * ═══════════════════════════════════════════════════════════════════════════
 * Sunucu bu sözleşmenin KARARLARINI taşır (ton token'ı, mühür metni, durum);
 * SwiftUI yalnız çizer. Ton istemcide SEÇİLMEZ — kural iki yerde durursa
 * yanlış taraf sessizce kayar.
 *
 * ① NEREYE DÜŞER · KAÇ DOKUNUŞ
 *    · Sıralama satırı → 1 dokunuş → Witness sheet (`.presentationDetents`
 *      medium). Satır bugün tıklanabilir DEĞİL; eklenen tek şey satırın
 *      kendisine bir düğme rolü vermektir (yeni bir kolon, yeni bir ikon YOK).
 *    · Arkadaş satırı → 1 dokunuş → aynı sheet. İki yüzey TEK uçtan beslenir
 *      (`GET /showcases/:username`), çünkü iki farklı okuma ucu iki farklı
 *      gerçek anlatır.
 *    · Kendi profilin → mevcut `IdentityShowcaseCard` → "seen as" satırı.
 *    ⚠ LFA tap zone'a HİÇBİR ŞEY eklenmez. Bu sistem LFA'nın ETRAFINDA durur.
 *
 * ② BOŞ DURUM (iki ayrı boşluk, iki ayrı cümle — "boşluk" bir hâl değildir)
 *    · Vitrin GÖRÜLMEMİŞ (yabancı bakıyor) → `unwitnessed.title` +
 *      `unwitnessed.body`: kural AÇIKÇA yazılır, geri sayım YOK, "satın al"
 *      düğmesi YOK. Kilit ikonu KULLANILMAZ: kilit "ödersen açılır" der.
 *    · Vitrin AÇIK ama relic YOK → `relics.empty`.
 *    · SAHİP kapalı vitrinine bakıyor → `owner.mirror` (dürüst ayna cümlesi).
 *
 * ③ ERİŞİLEBİLİRLİK
 *    · Satır jesti `Button` + `.accessibilityAddTraits(.isButton)`; VoiceOver
 *      "<username>, showcase, button" okur.
 *    · Hedef alanı ≥44pt: satırın kendisi zaten ≥44pt; relic karesi 64pt.
 *    · Mühür rengi TEK sinyal değildir — `seal.en` metni her zaman yazılır
 *      (renk körlüğü altında kanıt kaybolmaz) ve VoiceOver etiketine girer.
 *    · Reduce Transparency: sheet arka planı düz `bgDeepEnd`e iner.
 *
 * ④ KAZANILAN ≠ SATIN ALINAN (somut token)
 *    · kanıt  → `Color.brandGold`  (sunucu `tone: 'brandGold'`)
 *    · nötr   → `Color.brandMuted` (sunucu `tone: 'brandMuted'`)
 *    · Yaldız halkası ayrı kanaldır: satın alınmış parça yaldızlıysa ÇERÇEVE
 *      nötr kalır, halka altın olur (`gild.tone`).
 *    · brandGold ASLA satın alınmış bir kaleme uygulanmaz — bu, mağaza
 *      yüzeylerindeki "earned-only" kuralının aynısıdır.
 *
 * ⑤ HAREKET (RDL) — ⚠ EFEKT PARK EDİLDİ, ÖLÇÜM YOK
 *    Sheet açılışı zaten sistem geçişidir (ek maliyet yok). Relic'lerin
 *    kademeli varışı için tasarlanan hâl şudur:
 *        RDLMotion.akici(RDLMotion.reveal) { gorunur = true }   // 0.22 s
 *        .opacity/.offset(y: 6) + RDLMotion.staggerDelay(i)     // ≤6×0.035 s
 *    ama bu depoda ana iş parçacığı bütçesi (8.33 ms @120Hz) İÇİN TABAN ÖLÇÜM
 *    YOK; "muhtemelen ucuz" bu deponun yasak listesindedir. Bu yüzden efekt
 *    PARK: ilk sürüm hareketsiz varır (dürüst statik hâl, içerik ve UX tam).
 *    Ölçüm geldiğinde açılacak hâl yukarıda yazılıdır.
 *    · Reduce Motion: `RDLMotion.honest(..., travel: true)` zaten yol alan
 *      hareketi çapraz-geçişe indirir; PARK hâlinde görünen şey ZATEN o hâldir
 *      (boşluk değil — tam içerik, hareketsiz).
 *    · `repeatForever` YOK → durdurulacak ambient de yok; sheet kapanınca
 *      state sıfırlanır.
 *    · Kutlama YOK: vitrinin izleyiciye açılması bir KAZANIM ANI değil bir
 *      DURUM'dur; kutlama grameri (PnLCelebrationOverlay DNA) sıralama ödülü
 *      anına aittir ve o an zaten kendi host'unda kutlanır. İzole ses = gürültü.
 */

/** Kazanım kanalı kodu — icat edilemez; `KANALLAR` diskte kanıtla çapalıdır. */
export type KanalKodu =
  | 'LFA_PERIOD_BOARD'
  | 'LFA_DROP'
  | 'EARLY_USER_EVENT'
  | 'IDENTITY_MASTERY';

export interface KanalKaniti {
  kod: KanalKodu;
  /** Repo köküne göreli kaynak yolu — kanalın CANLI olduğu yer. */
  dosya: string;
  /** O dosyada BULUNMASI gereken literal. Yoksa kanal bir iddiadan ibarettir. */
  kanit: string;
  /** Oyuncuya söylenecek kanal cümlesi (EN kanonik). */
  en: string;
  /** TR paritesi. */
  tr: string;
}

/**
 * KANAL DEFTERİ — her satır bir SÖZ değil bir ÇAPADIR.
 *
 * `kanit` literali `dosya`da bulunamazsa nöbet kırmızı yanar: "bu içerik şu
 * kanaldan kazanılır" cümlesi, kanalın canlı olduğu ispatlanmadan yazılamaz.
 * ⚠ Kanıt literalleri KOD satırlarıdır (yorum değil) — bu depoda yorum kodu
 *   taklit ettiği için nöbet önce yorumu ayıklar.
 */
export const KANALLAR: readonly KanalKaniti[] = [
  {
    kod: 'LFA_PERIOD_BOARD',
    dosya: 'src/workers/lfa-leaderboard-reward.worker.ts',
    kanit: "acquisition: 'EARNED_RANK'",
    en: 'Stand inside the ranked hundred on a period board.',
    tr: 'Dönem tablosunda sıralı yüzün içinde dur.',
  },
  {
    kod: 'LFA_DROP',
    dosya: 'src/features/lfa/lfa.drop.ts',
    kanit: "acquisition: 'EARNED_DROP'",
    en: 'Taken from the chain, in the middle of the loop.',
    tr: 'Zincirden alındı — döngünün ortasında.',
  },
  {
    kod: 'EARLY_USER_EVENT',
    dosya: 'src/features/reward/early-user-reward.service.ts',
    kanit: "'EARNED_EVENT'",
    en: 'Given for being early, once, and never again.',
    tr: 'Erken geldiğin için verildi — bir kez, bir daha değil.',
  },
  {
    kod: 'IDENTITY_MASTERY',
    dosya: 'src/features/user/item/identity-mastery.service.ts',
    kanit: 'GILD_THRESHOLD = 25',
    en: 'Twenty-five chains finished while you wore it.',
    tr: 'Sen kuşanırken bitmiş yirmi beş zincir.',
  },
] as const;

/** İçerik parçası — kanalsız doğamaz. */
export interface IcerikParcasi {
  kod: string;
  /** EN kanonik metin. */
  en: string;
  /** TR paritesi. Doktrin damgasıysa (`damga: true`) NULL — damga çevrilmez. */
  tr: string | null;
  /** Doktrin damgası / mantra mı — EN kalır. */
  damga?: true;
  kanal: KanalKodu;
}

/**
 * MANTRALAR — doktrin damgası, EN kalır ([K] istisnası). Ton: TME. Zorluk bir
 * BEDEL değil bir MÜLKİYET KANITIDIR; "sakinleştirme" dili yoktur.
 */
export const MANTRALAR: readonly IcerikParcasi[] = [
  {
    kod: 'mantra.mirror',
    en: 'A showcase without a witness is a mirror.',
    tr: null,
    damga: true,
    kanal: 'LFA_PERIOD_BOARD',
  },
  {
    kod: 'mantra.eyes',
    en: 'You do not buy the eyes. You stand where they already look.',
    tr: null,
    damga: true,
    kanal: 'LFA_PERIOD_BOARD',
  },
  {
    kod: 'mantra.wear',
    en: 'Gilding is wear, not paint.',
    tr: null,
    damga: true,
    kanal: 'IDENTITY_MASTERY',
  },
] as const;

/**
 * YÜZEY METİNLERİ — başlık · alt satır · boş durum · sahip uyarısı.
 * Sahte aciliyet YOK: geri sayım, "son şans", "sadece bugün" dili YASAK
 * (`aciliyetDenetle` bunu her koşuda sınar).
 */
export const SEYIRCI_METINLERI: readonly IcerikParcasi[] = [
  {
    kod: 'witness.title',
    en: 'THE FACE YOU SHOW',
    tr: 'GÖSTERDİĞİN YÜZ',
    kanal: 'LFA_PERIOD_BOARD',
  },
  {
    kod: 'witness.subtitle',
    en: 'Witnessed — this showcase stands on a period board.',
    tr: 'Görüldü — bu vitrin bir dönem tablosunda duruyor.',
    kanal: 'LFA_PERIOD_BOARD',
  },
  {
    kod: 'unwitnessed.title',
    en: 'NO WITNESS YET',
    tr: 'HENÜZ SEYİRCİ YOK',
    kanal: 'LFA_PERIOD_BOARD',
  },
  {
    // Kural AÇIKÇA ilan edilir: kapı şeffaftır, geri sayımsızdır, satılamaz.
    kod: 'unwitnessed.body',
    en: 'A showcase opens to watchers by standing, not by paying. Stand inside the ranked hundred on the daily, weekly or monthly board and this face becomes visible.',
    tr: 'Vitrin izleyiciye ödeyerek değil DURARAK açılır. Günlük, haftalık ya da aylık tabloda sıralı yüzün içinde dur — bu yüz o zaman görünür olur.',
    kanal: 'LFA_PERIOD_BOARD',
  },
  {
    kod: 'owner.mirror',
    en: 'Your showcase is a mirror today. One standing turns it into a window.',
    tr: 'Vitrinin bugün bir ayna. Bir kez sırada durmak onu pencereye çevirir.',
    kanal: 'LFA_PERIOD_BOARD',
  },
  {
    kod: 'relics.empty',
    en: 'Nothing carried yet. What you carry is what they read.',
    tr: 'Henüz taşınan bir şey yok. Ne taşıyorsan onu okurlar.',
    kanal: 'LFA_DROP',
  },
  {
    kod: 'seals.legend',
    en: 'Gold marks proof. Everything bought stays quiet.',
    tr: 'Altın kanıtı işaretler. Satın alınan sessiz kalır.',
    kanal: 'LFA_PERIOD_BOARD',
  },
] as const;

/**
 * MÜHÜRLER — bir relic'in KÖKENİ. Kaynak sözlük `user/item/kazanim.ts`tir;
 * buradaki tablo o sözlüğün EKRAN DİLİDİR, ikinci bir kural değil.
 *
 * ⚠ `UNKNOWN` · `PURCHASED_*` · `GRANT_SUB` için mühür YOKTUR ve bu kasıtlıdır:
 *   bilinmeyen kökeni etiketlemek uydurmanın kibar hâlidir, satın alınmış
 *   kökeni kazanım gibi etiketlemek ise zorluğu SATMAKTIR. Ekranda nötr durur.
 */
export interface MuhurTanimi {
  acquisition: string;
  en: string;
  tr: string;
  kanal: KanalKodu;
}

export const MUHURLER: readonly MuhurTanimi[] = [
  {
    acquisition: 'EARNED_RANK',
    en: 'BY RANK',
    tr: 'SIRAYLA',
    kanal: 'LFA_PERIOD_BOARD',
  },
  {
    acquisition: 'EARNED_DROP',
    en: 'BY THE CHAIN',
    tr: 'ZİNCİRLE',
    kanal: 'LFA_DROP',
  },
  {
    acquisition: 'EARNED_EVENT',
    en: 'BY THE SEASON',
    tr: 'SEZONLA',
    kanal: 'EARLY_USER_EVENT',
  },
] as const;

/** Yaldız mührü — item'ın kökeninden BAĞIMSIZ, çünkü yaldız kullanımla gelir. */
export const YALDIZ_MUHRU = {
  en: 'GILDED · 25 CHAINS',
  tr: 'YALDIZLI · 25 ZİNCİR',
  kanal: 'IDENTITY_MASTERY' as KanalKodu,
} as const;

/**
 * SAHTE ACİLİYET SÖZLÜĞÜ — "kıtlık ancak kurallar şeffafsa STATÜDÜR".
 * Geri sayım / "son şans" dili YASAK; bu liste o yasağı metinde sınar.
 * ⚠ Liste TEK YERDE durur (kural iki yerde durursa mutasyon yeşil kalır).
 */
export const ACELE_YASAK: readonly string[] = [
  'last chance',
  'hurry',
  'only today',
  'ends in',
  'expires in',
  'countdown',
  'act now',
  'limited time',
  'son şans',
  'geri sayım',
  'acele',
  'sadece bugün',
  'süre doluyor',
] as const;

/** Bulunan ilk aciliyet ifadesi (küçük harfe indirgenmiş) — yoksa null. */
export function aciliyetDenetle(metin: string): string | null {
  const d = metin.toLocaleLowerCase('tr-TR');
  for (const ifade of ACELE_YASAK) {
    if (d.includes(ifade.toLocaleLowerCase('tr-TR'))) return ifade;
  }
  return null;
}

/** Tüm içerik parçaları — nöbet bu tek listeden geçer, elle ikinci liste yok. */
export const TUM_ICERIK: readonly IcerikParcasi[] = [
  ...MANTRALAR,
  ...SEYIRCI_METINLERI,
] as const;

/** Metin sözlüğü — istemciye dil çifti olarak gider. */
export function metinCifti(kod: string): { en: string; tr: string | null } {
  const p = TUM_ICERIK.find(x => x.kod === kod);
  if (!p) throw new Error(`seyirci.icerik: bilinmeyen metin kodu '${kod}'`);
  return { en: p.en, tr: p.tr };
}
