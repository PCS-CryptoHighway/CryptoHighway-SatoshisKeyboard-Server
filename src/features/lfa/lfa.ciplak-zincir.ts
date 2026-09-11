/**
 * ÇIPLAK ZİNCİR (BARE CHAIN) — zincir boyunca kuşanımın BOŞ kaldığının tanığı.
 *
 * ═══ YEMİN NEDİR ═══════════════════════════════════════════════════════════
 * Kuşandığın her şey döngünün ortasını KISALTIR; zaten bunun içindir. Çıplak
 * zincir kısaltmayı kaldırır: aynı eşik, kendi sayımınla. Geri gelen şey bir
 * ödül DEĞİL, kimin yaptığının KAYDIDIR (`vow.bareChain`).
 *
 * ═══ NEDEN KAPANIŞTA BAKMAK YETMEZ ═════════════════════════════════════════
 * Yemin zincirin TAMAMI için verilir. Yalnız kapanış anına bakan bir kapı,
 * ortayı kuşanılı geçip son anda çıkaran bir koşuyu da "çıplak" sayardı — yani
 * tam olarak kaldırdığını iddia ettiği kısaltmayı ödüllendirirdi.
 *
 * ═══ NEDEN BURADA, LFA DURUMUNDA DEĞİL ═════════════════════════════════════
 * LFA mekaniği DONUK ve durumu Redis'te (`lfa:*`) yaşıyor; oraya alan eklemek
 * mekaniğe dokunmaktır. Tanık AYRI bir bellek tutar, hiçbir çarpanı beslemez
 * ve hiçbir LFA anahtarına yazmaz. Okuduğu tek şey tap cevabının ZATEN
 * taşıdığı `rawCombo` ile kuşanımın boş olup olmadığıdır.
 *
 * ═══ NEDEN DİSK/REDİS DEĞİL, SÜREÇ BELLEĞİ ═════════════════════════════════
 * Tanık tap yolunda yaşıyor ve o yol 120 Hz bütçesiyle ölçülüyor (tap gecikme
 * hedefi 3-5 ms). Tap başına bir Redis turu o bütçeye yazılmamış bir maliyet
 * eklerdi. Zincir zaten TEK bir soket bağlantısı boyunca sürer: bağlantı
 * koparsa zincir de kopar. Emsal: `equippedEffectsCache` (aynı dosyada, aynı
 * gerekçeyle süreç belleğinde).
 *
 * ⚠ SÜREÇ YENİDEN BAŞLARSA tanık boşalır ve kapı KAPALI tarafa düşer: çentik
 *   yazılmaz. Kaybedilen şey bir kayıttır, uydurulan bir kayıt değil. Yanlış
 *   tarafa düşmesi bilinçlidir ([[feedback_vakum_basari]]).
 */

/** Bir oyuncunun yürüyen zincirine dair tanıklık. */
interface ZincirTanikligi {
  /** Son görülen ham combo — yeni zincirin başladığını bundan anlarız. */
  sonCombo: bigint;
  /** Zincir AÇILDIĞINDAN BERİ kuşanım hep boş mu. Bir kez düşerse dönmez. */
  temiz: boolean;
  /** Son tap anı — ölü kayıtların süpürülmesi için. */
  sonGoruldu: number;
}

const tanikliklar = new Map<string, ZincirTanikligi>();

/**
 * Ölü kayıt süpürme eşiği. Bir zincir bu kadar sessiz kaldıysa çoktan
 * kopmuştur; kaydı tutmak yalnız bellek işgal eder.
 */
const OLU_ESIGI_MS = 10 * 60 * 1000;

/** Süpürme sıklığı — her tap'te değil, her N tanıklıkta bir. */
const SUPURME_ARALIGI = 500;
let tapSayaci = 0;

function supur(simdi: number): void {
  for (const [userId, t] of tanikliklar) {
    if (simdi - t.sonGoruldu > OLU_ESIGI_MS) tanikliklar.delete(userId);
  }
}

/**
 * Bir tap'i tanıklığa işler.
 *
 * Yeni zincir tespiti combo'nun MONOTONLUĞUNA dayanır: zincir içinde combo
 * yalnız artar (ya da yerinde durur), zincir kopunca DÜŞER. Bu yüzden yeni
 * zincirin işareti `combo < sonCombo`tur — EŞİTLİK DEĞİL.
 *
 * 🔴 İLK YAZIMDA `<=` YAZILMIŞTI VE MUTASYON ONU ÇÜRÜTTÜ (M3, 2026-09-12):
 *   combo'nun yerinde durduğu bir tap (Omegatsu fazında tüketim, aynı değerin
 *   yeniden bildirimi) `<=` ile YENİ ZİNCİR sayılıyordu ve yemin O ANDA
 *   sıfırlanıyordu. Sonuç: ortayı kuşanılı geçen bir koşu, combo bir kez
 *   duraksadığında "temiz" damgası alabilirdi — kapının kaldırmayı iddia
 *   ettiği kısaltmanın tam olarak ödüllendirilmesi.
 *   `<` ise yanlış tarafa GÜVENLİ düşer: eşitlikte zincir SÜRER, kir kalır.
 *   Kaybedilebilecek en kötü şey hak edilmiş bir çentiktir — uydurulmuş bir
 *   çentik değil.
 *
 * @param hamCombo tap cevabının taşıdığı `rawCombo` (dize; BigInt ölçeğinde)
 * @param ciplak   bu tap anında kuşanım boş mu (`kusanimCiplakMi`)
 */
export function zinciriTanikla(
  userId: string,
  hamCombo: string,
  ciplak: boolean,
  simdi: number = Date.now(),
): void {
  let combo: bigint;
  try {
    combo = BigInt(hamCombo);
  } catch {
    // Okunamayan combo bir tanıklık değildir; kapı kapalı tarafa düşer.
    tanikliklar.delete(userId);
    return;
  }

  const onceki = tanikliklar.get(userId);
  if (!onceki || combo < onceki.sonCombo) {
    // YENİ ZİNCİR — yemin bu anda kurulur.
    tanikliklar.set(userId, { sonCombo: combo, temiz: ciplak, sonGoruldu: simdi });
  } else {
    // SÜREN ZİNCİR — bir kez kirlenen temizlenmez.
    onceki.sonCombo = combo;
    onceki.temiz = onceki.temiz && ciplak;
    onceki.sonGoruldu = simdi;
  }

  if (++tapSayaci >= SUPURME_ARALIGI) {
    tapSayaci = 0;
    supur(simdi);
  }
}

/**
 * Kapanan zincir çıplak mıydı.
 *
 * Tanıklık YOKSA `false`: "bilmiyorum" ile "evet" aynı cevap değildir.
 */
export function ciplakMiKapandi(userId: string): boolean {
  return tanikliklar.get(userId)?.temiz === true;
}

/** Zincir kapandı — tanıklık düşer, sıradaki zincir sıfırdan kurulur. */
export function tanigiSil(userId: string): void {
  tanikliklar.delete(userId);
}

/** Yalnız sınav içindir: tanıklık defterini boşaltır. */
export function _tanikliklariSifirla(): void {
  tanikliklar.clear();
  tapSayaci = 0;
}

/** Yalnız sınav içindir: defterdeki kayıt sayısı (süpürme ölçümü). */
export function _tanikSayisi(): number {
  return tanikliklar.size;
}
