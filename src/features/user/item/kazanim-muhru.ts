/**
 * KAZANIM MÜHRÜ — "THE EARNED SEAL". İçerik katmanı (21.6, yeni sistem).
 *
 * ═══ BU DOSYA NE DEĞİL ═════════════════════════════════════════════════════
 * Yeni bir KAFES DEĞİL. Kafes `./kazanim.ts`tedir ve tek gerçek kaynak odur;
 * burası o kafesin EKRANDAKİ KARŞILIĞININ içeriğidir: damga kelimesi, kanal
 * defteri, mühürsüz hâlin dürüst cümlesi. Kural burada YENİDEN YAZILMAZ —
 * `kazanilmisMi` / `kokenEtiketiGosterilir` İTHAL EDİLİR. (Kural iki yerde
 * dururken mutasyon yeşil kalır: [[feedback_mutasyon_yesil_kalirsa]].)
 *
 * ═══ NİYE VAR — REFERANSIN KÖRLÜĞÜ TERSİNE ÇEVRİLDİ ════════════════════════
 * Emsal uygulamanın kozmetik ızgarası her karoya TEK bir durum satırı basar
 * ("Unlocked / In Use") ve o satır kalemin NEREDEN geldiğini TAŞIMAZ: dükkân
 * ile dolap KONUMDA ayrılır, DİLDE birleşir. Mekanizma alınır (durum satırı),
 * körlüğü tersine çevrilir: **durum satırının kendisi kökeni taşır.**
 *
 * ALMADIKLARIMIZ (ve niye):
 *  ① Dolap dili — tek "Unlocked" kelimesi rozet parasıyla alınanı nakitle
 *    alınanla aynı cümleye sokuyor. Bizde bu doğrudan "zorluk GİZLENEMEZ"
 *    ihlalidir ([[user_zorluk_gece_bekcisi]]).
 *  ② Günlük yenilenen vitrin ("Auto refresh time: 05:16:14") — geri sayımlı
 *    kozmetik rotasyonu SAHTE KITLIKTIR. Bu dosyada geri sayım/"son şans"
 *    sözlüğü NÖBETLE yasaklıdır.
 *  ③ Özel isim / ikonografi — hiç taşınmadı. Sözlük kendi evrenimizin:
 *    odak · sabır · zincir · eşik · döngünün ortası.
 *
 * ═══ 🔴 İÇERİDEN TUZAK: `origin` BU İŞ İÇİN KULLANILMAZ ════════════════════
 * iOS'ta zaten duran `origin` ('EARNED' | 'PURCHASE') PARA GÜVENLİĞİ kafesidir
 * ve karışımda `PURCHASE`a yapışır. `acquisition` MÜLKİYET KANITI kafesidir ve
 * karışımda EN GÜÇLÜ `EARNED_*`e yapışır. İKİ KAFES ZIT YÖNDE KAPANIR.
 * `origin` ile mühür basmak, rütbeyle kazanılmış bir kalemin ikinci kopyası
 * Gold'la alındığında KANITI SİLERDİ. Gerekçenin tamamı `./kazanim.ts`te.
 *
 * ⇒ VE BU YÜZDEN DAMGA KELİMESİ "EARNED" DEĞİL: `'EARNED'` tam olarak öteki
 *   kafesin DEĞERİDİR. Ekranda "EARNED" yazsaydı, bir gün birisi ekrandaki
 *   kelimeyi kodda arar, `origin`i bulur ve mührü YANLIŞ KAFESE bağlardı.
 *   Adlandırma burada süs değil KORKULUKTUR. Damga: **PROVEN**.
 *
 * ═══ SATILMAZ — İKİ YÖN DE YASAK ═══════════════════════════════════════════
 * (a) mührü/kaynak etiketini para veya Gold ile açtırmak = zorluğu SATMAK
 * (b) satın alınmış kaleme mühür bastırmak     = kanıtı SAHTELEMEK
 * Bu dosyada bir kalemi mühürlü YAPAN hiçbir fonksiyon yoktur ve olmayacaktır;
 * mühür bir EŞYA değil, üç kanalın bıraktığı izin ekrandaki karşılığıdır.
 */
import { ItemAcquisition, KAZANIM_SIRASI, kazanilmisMi, kokenEtiketiGosterilir } from './kazanim';

/**
 * DAMGA — oyuncunun okuduğu TEK kelime. EN kanonik (doktrin damgası, [K]).
 * Mono/büyük harf basılır; çeviri tablosuna GİRMEZ — mühür bir marka değil bir
 * hükümdür ve dilden dile kayarsa iki cihazda iki farklı kanıt doğar.
 */
export const MUHUR_DAMGASI = 'PROVEN';

/** Yasanın adı. Doktrin damgası — EN kalır, oyuncu metni DEĞİLDİR. */
export const MUHUR_MANTRASI = 'PROOF IS NOT FOR SALE. AND NOTHING BOUGHT IS EVER SEALED.';

/**
 * MÜHÜRSÜZ HÂLİN DÜRÜST CÜMLESİ. Göç öncesi satırlar `UNKNOWN` taşır; ekran
 * orada BOŞ kalmaz ama KANIT DA UYDURMAZ. Bu cümle bir özür değil bir kayıttır.
 */
export const MUHUR_BOS_HAL = 'No record of how this arrived. We do not invent proof.';
export const MUHUR_BOS_HAL_TR = 'Bunun nasıl geldiğine dair kayıt yok. Kanıt uydurmayız.';

/** Ekranın iki dili. Renk/token karşılığı istemcide; isim burada tekilleşir. */
export type MuhurDili = 'KAZANILMIS' | 'NOTR';

export type MuhurGorunumu = {
  /** Mühür basılır mı — YALNIZ `EARNED_*`. */
  muhur: boolean;
  /** Basılacak kelime (basılmıyorsa null — boş string DEĞİL, karar açık olsun). */
  damga: string | null;
  /** Mührün ALTINDAKİ sicil satırı; sunucunun kaydı, olduğu gibi. */
  kaynak: string | null;
  dil: MuhurDili;
};

/**
 * Bir satırın ekrandaki mühür hâli. Kural İTHAL EDİLİR, kopyalanmaz.
 *
 * ⚠ `kaynak` yalnız mühürlüyken doğar: satın alınmış bir satıra sunucudan bir
 * etiket gelse bile (göç, elle grant, gelecekteki bir hata) o etiket EKRANA
 * ÇIKMAZ — çıksaydı "Sezon 3 · Rütbe 12" cümlesi satın alınmış bir kalemin
 * altında durur ve kanıt SAHTELENMİŞ olurdu.
 */
export function muhurGorunumu(acquisition: string, sourceLabel: string | null): MuhurGorunumu {
  const muhur = kazanilmisMi(acquisition);
  return {
    muhur,
    damga: muhur ? MUHUR_DAMGASI : null,
    kaynak: kokenEtiketiGosterilir(acquisition, sourceLabel) ? sourceLabel : null,
    dil: muhur ? 'KAZANILMIS' : 'NOTR',
  };
}

/**
 * KANAL DEFTERİ — mührü açan üç musluk. Her satır BUGÜN CANLI bir yere çakılı:
 * `capa` o kanalın izini yazan SEMBOL'dür (satır no değil — satır kayar,
 * [[feedback_satir_referansi_curur]]), `bugunkuEtiket` o çağrının GERÇEKTEN
 * yazdığı dizedir ve nöbet onu kaynağa karşı sınar.
 *
 * 🔴 KANALI OLMAYAN İÇERİK ÜRETİLMEZ: bu defterde bir satırın var olması için
 * o kanalın canlı bir grant yolu olması ŞARTTIR. Güzel olması onu kurtarmaz.
 */
export type MuhurKanali = {
  /** Kafesteki iz değeri. */
  kanal: ItemAcquisition;
  /** Kanalın adı — EN kanonik (doktrin damgası). */
  ad: string;
  /** Ekranda mührün yanına düşebilecek kısa başlık — EN kanonik, mono. */
  baslik: string;
  /** Tek satır lore — EN kanonik. TME tonu: zorluk bir bedel değil MÜLKİYET KANITI. */
  lore: string;
  /** Oyuncuya görünen normal metnin TR paritesi. */
  loreTR: string;
  /** İzi yazan dosya. */
  dosya: string;
  /** İzi yazan SEMBOL (fonksiyon/çağrı) — satır numarası DEĞİL. */
  capa: string;
  /** O çağrının BUGÜN yazdığı etiket dizesi (değişken kısımlar hariç). */
  bugunkuEtiket: string;
  /** Kanalın kapısı — kimin alamadığı, açıkça. */
  kapi: string;
};

export const MUHUR_KANALLARI: readonly MuhurKanali[] = [
  {
    kanal: 'EARNED_QUEST',
    ad: 'THE DAY CLOSED',
    baslik: 'DAILY QUEST',
    lore: 'The day asked three things. You finished them before it turned.',
    loreTR: 'Gün üç şey istedi. Gün dönmeden üçünü de bitirdin.',
    dosya: 'src/features/quest/quest.service.ts',
    capa: "applyMutationTx(… acquisition: 'EARNED_QUEST' …) — görev ödülü tahsili",
    bugunkuEtiket: 'Günlük Görevler',
    kapi:
      'Kapı YOK: günün üçü herkese açık ve bedelsiz. Tekrarlanabilir olması ' +
      'izi ZAYIFLATIR (merdivenin en alt kazanılmış basamağı) ama SAHTE ' +
      'yapmaz — her `EARNED_*`, her satın alınmış izden güçlüdür.',
  },
  {
    kanal: 'EARNED_SEASON',
    ad: 'THE LONG CLIMB',
    baslik: 'SEASON TIER',
    lore: 'A season is not a day. You were there for its whole length.',
    loreTR: 'Bir sezon bir gün değildir. Uzunluğu boyunca oradaydın.',
    dosya: 'src/features/season/season.service.ts',
    capa: "applyMutationTx(… acquisition: 'EARNED_SEASON' …) — sezon kademesi tahsili",
    bugunkuEtiket: 'Sezon kademesi',
    kapi:
      '🔴 YALNIZ ÜCRETSİZ HAT. PREMIUM hattı SATIN ALINIR ve satın alınmış bir ' +
      'yoldan gelen parça rozet ALMAZ — yoksa zorluk satılmış olurdu. ' +
      'Tırmanışın kendisi (HXP) iki hatta da aynıdır; rozeti veren şey ' +
      'tırmanış değil, tırmanışın ÖDEMESİZ karşılığıdır.',
  },
  {
    kanal: 'EARNED_EVENT',
    ad: 'FIRST TEN THOUSAND',
    baslik: 'LIVE EVENT',
    lore: 'Counted before the ten-thousandth. Presence cannot be bought back.',
    loreTR: 'On bininciden önce sayıldın. Orada olmak sonradan satın alınamaz.',
    dosya: 'src/features/reward/early-user-reward.service.ts',
    capa: "addUserItemByCode(… 'EARNED_EVENT' …) — tryGrantEarlyUserReward",
    bugunkuEtiket: 'İlk 10.000 oyuncu',
    kapi: 'Kalıcı hesap. Misafir bu musluğu bağlanana kadar ALMAZ (handleGuestLinked).',
  },
  {
    kanal: 'EARNED_DROP',
    ad: 'THE LOOP ANSWERED',
    baslik: 'LFA DROP',
    lore: 'You held the chain long enough for the loop to answer.',
    loreTR: 'Zinciri, döngü cevap verecek kadar uzun tuttun.',
    dosya: 'src/features/lfa/lfa.drop.ts',
    capa: "kazanimIziniYukselt(… 'EARNED_DROP' …) — resolveDrop",
    bugunkuEtiket: 'LFA düşüşü',
    kapi: 'Kapı YOK: anti-cheat bayraklı koşu bile düşüşünü alır. Oran combo ile büyür.',
  },
  {
    kanal: 'EARNED_RANK',
    ad: 'ONE OF A HUNDRED',
    baslik: 'RANK',
    lore: 'A hundred names held the line that period. Yours was one of them.',
    loreTR: 'O dönem hattı yüz isim tuttu. Biri sendin.',
    dosya: 'src/workers/lfa-leaderboard-reward.worker.ts',
    capa: "kazanimIziniYukselt(… 'EARNED_RANK' …) — REWARD_TABLE rank 1→100",
    bugunkuEtiket: 'Sıralama',
    kapi: 'Bot ∪ MİSAFİR dışlanır (account-link.guard.ts#getExcludedRewardUserIds).',
  },
] as const;

/**
 * MÜHÜRSÜZ BASAMAKLAR — ve NİYE. Bu tablo bir "eksik" listesi değildir:
 * mühürsüzlük bir arıza değil, kafesin kendisidir. Nöbet ikisinin TOPLAMININ
 * `KAZANIM_SIRASI`yı tam kapladığını sınar — yeni bir basamak doğduğu gün ya
 * içeriği yazılır ya sebebi yazılır; SESSİZ ÜÇÜNCÜ YOL YOKTUR.
 */
export const MUHURSUZ_SEBEP: Readonly<Record<string, string>> = {
  UNKNOWN: 'Göçte kökeni kayıtlı değildi. Hepsine iz yazmak kanıt uydurmak olurdu.',
  PURCHASED_CASH: 'Gerçek parayla geldi. Para bir kanıt değildir.',
  GRANT_SUB: 'Abonelik verdi. Ödenen bir hak, kazanılan bir iz değildir.',
  PURCHASED_GOLD: 'Gold ile alındı. Gold da bir ödeme yoludur.',
} as const;

/** Kanalın içeriği — yoksa null (uydurulmuş bir kanal cümlesi ASLA doğmaz). */
export function kanalIcerigi(acquisition: string): MuhurKanali | null {
  return MUHUR_KANALLARI.find(k => k.kanal === acquisition) ?? null;
}

/**
 * Defterin kafesle örtüştüğünü ölçen saf yardımcı — nöbet bunu çağırır, ve
 * çağırdığı için "içeriksiz kanal" da "kanalsız içerik" de aynı anda kapanır.
 */
export function defterAcigi(): { kanalsizIcerik: string[]; iceriksizKanal: string[] } {
  const kanallar = new Set<string>(MUHUR_KANALLARI.map(k => k.kanal));
  const sebepler = new Set<string>(Object.keys(MUHURSUZ_SEBEP));
  return {
    // Kafeste OLMAYAN ya da kazanım OLMAYAN bir kanal için içerik yazılmışsa.
    kanalsizIcerik: [...kanallar].filter(
      k => !KAZANIM_SIRASI.includes(k as ItemAcquisition) || !kazanilmisMi(k),
    ),
    // Kafeste olup ne içeriği ne sebebi yazılmış basamaklar.
    iceriksizKanal: KAZANIM_SIRASI.filter(k => !kanallar.has(k) && !sebepler.has(k)),
  };
}
