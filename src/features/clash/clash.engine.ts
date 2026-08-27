/**
 * CLASH — MOTOR (M4, 2026-08-27)
 *
 * The Reader: *"FightArena dediğim marvel snap in bize Authenticity tutanı
 * olmalı"* · *"multiplayer compettivie"*.
 *
 * ═══ NE KOPYALANIR, NE KOPYALANMAZ ══════════════════════════════════════
 * Emsal **LFA Laser**: kopyalama değil **authentic uyarlama**. Taşınan tek
 * şey MEKANİZMADIR — isim, görsel, kart adı, birebir metin **taşınmaz**
 * ([[project_referans_analizi_43]] "F. KOPYALANMAYACAKLAR").
 *
 * Taşınan mekanizma: 6 tur · 3 alan · enerji = tur · alan başına 4 kart ·
 * 3 alanın 2'sini alan kazanır · **bahsi yükseltme** ve **çekilme**.
 * Taşınmayan: evren, kart adları, karakterler, sanat.
 *
 * ⇒ Bizim evrenimiz: alanlar **BTC · ETH · SOL** (oyunun kendi üç piyasası,
 * [[project_live_price_scope]]), kartlar doktrin sözlüğümüzden.
 *
 * ═══ 🔴 ÜÇ KARAR, ÜÇÜ DE ÖLÇÜMLE — "bence" DEĞİL ════════════════════════
 *
 * 1. **BAHİS = SIRALAMA PUANI, PARA DEĞİL.**
 *    Satın alınabilir bir para biriminin PvP sonucuna yatırılması kumar
 *    komşusudur ve Apple 3.1.5(a) riskidir. Ayrıca oyunun kendi tezi
 *    *"sıralama satın alınamaz"* — bahis SIRALAMA olunca acı **duruşa**
 *    biner, cüzdana değil. Doktrinin kendi cümlesi zaten bu:
 *    *"it is going to hurt more."*
 *
 * 2. **DESTE İKİ OYUNCUDA DA AYNI. SAHİPLİK GÜCÜ DEĞİŞTİRMEZ.**
 *    Ölçüm: item'lar gerçek parayla alınabiliyor (`pack.starter`, abonelik
 *    grant'ları). Kart gücü tier/seviye ile ölçeklenseydi **rekabetçi modda
 *    pay-to-win** olurdu — ve bu, `lfa.redis.ts`in `scoreBN += 1n` (çiğ
 *    dokunuş) kanonuyla doğrudan çelişirdi ([[project_lfacore_score_truth]]:
 *    sıralamada item çarpanı YOK).
 *    ⇒ Sahip olunan item yalnız **kartın yüzünü** değiştirir; `cost`/`power`
 *    asla. Bunu bir test çiviliyor.
 *
 * 3. **SUNUCU OTORİTER — İSTEMCİ HİÇBİR SONUÇ BİLDİRMEZ.**
 *    Legacy `completeFightArena` kazananı **istemciden alıyordu** ve denetim
 *    bunu CRITICAL işaretlemişti. Bu motor sonucu KENDİ hesaplar; istemciden
 *    gelen tek şey NİYETTİR (hangi kart, hangi alan).
 *
 * ⚠ Bu dosya SAF: veritabanı yok, tarih yok, rastgele yok. Girdi → çıktı.
 * Sebebi ölçülebilirlik: bir maçın sonucu tohumdan **yeniden üretilebilir**
 * olmalı ki bir itiraz geldiğinde "öyle olmuş" değil "şöyle hesaplandı"
 * denebilsin.
 */

export const CLASH_TUR_SAYISI = 6;
export const CLASH_ALAN_SAYISI = 3;
/** Alan başına, oyuncu başına azami kart. Snap'in kendi sınırı; kalabalık bir alanı okunaksız kılmamak için. */
export const CLASH_ALAN_KAPASITE = 4;
/** Başlangıç eli. */
export const CLASH_ACILIS_EL = 3;
/** Maçın açılış bahsi (sıralama puanı). */
export const CLASH_TABAN_BAHIS = 1;
/** Bahis her yükseltmede İKİYE katlanır; iki kez yükseltilebilir ⇒ 1 → 2 → 4. */
export const CLASH_AZAMI_KATLAMA = 2;

/**
 * BAŞLANGIÇ SIRALAMA PUANI — **türetilmiş, uydurulmuş değil**.
 *
 * Değer, azami bahsin ta kendisi: `CLASH_TABAN_BAHIS * 2^CLASH_AZAMI_KATLAMA`
 * (= `bahis(CLASH_AZAMI_KATLAMA)` = 4). Yani her oyuncu merdivene **tam bir
 * azami-bahis maçı** yukarıdan başlar.
 *
 * 🔴 NEDEN SIFIR OLAMAZ — ve bu bir denge tercihi değil BÜTÜNLÜK meselesi:
 * transfer artık simetrik (`min(bahis, kaybedenin puanı)`), yani herkes 0'dan
 * başlasaydı ilk maçta transfer edilecek HİÇBİR ŞEY olmaz ve merdiven
 * sonsuza dek 0'da donardı. Başlangıç payı, korunumun çalışabilmesi için
 * gereken tek şeydir.
 *
 * ⚠ Ve toplam DENETLENEBİLİR olur: merdivenin toplam puanı daima
 * `CLASH_BASLANGIC_PUANI × ClashRank SATIR sayısı`dır — "oyuncu sayısı"
 * değil, çünkü satır ancak ilk maç kapanınca doğar. Bir gün bu eşitlik
 * bozulursa bir yerde puan YARATILMIŞ demektir; ölçülebilir bir bütünlük
 * iddiası, ve neredeyse-doğru bir iddia yanlış bir iddiadır.
 */
export const CLASH_BASLANGIC_PUANI = CLASH_TABAN_BAHIS * 2 ** CLASH_AZAMI_KATLAMA;

/** Üç alan — oyunun kendi piyasaları, uydurma yer adı YOK. */
export const CLASH_ALANLAR = ['BTC', 'ETH', 'SOL'] as const;
export type ClashAlan = (typeof CLASH_ALANLAR)[number];

/**
 * KART YETENEĞİ — M4c (2026-08-27)
 *
 * ═══ 🔴 DÖRT KISIT, HEPSİ KAYITLI BİR KARARDAN ══════════════════════════
 * ① **SAHİPLİKTEN GELMEZ.** Deste iki oyuncuda da AYNI (`CLASH_HAVUZ`) ve
 *    bu kayıtlı bir karar: item'lar gerçek parayla alınabiliyor, yetenek
 *    sahiplikten türeseydi rekabetçi modda **pay-to-win** olurdu ve
 *    `scoreBN += 1n` kanonuyla çelişirdi.
 * ② **SIRASIZ (COMMUTATIVE).** Yetenekler TABAN tahtaya bakar, birbirinin
 *    DEĞİŞTİRDİĞİ güce değil. Aksi hâlde sonuç değerlendirme SIRASINA
 *    bağlanır ve *"önce hesaplanan kazanır"* gibi görünmez bir avantaj
 *    doğar — motorun eşitlik kuralı (*"eşitliği bir tarafa vermek görünmez
 *    avantaj üretir"*) tam bunu yasaklıyor.
 * ③ **BİLGİ SIZDIRMAZ.** Yetenek yalnız AÇILMIŞ turların tahtasını okur;
 *    `alanlariCoz` zaten açılmış hamleleri alır.
 * ④ **EĞRİYİ BOZMAZ.** Bonus üst sınırı = havuzdaki EN ZAYIF kartın gücü.
 *    Daha büyüğü, yeteneği bir karttan daha değerli kılardı.
 */
export type ClashYetenekTuru =
  /** Bu alandaki TEK kartınsa — bölünmeye değil ADANMAYA ödül. */
  | 'yalniz'
  /** Bu alandaki DİĞER kartların başına — yığınağa ödül. */
  | 'yigin'
  /** Son turda oynandıysa — sinire ödül (elini sona saklamak). */
  | 'sonSoz'
  /** Rakibin bu alanda DAHA ÇOK kartı varsa — geri dönüşe ödül. */
  | 'direnc';

export type ClashYetenek = { tur: ClashYetenekTuru; deger: number };

export type ClashKart = {
  /** Kanonik anahtar — çeviri yapılmaz, [K] sınıfı ([[glossary_naming]]). */
  key: string;
  cost: number;
  power: number;
  /** Yetenek — yoksa kart düz güçtür. */
  yetenek?: ClashYetenek;
};

/**
 * YETENEK BONUSU ÜST SINIRI — **havuzun en zayıf kartının gücü**.
 *
 * ⚠ SAYI UYDURULMADI: havuzdaki en küçük `power` **2**. Bir yeteneğin
 * bundan fazlası, onu bir KARTTAN daha değerli kılardı — ve o zaman oyun
 * kart oynamak değil yetenek kovalamak olurdu.
 */
export const CLASH_YETENEK_TAVANI = 2;

/**
 * ALAN ETKİLERİ — M4d (2026-08-27)
 *
 * Üç alan artık birbirinin kopyası değil: her maç, TOHUMDAN türeyen üç farklı
 * etki dağıtır. Marvel Snap'in "lokasyon" fikrinin bu oyundaki karşılığı.
 *
 * ⚠ DÖRT KISIT, DÖRDÜ DE YAZILI:
 *
 * ① **TOHUMDAN DOĞAR, RASTGELE DEĞİL.** `Math.random` bu motorda YOK; bir maç
 *    yeniden üretilebilir olmalı ki itiraza hesap gösterilebilsin.
 * ② **AÇILIŞ KAPISI TEK YERDE.** Bir alanın etkisi, o alan `alanAcikMi` ile
 *    açıldığında bilinir — YENİ bir zamanlama kuralı yazılmaz. İkinci bir kopya
 *    bir gün ayrışır ve iki farklı "ne zaman görünür" doğar.
 * ③ **SIRASIZ.** Yetenekle aynı yasa: etki yalnız KENDİ tarafının kart sayısını,
 *    kartın maliyetini ve turu okur. Rakibin gücünü okusaydı sonuç değerlendirme
 *    SIRASINA bağlanırdı.
 * ④ **SİMETRİK.** Aynı etki iki tarafa da aynı kuralla uygulanır; sahiplikten,
 *    tier'dan, ödemeden etkilenmez.
 *
 * ⚠ KAPSAM DIŞI, GİZLENMİYOR: kapasiteyi değiştiren bir etki (`darlik`) YOK.
 * Kapasite doğrulamada (`hamleleriDogrula`) yaşıyor, puanlama burada — aynı
 * etkiyi iki katmana birden yazmak, kuralın iki kopyasını üretir.
 */
export type ClashAlanEtkisi =
  | 'bos' //        etkisiz — her alan gürültülü olamaz
  | 'sessizlik' //  bu alanda KART YETENEKLERİ çalışmaz
  | 'kalabalik' //  3+ kartın varsa her kartın +1
  | 'sonSaat' //    SON turda buraya oynanan kart +2
  | 'agirlik'; //   maliyeti 4+ olan her kart +2

/** Havuz: 3 alana YERİNE KONMADAN dağıtılır ⇒ bir maçta aynı etki iki kez çıkmaz. */
export const CLASH_ALAN_ETKILERI: readonly ClashAlanEtkisi[] = Object.freeze([
  'bos',
  'sessizlik',
  'kalabalik',
  'sonSaat',
  'agirlik',
]);

/**
 * Kart başına azami alan bonusu — **türetilmiş, uydurulmuş değil**:
 * havuzun en zayıf kartının gücü (`tap` = 2). Bir alan, en ucuz kartı ikiye
 * katlayabilir ama üçe katlayamaz.
 */
export const CLASH_ALAN_ETKI_TAVANI = 2;

/**
 * KART HAVUZU — 12 kart, İKİ OYUNCUDA DA AYNI.
 *
 * ⚠ Güç eğrisi kasıtlı ve tek kuralda: **power ≈ cost × 2**. Sapmalar
 * bilerek küçük tutuldu (±1) — bu ilk dilimde kartların METNİ yok, yani
 * dengeyi bozacak bir yetenek de yok. Yetenekler ayrı bir dalgadır ve
 * geldiklerinde bu eğri onların TABANI olur.
 *
 * ⚠ Adlar oyunun kendi sözlüğünden: doktrin fiilleri, LFA kavramları,
 * ticaret duruşları. Hiçbiri emsalden taşınmadı.
 */
/**
 * ⚠ YETENEK BEDAVA DEĞİL — GÜÇTEN ÖDENİR (2026-08-27).
 *
 * 🔴 İLK YAZIMIM DOMİNANT KART ÜRETTİ ve mevcut bir test onu yakaladı.
 * Yeteneği çiftin GÜÇLÜ kartına verip gücünü ikizine EŞİTLEMİŞTİM: aynı güç
 * + koşullu bonus = her durumda üstün, yani seçim değil **doğru cevap**.
 * Üstelik yorumum *"gücü bir eksiktir"* diyordu — kodda eşitti. Yanlış olan
 * yorum değil KURGUYDU.
 *
 * ⇒ Yetenek, her maliyet basamağının **ZAYIF** kartına iner ve hiçbir güç
 * değeri DEĞİŞMEZ (eğri olduğu gibi korunur). Böylece iddia gerçekten doğru:
 * yetenekli kart, aynı maliyetteki kardeşinden **BİR EKSİK** güçle doğar;
 * yetenek o bir puanın koşula çevrilmiş hâlidir.
 *
 * Her basamakta gerçek bir seçim: **garanti N mi, koşullu N-1 (+2) mi?**
 * Koşul tutarsa +1 öndesin, tutmazsa −1 geride. Simetrik, ve ölçülebilir.
 */
export const CLASH_HAVUZ: readonly ClashKart[] = Object.freeze([
  { key: 'clash.card.tap', cost: 1, power: 2, yetenek: { tur: 'yalniz', deger: 2 } },
  { key: 'clash.card.focus', cost: 1, power: 3 },
  { key: 'clash.card.parry', cost: 2, power: 4, yetenek: { tur: 'direnc', deger: 2 } },
  { key: 'clash.card.strike', cost: 2, power: 5 },
  { key: 'clash.card.combo', cost: 3, power: 6, yetenek: { tur: 'yigin', deger: 2 } },
  { key: 'clash.card.streak', cost: 3, power: 7 },
  { key: 'clash.card.forge', cost: 4, power: 8, yetenek: { tur: 'yalniz', deger: 2 } },
  { key: 'clash.card.temper', cost: 4, power: 9 },
  { key: 'clash.card.omegatsu', cost: 5, power: 10, yetenek: { tur: 'sonSoz', deger: 2 } },
  { key: 'clash.card.paragon', cost: 5, power: 11 },
  { key: 'clash.card.mugetsu', cost: 6, power: 12, yetenek: { tur: 'direnc', deger: 2 } },
  { key: 'clash.card.unbroken', cost: 6, power: 13 },
]);

export function kartBul(key: string): ClashKart | undefined {
  return CLASH_HAVUZ.find(k => k.key === key);
}

/** Enerji = tur numarası. Snap'in rampası; ayrı bir kaynak yönetimi yok. */
export function turEnerjisi(tur: number): number {
  return tur;
}

/**
 * Alan bir tur AÇIK MI — alanlar sırayla 1., 2. ve 3. turda açılır.
 *
 * ⚠ Sıfır-tabanlı slot, BİR-tabanlı tur: `slot 0` 1. turda açılır.
 * Bu, "3. alan 3. turda açılır" cümlesinin birebir karşılığı.
 */
export function alanAcikMi(slot: number, tur: number): boolean {
  return tur >= slot + 1;
}

/* ═══════════════════════════════════════════════════════════════════════
 * DETERMİNİSTİK DAĞITIM
 *
 * ⚠ `Math.random` KULLANILMAZ. İki sebep: (a) bir maç tohumdan yeniden
 * üretilebilir olmalı ki itiraz halinde hesap gösterilebilsin, (b) bu dosya
 * SAF kalmalı — rastgelelik bir yan etkidir ve testi kararsız yapar
 * ([[feedback_flaky_test_is_signal]]).
 * ═══════════════════════════════════════════════════════════════════════ */

/** xmur3 — tohum dizesinden 32-bit sayı. */
function tohumSayisi(s: string): number {
  let h = 1779033703 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return (h ^ (h >>> 16)) >>> 0;
}

/** mulberry32 — deterministik akış. */
function akis(tohum: number): () => number {
  let t = tohum >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Bir oyuncunun çekiliş sırası — Fisher-Yates, tohumdan.
 *
 * ⚠ İKİ OYUNCU AYNI HAVUZDAN, FARKLI SIRAYLA çeker. Aynı sırayla çekselerdi
 * maç tamamen simetrik olurdu ve çekiliş bir değişken olmaktan çıkardı;
 * farklı HAVUZDAN çekselerdi biri daha iyi kartlara sahip olabilirdi.
 * Aradaki fark bu modun tüm adalet iddiası.
 */
/**
 * TOHUM ANAHTARLARI — tek yerde, ve BİLEREK dışa açık.
 *
 * 🔴 A8 MUTASYONU YEŞİL KALDI ve sebebi öğreticiydi: *"iki akış ayrı"* iddiasını
 * istatistikle ölçmüştüm (ilk kart ↔ ilk alan çeşitliliği) — oysa o çeşitlilik
 * akışlar AYNI olsa da doğardı, çünkü deste 11 çekim, alan 4 çekim tüketiyor.
 * İddia doğruydu, TESTİ yanlış şeyi eşleştiriyordu
 * (`feedback_mutasyon_yesil_kalirsa` · sebep 2).
 *
 * ⇒ Ayrılık artık bir İSTATİSTİK değil bir YAPI: anahtarlar burada üretilir ve
 * "aynı olamazlar" doğrudan iddia edilir.
 */
export const CLASH_TOHUM = {
  deste: (tohum: string, etiket: 'A' | 'B') => `${tohum}:${etiket}`,
  alan: (tohum: string) => `${tohum}:ALAN`,
} as const;

export function destesiniKar(tohum: string, oyuncuEtiketi: 'A' | 'B'): ClashKart[] {
  const rnd = akis(tohumSayisi(CLASH_TOHUM.deste(tohum, oyuncuEtiketi)));
  const d = [...CLASH_HAVUZ];
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

/**
 * Bir turun başında elde olması gereken kartlar.
 * Açılışta `CLASH_ACILIS_EL`, sonra her tur +1.
 */
export function elBoyutu(tur: number): number {
  return Math.min(CLASH_ACILIS_EL + (tur - 1), CLASH_HAVUZ.length);
}

/** O tura kadar ÇEKİLMİŞ kartlar (oynanmışlar dahil). */
export function eldekiler(tohum: string, etiket: 'A' | 'B', tur: number): ClashKart[] {
  return destesiniKar(tohum, etiket).slice(0, elBoyutu(tur));
}

/**
 * ELDE KALAN — çekilmişlerden oynanmışlar DÜŞÜLMÜŞ hâli.
 *
 * ⚠ Ayrım gerçek: `eldekiler` "çekilenler"dir ve doğrulama için doğru girdi
 * (bir kart çekilmediyse oynanamaz). Ama OYUNCUYA gösterilen el, oynadığı
 * kartı içermemeli — içerirse oyuncu elinde olmayan bir kartı seçer ve
 * sunucudan "zaten oynandı" cevabı alır. Kural doğru, ARAYÜZ yalan söyler.
 *
 * Bu ayrımı ilk yazımda atlamıştım ve testin kendisi yakaladı.
 */
export function eldeKalanlar(
  tohum: string,
  etiket: 'A' | 'B',
  tur: number,
  oynanmisAnahtarlar: readonly string[],
): ClashKart[] {
  const oynanan = new Set(oynanmisAnahtarlar);
  return eldekiler(tohum, etiket, tur).filter(k => !oynanan.has(k.key));
}

/* ═══════════════════════════════════════════════════════════════════════
 * TUR DOĞRULAMA — istemcinin NİYETİ burada sınanır
 * ═══════════════════════════════════════════════════════════════════════ */

export type ClashHamle = { cardKey: string; slot: number };
export type ClashOynanmis = { turn: number; cardKey: string; slot: number };

export type DogrulamaSonucu = { ok: true } | { ok: false; kod: string; mesaj: string };

/**
 * Bir turdaki hamleleri doğrula.
 *
 * ⚠ Her koşul AYRI kodla döner. Tek bir "geçersiz hamle" cevabı, oyuncuyu
 * kendi hatasını göremez bırakır — ve bu deponun kayıtlı alert sözleşmesi
 * *"ne oldu · ne yapılacak"* diyor.
 */
export function hamleleriDogrula(input: {
  tur: number;
  hamleler: ClashHamle[];
  elde: ClashKart[];
  oncekiler: ClashOynanmis[];
}): DogrulamaSonucu {
  const { tur, hamleler, elde, oncekiler } = input;

  if (tur < 1 || tur > CLASH_TUR_SAYISI) {
    return { ok: false, kod: 'CLASH_BAD_TURN', mesaj: 'Turn out of range' };
  }

  const oynanmisKartlar = new Set(oncekiler.map(o => o.cardKey));
  const buTurAnahtarlar = new Set<string>();
  let harcanan = 0;

  for (const h of hamleler) {
    const kart = kartBul(h.cardKey);
    if (!kart) return { ok: false, kod: 'CLASH_UNKNOWN_CARD', mesaj: 'Unknown card' };

    // 🔴 Kart ELDE OLMALI. Bu denetim olmasaydı istemci havuzdaki EN GÜÇLÜ
    // kartı her tur oynardı — çekilişin tamamı anlamsızlaşırdı.
    if (!elde.some(k => k.key === kart.key)) {
      return { ok: false, kod: 'CLASH_NOT_IN_HAND', mesaj: 'Card not in hand' };
    }
    if (oynanmisKartlar.has(kart.key) || buTurAnahtarlar.has(kart.key)) {
      return { ok: false, kod: 'CLASH_CARD_ALREADY_PLAYED', mesaj: 'Card already played' };
    }
    buTurAnahtarlar.add(kart.key);

    if (!Number.isInteger(h.slot) || h.slot < 0 || h.slot >= CLASH_ALAN_SAYISI) {
      return { ok: false, kod: 'CLASH_BAD_SLOT', mesaj: 'Location out of range' };
    }
    if (!alanAcikMi(h.slot, tur)) {
      return { ok: false, kod: 'CLASH_LOCATION_LOCKED', mesaj: 'Location not revealed yet' };
    }

    // Alan kapasitesi — bu tur oynananlar DAHİL.
    const oAlanda =
      oncekiler.filter(o => o.slot === h.slot).length +
      hamleler.filter(x => x.slot === h.slot).length;
    if (oAlanda > CLASH_ALAN_KAPASITE) {
      return { ok: false, kod: 'CLASH_LOCATION_FULL', mesaj: 'Location is full' };
    }

    harcanan += kart.cost;
  }

  // 🔴 ENERJİ SON DENETLENİR ama en sert olanıdır: bütçesiz oynanan bir tur,
  // rampanın tamamını anlamsız kılar.
  if (harcanan > turEnerjisi(tur)) {
    return { ok: false, kod: 'CLASH_NOT_ENOUGH_ENERGY', mesaj: 'Not enough energy' };
  }

  return { ok: true };
}

/* ═══════════════════════════════════════════════════════════════════════
 * SONUÇ — sunucu hesaplar, istemci BİLDİRMEZ
 * ═══════════════════════════════════════════════════════════════════════ */

export type AlanSonucu = { slot: number; aPower: number; bPower: number; kazanan: 'A' | 'B' | null };

/**
 * Bir kartın yetenek bonusu — **YALNIZ TABAN TAHTAYA** bakar.
 *
 * 🔴 SIRASIZLIK BURADA ÇİVİLENİR: girdi olarak kart SAYILARI alınır, güçler
 * DEĞİL. Yetenek bir gücü okuyup değiştirseydi, A'nın yeteneği B'nin
 * yeteneğinin gördüğü sayıyı değiştirir ve sonuç DEĞERLENDİRME SIRASINA
 * bağlanırdı — *"önce hesaplanan kazanır"* gibi görünmez bir avantaj.
 * Motorun eşitlik kuralı tam bunu yasaklıyor.
 *
 * ⚠ İMZA BİLEREK İLKEL: kart nesnesi değil `yetenek` + üç sayı alır. Böylece
 * tavan kırpması havuzdan BAĞIMSIZ ölçülebilir — bugün hiçbir kart tavanı
 * aşmadığı için havuza karşı yazılan bir test kırpmanın sökülmesini GÖREMEZDİ
 * (mutasyon yeşil kalırdı: "test o yola ulaşmıyor").
 */
export function yetenekBonusu(
  yetenek: ClashYetenek | undefined,
  kendiSayi: number,
  rakipSayi: number,
  turn: number,
): number {
  if (!yetenek) return 0;
  const deger = Math.min(yetenek.deger, CLASH_YETENEK_TAVANI);
  switch (yetenek.tur) {
    case 'yalniz':
      return kendiSayi === 1 ? deger : 0;
    case 'yigin':
      // ⚠ ÇARPMAZ, TAVANA TABİDİR. İlk yazımım `deger * (kendiSayi - 1)`
      // diyordu: 4 kartlık bir alanda **+6**, yani `CLASH_YETENEK_TAVANI`
      // sayfanın kendi cümlesinde yalan olurdu. Tavan bir İDDİADIR ve
      // istisnası olan iddia ölçülemez — `yigin`, `yalniz`ın simetriği:
      // biri yalnızken, diğeri kalabalıkken +deger.
      return kendiSayi >= 2 ? deger : 0;
    case 'sonSoz':
      return turn === CLASH_TUR_SAYISI ? deger : 0;
    case 'direnc':
      return rakipSayi > kendiSayi ? deger : 0;
  }
}

/**
 * Maçın alan etkileri — TOHUMDAN, deterministik.
 *
 * ⚠ AYRI AKIŞ: anahtar `${tohum}:ALAN`. Deste akışıyla (`${tohum}:A`) aynı
 * olsaydı etkiler ellerle korelasyon kurardı — "kötü el + kötü alan" aynı
 * tohumda sistematik olarak birlikte gelirdi.
 */
export function alanEtkileri(tohum: string): ClashAlanEtkisi[] {
  const rnd = akis(tohumSayisi(CLASH_TOHUM.alan(tohum)));
  const havuz = [...CLASH_ALAN_ETKILERI];
  for (let i = havuz.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [havuz[i], havuz[j]] = [havuz[j], havuz[i]];
  }
  return havuz.slice(0, CLASH_ALAN_SAYISI);
}

/**
 * Alan etkisinin bir karta verdiği bonus — **yalnız kendi tarafını okur**.
 * (Sırasızlık yasası: bkz. `yetenekBonusu` başlığı.)
 */
export function alanEtkiBonusu(
  etki: ClashAlanEtkisi,
  kart: ClashKart | undefined,
  kendiSayi: number,
  turn: number,
): number {
  if (!kart) return 0;
  const tavan = (n: number) => Math.min(n, CLASH_ALAN_ETKI_TAVANI);
  switch (etki) {
    case 'bos':
    case 'sessizlik':
      return 0;
    case 'kalabalik':
      return kendiSayi >= 3 ? tavan(1) : 0;
    case 'sonSaat':
      return turn === CLASH_TUR_SAYISI ? tavan(2) : 0;
    case 'agirlik':
      return kart.cost >= 4 ? tavan(2) : 0;
  }
}

export function alanlariCoz(
  a: ClashOynanmis[],
  b: ClashOynanmis[],
  /**
   * ⚠ VARSAYILAN `bos` VE BU KASITLI: etkisiz maç, etkili maçın ÖZEL HÂLİ
   * değil TABANIDIR. Böylece etkileri geçirmeyen her mevcut çağrı yeri
   * (ve her mevcut test) bit-birebir aynı sonucu üretmeye devam eder —
   * yeni mekanik, eski davranışı sessizce değiştirmez.
   */
  etkiler: readonly ClashAlanEtkisi[] = [],
): AlanSonucu[] {
  const alandakiler = (liste: ClashOynanmis[], slot: number) =>
    liste.filter(o => o.slot === slot);

  const guc = (liste: ClashOynanmis[], slot: number, rakip: ClashOynanmis[]) => {
    const etki = etkiler[slot] ?? 'bos';
    const benimkiler = alandakiler(liste, slot);
    const kendiSayi = benimkiler.length;
    const rakipSayi = alandakiler(rakip, slot).length;
    return benimkiler.reduce((t, o) => {
      const kart = kartBul(o.cardKey);
      // 🔴 `sessizlik` YETENEĞİ SUSTURUR — ama alan bonusunu değil. İkisi ayrı
      // kaynak: biri kartın kendi cümlesi, diğeri alanın. Bir alan kendi
      // etkisini de susturamaz.
      const yetenek = etki === 'sessizlik' ? 0 : yetenekBonusu(kart?.yetenek, kendiSayi, rakipSayi, o.turn);
      return t + (kart?.power ?? 0) + yetenek + alanEtkiBonusu(etki, kart, kendiSayi, o.turn);
    }, 0);
  };

  return Array.from({ length: CLASH_ALAN_SAYISI }, (_, slot) => {
    const aPower = guc(a, slot, b);
    const bPower = guc(b, slot, a);
    // ⚠ EŞİTLİK KİMSEYE YAZILMAZ. Snap'in kendi kuralı da bu; eşitliği bir
    // tarafa vermek, "önce oynayan kazanır" gibi görünmez bir avantaj üretir.
    return { slot, aPower, bPower, kazanan: aPower > bPower ? 'A' : bPower > aPower ? 'B' : null };
  });
}

export type MacSonucu = {
  kazanan: 'A' | 'B' | null;
  alanlar: AlanSonucu[];
  aAlan: number;
  bAlan: number;
  aToplamGuc: number;
  bToplamGuc: number;
};

/**
 * Maçı çöz: 3 alanın çoğunluğu kazanır.
 *
 * ⚠ Alan sayısı eşitse **TOPLAM GÜÇ** ayırır; o da eşitse **BERABERE**
 * (kazanan `null`). Berabereyi bir tarafa vermek bahsi haksız kılardı ve
 * bu modun tamamı bahis üzerine kurulu.
 */
export function macıCoz(
  a: ClashOynanmis[],
  b: ClashOynanmis[],
  etkiler: readonly ClashAlanEtkisi[] = [],
): MacSonucu {
  const alanlar = alanlariCoz(a, b, etkiler);
  const aAlan = alanlar.filter(x => x.kazanan === 'A').length;
  const bAlan = alanlar.filter(x => x.kazanan === 'B').length;
  const aToplamGuc = alanlar.reduce((t, x) => t + x.aPower, 0);
  const bToplamGuc = alanlar.reduce((t, x) => t + x.bPower, 0);

  let kazanan: 'A' | 'B' | null = null;
  if (aAlan > bAlan) kazanan = 'A';
  else if (bAlan > aAlan) kazanan = 'B';
  else if (aToplamGuc > bToplamGuc) kazanan = 'A';
  else if (bToplamGuc > aToplamGuc) kazanan = 'B';

  return { kazanan, alanlar, aAlan, bAlan, aToplamGuc, bToplamGuc };
}

/**
 * BAHSİN BUGÜNKÜ DEĞERİ.
 *
 * 🔴 ÇEKİLMENİN TÜM ANLAMI BURADA: çekilen oyuncu **çekildiği andaki** bahsi
 * öder, sonraki katlamayı DEĞİL. Bu olmasaydı "çekilmek" bir seçenek değil
 * yalnız bir kayıp olurdu — ve modun kalbi olan karar (*devam mı, çekil mi*)
 * doğmazdı.
 */
export function bahis(katlama: number): number {
  const k = Math.max(0, Math.min(CLASH_AZAMI_KATLAMA, Math.floor(katlama)));
  return CLASH_TABAN_BAHIS * 2 ** k;
}
