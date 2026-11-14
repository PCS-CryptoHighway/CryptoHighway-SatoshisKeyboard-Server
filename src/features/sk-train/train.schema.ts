/**
 * TRAIN · ŞEMALAR (TS-0, 2026-10-02) — TRAIN-MIMARI-NOTU §3.4 · §3.5.
 *
 * İki aile, tek dosya:
 *   (1) İÇERİK — `src/content/sk/train/{index.json, dersler/<id>.json}`.
 *       `sema.json` bu Zod'dan ÜRETİLİR (`icerik.yukleyici.ts` › `trainSemaJson`;
 *       `sk-train-sozlesme` bayatlığı ölçer) ve Python nöbeti
 *       (`tools/nobet/sk_train_icerik_guard.py`) onu okur — iki kopya yok.
 *       Her metin alanı ROLÜNÜ taşır (`rol:<ad>` → sema.json `x-rol`); rol
 *       başına sığma bütçesi nöbette literal (M0 ölçümü, 393 pt).
 *   (2) UÇLAR — `/sk/train/*` cevap DTO'ları (`{ data }` zarfı) + gövdeler.
 *       Web/RN tipleri bu şemadan türetilir (`WEB-MIMARI-NOTU.md:111`); iOS
 *       `SKTrainModelleri` aynı alanları okur (TI-0).
 *
 * Kurallar: sabit cevap anahtarı YOK (soru nesneleri katı; `dogru`/`cevap`
 * alanı açılamaz) · sayaçlar elle yazılmaz (manifest katı; yükleyici türetir)
 * · her ders sabiti kaynak izi kodu taşır · istemcide hesap yok (§3.11: tur
 * sonucu, ücret, bakiye, ATR, kilit, karne yalnız sunucudan) · ödül alanı
 * yalnız KARAR 4 tablosu satır verirse VAR (§3.9; yoksa alan hiç gönderilmez).
 */
import type { Prisma, SkTrainDolum, SkTrainIlerleme, SkTrainSefer, SkTrainSinyal, SkTrainTur } from '@prisma/client';
import { z } from 'zod';

import { KLINE_ARALIK_MS } from '../market/klines.schema';
import { TRAIN_HATA_HTTP, TRAIN_KALIPLARI } from './kalip.arayuz';
import { CUMLE_DEGER_TURLERI, CUMLE_SINIRLARI } from './sonuc.cumlesi';

// ─── Ortak desenler ─────────────────────────────────────────────────────────

/** Ders kimliği ("P01"; sonraki dersler aynı biçimde). Dosya adı = küçük harf + ".json". */
export const DERS_ID_DESENI = /^[A-Z][A-Z0-9]{1,15}$/;
/** Kavram defteri v3 kimliği ("T024", "Y012", "A017"; 740 kavram). */
export const KAVRAM_ID_DESENI = /^[A-Z][0-9]{3}$/;
/** Kaynak izi kodu: 2 harf kategori + 6 Crockford Base32 (`kaynak-izi/kayit.json` › kod_kurali). */
export const KAYNAK_IZI_DESENI = /^[A-Z]{2}[0-9A-HJKMNP-TV-Z]{6}$/;
/** Ders sabiti adı (pilot kodundaki ad: FEE, IV, ATRN, MMR, BAL0 …). */
export const SABIT_ADI_DESENI = /^[A-Z][A-Z0-9_]*$/;
/** Yol kimliği. */
export const YOL_ID_DESENI = /^[a-z][a-z0-9-]{1,31}$/;
/** Baştaki/sondaki boşluk yok, en az bir karakter. */
const DOLU = /^\S(?:[\s\S]*\S)?$/;

/** Rol (sığma bütçesi): TRAIN-MIMARI-NOTU §3.5; sayılar nöbette. */
export const TRAIN_ROLLERI = ['baslik', 'vaat', 'etiket', 'satir'] as const;
export type TrainRolu = (typeof TRAIN_ROLLERI)[number];

const metin = (rol: TrainRolu) => z.string().min(1).regex(DOLU).describe(`rol:${rol}`);
const ikiDil = (rol: TrainRolu) => z.object({ en: metin(rol), tr: metin(rol) }).strict();

const ARALIKLAR = Object.keys(KLINE_ARALIK_MS) as [keyof typeof KLINE_ARALIK_MS, ...(keyof typeof KLINE_ARALIK_MS)[]];
export const TrainAralikSemasi = z.enum(ARALIKLAR);
export const TrainKalipSemasi = z.enum(TRAIN_KALIPLARI);

// ─── (1) İÇERİK ─────────────────────────────────────────────────────────────

/** Ders sabiti: değer + kaynak izi (zorunlu; ör. FEE → UCT88WB1, IV → MAVJMJWV). */
export const DersSabitiSemasi = z
  .object({
    deger: z.union([z.number(), z.string().min(1), z.boolean()]),
    kaynakIzi: z.string().regex(KAYNAK_IZI_DESENI),
  })
  .strict();

/** Bir dildeki ders metni (iki katman: yüzeyde başlık + vaat; açıklama ⓘ'de, cümle sonuçtan sonra). */
export const DersMetniSemasi = z
  .object({
    baslik: metin('baslik'),
    vaat: metin('vaat'),
    nasilCalisir: z.array(metin('satir')).min(1),
    /** Sonuçtan SONRA gelen cümleler; anahtar = sonuç türü (kalıbın `sonuc` anahtarlarıyla). */
    sonucCumleleri: z.record(z.string().regex(/^[a-z][a-zA-Z0-9-]*$/), metin('satir')),
  })
  .strict();

/** §3.5 soru biçimleri — her soru canlı grafikte 2–3 seçenekli bir an. */
export const SORU_BICIMLERI = ['karar-ani', 'tanima-turu', 'tahmin-turu'] as const;

const soruTabani = {
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,47}$/),
  /** Mum koşulu: soru hangi aralıkta, kalıbın hangi koşulunda doğar. */
  kurulum: z.object({ aralik: TrainAralikSemasi, kosul: z.string().min(1).regex(DOLU) }).strict(),
  soru: ikiDil('satir'),
  secenekler: z
    .array(z.object({ id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,23}$/), metin: ikiDil('etiket') }).strict())
    .min(2)
    .max(3),
};
/** Tanıma turunun doğrusu kuralın o anki GERÇEK mumlara uygulanmasıyla sunucuda hesaplanır. */
const kuralPuani = z.object({ kural: z.string().min(1).regex(DOLU) }).strict();
/** Tahmin turunu `ufukMum` mum sonra piyasa puanlar. */
const ufukPuani = z.object({ ufukMum: z.number().int().min(1).max(500) }).strict();

/**
 * Soru — sabit cevap anahtarı YOKTUR (nesneler katı: `dogru`/`cevap` açılamaz).
 * karar-ani: oyuncu seçer, sonucu mum verir · tanima-turu: kural + "neden"
 * satırı zorunlu · tahmin-turu: puanı ufuk mumu kapanınca piyasa verir.
 */
export const SoruSemasi = z.discriminatedUnion('bicim', [
  z.object({ ...soruTabani, bicim: z.literal('karar-ani'), puanlama: z.union([kuralPuani, ufukPuani]), neden: ikiDil('satir').optional() }).strict(),
  z.object({ ...soruTabani, bicim: z.literal('tanima-turu'), puanlama: kuralPuani, neden: ikiDil('satir') }).strict(),
  z.object({ ...soruTabani, bicim: z.literal('tahmin-turu'), puanlama: ufukPuani, neden: ikiDil('satir').optional() }).strict(),
]);

/** Telif ölçümü (TT tek koşu; null = ölçülmedi). `yayinda` için bayrakli = adIsabeti = 0. */
export const TelifSemasi = z
  .object({
    skor: z.number().min(0).nullable(),
    bayrakli: z.number().int().min(0).nullable(),
    adIsabeti: z.number().int().min(0).nullable(),
    olcumTarihi: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  })
  .strict();

export const DERS_TURLERI = ['KARAR', 'ALGI', 'BILGI'] as const;
export const DERS_DURUMLARI = ['taslak', 'denetimli', 'yayinda'] as const;
export const TR_DURUMLARI = ['pending', 'onayli'] as const;

export const DersSemasi = z
  .object({
    id: z.string().regex(DERS_ID_DESENI),
    kavramlar: z.array(z.string().regex(KAVRAM_ID_DESENI)).min(1),
    /** DERSLER tür kuralı: KARAR → mekanik · ALGI → tanıma turu · BİLGİ → ⓘ satırı. */
    tur: z.enum(DERS_TURLERI),
    kalip: TrainKalipSemasi,
    yol: z.string().regex(YOL_ID_DESENI).nullable(),
    durum: z.enum(DERS_DURUMLARI),
    /** TR metnin onayı ayrı (M5 S6-b' kalıbı): yazan onaylamaz, `pending` doğar. */
    durumTr: z.enum(TR_DURUMLARI),
    icerikSurumu: z.number().int().min(1),
    sabitler: z.record(z.string().regex(SABIT_ADI_DESENI), DersSabitiSemasi),
    metin: z.object({ en: DersMetniSemasi, tr: DersMetniSemasi }).strict(),
    /** TR'de bilerek EN kalan alanlar (ör. "nasilCalisir.2"); başka EN = TR eşitliği nöbette ihlal. */
    enKalir: z.array(z.string().regex(/^[a-zA-Z]+(?:\.(?:[a-zA-Z0-9-]+|\*))*$/)).optional(),
    sorular: z.array(SoruSemasi),
    telif: TelifSemasi,
    /** Pilot sayfası (iç kayıt; istemciye gitmez). */
    pilotKaynagi: z.string().min(1).nullable(),
  })
  .strict();
export type TrainDersi = z.infer<typeof DersSemasi>;

export const YolSemasi = z
  .object({
    id: z.string().regex(YOL_ID_DESENI),
    ad: ikiDil('etiket'),
    sira: z.number().int().min(1),
    dersler: z.array(z.string().regex(DERS_ID_DESENI)).min(1),
    /** Yolun kavramlarını gerçek veride birlikte kullanan sefer (§9 D3); `dersler` içinden. */
    kapanis: z.string().regex(DERS_ID_DESENI),
    rozetId: z.string().min(1).nullable(),
  })
  .strict();

/** Manifest — sayaç YOK (yükleyici türetir; M5 G7 dersi). */
export const ManifestSemasi = z
  .object({
    surum: z.number().int().min(1),
    yollar: z.array(YolSemasi),
    ustalik: z
      .object({
        onKosul: z.string().regex(YOL_ID_DESENI).nullable(),
        dersler: z.array(z.string().regex(DERS_ID_DESENI)),
      })
      .strict(),
  })
  .strict();
export type TrainManifesti = z.infer<typeof ManifestSemasi>;

// ─── (2) UÇLAR (§3.4) ───────────────────────────────────────────────────────

/** 409/400 kodları (tek satır; hata ekranı yok). */
export const TrainHataKoduSemasi = z.enum(Object.keys(TRAIN_HATA_HTTP) as [keyof typeof TRAIN_HATA_HTTP, ...(keyof typeof TRAIN_HATA_HTTP)[]]);

const p1x = z.number().int(); // P1X tamsayı (1 P1X = 1 cent; ekranda VIRTUAL $)
const zaman = z.string().datetime();

/**
 * Ödül — YALNIZ KARAR 4 tablosu (`src/content/sk/odul/tablo.json`) o olay için
 * en az bir değer verirse; satır yoksa ya da üç değer de null ise alan HİÇ
 * yok (§3.9 · KARAR 35 b). `null` = sayı yok, `0` = kararlaşmış sıfır.
 */
export const OdulDtoSemasi = z
  .object({ gold: z.number().int().min(0).nullable(), rozetId: z.string().min(1).nullable(), sezon: z.number().int().min(0).nullable() })
  .strict();

/** S-P08: ders kartı `bitis` değerleri = `train:kart.bitis.<bitis>` anahtarları. */
export const KART_BITISLERI = ['pozisyon'] as const;
export type KartBitisi = (typeof KART_BITISLERI)[number];

/** Ders kartı `yayma.aralik` değerleri = `train:kart.yayma.<aralik>` anahtarları (P06 kapanış Z1). */
export const YAYMA_ARALIKLARI = ['1m', '1h', '4h', '1d'] as const;
export type YaymaAraligi = (typeof YAYMA_ARALIKLARI)[number];

/** S-P14-2c (P14-PLAN d1 K7): ders kartı `adim.aralik` değerleri = `train:kart.adim.<aralik>` anahtarları (P14 `ARALIKLAR`). */
export const ADIM_ARALIKLARI = ['1m', '1h', '1d'] as const;
export type AdimAraligi = (typeof ADIM_ARALIKLARI)[number];

export const OYUNCU_DERS_DURUMLARI = ['bitti', 'devam', 'acik', 'kilitli'] as const;

/** Önizleme / nöbet akış kapsamı (pilot :697 TAM · ALT SINIR / KISMİ · ALT SINIR); okunamazsa null («—»). */
export const AkisKapsamSemasi = z.object({ tam: z.boolean(), kapsamBas: z.number().int().nonnegative().nullable() }).strict();

/**
 * X20 · S-P15-K (P15-PLAN §2 kare 1, pilot :697): ders kartının CANLI akış kapsam satırı. Alanın kendisi null = bu dersin
 * kartında satır YOK (P15 dışı); `{olcum: null}` = satır var, okunamadı → «—»; `{olcum: {tam, kapsamBas}}` = «FULL · FLOOR /
 * TAM · ALT SINIR» ya da «PART · FLOOR / KISMİ · ALT SINIR» (`train:p15.kapsam.tam|kismi`). Pencere açık mumun açılışından şimdiye.
 */
export const KartAkisKapsamSemasi = z.object({ olcum: AkisKapsamSemasi.nullable() }).strict();
export type KartAkisKapsami = z.infer<typeof KartAkisKapsamSemasi>;

export const DersKartiDtoSemasi = z
  .object({
    id: z.string(),
    baslik: z.string(),
    vaat: z.string(),
    kalip: TrainKalipSemasi,
    tur: z.enum(DERS_TURLERI),
    yol: z.string().nullable(),
    /** Süre = gerçek: mum aralığı × tur (uydurma dakika yok). */
    /**
     * Gerçek süre: mum aralığı × tur. null = sefer kalıpla biter, süre yok (KARAR 39: P08) ya da süre mumla
     * değil parçayla ölçülür (`yayma` dolu; ikisi birlikte dolu gelmez).
     */
    sure: z.object({ aralik: z.string(), tur: z.number().int().min(1) }).strict().nullable(),
    /**
     * P06 kapanış Z1: parçalı alım kalıbının kart süresi — varsayılan plan `parca` × `aralik` (ders sabitleri
     * `CFG_N` · `CFG_IV`; sefer = parça sayısı kadar aralık). İstemci `train:kart.yayma.<aralik>` anahtarını
     * `p1 = parca` ile çizer (çoğul `parca`da); hesap yapmaz. Bu kalıp dışında null.
     */
    yayma: z.object({ parca: z.number().int().min(1), aralik: z.enum(YAYMA_ARALIKLARI) }).strict().nullable(),
    /**
     * P07 kapanış K1: tur başına süren kalıbın kart süresi (mum yok, parça yok) — bir turun yaklaşık dakikası
     * (pilot kare 1 «ONE ROUND ~1 MIN»). İstemci `train:kart.birTur` anahtarını `p1 = yaklasikDk` ile çizer. Doluysa
     * `sure` null; bu kalıp dışında null.
     */
    turSuresi: z.object({ yaklasikDk: z.number().int().min(1) }).strict().nullable(),
    /**
     * S-P08 · §4 S2: sefer tur/mum sayısıyla değil bir koşulla biter (P08: canlı açılmış ve açıkken kaldıracı
     * değişmiş pozisyon kapanınca, KARAR 39). İstemci `train:kart.bitis.<bitis>` anahtarını çizer. Bu kalıplar dışında null.
     */
    bitis: z.enum(KART_BITISLERI).nullable(),
    /**
     * P09-PLAN §4 S4: sefer = okuma sayısı, her okuma kilitten ~`pencereSaat` sa sonra puanlanır (P09: `MAXO` · `WIN`×`IVMS`).
     * İstemci `train:kart.okuma` anahtarını `p1 = sayi`, `p2 = pencereSaat` ile çizer (çoğul `sayi`da). Doluysa `sure` null;
     * bu kalıp dışında null. Canlı sayaçlar burada değil, `gorunurDurum.sayac`ta.
     */
    okuma: z.object({ sayi: z.number().int().min(1), pencereSaat: z.number().int().min(1) }).strict().nullable(),
    /**
     * S-P04k (Onay 218; KUYRUK P09 K8): sefer bölgeyle ölçülür (P04: `IV` · `MAXZ`). İstemci `train:kart.bolge` anahtarını
     * `p1 = aralik` (mum), `p2 = enCok` ile çizer (çoğul `enCok`ta). Doluysa `sure` null; bu kalıp dışında null.
     */
    bolge: z.object({ aralik: z.string(), enCok: z.number().int().min(1) }).strict().nullable(),
    /**
     * P10-PLAN §4 S5: sefer = `sayi` ölçülen tahmin (P10: `ROUND`), günlük kapanışlar. İstemci `train:kart.tahmin` anahtarını
     * `p1 = sayi` ile çizer (çoğul `sayi`da). Doluysa `sure` null; bu kalıp dışında null.
     */
    tahmin: z.object({ sayi: z.number().int().min(1) }).strict().nullable(),
    /**
     * P11-PLAN §4 S5: tur başına mumu oyuncu seçer (P11: `N` tur · `IVLER`) — «10 × 15M» yanlış söz olurdu (1M de oynanır).
     * İstemci `train:kart.mumSecimi` anahtarını `p1 = tur`, `p2`/`p3` = `train:p11.mum.<aralik>` ile çizer (çoğul `tur`da);
     * tanımadığı aralık «—» (KARAR 149 güvenlik ağı, d1 K8). Doluysa `sure` null; bu dersler dışında null.
     */
    mumSecimi: z.object({ tur: z.number().int().min(1), araliklar: z.array(TrainAralikSemasi).length(2) }).strict().nullable(),
    /**
     * S-P14-2c (P14-PLAN d1 K7; denetim N5): `zamana-yayma` P14 kipinin kart süresi — varsayılan plan `sayi` adım × `aralik`
     * (`CFG_N` · `CFG_IV`). P06'nın «SLICE / PARÇA» sözü P14'te yanlış olurdu (hızlı plan her adımda almaz) → P14'ün kendi
     * anahtarı `train:kart.adim.<aralik>` («30 DAYS · 1 STEP A DAY / 30 GÜN · GÜNDE 1 ADIM»), `p1 = sayi` (çoğul `sayi`da).
     * P14'te `yayma` null (eski build P06 sözünü basmaz); doluysa `sure` null; bu kip dışında null.
     */
    adim: z.object({ sayi: z.number().int().min(1), aralik: z.enum(ADIM_ARALIKLARI) }).strict().nullable(),
    /**
     * S-P16-M (P16-PLAN d1 E1): sefer = `sayi` itki çağrısı (P16: `ROUND`), `sembol` coin sayısı, `aralik` mum (pilot kare 1
     * «6 İTKİ · 3 COIN · 15DK»). Kalıp `kartItki` kancasından; sabit eksik/bozuksa null (kart kancası ATMAZ, P14 E4 b). Bu kalıp dışında null.
     */
    itki: z.object({ sayi: z.number().int().min(1), sembol: z.number().int().min(1), aralik: TrainAralikSemasi }).strict().nullable(),
    /**
     * S-P18-1 (P18-PLAN §2 kare 1 · `kartAkis`): sefer = `sayi` sayılan pencere (P18: `ROUND`), `sembolSayisi` coin, `aralik`
     * pencere mumu (pilot «6 WINDOWS · 3 COINS · 15M» → `train:p18.kart.sefer`, çoğul `p1`). Kanca S-P18-2'de (sabitlerden,
     * ATMAZ — P14 E4 b); o güne dek üretici yazmaz. Opsiyonel (eski build toleransı, `akisKapsam` emsali); bu kalıp dışında null.
     * S-P18-1 seçimi: plan `{aralik, sembolSayisi}` der; `sayi` pilot kartının ilk sayısı için eklendi (`itki` emsali).
     */
    akis: z.object({ sayi: z.number().int().min(1), sembolSayisi: z.number().int().min(1), aralik: TrainAralikSemasi }).strict().nullable().optional(),
    /**
     * S-P12-3 (orkestra 11-07, 543 önerisi · KARAR 61): dersin sonucu kartın dışında bir yerde de okunuyorsa o yer — P12 «MIRROR IN ·
     * TRAIN › PROGRESS» (`train:kart.aynaYeri` + `.deger`) için `'ilerleme'`; öteki dersler null. iOS satırı ders kimliğinden DEĞİL bu
     * alandan çizer. Opsiyonel (eski build toleransı): üreticiler her zaman yazar; alanı tanımayan istemci satırı çizmez. `sure`u etkilemez.
     */
    aynaYeri: z.enum(['ilerleme']).nullable().optional(),
    /**
     * X20 · S-P15-K: P15 kartının canlı akış kapsam satırı (`KartAkisKapsamSemasi`). Kalıbın `kartAkisKapsam` kancasından
     * (`kalip.kayit.ts` › `kartAkisKapsami`); öteki dersler null. iOS satırı kalıp adından DEĞİL bu alandan çizer. Opsiyonel
     * (eski build toleransı, `aynaYeri` emsali): üreticiler her zaman yazar.
     */
    akisKapsam: KartAkisKapsamSemasi.nullable().optional(),
    kaynakIzleri: z.array(z.string()),
    oyuncuDurumu: z.enum(OYUNCU_DERS_DURUMLARI),
    /** Kilitliyse açılma koşulu (tek satır, KARAR 15). */
    kosul: z.string().nullable(),
    /**
     * Blok 532: bu dersin turunu oyuncu değil SUNUCU açar (canlı olay: P02 sinyal teklifi, P03 kırılım
     * çağrısı, P05 işaret). Kalıp kaydından türer (`kalip.kayit.ts` › `sunucuAcarMi`); istemci hesaplamaz —
     * true ise süren tur yokken de sefer ritmini sürdürür (yeni turu ancak sorarak görür).
     */
    sunucuAcar: z.boolean(),
    /**
     * Blok 533 · KARAR 139: biten seferden sonra yeni seferin gerçek açılış anı (P02: bitişten sonraki ilk 00:00 UTC);
     * şu an açılabiliyorsa ya da sefer sürüyorsa null. Bu andan önce `POST /dersler/:id/sefer` 409 LESSON_LOCKED
     * `details {neden: 'ERTESI_GUN', acilis}`. İstemci «START A NEW CAMPAIGN» yerine bu saati yazar.
     */
    yeniSeferAcilis: zaman.nullable(),
  })
  .strict();

export const DersDetayDtoSemasi = DersKartiDtoSemasi.extend({
  nasilCalisir: z.array(z.string()),
  /**
   * Blok 533 · KARAR 10: sonuç cümlesi ŞABLONLARI (isteğin dilinde; anahtar = karnenin `cumle[].anahtar`).
   * İstemci `{{ad}}` yerine `cumle[].degerler.ad`ı türüne göre biçimler; dal seçmez, hesap yapmaz.
   */
  sonucCumleleri: z.record(z.string()),
  sabitler: z.record(z.object({ deger: z.union([z.number(), z.string(), z.boolean()]), kaynakIzi: z.string() }).strict()),
}).strict();

export const DolumDtoSemasi = z
  .object({
    zaman,
    /** Dec(36,6) dize (kayıpsız). */
    fiyat: z.string(),
    adet: z.string(),
    yon: z.enum(['BUY', 'SELL']),
    ucretP1x: p1x,
    kaynak: z.string(),
  })
  .strict();

export const TurDtoSemasi = z
  .object({
    id: z.string(),
    sira: z.number().int(),
    kalip: TrainKalipSemasi,
    durum: z.enum(['BEKLIYOR', 'ACIK', 'KAPANDI', 'KACIRILDI_GECERLI', 'KACIRILDI_HATA', 'VOID', 'SURESI_DOLDU']),
    sembol: z.string(),
    aralik: z.string(),
    acilisMumMs: z.number().int().nullable(),
    kapanisMumMs: z.number().int().nullable(),
    karar: z.record(z.unknown()),
    sonuc: z.record(z.unknown()).nullable(),
    netP1x: p1x.nullable(),
    ucretP1x: p1x,
    oyuncuKarari: z.boolean(),
    /** Oyuncunun kararını verdiği an (seri günü bu anın UTC günü, §3.9). */
    kararAni: zaman.nullable(),
    kapatan: z.enum(['OYUNCU', 'SUNUCU']).nullable(),
    sinyalId: z.string().nullable(),
    olusturuldu: zaman,
    kapandi: zaman.nullable(),
    dolumlar: z.array(DolumDtoSemasi),
    /**
     * B9 (TS-K): kalıbın iç durumunun istemciye GÖRÜNÜR kısmı (ör. P03 "puanlanıyor n/5",
     * P02 kişisel bitiş). İstemci hesap yapmaz (§3.11); kalıp vermiyorsa null.
     */
    gorunurDurum: z.record(z.unknown()).nullable(),
    odul: OdulDtoSemasi.optional(),
  })
  .strict();

/** R3-PLAN (g) · P03 izleme hali (pilot sekmesi: — · BREAK · SCORING · OUTSIDE). */
export const P03_IZLEME_HALLERI = ['izliyor', 'kirilim', 'puanlaniyor', 'disarida'] as const;

/** R3-PLAN (g) · `kalip/tp-sl-tur.ts` › `p05Olcer` satırı (pilot P05-T030:550-552). */
export const P05OlcerSatiriSemasi = z
  .object({
    sembol: z.string(),
    hareketAtr: z.number().finite().nonnegative(),
    oran: z.number().finite().nonnegative(),
    yon: z.enum(['LONG', 'SHORT']),
    esikteMi: z.boolean(),
    ust: z.boolean(),
  })
  .strict();

const p03Uzaklik = z.object({ yuzde: z.number().finite(), fiyat: z.number().finite() }).strict();
/** R3-PLAN (g) · `kalip/cagri.ts` › `p03Izleme` satırı (pilot P03-T014:633-636 · :701-732). */
export const P03IzlemeSatiriSemasi = z
  .object({
    sembol: z.string(),
    ust: z.number().finite().positive(),
    alt: z.number().finite().positive(),
    fiyat: z.number().finite().positive(),
    yukariUzaklik: p03Uzaklik,
    asagiUzaklik: p03Uzaklik,
    hal: z.enum(P03_IZLEME_HALLERI),
    disariYon: z.union([z.literal(1), z.literal(-1)]).nullable(),
    puanlanan: z.number().int().min(0).nullable(),
    puanMumu: z.number().int().min(1),
    olayMumuMs: z.number().int().nonnegative().nullable(),
  })
  .strict();

// ─── sikisma (P15) izleme — S-P15-1 (P15-PLAN §3 «Uçlar») ───────────────────

/** P15 akış sınıfı (pilot `flowClass` P15-T099:493): on ZORUNLU AKIŞ · off AKIŞ YOK · part KISMEN ÖLÇÜLDÜ. */
export const AKIS_SINIFLARI = ['on', 'off', 'part'] as const;
const akisUsd = z.number().finite().nonnegative();
const akisAdet = z.number().int().nonnegative();
/** Alıcı taker payı (açık perp kline `[9] ÷ [5]`, 0…1); hacim 0 ya da okuma yok → null («—»). Puana girmez (d1 K3). */
const takerPayi = z.number().finite().min(0).max(1);

/**
 * S-P15-1 · akış rozeti — `akisOku` (`zorunlu-akis.okuyucu.ts`) okumasının sınıflı hâli; toplamlar ALT SINIR.
 * Sınıf sayılarla tutarlı olmak ZORUNDA (pilot sırası): okuma yok/hata → `part`, sayılar null, `kismi` true ·
 * `kismi` → `part` · `sikisan$ > 0 ∧ sikisan$ > karsi$` → `on` · değilse `off`. İstemci sınıf hesaplamaz.
 */
export const AkisRozetiSemasi = z
  .object({
    sinif: z.enum(AKIS_SINIFLARI),
    sikisan$: akisUsd.nullable(),
    karsi$: akisUsd.nullable(),
    nSikisan: akisAdet.nullable(),
    nKarsi: akisAdet.nullable(),
    kismi: z.boolean(),
  })
  .strict()
  .superRefine((a, ctx) => {
    const sayilar = [a.sikisan$, a.karsi$, a.nSikisan, a.nKarsi];
    const okumaYok = sayilar.every((x) => x === null);
    if (!okumaYok && sayilar.some((x) => x === null)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'akış sayıları ya hep var ya hep null' });
    const beklenen = okumaYok || a.kismi ? 'part' : a.sikisan$! > 0 && a.sikisan$! > a.karsi$! ? 'on' : 'off';
    if (okumaYok && !a.kismi) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'okuma yoksa kismi true' });
    if (a.sinif !== beklenen) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `akış sınıfı ${a.sinif} ≠ ${beklenen}` });
  });
export type AkisRozeti = z.infer<typeof AkisRozetiSemasi>;


/** Son zorunlu emir (pilot :767-768 «short çıktı / long çıktı»): zorla kapanan TARAF, emrin $'ı, borsa zamanı. */
export const P15SonEmirSemasi = z
  .object({ sembol: z.string(), taraf: z.enum(['short', 'long']), usd: akisUsd, zamanMs: z.number().int().nonnegative() })
  .strict();

/** «Bu mum» özeti (pilot :130-134): açık 15m mumun açılışından beri zorla çıkan short/long (alt sınır) + alıcı taker payı. */
export const P15BuMumSemasi = z
  .object({
    sembol: z.string(),
    mumMs: z.number().int().nonnegative(),
    short$: akisUsd.nullable(),
    long$: akisUsd.nullable(),
    nShort: akisAdet.nullable(),
    nLong: akisAdet.nullable(),
    kismi: z.boolean(),
    takerPayi: takerPayi.nullable(),
  })
  .strict();

/**
 * S-P15-1 · `SeferDto.p15Izleme` — sikisma nöbeti (pilot kare 2 + açık çağrının canlı rozeti, d1 E2 c). Satırlar P03
 * ızgarasıyla AYNI şema (ortak parça, ders 3); sonEmirler en yeni önce ≤ 4; `cagriRozeti` yalnız karar bekleyen
 * çağrıda (seçimden sonra rozet `gorunurDurum.akis`ta donar). Taze perp fiyatı ya da aralık yoksa alan null (OFFLINE).
 */
export const P15IzlemeSemasi = z
  .object({
    satirlar: z.array(P03IzlemeSatiriSemasi),
    akisKapsam: AkisKapsamSemasi.nullable(),
    sonEmirler: z.array(P15SonEmirSemasi).max(4),
    buMum: z.array(P15BuMumSemasi),
    cagriRozeti: z
      .object({ sembol: z.string(), kirilimMumMs: z.number().int().nonnegative(), yon: z.union([z.literal(1), z.literal(-1)]), akis: AkisRozetiSemasi, takerPayi: takerPayi.nullable() })
      .strict()
      .nullable(),
  })
  .strict();
export type P15Izleme = z.infer<typeof P15IzlemeSemasi>;

// ─── itki (P16) nöbet — S-P16-1 (P16-PLAN §3 «Uçlar») ───────────────────────

/** P16 dört yol (pilot STRAIGHT ON · RETEST, THEN GO · REST, THEN GO · IT FAILS); piyasanın yolu ayrıca `KARARSIZ` olabilir. */
export const ITKI_YOLLARI = ['DOGRUDAN', 'GERI_TEST', 'DINLENME', 'BASARISIZ'] as const;
export const ITKI_SONUC_YOLLARI = [...ITKI_YOLLARI, 'KARARSIZ'] as const;
const itkiOran = z.number().finite().nonnegative();
/** Üç ölçü (pilot «bu mum» `x× · x× · %`): aralık ÷ ATR · hacim ÷ ort. hacim · gövde ÷ aralık × 100. */
export const ItkiOlcuSemasi = z.object({ aralikBirim: itkiOran, hacimKati: itkiOran, govdeYuzdesi: z.number().finite().min(0).max(100) }).strict();

/**
 * Son itki satırı (nöbet ≤ 3, önizleme 1): itki mumu, yön, piyasanın yolu (henüz yoksa null), bu sefere çağrı açıldı mı.
 * S-P16-3 (546 notu): `j` = yolun karar verdiği mum (pilot son itkiler satırı :725 «MUM» sütunu); yol yok ya da KARARSIZ → null
 * (pilot «—»; okunan/M ara hâli istemcide değil — KARARSIZ'da j yok). Yolu olan satırda j zorunlu dolu.
 */
export const ItkiSatiriSemasi = z
  .object({
    sembol: z.string(), mumMs: z.number().int().nonnegative(), yon: z.union([z.literal(1), z.literal(-1)]), yol: z.enum(ITKI_SONUC_YOLLARI).nullable(),
    j: z.number().int().min(1).nullable(), cagri: z.boolean(),
  })
  .strict()
  .refine((s) => (s.yol === null || s.yol === 'KARARSIZ' ? s.j === null : s.j !== null), { message: 'j yalnız kararlı yolda dolu' });

/**
 * S-P16-1 · `SeferDto.p16Izleme` — itki nöbeti (pilot kare 2): sembol başına aralık birimi (ATR, $) · son fiyat · ort. hacim
 * (önceki VOL_N) · oluşan mumun canlı ölçüsü (`buMum`, çağrı yalnız kapanışta) · son itkiler ≤ 3. Taze veri yoksa alan null (OFFLINE).
 */
export const P16IzlemeSatiriSemasi = z
  .object({
    sembol: z.string(),
    aralikBirim: z.number().finite().positive(),
    fiyat: z.number().finite().positive(),
    ortHacim: z.number().finite().nonnegative(),
    buMum: ItkiOlcuSemasi.nullable(),
    sonItkiler: z.array(ItkiSatiriSemasi).max(3),
  })
  .strict();
export const P16IzlemeSemasi = z.array(P16IzlemeSatiriSemasi);

// ─── akis (P18) nöbet — S-P18-1 (P18-PLAN §3 «Uçlar» · «Hüküm gizliliği») ────────

/** P18 dört okuma (pilot `READS`; H UYUM · A EMİLİM · D AYRIŞMA · B DENGE — `train:p18.okuma.<kod>`). */
export const AKIS_OKUMALARI = ['H', 'A', 'D', 'B'] as const;
const akisMs = z.number().int().nonnegative();
/** Şerit noktası: dakika açılışı + pencere başından birikimli fark (Σ 2·tb − v); delikte null (istemci kırık çizer, KESİK). */
export const AkisSeritNoktasiSemasi = z.object({ dakikaMs: akisMs, birikimli: z.number().finite().nullable() }).strict();
/**
 * W'nin hükmü (okuma · `dX` · `pX`): yalnız gizlilik kuralı açtığında gönderilir (kapanış + DUE_MS geçti ∧ bu seferde W'nin
 * etkin kartı yok — üç sembolde birden, d1 E2 + K4). `dX` = (alınan − satılan) ÷ hacim (−1…+1); `pX` = (kapanış − açılış) ÷ ATR.
 */
export const AkisHukmuSemasi = z
  .object({ W: akisMs, sym: z.string(), okuma: z.enum(AKIS_OKUMALARI), dX: z.number().finite().min(-1).max(1), pX: z.number().finite() })
  .strict();
/** Hükmü okunamayan pencere (kline deliği / `v = 0` / ATR dilimi ardışık değil) — pilot «KESİK». */
export const AkisKesikSemasi = z.object({ W: akisMs, sym: z.string(), kesik: z.literal(true) }).strict();

/**
 * X223 · oluşan pencerenin canlı ölçüsü (pilot `liveWin`; kare 2 bekleme kartı ve çip deltası): pencere [W, şimdi], oluşan dakika
 * DAHİL. `alinan` / `satilan` / `hacim` (= alınan + satılan, KARAR 158) taban birim; `dX` = (alınan − satılan) ÷ (alınan + satılan), hacim 0 ise 0; `pX` = (son kapanış −
 * ilk açılış) ÷ `atr` — ATR okunamazsa null. Sayılar sunucuda (KARAR 146). Hüküm (okuma) DEĞİL: pencere kapanmadan okuma yok.
 */
export const AkisOlusanPenceresiSemasi = z
  .object({
    W: akisMs,
    dX: z.number().finite().min(-1).max(1),
    pX: z.number().finite().nullable(),
    alinan: z.number().finite().nonnegative(),
    satilan: z.number().finite().nonnegative(),
    /** KARAR 158: pencere hacmi = alınan + satılan (taban birim; istemcide WINDOW VOL. / PENCERE HACMİ). */
    hacim: z.number().finite().nonnegative(),
  })
  .strict();

/**
 * S-P18-1 · `SeferDto.p18Izleme` — fark nöbeti (pilot kare 2), sembol başına son 60 dk: 1m mumlar (fiyat çizgisi) · pencere
 * şeritleri (her pencere başında 0) · oluşan dakikanın kısmi noktası · ATR (aralık birimi; okunamazsa null) · son pencerelerin
 * hükmü (gizlilik kuralıyla; açılabilir W yoksa listede yok). Taze veri yoksa satır null değil, alan null (OFFLINE).
 * X223 (add-only, KARAR 149): `pencere` — oluşan pencerenin ölçüsü; oluşan mum yok / delik / kayıp → null («—»).
 */
export const P18IzlemeSatiriSemasi = z
  .object({
    sembol: z.string(),
    atr: z.number().finite().positive().nullable(),
    mumlar: z.array(z.object({ dakikaMs: akisMs, o: z.number().finite().positive(), h: z.number().finite().positive(), l: z.number().finite().positive(), c: z.number().finite().positive() }).strict()).max(61),
    serit: z.array(AkisSeritNoktasiSemasi).max(61),
    olusan: AkisSeritNoktasiSemasi.nullable(),
    hukumler: z.array(z.union([AkisHukmuSemasi, AkisKesikSemasi])).max(5),
    pencere: AkisOlusanPenceresiSemasi.nullable(),
  })
  .strict();
export const P18IzlemeSemasi = z.array(P18IzlemeSatiriSemasi);

export const SeferDtoSemasi = z
  .object({
    id: z.string(),
    dersId: z.string(),
    durum: z.enum(['ACIK', 'BITTI', 'IFLAS', 'VOID', 'SURESI_DOLDU']),
    baslangicP1x: p1x,
    bakiyeP1x: p1x,
    /** null = sefer kalıpla biter (KARAR 39). `baslangicP1x == 0` → istemci bakiye satırı çizmez, `bakiyeP1x` = NET. */
    hedefTur: z.number().int().nullable(),
    bitenTur: z.number().int(),
    acildi: zaman,
    bitti: zaman.nullable(),
    /** Defter = turların akan listesi (KARAR 2). */
    turlar: z.array(TurDtoSemasi),
    karne: z.record(z.unknown()).nullable(),
    /**
     * Blok 533: sefer SÜRERKEN karnenin o anki hâli (aynı kalıp `karne`si, durum `ACIK`; pilotların canlı
     * karnesi — ör. P05 3. girişten sonra cümle). Sefer bitince null; bitmiş seferin karnesi `karne`.
     */
    araKarne: z.record(z.unknown()).nullable(),
    /** Sıradaki tur ne zaman (sunucunun mum takvimi); bilinmiyorsa null. */
    siradakiTur: zaman.nullable(),
    /**
     * R3-PLAN (g) · KARAR 146: P05 bekleme ölçeri (açık P05 seferinde, tur olsa da olmasa da). Öteki dersler,
     * biten sefer ya da taze fiyat/mum yok → null (OFFLINE). Sayılar algılayıcının kendi ölçümü; istemci hesaplamaz.
     */
    p05Olcer: z.array(P05OlcerSatiriSemasi).nullable(),
    /** R3-PLAN (g) · KARAR 146: P03 izleme ızgarası (sembol başına aralık · uzaklık · hal). Aynı null kuralı. */
    p03Izleme: z.array(P03IzlemeSatiriSemasi).nullable(),
    /** S-P15-1 · P15 sıkışma nöbeti (aralıklar + son zorunlu emirler + bu mum + açık çağrının canlı rozeti). Aynı null kuralı. */
    p15Izleme: P15IzlemeSemasi.nullable(),
    /** S-P16-1 · P16 itki nöbeti (sembol başına aralık birimi · fiyat · ort. hacim · bu mum · son itkiler). Aynı null kuralı. */
    p16Izleme: P16IzlemeSemasi.nullable(),
    /** S-P18-1 · P18 fark nöbeti (sembol başına 1m mumlar · şerit · oluşan dakika · ATR · gizlilikli hükümler). Aynı null kuralı. */
    p18Izleme: P18IzlemeSemasi.nullable(),
    odul: OdulDtoSemasi.optional(),
  })
  .strict();

export const SinyalDtoSemasi = z
  .object({
    id: z.string(),
    dersId: z.string(),
    sembol: z.string(),
    aralik: z.string(),
    mumMs: z.number().int(),
    yon: z.enum(['LONG', 'SHORT']),
    pencereBitis: zaman,
    /** Kural açık (KARAR 5): sinyali doğuran kuralın girdileri. */
    kural: z.record(z.unknown()),
    olusturuldu: zaman,
  })
  .strict();

export const YolDtoSemasi = z
  .object({
    id: z.string(),
    ad: z.string(),
    sira: z.number().int(),
    dersler: z.array(z.object({ id: z.string(), oyuncuDurumu: z.enum(OYUNCU_DERS_DURUMLARI) }).strict()),
    kapanis: z.string(),
    biten: z.number().int().min(0),
    yayindaki: z.number().int().min(0),
    kilitli: z.boolean(),
    kosul: z.string().nullable(),
    rozet: z.object({ id: z.string(), kazanildi: z.boolean() }).strict().nullable(),
  })
  .strict();

export const UstalikDtoSemasi = z
  .object({ acik: z.boolean(), kosul: z.string().nullable(), yayindakiDers: z.number().int().min(0) })
  .strict();

export const HomeDtoSemasi = z
  .object({
    bugununDersi: DersKartiDtoSemasi.nullable(),
    yollar: z.array(YolDtoSemasi),
    sayaclar: z
      .object({
        bitenDers: z.number().int().min(0),
        karneOrtalamasi: z.number().nullable(),
        /** Tek seri: `UserMissionProgress.currentStreak` (ikinci sayaç yok). */
        dailyStreak: z.number().int().min(0),
      })
      .strict(),
    ustalik: UstalikDtoSemasi,
    nabiz: z.object({ bekleyenKarne: z.number().int().min(0), acikSinyal: z.number().int().min(0) }).strict(),
  })
  .strict();

export const YollarDtoSemasi = z.object({ yollar: z.array(YolDtoSemasi), ustalik: UstalikDtoSemasi }).strict();

export const IlerlemeDersDtoSemasi = z
  .object({ dersId: z.string(), bitenSefer: z.number().int().min(0), enIyiKarne: z.record(z.unknown()).nullable(), sonOynama: zaman.nullable() })
  .strict();

/**
 * P02 kişisel süre (tetikten girişe, KARAR 14) — `GET /ilerleme` ve `GET /sinyaller`
 * aynı şekli ve aynı ölçümü taşır (`kalip/sinyal-seferi.ts` › `girisGecikmesiMs`).
 * 5 ölçümden önce alan null'dır (istemci "—"); sayı uydurulmaz.
 */
export const KisiselSureDtoSemasi = z.object({ olcum: z.number().int().min(5), ortalamaMs: z.number(), medyanMs: z.number() }).strict();

/**
 * P12-PLAN §3 «Uçlar» · İlerleme (S-P12-1, d1 K9): «Kayıp aynası» — SON BİTEN P12 seferinin karnesinin ayna alt kümesi
 * (`karneJson`'dan; süren sefer ilerleme yolunda gösterilmez). Süreler ms; `hw`/`hl` o taraf yoksa null; `oran` = hl ÷ hw
 * yalnız `hw > 0 ∧ hl != null` (NOT-5), yoksa null. `*Bitti` = çözülen izleme (TP/SL), `*Izleniyor` = süren, `*Void` ayrı
 * ve paydaya girmez (DÜZELT-1). İzleme durumu ham değer olarak çıkmaz (KARAR 149). Biten P12 seferi yoksa alan null.
 */
const sayac = z.number().int().nonnegative();
const tutmaMs = z.number().finite().nonnegative();
export const KayipAynasiDtoSemasi = z
  .object({
    n: sayac, w: sayac, l: sayac,
    hw: tutmaMs.nullable(), hl: tutmaMs.nullable(), oran: z.number().finite().nonnegative().nullable(),
    h: sayac,
    hwTp: sayac, hwBitti: sayac, hwIzleniyor: sayac, hwVoid: sayac,
    hlSl: sayac, hlBitti: sayac, hlIzleniyor: sayac, hlVoid: sayac,
    netP1x: p1x, ucretP1x: p1x,
    seferId: z.string().min(1),
  })
  .strict();

export const IlerlemeDtoSemasi = z
  .object({
    seferler: z.array(
      z
        .object({ id: z.string(), dersId: z.string(), durum: z.enum(['ACIK', 'BITTI', 'IFLAS', 'VOID', 'SURESI_DOLDU']), bitti: zaman.nullable(), karne: z.record(z.unknown()).nullable() })
        .strict(),
    ),
    /** Ders başına: biten sefer, en iyi karne, son oynama (`SkTrainIlerleme`). */
    dersler: z.array(IlerlemeDersDtoSemasi),
    /** P02 kişisel süre (sinyalden girişe) — ≥ 5 ölçümden sonra; öncesi null (KARAR 14). */
    kisiselSure: KisiselSureDtoSemasi.nullable(),
    /** P12 «Kayıp aynası» (üst düzey, P02 `kisiselSure` emsali; `dersler[]` içinde değil) — biten P12 seferi yoksa null. */
    kayipAynasi: KayipAynasiDtoSemasi.nullable(),
  })
  .strict();

// Gövdeler -------------------------------------------------------------------

/**
 * POST /sefer/:id/tur — `karar` kalıbın KENDİ Zod'uyla doğrulanır
 * (`TrainKalibi.dogrula`, TS-2x); burada yalnız zarf + kalıp ayrımı.
 */
export const TurAcGovdesiSemasi = z.object({ kalip: TrainKalipSemasi, karar: z.record(z.unknown()) }).strict();
/** POST /tur/:id/karar — gövde kalıbın `kararVer`ine gider. */
export const KararGovdesiSemasi = z.object({ karar: z.record(z.unknown()) }).strict();
/** GET /dersler?yol= */
export const DerslerSorgusuSemasi = z.object({ yol: z.string().regex(YOL_ID_DESENI).optional() }).strict();

// ─── tp-sl-tur (P01 · P05 · P11) görünür durum + P01 önizleme (Blok 528) ──────────
// İstemci TP/SL çizgisini bu sayılarla çizer; hiçbirini kendisi hesaplamaz (§3.11).

const fiyat = z.number().finite().positive();
const ms = z.number().int().nonnegative();

/**
 * Blok 533 · karne `cumle[]` satırı (`sonuc.cumlesi.ts`). `degerler` anahtarları şablonun `{{…}}` tutucularıyla
 * birebir (nöbet `sk-train-cumle`). `deger: null` → «—».
 */
export const CumleSatiriSemasi = z
  .object({
    // Ders JSON `sonucCumleleri` anahtarı ya da (KARAR 140, P04 olay cümlesi) `train:` i18n anahtarı.
    anahtar: z.string().regex(/^(?:[a-z][a-zA-Z0-9-]*|train:[a-z][a-zA-Z0-9.]*)$/),
    degerler: z.record(
      z
        .object({
          tur: z.enum(CUMLE_DEGER_TURLERI),
          deger: z.union([z.number().finite(), z.string().min(1)]).nullable(),
          ondalik: z.number().int().min(0).max(4),
          /** S-P07: değerin önüne aynen yazılan sınır işareti (`<` · `>` · `≥`); yoksa alan yok. */
          sinir: z.enum(CUMLE_SINIRLARI).optional(),
          /** X63: değerin önüne çizilen ad (`train:` i18n anahtarı, istemci t(); katalogda yoksa «—»). */
          onEtiket: z.string().regex(/^train:[a-z][a-zA-Z0-9._]*$/).optional(),
        })
        .strict()
        // X63: `etiket` değeri `train:` önekli i18n anahtarıdır (istemci t() ile çizer); boş ya da öneksiz olamaz.
        .refine((v) => v.tur !== 'etiket' || (typeof v.deger === 'string' && /^train:[a-z][a-zA-Z0-9._]*$/.test(v.deger)), {
          message: 'etiket deger must be a train: i18n key',
          path: ['deger'],
        }),
    ),
  })
  .strict();

/**
 * `TurDto.gorunurDurum` — kalıp `tp-sl-tur`. Sayılar turun kendi iç durumundan (sunucunun hesabı).
 * Null kuralı: `isaret` (P05 karar penceresi) → giris/girisMs/tp/sl/bitisMs null, pencereBitisMs dolu ·
 * `pozisyon` → giris/tp/sl dolu, bitisMs P05'te karar + ROUND_MS, P01'de null (süre yok) ·
 * `birak` (P05 bıraktı; pozisyon yok) → giris = karar anının fiyatı, tp/sl null, bitisMs dolu ·
 * `baslangic` = P05 hareketin başlangıcı (girince SL buraya konur), P01'de null.
 */
export const TpSlGorunurDurumSemasi = z
  .object({
    ders: z.enum(['P01', 'P05', 'P11', 'P12']),
    faz: z.enum(['isaret', 'pozisyon', 'birak']),
    sembol: z.string(),
    yon: z.enum(['LONG', 'SHORT']),
    atr: fiyat,
    giris: fiyat.nullable(),
    girisMs: ms.nullable(),
    tp: fiyat.nullable(),
    sl: fiyat.nullable(),
    bitisMs: ms.nullable(),
    pencereBitisMs: ms.nullable(),
    baslangic: fiyat.nullable(),
    /**
     * Blok 533: P05 izinin noktaları — hareketin başı (START) · işaret (FLAG) · karar (girildi/bırakıldı; işarette null). P01 null.
     * Blok 542-c · KARAR 146: `enIyiP` = işaret anından beri işaret yönündeki en iyi fiyat (LONG en yüksek, SHORT en düşük;
     * pilot `bestSoFar`, son taze fiyat dahil) — iz ölçeğinin tepesi. Bitmiş turda ve eski kayıtta null.
     */
    iz: z
      .object({ originT: ms, origin: fiyat, flagT: ms, flagP: fiyat, decT: ms.nullable(), decP: fiyat.nullable(), enIyiP: fiyat.nullable() })
      .strict()
      .nullable(),
    /** Blok 533: açık pozisyonun kilitli planı (yalnız `pozisyon`; öteki fazlarda null). */
    plan: z
      .object({
        hedefNetP1x: p1x, stopNetP1x: p1x, rrBrut: z.number().finite(), rrNet: z.number().finite().nullable(),
        basaBas: z.object({ d: z.number().finite(), p: z.number().finite(), x: z.number().finite().nullable() }).strict(),
      })
      .strict()
      .nullable(),
    /**
     * Blok 533: turun CANLI hâli (son taze fiyatla; fiyat taze değilse null = OFFLINE «—»). Bir fazın alanı
     * dolu, ötekiler null: `acik` (pozisyon: brüt · ücret · net, P05 R) · `simdiGirersen` (P05 işaret
     * penceresi, ENTRY DELAY) · `birakSonrasiAtr` (P05 bırakış).
     */
    canli: z
      .object({
        fiyat, zamanMs: ms,
        acik: z.object({ brutP1x: p1x, ucretP1x: p1x, netP1x: p1x, R: z.number().finite().nullable() }).strict().nullable(),
        simdiGirersen: z
          .object({
            delayS: z.number().finite(), delayC: z.number().int(), pastATR: z.number().finite(), stopATR: z.number().finite(), chase: z.boolean(),
            pct: z.number().finite().nullable(), stopIsaretteAtr: z.number().finite(), riskP1x: p1x, ucretP1x: p1x,
          })
          .strict()
          .nullable(),
        birakSonrasiAtr: z.number().finite().nullable(),
      })
      .strict()
      .nullable(),
    /**
     * P11-PLAN §3 (S-P11-1): turun mumu — oyuncunun seçtiği, ATR'nin ölçüldüğü aralık (`IVLER`'den). P01 · P05 null
     * (aralık ders sabiti `IV`). Grafik aralığı tur varken bu (I-P11a).
     */
    iv: TrainAralikSemasi.nullable(),
    /**
     * P11-PLAN §0 «Ücret ÷ R»: bilet ÜCRET ÷ R = SL çıkışındaki iki dolumun ücreti ÷ RISK (`ucretSlP1x / RISK`, 0…1). Tek sahip
     * Server (KARAR 61); istemci bölme yapmaz, çubuk genişliği bu sayıdan. P01 · P05 null.
     */
    ucretOrani: z.number().finite().min(0).nullable(),
    /**
     * P12-PLAN §3 «Uçlar» (S-P12-1): ŞİMDİ KAPAT isteğinin anı — Server kendi saatiyle, sefer kilidi içinde yazar
     * (`kararAniKilitte`, d1 E3); dolum mum hattında, istekten sonraki ilk işlemden. Ara hâl 6 («CLOSING / KAPANIYOR»)
     * bu alan dolu ∧ tur ACIK iken. İstek yok → null; P01 · P05 · P11 her zaman null (alan zorunlu, `.strict()`).
     */
    kapatIstegiMs: ms.nullable(),
    /**
     * X56 (P04 `bolgeler[].olay` rolü, KARAR 61/140): kapanan ya da VOID turun olay cümlesi — `train:p01.olay.*` /
     * `train:p11.olay.*` (i18n kataloğu; pilot kare 2 `#son2` baytı). Sunucu turun `sonuc`undan kurar (`{{p1}}` tur sırası ·
     * `{{p2}}` net · `{{p3}}` brüt); istemci hesaplamaz. Açık turda ve P05 · P12'de null (alan zorunlu, `.strict()`).
     */
    olay: CumleSatiriSemasi.nullable(),
  })
  .strict();
export type TpSlGorunurDurum = z.infer<typeof TpSlGorunurDurumSemasi>;

/**
 * Blok 533 · `TurDto.gorunurDurum` — kalıp `sinyal-seferi` (P02). Teklif bekliyorken `giris` null ve
 * `pencereBitisMs` = kişisel pencere sonu; girişten sonra `giris` (stop · hedef · süre sonu · boyut · risk)
 * dolu, `pencereBitisMs` null. `canli` = son taze fiyatla açık brüt/ücret/net (taze değilse ya da
 * girilmediyse null).
 */
export const P02GorunurDurumSemasi = z
  .object({
    yon: z.enum(['LONG', 'SHORT']),
    pencereBitisMs: ms.nullable(),
    giris: z
      .object({
        fiyat, sl: fiyat, tp: fiyat, adet: z.number().finite().positive(), atr: fiyat, riskYuzde: z.number().finite().positive(),
        riskP1x: p1x, girisMs: ms, bitisMs: ms,
      })
      .strict()
      .nullable(),
    canli: z
      .object({ fiyat, zamanMs: ms, acik: z.object({ brutP1x: p1x, ucretP1x: p1x, netP1x: p1x }).strict() })
      .strict()
      .nullable(),
  })
  .strict();
export type P02GorunurDurum = z.infer<typeof P02GorunurDurumSemasi>;

/** Blok 532 · `tur.atama.ts` yeri: `turNo` ≥ 1, `yer` 1…tur boyu. Yalnız SAYILAN kayıt yer alır. */
export const TurYeriSemasi = z.object({ turNo: z.number().int().min(1), yer: z.number().int().min(1) }).strict();

/**
 * `TurDto.gorunurDurum` — kalıp `cagri` (P03). `turYeri` = karar verilmiş (GIR · BEKLE · GEC) çağrının
 * seferdeki yeri (Blok 517 A3, karar anında bir kez yazılır, VOID olsa da kalır); seçimsiz/karar bekleyen
 * çağrıda ve A3 öncesi kayıtta null → istemci `ROUND n/…` sayacını `tur.sira`dan DEĞİL buradan okur.
 */
export const CagriGorunurDurumSemasi = z
  .object({
    secim: z.enum(['GIR', 'BEKLE', 'GEC', 'YOK']).nullable(),
    sonKararMs: ms,
    puanlanan: z.number().int().min(0),
    puanMumu: z.number().int().min(1),
    dogrulandi: z.boolean().nullable(),
    turYeri: TurYeriSemasi.nullable(),
  })
  .strict();
export type CagriGorunurDurum = z.infer<typeof CagriGorunurDurumSemasi>;

/**
 * P04 bölge durumları (pilot kodları): wait BEKLİYOR · eval PUANLANIYOR · held TUTTU · broken KIRILDI · flat TEPKİSİZ · expired SINANMADI ·
 * void VOID · VERİ YOK (KARAR 140: yalnız kaydı alınamayan dakikaya uzanan bölge; `resT` = o dakikanın sonu).
 */
export const BOLGE_DURUMLARI = ['wait', 'eval', 'held', 'broken', 'flat', 'expired', 'void'] as const;

/**
 * `TurDto.gorunurDurum` — kalıp `bolge` (P04). Alan adları kalıbın iç kaydı `Bolge`nin adlarıdır
 * (pilot adları). `bitisMs` = `lockT + EXPIRE` yalnız `wait`te (sınanmazsa SINANMADI olacağı an);
 * öteki durumlarda null. `touchT` (ilk değiş) · `resT` (sonuç anı) · `closes` (puanlanan 5m kapanış)
 * olmadıysa null. `turYeri` = turun en son çizilen bölgesinin yeri (`siraninTurYeri(n, 3)`).
 */
export const BolgeGorunurDurumSemasi = z
  .object({
    bolgeler: z.array(
      z
        .object({
          id: z.string().min(1),
          n: z.number().int().min(1),
          round: z.number().int().min(1),
          y0: fiyat,
          y1: fiyat,
          side: z.enum(['S', 'R']),
          st: z.enum(BOLGE_DURUMLARI),
          turns: z.number().int().min(0),
          lockT: ms,
          bitisMs: ms.nullable(),
          touchT: ms.nullable(),
          resT: ms.nullable(),
          closes: z.number().int().min(0).nullable(),
          /** Blok 533 «Değme anı»: kilit/değme fiyatı, kilit ATR'si, boy/uzaklık ATR, kenardan en iyi uzaklaşma ($ · ATR). */
          lockP: fiyat,
          touchP: fiyat.nullable(),
          atr: fiyat,
          wAtr: z.number().finite(),
          dAtr: z.number().finite(),
          best: z.number().finite().nullable(),
          bestAtr: z.number().finite().nullable(),
          /** Tutma: fiyat bu seviyeye varırsa TUTTU (kenardan AWAY × ATR) · kırılma: 5m kapanış bunun ötesinde → KIRILDI. */
          tutmaEsigi: fiyat,
          kirilmaKapanisi: fiyat,
          puanMumu: z.number().int().min(1),
          /** Bekleyen bölgede canlı fiyata uzaklık (taze fiyat yoksa ya da bölge beklemiyorsa null). */
          uzaklik: z.object({ fiyat: z.number().finite().min(0), atr: z.number().finite().min(0) }).strict().nullable(),
          /**
           * Bölgenin olay cümlesi: sonuçlanan bölgede p04.json (tuttu · kirildi · tepkisiz · sinanmadi); KARAR 140 · pilot
           * `toast` — puanlanan bölgede `train:p04.olay.degdi`, VOID bölgede `train:p04.olay.void` (i18n kataloğu); bekleyende null.
           */
          olay: CumleSatiriSemasi.nullable(),
        })
        .strict(),
    ),
    turYeri: TurYeriSemasi.nullable(),
    canli: z.object({ fiyat, zamanMs: ms }).strict().nullable(),
  })
  .strict();
export type BolgeGorunurDurum = z.infer<typeof BolgeGorunurDurumSemasi>;

// ─── zamana-yayma (P06; P14 aynı kalıp) görünür durum — S-P06 ───────────────

const dolar = z.number().finite();
const pozitif = z.number().finite().positive();
/** Plan anahtarları (`kalip/zamana-yayma.ts` `PLANLAR`; döngüsel içe aktarma yok — test eşitler). */
export const IKI_PLAN = ['now', 'spread'] as const;
/** S1: koşu grafiğinin yol aralığı (plan aralığından sunucu seçer; istemci `klines(startTime)` çeker). */
export const KOSU_GRAFIGI_ARALIKLARI = ['1m', '5m', '15m', '1h'] as const;

const IkiPlanSatiriSemasi = z
  .object({
    ort: pozitif, adet: pozitif, nakit: z.number().finite().nonnegative(), ucret: z.number().finite().nonnegative(),
    deger: dolar.nullable(), net: dolar.nullable(), enKotu: dolar,
  })
  .strict();
const ParcaAniSemasi = z.object({ zamanMs: ms, fiyat, usd: pozitif, adet: pozitif }).strict();

/**
 * `TurDto.gorunurDurum` — kalıp `zamana-yayma` (pilot kare 3 `seferCiz` + `planTablo`). Sayılar
 * `zamanaYaymaAnlik`ın (sunucunun canlı fiyatıyla). Null kuralı: canlı fiyat yoksa ya da tur bittiyse
 * `canli`, `planlar.*.deger`/`net` ve `fark` null (iskelet aynı); ort · adet · nakit · ücret · en kötü ·
 * dip/tepe dolumlardan ve işlenmiş yoldan (fiyat istemez). `siradakiParcaMs` hepsi alınınca null.
 */
export const ZamanaYaymaGorunurDurumSemasi = z
  .object({
    plan: z
      .object({ sembol: z.string().min(1), tutar: z.number().int().positive(), parca: z.number().int().positive(), aralik: z.string().min(1), secim: z.enum(IKI_PLAN) })
      .strict(),
    parca: z.number().int().nonnegative(),
    toplamParca: z.number().int().positive(),
    baslangicMs: ms,
    /**
     * Plan saati bitişi = START + n × aralık (son parça bir aralık ÖNCE, `dolumlar.spread` son anı). Tur bu anda
     * değil, bu andan sonraki ilk gerçek fiyat örneği işlenince kapanır (worker, saniyeler) → geri sayım 0'a
     * vardığında tur hâlâ açık olabilir: «kapanıyor» hâli `turBitisMs` dolana dek sürer.
     */
    planBitisMs: ms,
    /** S-P06 d2: turun gerçek kapanış anı (worker'ın terminal geçişi, DB `kapandi`); tur açıkken null. */
    turBitisMs: ms.nullable(),
    siradakiParcaMs: ms.nullable(),
    dip: fiyat,
    tepe: fiyat,
    planlar: z.object({ now: IkiPlanSatiriSemasi, spread: IkiPlanSatiriSemasi }).strict(),
    dolumlar: z.object({ now: z.array(ParcaAniSemasi), spread: z.array(ParcaAniSemasi) }).strict(),
    fark: dolar.nullable(),
    grafik: z.object({ aralik: z.enum(KOSU_GRAFIGI_ARALIKLARI), baslangicMs: ms }).strict(),
    canli: z.object({ fiyat, zamanMs: ms }).strict().nullable(),
  })
  .strict();
export type ZamanaYaymaGorunurDurum = z.infer<typeof ZamanaYaymaGorunurDurumSemasi>;

/**
 * Blok 532 · P04 çizim reddi (`POST /sefer/:id/tur`, 400): mevcut hata zarfı
 * `{status, message, code: 'INVALID_DECISION', details}`; `details.neden` makinece okunur kod.
 */
/**
 * S-P08 d1 · Z1: 409 `MARKET_OFFLINE` makinece okunur nedeni (`details.neden`) — perp/tasfiye yolu; istemci ara hâlini
 * mesajdan değil koddan seçer (`SAAT_OTURUYOR` → `tasfiye.saatOturuyor`, `FUNDING_BEKLIYOR` → `tasfiye.fundingBekliyor`).
 */
export const PIYASA_KAPALI_NEDENLERI = ['CANLI_BAYAT', 'PERP_EKSIK', 'ATR_YOK', 'FUNDING_ANI_YOK', 'FUNDING_BEKLIYOR', 'MARK_MUMU_YOK', 'MUM_EKSIK', 'GECMIS_COK', 'SAAT_OTURUYOR'] as const;

export const BOLGE_RET_NEDENLERI = ['MAXZ', 'FIYATI_KAPSIYOR', 'FIYATA_YAKIN', 'TUR_DOLU'] as const;
/**
 * S-P17-1 · P17 kilit reddi (`POST /sefer/:id/tur` ve ek bölge kararı, 400 `INVALID_DECISION`, `details.neden`): P04'ün dördü
 * AYNI anlamda (çekirdek `bolgeYargisi` + `TUR_DOLU`) + `ZIYARET_YOK` — son `NK` kapanmış 1h mumdan hiçbiri bölgeye girmedi
 * (pilot P17 `judge` :469 «5 gündür buraya gelmedi»). Ret sırası MAXZ → FIYATI_KAPSIYOR → FIYATA_YAKIN → ZIYARET_YOK (plan §3 Kural).
 */
export const KABUL_RET_RET_NEDENLERI = [...BOLGE_RET_NEDENLERI, 'ZIYARET_YOK'] as const;

/** `GET /sefer/:id/onizleme` sorgusu (P01): kaydırıcı seçimi; verilmezse ders sabiti `TP_SL_VARSAYILAN`. */
export const OnizlemeSorgusuSemasi = z
  .object({ tpAtr: z.coerce.number().finite().optional(), slAtr: z.coerce.number().finite().optional() })
  .strict();

const fiyatKati = z.object({ kat: z.number(), fiyat: z.number().finite() }).strict();

/**
 * `GET /sefer/:id/onizleme` cevabı (P01, tur açılmadan). Canlı fiyat taze değilse `canli` null; kapanmış 15m
 * mumlar alınamaz ya da ATR ölçülemezse `atr` null; ikisinden biri null ise `plan` ve `secenekler` null
 * (uydurma sayı yok). `plan` = POST /sefer/:id/tur'un aynı hesabı (pilot `plan()`), şu anki canlı fiyatla —
 * tur açılınca giriş o anın canlı fiyatıdır.
 */
export const P01OnizlemeDtoSemasi = z
  .object({
    ders: z.literal('P01'),
    sembol: z.string(),
    tpAtr: z.number(),
    slAtr: z.number(),
    kaydirici: z.object({ min: z.number(), max: z.number(), adim: z.number(), varsayilan: z.number() }).strict(),
    canli: z.object({ fiyat, zaman }).strict().nullable(),
    atr: z.object({ deger: fiyat, aralik: z.string(), mumSayisi: z.number().int().positive(), sonMumMs: ms }).strict().nullable(),
    plan: z
      .object({
        giris: fiyat,
        tp: fiyat,
        sl: fiyat,
        adet: z.number().finite().positive(),
        hedefNetP1x: p1x,
        stopNetP1x: p1x,
        rrBrut: z.number().finite(),
        rrNet: z.number().finite(),
        /** Blok 533: iki olası çıkışın ücret toplamı (giriş + çıkış dolumu) ve başa baş hareketi ($ · % · ATR). */
        ucretTpP1x: p1x,
        ucretSlP1x: p1x,
        basaBas: z.object({ d: z.number().finite(), p: z.number().finite(), x: z.number().finite().nullable() }).strict(),
      })
      .strict()
      .nullable(),
    /** Kaydırıcının her adımı için çizgi fiyatı (sürüklerken istek atmadan çizim). */
    secenekler: z.object({ tp: z.array(fiyatKati), sl: z.array(fiyatKati) }).strict().nullable(),
  })
  .strict();
export type P01OnizlemeDto = z.infer<typeof P01OnizlemeDtoSemasi>;

/**
 * `GET /sefer/:id/onizleme` sorgusu (P11, P11-PLAN §3 Uçlar): mum + stop çarpanı; verilmeyen alan ders sabiti
 * (`IV` · `STOP_VARSAYILAN`). `iv ∉ IVLER` → 400 `LISTE_DISI`, `slAtr` ızgara dışı → 400 `IZGARA_DISI` (kalıp, S-P11-2).
 * `tpAtr` YOK: TP = `TP_KAT` × stop Server'da (`.strict()` reddeder).
 */
export const P11OnizlemeSorgusuSemasi = z
  .object({ iv: TrainAralikSemasi.optional(), slAtr: z.coerce.number().finite().optional() })
  .strict();

const p11AtrSemasi = z.object({ deger: fiyat, aralik: z.string(), mumSayisi: z.number().int().positive(), sonMumMs: ms }).strict();

/**
 * `GET /sefer/:id/onizleme` cevabı (P11, tur açılmadan ve açık turda — bilet değişmez, «aynı ücret» tablosu canlı).
 * Null kuralı P01 ile aynı (409 değil, dürüst boşluk): canlı fiyat taze değilse `canli` null; seçili mumun ATR'si
 * ölçülemezse `atr` null; ikisinden biri null → `plan` · `secenekler` null. `esik` yalnız canlı fiyat ister (ATR yoksa `x` null; 547 şekli). `ayniUcret` iki aralığın ATR'sini
 * ister: biri eksikse null (pilot D-F: dolum sürerken «—»). Sayıların hepsi Server'da (KARAR 61, T1).
 * - `plan` = P01 plan alanları + `ucretOrani` (= `ucretSlP1x / RISK`, bilet); `plan.basaBas` TP'nin brüt başa baş hareketi,
 *   P11 bileti onu ÇİZMEZ (orkestra Y1) — eşik `esik`tedir.
 * - `esik` = `p11Esik` = pilot `minStop` (d1 E1): net TP için en küçük stop mesafesi `d` ($) · `p` (%) · `x` (× ATR).
 * - `ayniUcret` = `AYNI_UCRET` sabitinin satırları, sırası korunur; `stopYuzde` = stop mesafesi ÷ giriş × 100.
 */
export const P11OnizlemeDtoSemasi = z
  .object({
    ders: z.literal('P11'),
    sembol: z.string(),
    iv: TrainAralikSemasi,
    slAtr: z.number(),
    kaydirici: z.object({ min: z.number(), max: z.number(), adim: z.number(), varsayilan: z.number() }).strict(),
    canli: z.object({ fiyat, zaman }).strict().nullable(),
    atr: p11AtrSemasi.nullable(),
    plan: z
      .object({
        giris: fiyat,
        tp: fiyat,
        sl: fiyat,
        adet: z.number().finite().positive(),
        hedefNetP1x: p1x,
        stopNetP1x: p1x,
        rrBrut: z.number().finite(),
        rrNet: z.number().finite(),
        ucretTpP1x: p1x,
        ucretSlP1x: p1x,
        basaBas: z.object({ d: z.number().finite(), p: z.number().finite(), x: z.number().finite().nullable() }).strict(),
        ucretOrani: z.number().finite().min(0),
      })
      .strict()
      .nullable(),
    esik: z.object({ d: z.number().finite().positive(), p: z.number().finite().positive(), x: z.number().finite().positive().nullable() }).strict().nullable(),
    ayniUcret: z
      .array(
        z
          .object({ iv: TrainAralikSemasi, slAtr: z.number(), stopYuzde: z.number().finite().positive(), ucretOrani: z.number().finite().min(0), hedefNetP1x: p1x })
          .strict(),
      )
      .min(1)
      .nullable(),
    /** Kaydırıcının her adımı için SL çizgi fiyatı (sürüklerken istek atmadan çizim; TP = giriş + `TP_KAT` × mesafe). */
    secenekler: z.object({ sl: z.array(fiyatKati) }).strict().nullable(),
  })
  .strict();
export type P11OnizlemeDto = z.infer<typeof P11OnizlemeDtoSemasi>;

/** `GET /sefer/:id/onizleme` sorgusu (P12, P12-PLAN §3 Uçlar): oyuncu seçimi YOK (stop 1 ATR, TP 2R ders sabiti) → yalnız boş sorgu. */
export const P12OnizlemeSorgusuSemasi = z.object({}).strict();

/**
 * `GET /sefer/:id/onizleme` cevabı (P12, S-P12-2; P12-PLAN §3 Uçlar): `ders` · `sembol` · `canli` · `atr` · `plan` (P01 alanları:
 * `giris` · `tp` · `sl` · `adet` · `hedefNetP1x` · `stopNetP1x` · `ucretTpP1x` · `ucretSlP1x`). Null kuralı P01 ile aynı (409 değil, dürüst
 * boşluk): canlı taze değilse `canli` null; `IV` ATR'si ölçülemezse `atr` null; ikisinden biri null → `plan` null. Kaydırıcı yok.
 */
export const P12OnizlemeDtoSemasi = z
  .object({
    ders: z.literal('P12'),
    sembol: z.string(),
    canli: z.object({ fiyat, zaman }).strict().nullable(),
    atr: z.object({ deger: fiyat, aralik: z.string(), mumSayisi: z.number().int().positive(), sonMumMs: ms }).strict().nullable(),
    plan: z
      .object({ giris: fiyat, tp: fiyat, sl: fiyat, adet: z.number().finite().positive(), hedefNetP1x: p1x, stopNetP1x: p1x, ucretTpP1x: p1x, ucretSlP1x: p1x })
      .strict()
      .nullable(),
  })
  .strict();
export type P12OnizlemeDto = z.infer<typeof P12OnizlemeDtoSemasi>;

/** `GET /sefer/:id/onizleme` sorgusu (zamana-yayma): kurulum seçimi; verilmeyen alan ders sabiti `CFG_*`. */
export const ZamanaYaymaOnizlemeSorgusuSemasi = z
  .object({
    sembol: z.string().min(1).optional(),
    tutar: z.coerce.number().int().positive().optional(),
    parca: z.coerce.number().int().positive().optional(),
    aralik: z.string().min(1).optional(),
  })
  .strict();

const ZamanaYaymaPlanSecimiSemasi = z
  .object({ sembol: z.string().min(1), tutar: z.number().int().positive(), parca: z.number().int().positive(), aralik: z.string().min(1) })
  .strict();

/**
 * `GET /sefer/:id/onizleme` cevabı (zamana-yayma; pilot kare 2 kurulum özeti, tur açılmadan). Tutarlar ve ücretler
 * kalıbın kendi dolum hesabıyla (fiyattan bağımsız: hepsi şimdi tutarın tamamı, parçalı n eşit parça, son parça kalanı;
 * ücret dolum başına tutar × FEE, sente yuvarlı — S-P06 d1). `bitisMs` = şimdi + n × aralık (tur açılınca START anından yeniden kurulur).
 * `canli` ders sembolleri başına son taze fiyat (bayat → null = OFFLINE; START kilitli).
 */
export const ZamanaYaymaOnizlemeDtoSemasi = z
  .object({
    kalip: z.literal('zamana-yayma'),
    plan: ZamanaYaymaPlanSecimiSemasi,
    varsayilan: ZamanaYaymaPlanSecimiSemasi,
    secenekler: z
      .object({
        semboller: z.array(z.string().min(1)).min(1),
        tutarlar: z.array(z.number().int().positive()).min(1),
        parcalar: z.array(z.number().int().positive()).min(1),
        araliklar: z.array(z.string().min(1)).min(1),
      })
      .strict(),
    hepsiSimdiUsd: pozitif,
    parcaUsd: pozitif,
    ucret: z.object({ now: z.number().finite().nonnegative(), spread: z.number().finite().nonnegative() }).strict(),
    ucretOrani: z.number().finite().nonnegative(),
    aralikMs: z.number().int().positive(),
    bitisMs: ms,
    canli: z.record(z.object({ fiyat, zamanMs: ms }).strict().nullable()),
  })
  .strict();
export type ZamanaYaymaOnizlemeDto = z.infer<typeof ZamanaYaymaOnizlemeDtoSemasi>;

// ─── P14 (zamana-yayma `p14` kipi; P14-PLAN §3 Uçlar · S-P14-1) ─────────────
// P06 şemaları yukarıda AYNEN (diff 0). Kip sabitlerden (`zamanaYaymaKipi`); P14 önizlemesi ayrı şema, `kip: 'p14'` ayırıcı.

/** Değerleme göstergesi bölgesi (pilot `band` ham değerleri): ≤ ALIM_BOLGESI ucuz · ≥ 100 − ALIM_BOLGESI pahalı · arası orta. */
export const P14_GOSTERGE_BOLGELERI = ['cheap', 'mid', 'exp'] as const;
export type P14GostergeBolgesi = (typeof P14_GOSTERGE_BOLGELERI)[number];
/** Hızlı plan başlangıcı (pilot YUMUŞAK / YETİŞ; ders sabiti `BASLANGICLAR`). */
export const P14_BASLANGICLARI = ['gentle', 'catch'] as const;
export type P14Baslangici = (typeof P14_BASLANGICLARI)[number];

const yuzde = z.number().finite().min(0).max(100);

/**
 * Değerleme göstergesi (Server ölçer; istemci puan hesaplamaz, T1). `puan` 0–100 (kapanmış günlük kapanışlardan),
 * `gun` = puana giren kapanmış gün sayısı (en az `GOSTERGE_PENCERE` min), `pay` = hızlı planın bu adımda kalan nakitten
 * harcayacağı yüzde, iki başlangıç için (pilot `curveRate`; alım bölgesi dışında 0). Gösterge yoksa alan `null`
 * (kapanmış gün az ya da günlük kapanış okunamadı → BAŞLAT kilitli, ara hâl 2).
 */
export const P14GostergeSemasi = z
  .object({
    puan: yuzde,
    bolge: z.enum(P14_GOSTERGE_BOLGELERI),
    gun: z.number().int().positive(),
    pay: z.object({ gentle: yuzde, catch: yuzde }).strict(),
  })
  .strict();
export type P14Gostergesi = z.infer<typeof P14GostergeSemasi>;

/** `GET /sefer/:id/onizleme` sorgusu (P14): kurulum seçimi; verilmeyen alan ders sabiti `CFG_*` (başlangıç: ilk `BASLANGICLAR`). */
export const P14OnizlemeSorgusuSemasi = z
  .object({
    sembol: z.string().min(1).optional(),
    tutar: z.coerce.number().int().positive().optional(),
    adim: z.coerce.number().int().positive().optional(),
    aralik: z.string().min(1).optional(),
    baslangic: z.enum(P14_BASLANGICLARI).optional(),
  })
  .strict();

const P14PlanSecimiSemasi = z
  .object({ sembol: z.string().min(1), tutar: z.number().int().positive(), adim: z.number().int().positive(), aralik: z.string().min(1), baslangic: z.enum(P14_BASLANGICLARI) })
  .strict();

/**
 * `GET /sefer/:id/onizleme` cevabı (P14 kipi; pilot kare 1–2, tur açılmadan). `duzUsd` = düz planın adım tutarı
 * (nakit ÷ adım; son adım kalanı alır). Hızlı planın tutarı göstergeye bağlı, önizlemede yalnız `gosterge.pay`.
 * `canli` ders sembolleri başına son taze fiyat (taze değilse null = OFFLINE; BAŞLAT kilitli). SEÇİM (düz/hızlı) önizlemede yok:
 * varsayılansızdır (pilot :551), tur gövdesinde zorunlu.
 */
export const P14OnizlemeDtoSemasi = z
  .object({
    kalip: z.literal('zamana-yayma'),
    kip: z.literal('p14'),
    plan: P14PlanSecimiSemasi,
    varsayilan: P14PlanSecimiSemasi,
    secenekler: z
      .object({
        semboller: z.array(z.string().min(1)).min(1),
        tutarlar: z.array(z.number().int().positive()).min(1),
        adimlar: z.array(z.number().int().positive()).min(1),
        araliklar: z.array(z.string().min(1)).min(1),
        baslangiclar: z.array(z.enum(P14_BASLANGICLARI)).min(1),
      })
      .strict(),
    duzUsd: pozitif,
    /**
     * S-P14-2b (orkestra KARARI, 544 bulgusu; pilot kare 2 :543 «per fill · flat … in all»): düz planın toplam ücreti (dolar),
     * dolum başına cent'e yuvarlı (defterin `dolumUcretiP1x` kuralı; P06 `ucret.now/spread` emsali). Hızlı planın ücreti
     * göstergeye bağlı, önizlemede yok.
     */
    ucret: z.object({ duz: z.number().finite().nonnegative() }).strict(),
    ucretOrani: z.number().finite().nonnegative(),
    aralikMs: z.number().int().positive(),
    bitisMs: ms,
    gosterge: P14GostergeSemasi.nullable(),
    canli: z.record(z.object({ fiyat, zamanMs: ms }).strict().nullable()),
  })
  .strict();
export type P14OnizlemeDto = z.infer<typeof P14OnizlemeDtoSemasi>;

// ─── S-P14-2b · P14 görünür durum · tur sonucu · karne (N1; T9 sözleşmesi) ────
/** Defter notu (pilot `note`): gösterge yok · alım yok (pay 0) · nakit tükendi (dolum < MIN_DOLUM) · adım VOID (kayıt yok). */
export const P14_ADIM_NOTLARI = ['nogauge', 'nobuy', 'dry', 'void'] as const;
export const P14_PLAN_ANAHTARLARI = ['flat', 'paced'] as const;

const P14KararSemasi = P14PlanSecimiSemasi.extend({ secim: z.enum(P14_PLAN_ANAHTARLARI) }).strict();

/**
 * Dolum defteri satırı (pilot kare 3 `row`). `planMs` = plan saati T_k; `zamanMs`/`fiyat` dolum örneği (VOID adımda null).
 * `puan`/`gun` dolum anından ÖNCE kapanmış günlerle (gösterge yoksa null). `pay` hızlı planın payı (%); `aP1x`/`bP1x` iki
 * planın bu adımda harcadığı tutar (cent; ücret hariç). `kaynak` motorun etiketi (`void` = kayıt gelmedi). `kayit` (X35, KARAR 61)
 * defterin «kayıt» etiketi: dolum borsa kaydından (`p14KayittanMi`; karnenin `kayittanAdim` kuralı) — istemci `kaynak`ı yorumlamaz.
 */
export const P14AdimSatiriSemasi = z
  .object({
    k: z.number().int().nonnegative(),
    planMs: ms,
    zamanMs: ms.nullable(),
    fiyat: fiyat.nullable(),
    kaynak: z.string().min(1),
    puan: yuzde.nullable(),
    gun: z.number().int().positive().nullable(),
    pay: yuzde,
    aP1x: p1x.nonnegative(),
    bP1x: p1x.nonnegative(),
    not: z.enum(P14_ADIM_NOTLARI).nullable(),
    kayit: z.boolean(),
  })
  .strict();

/**
 * Canlı tablonun plan satırı (pilot kare 3 `planTablo`: ORT. + ÜCRET · coin · KALAN NAKİT · DEĞER · NET K/Z). `ort` hiç
 * alım yoksa null («—»). `kalanP1x`/`ucretP1x` defterden (dolum başına cent ücret). `deger`/`net` canlı fiyat ister: yoksa
 * null. `enKotu`/`enIyi` işlenmiş yoldan (net, dolar).
 */
const P14PlanSatiriSemasi = z
  .object({
    ort: pozitif.nullable(),
    adet: z.number().finite().nonnegative(),
    kalanP1x: p1x.nonnegative(),
    ucretP1x: p1x.nonnegative(),
    deger: dolar.nullable(),
    net: dolar.nullable(),
    enKotu: dolar,
    enIyi: dolar,
    dolumSayisi: z.number().int().nonnegative(),
  })
  .strict();

/**
 * `TurDto.gorunurDurum` — `zamana-yayma` `p14` kipi (pilot kare 3). Sayılar sunucunun (istemci hesaplamaz, T1). Null kuralı
 * P06'nınki: canlı fiyat yoksa ya da tur bittiyse `canli`, `planlar.*.deger`/`net`, `fark` ve `gosterge` null. `siradakiAdimMs`
 * bütün adımlar işlenince null (bitiş `planBitisMs`'ten sonraki ilk gerçek örnekte). `gosterge` = canlı fiyatın şimdiki puanı
 * (turun kapanmış günleriyle; gün az ya da σ = 0 → null).
 * X35 (KARAR 61: istemci türetmez): `defterSayaci` = pilot `run-defter-say` (:603; satır sayısı · VOID satır sayısı).
 * `cevrimdisiSatirMs` = OFFLINE adım satırının gösterilebileceği ilk an: bekleyen olay (sıradaki adım, yoksa plan bitişi) +
 * `P14_CEVRIMDISI_GECIKMESI_MS` (pilot :591 `dueAt + 60e3`); tur bittiyse null. İstemci yalnız sunucu saatiyle karşılaştırır ve
 * satırı bağlantı yokken gösterir.
 */
export const P14GorunurDurumSemasi = z
  .object({
    kip: z.literal('p14'),
    plan: P14KararSemasi,
    adim: z.number().int().nonnegative(),
    toplamAdim: z.number().int().positive(),
    baslangicMs: ms,
    planBitisMs: ms,
    turBitisMs: ms.nullable(),
    siradakiAdimMs: ms.nullable(),
    dip: fiyat,
    tepe: fiyat,
    planlar: z.object({ flat: P14PlanSatiriSemasi, paced: P14PlanSatiriSemasi }).strict(),
    adimlar: z.array(P14AdimSatiriSemasi),
    nakitTukendiAdim: z.number().int().nonnegative().nullable(),
    defterSayaci: z.object({ adim: z.number().int().nonnegative(), void: z.number().int().nonnegative() }).strict(),
    cevrimdisiSatirMs: ms.nullable(),
    fark: dolar.nullable(),
    gosterge: P14GostergeSemasi.nullable(),
    grafik: z.object({ aralik: z.enum(KOSU_GRAFIGI_ARALIKLARI), baslangicMs: ms }).strict(),
    canli: z.object({ fiyat, zamanMs: ms }).strict().nullable(),
  })
  .strict();
export type P14GorunurDurum = z.infer<typeof P14GorunurDurumSemasi>;

const P14DolumKaydiSemasi = z
  .object({ zamanMs: ms, fiyat, usd: pozitif, adet: pozitif, ucretP1x: p1x.nonnegative(), kaynak: z.string().min(1) })
  .strict();

/** Karnenin plan sütunu (pilot `ozetle` A/B + kare 4 satırları); `ort` hiç alım yoksa null. */
const P14PlanSonucuSemasi = z
  .object({
    ort: pozitif.nullable(),
    adet: z.number().finite().nonnegative(),
    // Kayan nokta: düz plan son adımda kalanın tamamını alır → kalan 0 ya da ±1e-13 artığı (cent'i `kalanP1x`/defter).
    kalanNakit: dolar,
    sonDeger: dolar,
    brut: dolar,
    ucret: z.number().finite().nonnegative(),
    net: dolar,
    enKotu: dolar,
    enIyi: dolar,
    dolumSayisi: z.number().int().nonnegative(),
    brutP1x: p1x,
    ucretP1x: p1x.nonnegative(),
    netP1x: p1x,
    dolumlar: z.array(P14DolumKaydiSemasi),
  })
  .strict();

const P14SonucAdimiSemasi = z
  .object({
    k: z.number().int().nonnegative(),
    planMs: ms,
    t: ms.nullable(),
    p: fiyat.nullable(),
    kaynak: z.string().min(1),
    puan: yuzde.nullable(),
    gun: z.number().int().positive().nullable(),
    pay: yuzde,
    aUsd: z.number().finite().nonnegative(),
    bUsd: z.number().finite().nonnegative(),
    not: z.enum(P14_ADIM_NOTLARI).nullable(),
  })
  .strict();

/**
 * Tur sonucu (`sonucJson`, `zamana-yayma-p14.ts › p14Sonucla`): iki planın sütunu + pilot `ozetle` sayaçları. `fark` = hızlı net −
 * düz net (pilot kaydı, dolar); karne başlığı ve cümle DEFTERDEN (`p14DefterFarki`, cent). `netP1x`/`ucretP1x` seçilen planınki.
 */
export const P14SonucSemasi = z
  .object({
    kalip: z.literal('zamana-yayma'),
    kip: z.literal('p14'),
    plan: P14KararSemasi,
    baslangicMs: ms,
    planBitisMs: ms,
    bitisMs: ms,
    bitisFiyati: fiyat,
    bitisKaynagi: z.string().min(1),
    dip: fiyat,
    tepe: fiyat,
    planlar: z.object({ flat: P14PlanSonucuSemasi, paced: P14PlanSonucuSemasi }).strict(),
    fark: dolar,
    berabereEsigi: z.number().finite().nonnegative(),
    onde: z.enum(P14_PLAN_ANAHTARLARI).nullable(),
    secimOnde: z.boolean().nullable(),
    adimSayisi: z.number().int().positive(),
    ucuzAdim: z.number().int().nonnegative(),
    voidAdim: z.number().int().nonnegative(),
    kayittanAdim: z.number().int().nonnegative(),
    nakitTukendiAdim: z.number().int().nonnegative().nullable(),
    adimlar: z.array(P14SonucAdimiSemasi),
    netP1x: p1x,
    ucretP1x: p1x.nonnegative(),
  })
  .strict();
export type P14SonucDto = z.infer<typeof P14SonucSemasi>;

/**
 * `SeferDto.karne` — `zamana-yayma` `p14` kipi (pilot kare 4–5). `defterFarki` = hızlı NET − düz NET (cent; |fark| ≤ berabere
 * eşiği → `onde` null = NEREDEYSE BERABERE). `ucuzAdim`/`voidAdim` UCUZ ADIM n/N ve VOID ADIM satırları (n = `plan.adimSayisi`).
 * `cumle` pilot `cumle()` dalları; `not` VOID adım varsa kare 4 notu, yoksa boş. `puan` yok (null; tek karne kaynağı).
 */
export const P14KarnesiSemasi = z
  .object({
    plan: P14SonucSemasi,
    netP1x: p1x,
    defterFarki: z.object({ farkP1x: p1x, onde: z.enum(P14_PLAN_ANAHTARLARI).nullable() }).strict(),
    ucuzAdim: z.number().int().nonnegative(),
    voidAdim: z.number().int().nonnegative(),
    cumle: z.array(CumleSatiriSemasi),
    not: z.array(CumleSatiriSemasi),
    puan: z.null(),
  })
  .strict();
export type P14Karnesi = z.infer<typeof P14KarnesiSemasi>;

/**
 * S-P07 · `TurDto.gorunurDurum` — kalıp `likidite` (pilot kare 2 tanıma turu). `sira` = karışık GÖSTERİM sırası
 * (sütunlar bu sırayla; grup sırası — derin → sığ — istemciye gitmez, cevabı sızdırırdı). Kilitten önce
 * `tahminler`, `kilitMs`, `dolumEnErkenMs` null; kilitten sonra dolu: `dolumEnErkenMs` = kilit + KILIT_SN, dolum
 * defteri bu andan önce alınamaz (sayaç 3 → 0 sunucu saatiyle; 0'da sonuç yoksa ara hâl). `merdiven` = tahmin
 * basamakları (ders sabiti MERDIVEN, %; oyuncu yalnız bunlardan seçer).
 */
export const LikiditeGorunurDurumSemasi = z
  .object({
    asama: z.enum(['tahmin', 'dolum-bekliyor', 'bitti']),
    sira: z.array(z.string().min(1)).min(1),
    tahminler: z.record(z.number().finite().positive()).nullable(),
    kilitMs: ms.nullable(),
    dolumEnErkenMs: ms.nullable(),
    merdiven: z.array(z.number().finite().positive()).min(1),
  })
  .strict();
export type LikiditeGorunurDurum = z.infer<typeof LikiditeGorunurDurumSemasi>;

/** Log x / doğrusal y konumu, [0, 1] (ölçek sunucunun; istemci yalnız çizer). */
const konum = z.number().finite().min(0).max(1);
const MerdivenNoktasiSemasi = z.object({ x: konum, y: konum }).strict();

/**
 * Bir paritenin önizleme defteri (depth-SECIM_LIMIT, pilot kare 2 `mini()`): orta = (en iyi alış + en iyi satış) / 2,
 * makas % = satış ÷ alış − 1. `kademeler` orta fiyatın altındaki alışlar, üstten: `mesafeYuzde` = (1 − fiyat ÷ orta) × 100,
 * `kumulatifUsd` = o kademe DAHİL Σ fiyat × adet; pilotun kesim kuralı: mesafe > ölçek ucu → dur (uç dahil), kümülatif
 * y tavanını geçen kademe yazılır, sonrası yazılmaz. `cizgi` = pilotun çizgisi (sol alttan başlar, her kademede önce
 * yatay sonra dikey), ölçeğe yerleşmiş.
 */
const LikiditeOnizlemeDefteriSemasi = z
  .object({
    orta: fiyat,
    enIyiAlis: fiyat,
    enIyiSatis: fiyat,
    makasYuzde: z.number().finite().nonnegative(),
    alisKademe: z.number().int().nonnegative(),
    satisKademe: z.number().int().nonnegative(),
    kademeler: z.array(z.object({ mesafeYuzde: z.number().finite().nonnegative(), kumulatifUsd: z.number().finite().positive() }).strict()),
    cizgi: z.array(MerdivenNoktasiSemasi).min(1),
    alindiMs: ms,
  })
  .strict();

/**
 * S-P07 · `GET /sefer/:id/onizleme` cevabı (kalıp `likidite`, sorgusuz; yalnız tahmin aşamasındaki açık turda — değilse
 * 409 WINDOW_CLOSED). Pariteler GÖSTERİM sırasında (`gorunurDurum.sira`). Defter alınamazsa `defter` null + `defterYok`
 * neden (eski defter dönmez; biçimi bozuk — çapraz ya da sıfır adetli kademe — `BOZUK`); 24 saat özeti alınamazsa `hacim` null. `olcek` pilot kare 2 merdiveninin ölçeği (log x
 * 0,001 %–10 %, y 0–20.000 $): eksen etiketleri, `TUTAR` kesik çizgisi ve tahmin basamaklarının x konumu (dokunuş en yakın
 * basamağa — istemci log hesabı yapmaz). `yenilemeMs` = ders sabiti YENILEME_TUR_MS.
 */
export const LikiditeOnizlemeDtoSemasi = z
  .object({
    kalip: z.literal('likidite'),
    tutar: z.number().finite().positive(),
    yenilemeMs: z.number().int().positive(),
    olcek: z
      .object({
        xMinYuzde: z.number().finite().positive(),
        xMaxYuzde: z.number().finite().positive(),
        yMaxUsd: z.number().finite().positive(),
        tutarY: konum,
        etiketler: z.array(z.object({ yuzde: z.number().finite().positive(), x: konum }).strict()),
        basamaklar: z.array(z.object({ yuzde: z.number().finite().positive(), x: konum }).strict()).min(1),
      })
      .strict(),
    pariteler: z
      .array(
        z
          .object({
            sembol: z.string().min(1),
            defter: LikiditeOnizlemeDefteriSemasi.nullable(),
            defterYok: z.enum(['OFFLINE', 'SEMBOL_YOK', 'BOS', 'BOZUK']).nullable(),
            hacim: z.object({ hacimUsd: z.number().finite().nonnegative(), degisimYuzde: z.number().finite(), alindiMs: ms }).strict().nullable(),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();
export type LikiditeOnizlemeDto = z.infer<typeof LikiditeOnizlemeDtoSemasi>;

// ─── S-P08 · tasfiye (P08) ─────────────────────────────────────────────────

const P08_YONLERI = ['long', 'short'] as const;
const mesafeDto = z.object({ yuzde: z.number().finite(), atr: z.number().finite().nullable() }).strict();
const FundingSatiriSemasi = z
  .object({ anMs: ms, kayitMs: ms, oran: z.number().finite(), markPrice: fiyat, tutarP1x: p1x, teminattanP1x: p1x.nonnegative(), kaynak: z.string().min(1) })
  .strict();

/**
 * S-P08 (a) · `TurDto.gorunurDurum` — kalıp `tasfiye` (pilot kare 1–3 pozisyon satırı). Sabit alanlar durumdan (çizgi,
 * kaldıraç, teminat, büyüklük, funding defteri, ATR); canlı alanlar sunucunun perp son işlem + mark fiyatından (KARAR 40):
 * `mesafe` mark'tan çizgiye (% · ATR), `bant` gösterge rengi (≥ `esikAtr.veri` → veri · ≥ `esikAtr.uyari` → amber ·
 * altı → zarar; ATR yoksa null), `olcekAtr` gösterge ucu, `uyari` şu an < 1 ATR, `kzNetP1x` şimdi kapatsan (son işlemle
 * çıkış: brüt − açılış − çıkış ücreti ± funding; kapanışla aynı cent kuralı), `ucretP1x` açılış + bu fiyatla çıkış,
 * `tasfiyeBekliyor` mark çizgiyi geçti, kapanış işleyicide (ara hâl). Canlı fiyat taze değilse canlı alanlar null (iskelet aynı).
 */
export const TasfiyeGorunurDurumSemasi = z
  .object({
    yon: z.enum(P08_YONLERI),
    giris: fiyat,
    adet: z.number().finite().positive(),
    buyuklukP1x: p1x.positive(),
    tasfiyeFiyati: z.number().finite().nonnegative(),
    kaldirac: z.number().int().positive(),
    teminatP1x: p1x,
    markAcilis: fiyat,
    uyarildi: z.boolean(),
    enYakinAtr: z.number().finite().nullable(),
    ogrenildi: z.boolean(),
    funding: z.object({ netP1x: p1x, teminattanP1x: p1x.nonnegative(), satirlar: z.array(FundingSatiriSemasi), sonrakiMs: ms }).strict(),
    atr: z.object({ deger: fiyat, kesik: z.boolean() }).strict(),
    olcekAtr: z.number().finite().positive(),
    esikAtr: z.object({ uyari: z.number().finite().positive(), veri: z.number().finite().positive() }).strict(),
    markFiyat: fiyat.nullable(),
    sonIslem: fiyat.nullable(),
    mesafe: mesafeDto.nullable(),
    bant: z.enum(['veri', 'amber', 'zarar']).nullable(),
    uyari: z.boolean().nullable(),
    kzNetP1x: p1x.nullable(),
    ucretP1x: p1x.nonnegative().nullable(),
    tasfiyeBekliyor: z.boolean().nullable(),
  })
  .strict();
export type TasfiyeGorunurDurum = z.infer<typeof TasfiyeGorunurDurumSemasi>;

/**
 * P08 KUYRUK #4 · `TurDto.sonuc` — kalıp `tasfiye` kapanışı (`tasfiye.ts › kapanisAdimi`). Sözleşme; davranış ve ham değer
 * aynı: kalıp gövdeyi bu şemayla doğrular ve KENDİ nesnesini yazar (`sozlesmeyle`, anahtar sırası değişmez). Kâr/zarar ve
 * bakiye alanları P1X tamsayı (işaretli); `kapanis: 'tasfiye'` iken `cikis = tasfiyeFiyati`, `geriOdemeP1x = 0`.
 */
const P08_KURAL_IZI = z.string().regex(/^[A-Z0-9]{8}$/);
export const TasfiyeSonucSemasi = z
  .object({
    kapanis: z.enum(['tasfiye', 'oyuncu']),
    yon: z.enum(P08_YONLERI),
    kaldirac: z.number().int().positive(),
    teminatP1x: p1x.nonnegative(),
    buyuklukP1x: p1x.positive(),
    giris: fiyat,
    cikis: z.number().finite().nonnegative(),
    tasfiyeFiyati: z.number().finite().nonnegative(),
    brutP1x: p1x,
    acilisUcretiP1x: p1x.nonnegative(),
    cikisUcretiP1x: p1x.nonnegative(),
    ucretP1x: p1x.nonnegative(),
    netP1x: p1x,
    funding: z.object({ netP1x: p1x, teminattanP1x: p1x.nonnegative(), satirlar: z.array(FundingSatiriSemasi) }).strict(),
    piyasa: z.literal('usdm-perp'),
    acilisKaynagi: z.string().min(1),
    cikisKaynagi: z.string().min(1),
    markAcilis: fiyat,
    kalanBakimP1x: p1x,
    geriOdemeP1x: p1x,
    kalanBakiyeP1x: p1x,
    basaBas: z.object({ fiyat: z.number().finite(), hareket: z.number().finite(), yuzde: z.number().finite(), atr: z.number().finite().nullable() }).strict(),
    acilisMesafesi: z.object({ abs: z.number().finite(), pct: z.number().finite(), atr: z.number().finite().nullable() }).strict(),
    enYakinAtr: z.number().finite().nullable(),
    uyarildi: z.boolean(),
    erken: z.boolean(),
    kaldiracDegisti: z.boolean(),
    atr: z
      .object({ acilis: fiyat, son: fiyat, mumMs: ms, aralik: z.string().min(1), n: z.number().int().positive(), tanim: z.literal('wilder'), kesik: z.boolean() })
      .strict(),
    sureMs: z.number().int(),
    kaynakIzleri: z
      .object({
        ucret: P08_KURAL_IZI, funding: P08_KURAL_IZI, piyasa: P08_KURAL_IZI, tasfiyeCikisUcreti: P08_KURAL_IZI,
        tasfiyeFormulu: P08_KURAL_IZI, bakimOrani: P08_KURAL_IZI, tasfiyeDolumu: P08_KURAL_IZI, atr: P08_KURAL_IZI,
      })
      .strict(),
    seferSonu: z.enum(['IFLAS', 'BITTI']).nullable(),
  })
  .strict();
export type TasfiyeSonucu = z.infer<typeof TasfiyeSonucSemasi>;

/**
 * P08 KUYRUK #4 · `SeferDto.karne` / `araKarne` — kalıp `tasfiye` (`kalip.kayit.ts › tasfiyeKarnesi`). `son` = son kapanan
 * pozisyonun `sonuc`u (aynı şema); `cumle` sefer sürerken null; `puan` yok (null).
 */
export const TasfiyeKarnesiSemasi = z
  .object({
    pozisyon: z.number().int().positive(),
    netP1x: p1x,
    bakiyeP1x: p1x,
    seferSonu: z.enum(['IFLAS', 'BITTI']).nullable(),
    ogrenildi: z.boolean(),
    erken: z.boolean(),
    son: TasfiyeSonucSemasi,
    cumle: z.array(CumleSatiriSemasi).nullable(),
    puan: z.null(),
  })
  .strict();
export type TasfiyeKarnesi = z.infer<typeof TasfiyeKarnesiSemasi>;

// ─── sikisma (P15) — S-P15-1 (P15-PLAN §3 «Sözleşme» · «Tur içi» · «Uçlar») ──

/** P15 seçimleri (pilot RIDE · FADE · PASS → GİT · TERS · GEÇ); seçimsiz = `YOK` (P03 gibi, KACIRILDI_GECERLI). */
export const SIKISMA_SECIMLERI = ['GIT', 'TERS', 'GEC'] as const;
export const SIKISMA_SON_SECIMLERI = [...SIKISMA_SECIMLERI, 'YOK'] as const;
const sikismaSecimi = z.enum(SIKISMA_SON_SECIMLERI);
const sikismaPayi = z.number().finite().min(0).max(1);

/** Oyuncunun karar gövdesi (`KararGovdesiSemasi.karar`). Katı: `akis` / `takerPayi` taşıyamaz (rozeti yalnız sunucu yazar). */
export const SikismaKarariSemasi = z.object({ secim: z.enum(SIKISMA_SECIMLERI) }).strict();

/**
 * İç karar (YALNIZ sunucu: seçimde `kararSonrasi` › `sunucuKarari`, seçimsizde `kararVerSunucu`): pencere
 * `[kirilimMumMs, secimMs | sonKararMs]` akış okuması + taker payı. Bir kez yazılır (kalıp bekçisi).
 */
export const SikismaIcKarariSemasi = z.object({ akis: AkisRozetiSemasi, takerPayi: sikismaPayi.nullable() }).strict();

/**
 * `TurDto.gorunurDurum` — kalıp `sikisma` (P15, senkron). `akis` seçimde DONAR (açıkken canlı rozet
 * `SeferDto.p15Izleme.cagriRozeti`nde); `turYeri` P03 kuralı (karar verilmiş çağrının yeri; seçimsizde null).
 */
export const SikismaGorunurDurumSemasi = z
  .object({
    secim: sikismaSecimi.nullable(),
    sonKararMs: ms,
    puanlanan: z.number().int().min(0),
    puanMumu: z.number().int().min(1),
    akis: AkisRozetiSemasi.nullable(),
    takerPayi: sikismaPayi.nullable(),
    turYeri: TurYeriSemasi.nullable(),
  })
  .strict();
export type SikismaGorunurDurum = z.infer<typeof SikismaGorunurDurumSemasi>;

/** GET /sefer/:id/onizleme — kalıp `sikisma`: akış dinleyicisinin kapsamı (kart/nöbet satırı TAM · KISMİ · ALT SINIR). */
export const SikismaOnizlemeDtoSemasi = z.object({ kalip: z.literal('sikisma'), akisKapsam: AkisKapsamSemasi.nullable() }).strict();
export type SikismaOnizlemeDto = z.infer<typeof SikismaOnizlemeDtoSemasi>;

/**
 * `TurDto.sonuc` — kalıp `sikisma` puanlaması (M. kapanış). P03 `bitir` alanları − (`dogrulandi`, `ortHacim`,
 * `kirilimHacmi`, `kirilimKapanisi`, `karsiOlgu`; P15'te BEKLE/hacim şartı ve «girseydin» yok) + `akis`, `takerPayi`.
 * `giris` null = işlem yok (GEÇ / seçimsiz) → brüt/net null, ücretler 0. `yon` kırılım yönü; TERS'te pozisyon tersi.
 */
export const SikismaSonucSemasi = z
  .object({
    sonucTuru: z.enum(['tuttu', 'geriDondu']),
    sayilir: z.boolean(),
    secim: sikismaSecimi,
    yon: z.union([z.literal(1), z.literal(-1)]),
    seviye: fiyat,
    ust: fiyat,
    alt: fiyat,
    kirilimFiyati: fiyat,
    acildiMs: ms,
    sonKararMs: ms,
    secimMs: ms.nullable(),
    giris: fiyat.nullable(),
    cikis: fiyat,
    cikisMumMs: ms,
    tuttu: z.boolean(),
    islem: z.boolean(),
    brutP1x: p1x.nullable(),
    ucretGirisP1x: p1x.nonnegative(),
    ucretCikisP1x: p1x.nonnegative(),
    netP1x: p1x.nullable(),
    basaBasYuzdesi: z.number().finite().nonnegative(),
    akis: AkisRozetiSemasi.nullable(),
    takerPayi: sikismaPayi.nullable(),
    kaynakIzi: z.string().regex(/^[A-Z0-9]{8}$/),
  })
  .strict();
export type SikismaSonucu = z.infer<typeof SikismaSonucSemasi>;

const sikismaSayim = z.object({ n: z.number().int().min(0), tuttu: z.number().int().min(0), geriDondu: z.number().int().min(0) }).strict();
const sikismaSecimSatiri = z.object({ n: z.number().int().min(0), netP1x: p1x.nullable() }).strict();

/**
 * `SeferDto.karne` / `araKarne` — kalıp `sikisma` (pilot kare 4 iki tablo + kare 5). `akis` = puanlanan çağrılar akış
 * sınıfına göre (N · TUT · DÖN); `secim` = seçime göre (N · NET; işlem yoksa null); toplamlar sunucuda (§3.11).
 * `cumle` sefer sürerken null; `puan` yok (KARAR 32 a/148). `sayilan` (X27) = puanı biten SEÇİMLİ çağrılar
 * (`sonuc.sayilir`, GİT + TERS + GEÇ) — pilot «şimdiye dek sayılan»; istemci saymaz (KARAR 61).
 */
export const SikismaKarnesiSemasi = z
  .object({
    akis: z.object({ on: sikismaSayim, off: sikismaSayim, part: sikismaSayim }).strict(),
    secim: z.object({ GIT: sikismaSecimSatiri, TERS: sikismaSecimSatiri, GEC: sikismaSecimSatiri, YOK: sikismaSecimSatiri }).strict(),
    kirilim: z.number().int().min(0),
    sayilan: z.number().int().min(0),
    tuttu: z.number().int().min(0),
    geriDondu: z.number().int().min(0),
    brutP1x: p1x,
    ucretP1x: p1x.nonnegative(),
    netP1x: p1x,
    void: z.object({ n: z.number().int().min(0), ucretP1x: p1x.nonnegative() }).strict(),
    cumle: z.array(CumleSatiriSemasi).nullable(),
    puan: z.null(),
  })
  .strict();
export type SikismaKarnesi = z.infer<typeof SikismaKarnesiSemasi>;

// ─── itki (P16) — S-P16-1 (P16-PLAN §3 «Sözleşme» · «Tur içi» · «Uçlar») ──────

const itkiSecimi = z.enum([...ITKI_YOLLARI, 'YOK'] as const);
/** Oyuncunun karar gövdesi: dört yoldan biri (`KararGovdesiSemasi.karar`); seçimsiz `YOK`u yalnız motor yazar. */
export const ItkiKarariSemasi = z.object({ yol: z.enum(ITKI_YOLLARI) }).strict();

/**
 * `TurDto.gorunurDurum` — kalıp `itki` (senkron). `yol` = oyuncunun seçimi (seçimsizde `YOK`, karar bekleyende null);
 * `mumSayisi` puanlanan kapanmış mum (0…M); `kayitBekleniyor` = sıradaki mum motor tavanında bekleniyor (sayısız ara hâl).
 */
export const ItkiGorunurDurumSemasi = z
  .object({
    sym: z.string(),
    yon: z.union([z.literal(1), z.literal(-1)]),
    itkiMumMs: ms,
    ol: ItkiOlcuSemasi,
    sonKararMs: ms,
    yol: itkiSecimi.nullable(),
    mumSayisi: z.number().int().min(0),
    kayitBekleniyor: z.boolean(),
    turYeri: TurYeriSemasi.nullable(),
  })
  .strict();
export type ItkiGorunurDurum = z.infer<typeof ItkiGorunurDurumSemasi>;

/** GET /sefer/:id/onizleme — kalıp `itki`: son itki · oluşan mumun ölçüsü · piyasanın yolları (son PIYASA_PENCERESI mum). */
export const ItkiOnizlemeDtoSemasi = z
  .object({
    kalip: z.literal('itki'),
    sonItki: ItkiSatiriSemasi.nullable(),
    buMum: ItkiOlcuSemasi.nullable(),
    piyasaYollari: z
      .object({ DOGRUDAN: z.number().int().min(0), GERI_TEST: z.number().int().min(0), DINLENME: z.number().int().min(0), BASARISIZ: z.number().int().min(0), KARARSIZ: z.number().int().min(0), bekleyen: z.number().int().min(0) })
      .strict()
      .nullable(),
    /**
     * S-P16-3 (KARAR 61; pilot defter :770–773): kararlı dört yolun PAYI (0–1 oran, P10 `isabetOrani` emsali) = yol ÷ (DOGRUDAN +
     * GERI_TEST + DINLENME + BASARISIZ) — KARARSIZ ve bekleyen paydada değil, KARARSIZ'ın payı yok (pilot «—»); kararlı itki yoksa
     * hepsi null. Yüzde biçimi ve yuvarlama istemcinin (pilot `pc0`, 0 ondalık). `piyasaYollari` null ise null.
     */
    piyasaPayi: z
      .object({ DOGRUDAN: z.number().min(0).max(1).nullable(), GERI_TEST: z.number().min(0).max(1).nullable(), DINLENME: z.number().min(0).max(1).nullable(), BASARISIZ: z.number().min(0).max(1).nullable() })
      .strict()
      .nullable(),
    /** S-P16-3: penceredeki bütün itkiler (dört yol + KARARSIZ + bekleyen; pilot `hist.length`, «N · 3 COIN»). `piyasaYollari` null ise null. */
    piyasaToplam: z.number().int().min(0).nullable(),
  })
  .strict();
export type ItkiOnizlemeDto = z.infer<typeof ItkiOnizlemeDtoSemasi>;

/**
 * `TurDto.sonuc` — kalıp `itki` (puanlama bitince). `yol` piyasanın yolu (KARARSIZ = M mumda karar yok); `isabet` = seçim = yol
 * (KARARSIZ ve seçimsizde null); `j` yolu belirleyen mum (KARARSIZ'da M — pilot `classify`). Dolum yok → P1X alanı yok (K5: `netP1x` 0).
 */
export const ItkiSonucSemasi = z
  .object({
    sonucTuru: z.enum(ITKI_SONUC_YOLLARI),
    sayilir: z.boolean(),
    yol: z.enum(ITKI_SONUC_YOLLARI),
    secim: itkiSecimi,
    isabet: z.boolean().nullable(),
    j: z.number().int().min(1).nullable(),
    yon: z.union([z.literal(1), z.literal(-1)]),
    itkiMumMs: ms,
    ust: fiyat,
    alt: fiyat,
    kapanis: fiyat,
    ol: ItkiOlcuSemasi,
    kaynakIzi: z.string().regex(/^[A-Z0-9]{8}$/),
  })
  .strict();
export type ItkiSonucu = z.infer<typeof ItkiSonucSemasi>;

const itkiSecimSatiri = z.object({ n: z.number().int().min(0), isabet: z.number().int().min(0), iska: z.number().int().min(0) }).strict();
/**
 * `SeferDto.karne` / `araKarne` — kalıp `itki` (pilot kare 4–5). `tembel` = puanlanan kartlarda en sık yol (eşitlikte DOGRUDAN →
 * GERI_TEST → DINLENME → BASARISIZ) ve onun isabeti; `kazandi = isabet > tembel.isabet` (yalnız karnede, ödül yolu diff 0).
 */
export const ItkiKarnesiSemasi = z
  .object({
    puanlanan: z.number().int().min(0),
    isabet: z.number().int().min(0),
    tembel: z.object({ yol: z.enum(ITKI_YOLLARI), isabet: z.number().int().min(0) }).strict().nullable(),
    kararsiz: z.number().int().min(0),
    kazandi: z.boolean().nullable(),
    /** S-P16-3 (KARAR 61, P15 X27 emsali): biten SEÇİMLİ (sayılan) çağrı sayısı — cümlenin «n»i; istemci saymaz. */
    sayilan: z.number().int().min(0),
    secim: z.object({ DOGRUDAN: itkiSecimSatiri, GERI_TEST: itkiSecimSatiri, DINLENME: itkiSecimSatiri, BASARISIZ: itkiSecimSatiri, YOK: itkiSecimSatiri }).strict(),
    void: z.object({ n: z.number().int().min(0) }).strict(),
    cumle: z.array(CumleSatiriSemasi).nullable(),
    puan: z.null(),
  })
  .strict();
export type ItkiKarnesi = z.infer<typeof ItkiKarnesiSemasi>;

// ─── kabul-ret (P17) — S-P17-1 (P17-PLAN §3 «Sözleşme» · «Kural» · «Uçlar») ───────────────

/** P17 okuması (pilot `call` acc · rej): KABUL · RET. Kilitle birlikte yazılır, sonra değişmez. */
export const KABUL_RET_OKUMALARI = ['KABUL', 'RET'] as const;

/**
 * Oyuncunun karar gövdesi (`KararGovdesiSemasi.karar`; tur açılışı ve 2.–3. bölge): çizim (sürükleme başı `a`, sonu `b`, dokunuş
 * mu — P04 `BolgeCizimSemasi` ile aynı alanlar; `kalip/bolge.ts` bu dosyayı içe aktardığı için döngü olmasın diye burada) + okuma.
 * Okuma ZORUNLU (yoksa 400); YENİDEN istemci yereli, istek yok. Kilit ölçüleri (`ol`) istemciden gelemez (strict).
 */
export const KabulRetKarariSemasi = z
  .object({ cizim: z.object({ a: fiyat, b: fiyat, dokunus: z.boolean() }).strict(), okuma: z.enum(KABUL_RET_OKUMALARI) })
  .strict();
export type KabulRetKarari = z.infer<typeof KabulRetKarariSemasi>;

/**
 * Kilitteki üç ölçü (pilot `hist` :277-289; kilitte kapanmış mumlarla, sonra değişmez; D7 a: yalnız kilitten SONRA görünür):
 * `fitil` = (bölge içi aralık − bölge içi gövde) / bölge içi aralık (0–1; bölge içi aralık 0 ise null → «—») · `govde1` / `govde4`
 * = kapanışı bölge içinde olan 1h / 4h mum sayısı · `ziyaret` = art arda değen 1h mumlar tek ziyaret (son `NK` 1h; ≥ 1, yoksa ret).
 */
export const KabulRetOlcuSemasi = z
  .object({
    fitil: z.number().finite().min(0).max(1).nullable(),
    govde1: z.number().int().min(0),
    govde4: z.number().int().min(0),
    ziyaret: z.number().int().min(1),
  })
  .strict();

/**
 * `TurDto.gorunurDurum` — kalıp `kabul-ret` (P17, senkron). Bölge alanları P04 `BolgeGorunurDurumSemasi` ile AYNI ad ve anlam
 * (puan çekirdeği `bolge.ts`'ten; durum ham değerleri `BOLGE_DURUMLARI`: held = DÖNDÜ · broken = GEÇTİ, söz `train:p17.durum.*`);
 * P04'ün `turns` (önceki dönüş) alanı YOK — P17 ölçüsü `ol`. `tutmaEsigi` = DÖNME EŞİĞİ (yakın kenar ± AWAY × ATR) ·
 * `kirilmaKapanisi` = GEÇME KAPANIŞI (uzak kenar) · `puanMumu` = K · `closes` puanlanan 1h kapanış. `dogru` sonuç anında yazılır
 * (RET ∧ held · KABUL ∧ (broken ∨ flat) → true; tersi false; wait/eval/expired/void → null). `olay` = `train:p17.olay.*`
 * (bekleyende null). `kayitBekleniyor` = sıradaki 1m dakikanın işlem kaydı motor tavanında bekleniyor (sayısız ara hâl 9).
 */
export const KabulRetGorunurDurumSemasi = z
  .object({
    bolgeler: z.array(
      z
        .object({
          id: z.string().min(1),
          n: z.number().int().min(1),
          round: z.number().int().min(1),
          y0: fiyat,
          y1: fiyat,
          side: z.enum(['S', 'R']),
          st: z.enum(BOLGE_DURUMLARI),
          okuma: z.enum(KABUL_RET_OKUMALARI),
          ol: KabulRetOlcuSemasi,
          lockT: ms,
          bitisMs: ms.nullable(),
          touchT: ms.nullable(),
          resT: ms.nullable(),
          closes: z.number().int().min(0).nullable(),
          lockP: fiyat,
          touchP: fiyat.nullable(),
          atr: fiyat,
          wAtr: z.number().finite(),
          dAtr: z.number().finite(),
          best: z.number().finite().nullable(),
          bestAtr: z.number().finite().nullable(),
          tutmaEsigi: fiyat,
          kirilmaKapanisi: fiyat,
          puanMumu: z.number().int().min(1),
          uzaklik: z.object({ fiyat: z.number().finite().min(0), atr: z.number().finite().min(0) }).strict().nullable(),
          dogru: z.boolean().nullable(),
          olay: CumleSatiriSemasi.nullable(),
        })
        .strict(),
    ),
    kayitBekleniyor: z.boolean(),
    /**
     * Orkestra 11-07 Q3 (546): pilot kare 1–2 sayaçları (`renderF1` · `renderPanel` «3 YUVADAN n BOŞ») — `acik` wait/eval bölge
     * (AÇIK BÖLGE) · `puanlanan` sınanan (held/broken/flat) · `dogru` doğru okunan · `serbest` turun boş yuvası (MAXZ − turdaki
     * bütün bölgeler; sonuçlanan bölge yer açmaz, P09 `sayac` emsali). Ders düzeyi sayılar ders karnesinde.
     */
    sayac: z.object({ acik: z.number().int().min(0), puanlanan: z.number().int().min(0), dogru: z.number().int().min(0), serbest: z.number().int().min(0) }).strict(),
    /** Orkestra 11-07 Q2: canlı ATR(14) — son `NK` kapanmış 1h'ın Wilder ATR'si (kare 2 «ATR(14) $x», «x ATR yükseklik»); okunamazsa null. */
    atr: fiyat.nullable(),
    turYeri: TurYeriSemasi.nullable(),
    canli: z.object({ fiyat, zamanMs: ms }).strict().nullable(),
  })
  .strict();
export type KabulRetGorunurDurum = z.infer<typeof KabulRetGorunurDurumSemasi>;

/**
 * Önizlemede kilit kapalı sebebi (ara hâl 2 · 3; P09 `REJIM_KILIT_NEDENLERI` emsali). MAXZ · TUR_DOLU kilidin 400 sebebiyle AYNI
 * anlam (söz `train:p17.ret.<neden>`); HAZIR_DEGIL = `CIZIM_MUM_ESIGI`'nden az kapanmış 1h ya da ATR yok (pilot `canDraw` :473,
 * söz `train:p17.kilit.HAZIR_DEGIL`) · OFFLINE = taze canlı fiyat yok (söz `train:p17.kilit.OFFLINE`; kilitte 409 `MARKET_OFFLINE`).
 */
export const KABUL_RET_KILIT_NEDENLERI = ['MAXZ', 'TUR_DOLU', 'HAZIR_DEGIL', 'OFFLINE'] as const;

/**
 * Orkestra 11-07 Q1 (546; eksiltme yasak, KARAR 61): `GET /sefer/:id/onizleme` sorgusu — taslağın ham sürüklemesi (`a` başlangıç,
 * `b` bitiş, `dokunus` `1` = tek dokunuş). Üçü birlikte gelir ya da hiçbiri (taslaksız önizleme: ATR + kilit durumu).
 */
export const KabulRetOnizlemeSorgusuSemasi = z
  .object({ a: z.coerce.number().finite().positive().optional(), b: z.coerce.number().finite().positive().optional(), dokunus: z.enum(['0', '1']).optional() })
  .strict()
  .refine((q) => (q.a === undefined) === (q.b === undefined) && (q.a === undefined) === (q.dokunus === undefined), { message: 'a, b ve dokunus birlikte' });

/**
 * `GET /sefer/:id/onizleme` cevabı (kalıp `kabul-ret`; tur açılmadan ve açık turda). Pilot taslak kartı (`judge` :462-471 ·
 * `renderPanel` :558-563) kilitten ÖNCE: kıstırılmış aralık (`bolgeSekli` TAPH · MINH · MAXH), taraf (orta < fiyat → S), boy ve
 * uzaklık (ATR), ret nedeni (kilidin sırası: MAXZ → FIYATI_KAPSIYOR → FIYATA_YAKIN → ZIYARET_YOK; TUR_DOLU). İstemci hesaplamaz.
 * KABUL/RET tuşu açık ⇔ `kilitAcik` ∧ `taslak.ret === null`. `taslak` sorgusuz, ya da `atr`/`canli` null iken null. Kilit ölçüleri
 * (`ol`) burada YOK (D7 a: yalnız kilitten sonra). `serbest` turun boş yuvası (tur yoksa MAXZ).
 */
export const KabulRetOnizlemeDtoSemasi = z
  .object({
    kalip: z.literal('kabul-ret'),
    canli: z.object({ fiyat, zamanMs: ms }).strict().nullable(),
    atr: fiyat.nullable(),
    kilitAcik: z.boolean(),
    neden: z.enum(KABUL_RET_KILIT_NEDENLERI).nullable(),
    /** Yalnız `HAZIR_DEGIL`: `train:p17.kilit.HAZIR_DEGIL` {{p1}} = gereken kapanmış 1h. Sayı sunucunun kapısı; istemci yazmaz (KARAR 61). */
    kilitMum: z.number().int().min(1).optional(),
    serbest: z.number().int().min(0),
    taslak: z
      .object({
        y0: fiyat,
        y1: fiyat,
        side: z.enum(['S', 'R']),
        wAtr: z.number().finite().min(0),
        dAtr: z.number().finite(),
        ret: z.enum(KABUL_RET_RET_NEDENLERI).nullable(),
      })
      .strict()
      .nullable(),
  })
  .strict();
export type KabulRetOnizlemeDto = z.infer<typeof KabulRetOnizlemeDtoSemasi>;

const kabulRetOran = z.object({ a: z.number().int().min(0), b: z.number().int().min(0) }).strict();
/**
 * Tur karnesi (pilot kare 4 `renderF4` :654-680; `SeferDto.karne` / `araKarne` — sefer = 1 tur). `okunan` kilitlenen bölge ·
 * `ulasti` sınanan (held/broken/flat) · `dogru` a/b doğru okuma / sınanan · `retDondu` RET okumalarında DÖNDÜ · `kabulDonmedi`
 * KABUL okumalarında dönmeyen · `kilitAtrOrt` kilitteki ATR ortalaması (bölge yoksa null) · `void.n` VOID bölge. Ödül yolu diff 0
 * (KARAR 148: kapanan tur seri yazar, doğruluk yalnız karnede; KARAR 140: tur yalnız üç bölge de VOID ise VOID). `puan: null`.
 */
export const KabulRetTurKarnesiSemasi = z
  .object({
    okunan: z.number().int().min(0),
    ulasti: z.number().int().min(0),
    dogru: kabulRetOran,
    retDondu: kabulRetOran,
    kabulDonmedi: kabulRetOran,
    kilitAtrOrt: pozitif.nullable(),
    void: z.object({ n: z.number().int().min(0) }).strict(),
    cumle: z.array(CumleSatiriSemasi).nullable(),
    puan: z.null(),
    /** X59 (P04 · P09 · P10 emsali, KARAR 61): yalnız SURESI_DOLDU seferde — `train:p17.sure.kapandi` (p1 bölge · p2 gün); o zaman `cumle` null. */
    sureSatiri: CumleSatiriSemasi.optional(),
  })
  .strict();
export type KabulRetTurKarnesi = z.infer<typeof KabulRetTurKarnesiSemasi>;

/**
 * Ders karnesi (pilot kare 5 `renderF5` :697-720 + «TÜM TURLAR» :678; bütün seferlerden — KARAR 147, P04/P09 emsali). Değerler
 * ancak `puanlanan` ≥ 3 iken dolu (pilot `real`); altında `dogru`/`ort*`/`kilitAtrOrt` null, `cumle` null, istemci bekleme
 * cümlesini `puanlanan` ile çizer. `hicUlasilmadi` = SINANMADI bölge. `puan: null`.
 */
export const KabulRetKarnesiSemasi = z
  .object({
    okunan: z.number().int().min(0),
    puanlanan: z.number().int().min(0),
    dogruSayisi: z.number().int().min(0),
    dogru: z.object({ ok: z.number().int().min(0), n: z.number().int().min(3) }).strict().nullable(),
    ortFitil: z.number().finite().min(0).max(1).nullable(),
    ortZiyaret: z.number().finite().min(1).nullable(),
    hicUlasilmadi: z.number().int().min(0),
    kilitAtrOrt: pozitif.nullable(),
    cumle: z.array(CumleSatiriSemasi).nullable(),
    puan: z.null(),
  })
  .strict();
export type KabulRetKarnesi = z.infer<typeof KabulRetKarnesiSemasi>;

// ─── akis (P18) — S-P18-1 (P18-PLAN §3 «Sözleşme» · kart durum tablosu · «Uçlar») ──────

/** Kart durumu (d1 E1; tur durumu DEĞİL — motor turu `ACIK` tutar). Etkin: PENCERE · KAYIT · CAGRI; terminal: öteki üçü. */
export const AKIS_KART_DURUMLARI = ['PENCERE', 'KAYIT', 'CAGRI', 'KILITLI', 'SECILMEDI', 'VOID'] as const;
export const AKIS_ETKIN_KART_DURUMLARI = ['PENCERE', 'KAYIT', 'CAGRI'] as const;
export const AKIS_VOID_NEDENLERI = ['nodata', 'offline'] as const;
const akisSembolu = z.string().regex(/^[A-Z0-9]{2,20}$/);

/**
 * `POST /sefer/:id/tur` `karar` gövdesi (P18; ikili emsali, iki eylem): kart aç `{islem:'kart', sym}` — W'yi SUNUCU kendi saatinden
 * belirler, istemci W yollayamaz (katı); seç `{islem:'sec', okuma}`. Liste (`SYMS` · `READS`) kalıp kapısıdır (400).
 */
export const AkisKarariSemasi = z.discriminatedUnion('islem', [
  z.object({ islem: z.literal('kart'), sym: akisSembolu }).strict(),
  z.object({ islem: z.literal('sec'), okuma: z.enum(AKIS_OKUMALARI) }).strict(),
]);
export type AkisKarari = z.infer<typeof AkisKarariSemasi>;

/** Kilit sonrası ölçü (sunucu hesaplar, KARAR 146): hacimler taban birimde; `atr` aralık birimi ($). */
export const AkisOlcuSemasi = z
  .object({
    dX: z.number().finite().min(-1).max(1),
    pX: z.number().finite(),
    alinan: z.number().finite().nonnegative(),
    satilan: z.number().finite().nonnegative(),
    atr: z.number().finite().positive(),
    okuma: z.enum(AKIS_OKUMALARI),
  })
  .strict();
/** Kilitten ÖNCE çizilen bantlar (girdiler açık, d1 K4): fiyat yatay bandı ($) · fark «itiş yok» bandı (birikimli fark birimi). */
export const AkisBantSemasi = z
  .object({ fiyatAlt: z.number().finite(), fiyatUst: z.number().finite(), farkAlt: z.number().finite(), farkUst: z.number().finite() })
  .strict();

/**
 * Etkin kart (ara hâl 5–7): `W` pencere açılışı · `sonKararMs` yalnız CAGRI'da · `seri` W'nin 1m şeridi (≤ 15) · `deneme` yalnız
 * KAYIT'ta (pilot «deneme n / 10») · `bant` ölçü yazılınca. **Hüküm (okuma · dX · pX) YOK** — kilitten önce gönderilmez (K4).
 */
export const AkisEtkinKartSemasi = z
  .object({
    sym: z.string(),
    W: ms,
    durum: z.enum(AKIS_ETKIN_KART_DURUMLARI),
    sonKararMs: ms.nullable(),
    bant: AkisBantSemasi.nullable(),
    seri: z.array(AkisSeritNoktasiSemasi).max(15),
    deneme: z.object({ n: z.number().int().min(0), tavan: z.number().int().min(1) }).strict().nullable(),
  })
  .strict();

/** Defter satırı (pilot kare 4): okuma / seçim / isabet YALNIZ terminal kartta; `voidNeden` yalnız VOID'de. */
export const AkisDefterSatiriSemasi = z
  .object({
    W: ms,
    sym: z.string(),
    durum: z.enum(AKIS_KART_DURUMLARI),
    okuma: z.enum(AKIS_OKUMALARI).nullable(),
    secim: z.enum(AKIS_OKUMALARI).nullable(),
    isabet: z.boolean().nullable(),
    voidNeden: z.enum(AKIS_VOID_NEDENLERI).nullable(),
  })
  .strict();

/**
 * `TurDto.gorunurDurum` — kalıp `akis` (senkron). `etkinKart` (yoksa null) · `son` = son KİLİTLİ kartın ölçüsü ve isabeti (kilitten
 * sonra açılır; yoksa null) · `kartlar` defter · `turYeri`. Hüküm gizliliği kuralı (d1 E2) kalıbındır; şema yalnız alanı taşır.
 */
export const AkisGorunurDurumSemasi = z
  .object({
    etkinKart: AkisEtkinKartSemasi.nullable(),
    son: z.object({ W: ms, sym: z.string(), secim: z.enum(AKIS_OKUMALARI), ol: AkisOlcuSemasi, isabet: z.boolean() }).strict().nullable(),
    kartlar: z.array(AkisDefterSatiriSemasi),
    turYeri: TurYeriSemasi.nullable(),
  })
  .strict();
export type AkisGorunurDurum = z.infer<typeof AkisGorunurDurumSemasi>;

/** GET /sefer/:id/onizleme — kalıp `akis`: piyasanın okumaları (`PIYASA_PENCERESI` × 3 sembol, gizlilik kuralıyla); okunamazsa null. */
export const AkisOnizlemeDtoSemasi = z
  .object({
    kalip: z.literal('akis'),
    piyasa: z.array(z.union([AkisHukmuSemasi, AkisKesikSemasi])).max(3 * 672).nullable(),
    /**
     * X132 (KARAR 61; pilot kare 4 PAY): her okumanın payı (0–1 oran, P16 `piyasaPayi` emsali) = okuma ÷ hükümlü pencere; KESİK paydada
     * değil. Hükümlü pencere yoksa dördü null; `piyasa` null ise null. Yüzde biçimi istemcinin (0 ondalık).
     */
    piyasaPayi: z
      .object({ H: z.number().min(0).max(1).nullable(), A: z.number().min(0).max(1).nullable(), D: z.number().min(0).max(1).nullable(), B: z.number().min(0).max(1).nullable() })
      .strict()
      .nullable(),
  })
  .strict();
export type AkisOnizlemeDto = z.infer<typeof AkisOnizlemeDtoSemasi>;

const akisOkumaSayisi = z.object({ H: z.number().int().min(0), A: z.number().int().min(0), D: z.number().int().min(0), B: z.number().int().min(0) }).strict();
const akisSecimSatiri = z.object({ n: z.number().int().min(0), isabet: z.number().int().min(0) }).strict();
/** Tur ve ders karnesinin ortak çekirdeği (pilot kare 5; SEÇİLMEDİ ve VOID sayılmaz, `puan` null). */
const akisKarneCekirdegi = {
  sayilan: z.number().int().min(0),
  isabet: z.number().int().min(0),
  tembel: z.object({ okuma: z.enum(AKIS_OKUMALARI), isabet: z.number().int().min(0) }).strict().nullable(),
  kazandi: z.boolean().nullable(),
  secim: z.object({ H: akisSecimSatiri, A: akisSecimSatiri, D: akisSecimSatiri, B: akisSecimSatiri }).strict(),
  piyasa: akisOkumaSayisi,
  secilmedi: z.number().int().min(0),
  void: z.object({ n: z.number().int().min(0), nodata: z.number().int().min(0), offline: z.number().int().min(0) }).strict(),
  cumle: z.array(CumleSatiriSemasi).nullable(),
  puan: z.null(),
};
/**
 * Tur karnesi (tur = sefer, tek kaynak `karneJson`). `tembel` = sayılan kartlarda en sık ölçülen okuma (eşitlikte `TEMBEL_SIRASI`
 * H → A → D → B) ve onun isabeti; `kazandi = isabet > tembel.isabet` (katı; ödül kapısı değil). `piyasa` aynı sayılan kartların
 * pencerelerinde ölçülen okuma dağılımı. Cümle: açıkken `turBitmedi`, KAPANDI'da sonuç cümlesi, SURESI_DOLDU'da yok.
 * DENETIM-INIS-SP18-2 İ1 (P10 emsali): SURESI_DOLDU'da `rozet` + tek satır `train:p18.sure.kapandi` {p1 sayılan, p2 gün}.
 */
export const AkisTurKarnesiSemasi = z
  .object({ ...akisKarneCekirdegi, rozet: z.literal('SURESI_DOLDU').optional(), sureSatiri: CumleSatiriSemasi.optional() })
  .strict();
/**
 * Ders karnesi (orkestra 11-08 T1 · plan §3 ders 13 `dersTurlariGerekir`): oyuncunun bu dersteki BÜTÜN seferlerinin kartlarından
 * aynı çekirdek; `sefer` = sayılan kartı olan sefer sayısı. Cümle (aynı `sonucCumleleri` anahtarları) sayılan ≥ ROUND olunca.
 */
export const AkisDersKarnesiSemasi = z.object({ ...akisKarneCekirdegi, sefer: z.number().int().min(0) }).strict();
/** `SeferDto.karne` / `araKarne` — kalıp `akis` (P17 emsali: tur + ders + puan). */
export const AkisKarnesiSemasi = z.object({ tur: AkisTurKarnesiSemasi, ders: AkisDersKarnesiSemasi, puan: z.null() }).strict();
export type AkisKarnesi = z.infer<typeof AkisKarnesiSemasi>;

/** Gövdeyi şemayla doğrular, verilen nesneyi AYNEN döndürür (Zod çıktısı anahtar sırasını şemaya çevirirdi — ham değer değişmesin). */
export function sozlesmeyle<T>(sema: z.ZodType<unknown>, govde: T): T {
  sema.parse(govde);
  return govde;
}

/** `GET /sefer/:id/onizleme` sorgusu (tasfiye). Açık pozisyon yokken açılış dalı (yon · kaldirac · teminat), varken yalnız `kaldirac`. */
export const TasfiyeOnizlemeSorgusuSemasi = z
  .object({ yon: z.enum(P08_YONLERI).optional(), kaldirac: z.coerce.number().int().optional(), teminat: z.coerce.number().positive().optional() })
  .strict();

const P08CanliOzeti = z.object({ sonIslem: fiyat, mark: fiyat }).strict();

/**
 * S-P08 (b) · `GET /sefer/:id/onizleme` cevabı (kalıp `tasfiye`). Sayılar kalıbın kendi fonksiyonlarından
 * (`tasfiyeFiyati` · `mesafe` · `kaldiracDegisimiHesapla`); istemci formül taşımaz (T1).
 * `acilis` dalı: seçimin tasfiye fiyatı, büyüklük, açılış ücreti, mark'tan mesafe, bakiye yeter mi, `red` (mark şimdiden
 * çizginin ötesinde → açılmaz). Perp canlı (son işlem + mark) ya da ATR yoksa ilgili alanlar null.
 * `kaldirac` dalı (açık pozisyon): istenen kaldıraçta yeni çizgi, yeni teminat, `ekTeminatP1x` (+ bakiyeden çekilir,
 * − bakiyeye döner), `kisildi` + gerçek `kaldirac`, `red` (yeni çizgi şimdiki mark'ı geçiyor; mark yoksa null).
 */
export const TasfiyeOnizlemeDtoSemasi = z.discriminatedUnion('dal', [
  z
    .object({
      kalip: z.literal('tasfiye'),
      dal: z.literal('acilis'),
      secim: z.object({ yon: z.enum(P08_YONLERI), kaldirac: z.number().int().positive(), teminat: z.number().finite().positive() }).strict(),
      varsayilan: z.object({ yon: z.enum(P08_YONLERI), kaldirac: z.number().int().positive(), teminat: z.number().finite().positive() }).strict(),
      secenekler: z
        .object({ kaldiracMin: z.number().int().positive(), kaldiracMax: z.number().int().positive(), kaldiracAdim: z.number().int().positive(), teminatlar: z.array(z.number().finite().positive()).min(1) })
        .strict(),
      bakiyeP1x: p1x,
      buyuklukP1x: p1x.positive(),
      canli: P08CanliOzeti.nullable(),
      atr: fiyat.nullable(),
      giris: fiyat.nullable(),
      adet: z.number().finite().positive().nullable(),
      tasfiyeFiyati: z.number().finite().nonnegative().nullable(),
      acilisUcretiP1x: p1x.nonnegative().nullable(),
      mesafe: mesafeDto.nullable(),
      bakiyeYeter: z.boolean().nullable(),
      red: z.boolean().nullable(),
    })
    .strict(),
  z
    .object({
      kalip: z.literal('tasfiye'),
      dal: z.literal('kaldirac'),
      mevcut: z.object({ kaldirac: z.number().int().positive(), teminatP1x: p1x, tasfiyeFiyati: z.number().finite().nonnegative() }).strict(),
      istenen: z.number().int().positive(),
      kaldirac: z.number().int().positive(),
      kisildi: z.boolean(),
      teminatP1x: p1x,
      ekTeminatP1x: p1x,
      tasfiyeFiyati: z.number().finite().nonnegative(),
      canli: P08CanliOzeti.nullable(),
      mesafe: mesafeDto.nullable(),
      red: z.boolean().nullable(),
    })
    .strict(),
]);
export type TasfiyeOnizlemeDto = z.infer<typeof TasfiyeOnizlemeDtoSemasi>;

// ─── S-P09 · rejim (P09) ───────────────────────────────────────────────────

/** P09 okuma kararı (pilot `call`): TREND · YATAY. */
export const REJIM_KARARLARI = ['TREND', 'YATAY'] as const;
/** P09 okuma durumları (pilot kodları): run PENCEREDE · range YATAY · trend TREND · mixed KARARSIZ · void VOID · VERİ YOK. */
export const REJIM_DURUMLARI = ['run', 'range', 'trend', 'mixed', 'void'] as const;
/**
 * Kilit kapalı sebebi (ara hâl 2): 400 `INVALID_DECISION` `details.neden` ile aynı dördü + OFFLINE (yalnız önizleme).
 * TUR_DOLU (S-P09-1 d1): sefer = 1 tur = MAXO okuma; üçü kilitli ama hepsi açık değilken MAXO cümlesi yanlış olurdu.
 * Ad P04 `BOLGE_RET_NEDENLERI` TUR_DOLU ile AYNI anlamda (tur dolu, yeni okuma/bölge yok); istemci kalıba göre çözer — başka anlamda kullanılmaz.
 */
export const REJIM_KILIT_NEDENLERI = ['MAXO', 'SPACE', 'HAZIR_DEGIL', 'TUR_DOLU', 'OFFLINE'] as const;
/** 409 `BOX_CHANGED` `details.neden`: KAPANIS (kutu yeni kapanışla değişti) · OTURUYOR (15m kapanışı henüz yayımlanmadı). */
export const KUTU_DEGISTI_NEDENLERI = ['KAPANIS', 'OTURUYOR'] as const;
/**
 * S-P09 · kilit reddi 400 `INVALID_DECISION` gövdesinin `details`i (merkez katman, KARAR 85). SPACE `kalanMum` (≥ 1,
 * istemcinin çoğul `p09.kilit.SPACE` cümlesi) + `sonrakiKilitMs` taşır; öteki üçü yalnız `neden`. OFFLINE kilitte 400
 * değil `MARKET_OFFLINE` olur, burada yok.
 */
export const RejimKilitReddiSemasi = z.discriminatedUnion('neden', [
  z.object({ neden: z.literal('SPACE'), kalanMum: z.number().int().min(1), sonrakiKilitMs: ms }).strict(),
  z.object({ neden: z.enum(['MAXO', 'TUR_DOLU', 'HAZIR_DEGIL']) }).strict(),
]);
export type RejimKilitReddi = z.infer<typeof RejimKilitReddiSemasi>;
/** Kutunun ilk mumunu taşıyan barın açılışı, her grafik aralığı için (O6: istemci 16→4 bölmez). */
const RejimBaslangicSemasi = z.object({ '15m': ms, '1h': ms }).strict();
/** Fiyatın kutuya göre yeri; `atr` kenardan uzaklık (ATR birimi, İÇERİDE'de 0). */
const RejimKonumSemasi = z.object({ yer: z.enum(['ICERIDE', 'UST', 'ALT']), atr: z.number().finite().min(0) }).strict();

/**
 * S-P09 · `TurDto.gorunurDurum` — kalıp `rejim` (pilot kare 1–3). Her okuma kilitlidir: kutu (`ust`/`alt`), ATR,
 * eşikler (`trendUst = ust + AWAY·atr`, `trendAlt = alt − AWAY·atr`) ve ölçüler (`yukseklikAtr`, `yonPayi`, `sahte`)
 * kilit anında sunucuda dondurulur. `k` = penceredeki kapanmış mum, `pencereMum` = WIN. `konum` yalnız `run`da ve canlı
 * fiyat varken; `sonKonum` yalnız sonuçlanmış okumada (`endClose`'dan). `sonKapanis` = penceredeki son kapanış (yoksa null).
 * `sayac` seferin okumalarından (pilot kare 1). `bekliyor`: pencere bitti ama puanlanmadı (PUANLANIYOR) · kaçan aralık kayıttan
 * dolduruluyor (KAYIT_BEKLENIYOR). İstemci hesaplamaz (KARAR 61).
 */
export const RejimGorunurDurumSemasi = z
  .object({
    okumalar: z.array(
      z
        .object({
          id: z.string().min(1),
          n: z.number().int().min(1),
          rejim: z.enum(REJIM_KARARLARI),
          st: z.enum(REJIM_DURUMLARI),
          lockT: ms,
          lockP: fiyat,
          ust: fiyat,
          alt: fiyat,
          baslangic: RejimBaslangicSemasi,
          atr: fiyat,
          trendUst: fiyat,
          trendAlt: z.number().finite(),
          winStart: ms,
          winEnd: ms,
          k: z.number().int().min(0),
          pencereMum: z.number().int().min(1),
          konum: RejimKonumSemasi.nullable(),
          sonKonum: RejimKonumSemasi.nullable(),
          sonKapanis: fiyat.nullable(),
          yukseklikAtr: z.number().finite().min(0),
          yonPayi: z.number().finite().min(0),
          sahte: z.number().int().min(0),
          resT: ms.nullable(),
          endClose: fiyat.nullable(),
          /** Sonuçlanan okumanın olay cümlesi (`train:p09.olay.*`); sürende null. */
          olay: CumleSatiriSemasi.nullable(),
        })
        .strict(),
    ),
    /** `serbest` = turun boş yuvası (MAXO − turdaki bütün okumalar; sonuçlanan okuma yer açmaz, TUR_DOLU'da 0). */
    sayac: z.object({ acik: z.number().int().min(0), puanlanan: z.number().int().min(0), dogru: z.number().int().min(0), serbest: z.number().int().min(0) }).strict(),
    turYeri: TurYeriSemasi.nullable(),
    bekliyor: z.enum(['PUANLANIYOR', 'KAYIT_BEKLENIYOR']).nullable(),
    canli: z.object({ fiyat, zamanMs: ms }).strict().nullable(),
  })
  .strict();
export type RejimGorunurDurum = z.infer<typeof RejimGorunurDurumSemasi>;

/**
 * S-P09 · `GET /sefer/:id/onizleme` cevabı (kalıp `rejim`, sorgusuz). Kilitten önce YALNIZ kutunun kenarları, ATR ve
 * zaman (pilot KARAR a · §4 S9): yükseklik, yön payı, ilk açılış ve sahte kırılım bu cevapta YOK. `kutu` = kapanmış son
 * BOXN mum (`sonMumMs` kilit gövdesinin `kutuSonMumMs`i); 16 mum ya da ATR yoksa `kutu`/`atr` null + `neden` HAZIR_DEGIL.
 * `kilitAcik` = MAXO · SPACE · hazırlık kapısı · canlı; kapalıysa `neden`. `kalanMum` SPACE için kalan kapanmış mum,
 * `sonrakiKilitMs` o an; `sonrakiKapanisMs` sıradaki 15m kapanışı (istemci önizlemeyi o zaman bir kez tazeler).
 */
export const RejimOnizlemeDtoSemasi = z
  .object({
    kalip: z.literal('rejim'),
    kutu: z.object({ ust: fiyat, alt: fiyat, ilkMumMs: ms, sonMumMs: ms, baslangic: RejimBaslangicSemasi }).strict().nullable(),
    atr: fiyat.nullable(),
    kilitAcik: z.boolean(),
    neden: z.enum(REJIM_KILIT_NEDENLERI).nullable(),
    kalanMum: z.number().int().min(0).nullable(),
    sonrakiKilitMs: ms.nullable(),
    sonrakiKapanisMs: ms,
    canli: z.object({ fiyat, zamanMs: ms }).strict().nullable(),
  })
  .strict();
export type RejimOnizlemeDto = z.infer<typeof RejimOnizlemeDtoSemasi>;

// ─── S-P10 · ikili (P10) ───────────────────────────────────────────────────

/** P10 bölgeleri (pilot :406): ort > +BAND BİRLİKTE · ort < −BAND TERS · arası GEVŞEK (tam +BAND GEVŞEK). */
export const IKILI_BOLGELERI = ['BIRLIKTE', 'GEVSEK', 'TERS'] as const;
/** Tahmin durumu: bekliyor (seri gelmedi, sunucu deniyor) · olculdu · void (kaçan seri tavanı; kalıp içinde, tur sürer). */
export const IKILI_DURUMLARI = ['bekliyor', 'olculdu', 'void'] as const;
/** Gelmeyen seri: birinci coin · ikinci coin · ikisi. */
export const IKILI_EKSIK_SERI = ['a', 'b', 'ikisi'] as const;
/**
 * Önizlemede kilit kapalı sebebi (ara hâl 3; sürgüye dokunulmadı istemcinindir). AYNI_COIN · BEKLEYEN_VAR · TUR_DOLU
 * kilidin 400 sebebiyle aynı anlam; OFFLINE yalnız önizleme (iki serinin ikisi de okunamadı, kilitte 409 `MARKET_OFFLINE` değil
 * tahmin `bekliyor` olur — plan §3 «Kaçan seri»). S-P10-1 seçimi: plan sebebi adlandırmıyor, P09 `REJIM_KILIT_NEDENLERI` emsali.
 */
export const IKILI_KILIT_NEDENLERI = ['AYNI_COIN', 'BEKLEYEN_VAR', 'TUR_DOLU', 'OFFLINE'] as const;
/** Kilit reddi 400 `INVALID_DECISION` `details.neden` (P10-PLAN §3 kapı sırası 2–5 ve 7; 6 = 409 `PENCERE_ESKI`). */
export const IKILI_RED_NEDENLERI = ['LISTE_DISI', 'AYNI_COIN', 'ADIM', 'BEKLEYEN_VAR', 'TUR_DOLU'] as const;
/** Coin kodu (pilot «BTC»): büyük harf/rakam, `USDT` eki YOK — eki yalnız Server ekler (P09 grafik `temizle()` dersi). */
const ikiliCoin = z.string().regex(/^[A-Z0-9]{2,10}$/).refine((s) => !s.endsWith('USDT'), { message: 'coin code without USDT' });
/** Pearson (−1…+1). */
const korelasyon = z.number().finite().min(-1).max(1);
/** `r_N` = son N kapanışta Pearson (N ∈ `PENCERELER` 15 · 30 · 90 · 120); `ort` dördünün aritmetik ortalaması. */
export const IkiliOlcumSemasi = z.object({ r15: korelasyon, r30: korelasyon, r90: korelasyon, r120: korelasyon, ort: korelasyon }).strict();
/**
 * Seçili çiftin canlı spot fiyatları (üst satır; ölçüme GİRMEZ — bugünün açık mumu ölçülmez). Coin başına; okunamazsa null.
 * S-P10-1 seçimi: plan `canli`yı adlandırıyor ama biçim vermiyor; iki coin → iki nokta (P09 `{fiyat, zamanMs}` birimi).
 */
export const IkiliCanliSemasi = z
  .object({ a: z.object({ fiyat, zamanMs: ms }).strict().nullable(), b: z.object({ fiyat, zamanMs: ms }).strict().nullable() })
  .strict();

/** `GET /sefer/:id/onizleme?a=BTC&b=PAXG` sorgusu (ikili). Liste ve aynı-coin kapısı kalıpta (400); burada yalnız biçim. */
export const IkiliOnizlemeSorgusuSemasi = z.object({ a: ikiliCoin, b: ikiliCoin }).strict();
/**
 * `POST /sefer/:id/tur` `karar` gövdesi (ikili). `pencereMs` önizlemenin penceresi (gün sınırı); `tahminAdim` tamsayı
 * (tahmin = adım × STEP; istemci ondalık göndermez). Aralık [−20, 20] ve liste kalıp kapısıdır (400 `ADIM` · `LISTE_DISI`).
 */
export const IkiliKararGovdesiSemasi = z.object({ a: ikiliCoin, b: ikiliCoin, pencereMs: ms, tahminAdim: z.number().int() }).strict();
/** Kilit reddi 400 `INVALID_DECISION` gövdesinin `details`i (merkez katman, KARAR 85; P09 `RejimKilitReddiSemasi` emsali). */
export const IkiliKilitReddiSemasi = z.object({ neden: z.enum(IKILI_RED_NEDENLERI) }).strict();
export type IkiliKilitReddi = z.infer<typeof IkiliKilitReddiSemasi>;

/**
 * S-P10 · `GET /sefer/:id/onizleme` cevabı (kalıp `ikili`). Kilitten önce YALNIZ iki normalleştirilmiş çizgi (seri başına
 * ilk kapanış = 100, Server böler; KARAR 61) ve canlı fiyat. **`r`, `ort`, `bolge` YOK** (pilot «ölçüm kilitten önce
 * gösterilmez», P10-PLAN §4 S8). `pencereMs` = UTC gün sınırı (kilit gövdesi bunu taşır); `okunduMs` sunucunun okuma anı
 * («açıldı hh:mm»). `seri` 120 nokta (`t` = mum açılışı); seri eksikse null + `eksik`. Kilit kapalıysa `neden`.
 */
export const IkiliOnizlemeDtoSemasi = z
  .object({
    kalip: z.literal('ikili'),
    a: ikiliCoin,
    b: ikiliCoin,
    pencereMs: ms,
    okunduMs: ms,
    seri: z.object({ t: z.array(ms), a: z.array(z.number().finite().positive()), b: z.array(z.number().finite().positive()) }).strict().nullable(),
    eksik: z.enum(IKILI_EKSIK_SERI).nullable(),
    kilitAcik: z.boolean(),
    neden: z.enum(IKILI_KILIT_NEDENLERI).nullable(),
    canli: IkiliCanliSemasi,
  })
  .strict();
export type IkiliOnizlemeDto = z.infer<typeof IkiliOnizlemeDtoSemasi>;

/**
 * S-P10 · `TurDto.gorunurDurum` — kalıp `ikili` (pilot kare 2–4). Tahmin başına: kilit (`pencereMs`, `kilitMs`,
 * `tahminAdim`, `tahmin` = adım × STEP) ve sonuç (`olcum`, `bolge`, `isabet`, `fark` = |tahmin − ort|) — ölçülmemiş
 * tahminde sonuç alanları null. `deneme` = sunucunun kaçan seri deneme sayısı (ara hâl 4 «deneme n / 10»; anlık ölçümde 1).
 * `eksikSeri` yalnız `void`da. `olay` yalnız gecikmeli olayda (bekliyor → olculdu/void; anlık ölçümde zil yok, S10).
 * `sayac` turdan (pilot kare 1: SON ÇİFT · SON ÖLÇÜM · TURUN `olculen`/`boyu`). İstemci hesaplamaz (KARAR 61).
 */
export const IkiliGorunurDurumSemasi = z
  .object({
    tahminler: z.array(
      z
        .object({
          id: z.string().min(1),
          n: z.number().int().min(1),
          a: ikiliCoin,
          b: ikiliCoin,
          pencereMs: ms,
          kilitMs: ms,
          tahminAdim: z.number().int(),
          tahmin: korelasyon,
          deneme: z.number().int().min(0),
          st: z.enum(IKILI_DURUMLARI),
          olcum: IkiliOlcumSemasi.nullable(),
          bolge: z.enum(IKILI_BOLGELERI).nullable(),
          tahminBolge: z.enum(IKILI_BOLGELERI),
          isabet: z.boolean().nullable(),
          fark: z.number().finite().min(0).max(2).nullable(),
          eksikSeri: z.enum(IKILI_EKSIK_SERI).nullable(),
          olay: CumleSatiriSemasi.nullable(),
        })
        .strict(),
    ),
    sayac: z
      .object({
        olculen: z.number().int().min(0),
        boyu: z.number().int().min(1),
        isabet: z.number().int().min(0),
        sonCift: z.object({ a: ikiliCoin, b: ikiliCoin }).strict().nullable(),
        sonOlcum: korelasyon.nullable(),
      })
      .strict(),
    turYeri: TurYeriSemasi.nullable(),
    canli: IkiliCanliSemasi.nullable(),
  })
  .strict();
export type IkiliGorunurDurum = z.infer<typeof IkiliGorunurDurumSemasi>;

/** `{ data }` zarfı. */
export const zarf = <T extends z.ZodTypeAny>(s: T) => z.object({ data: s }).strict();

// ─── DB satırı → DTO (BigInt · Decimal · Date dönüşümünün TEK yeri) ─────────

export type OdulDto = z.infer<typeof OdulDtoSemasi>;
export type DolumDto = z.infer<typeof DolumDtoSemasi>;
export type TurDto = z.infer<typeof TurDtoSemasi>;
export type SeferDto = z.infer<typeof SeferDtoSemasi>;
export type SinyalDto = z.infer<typeof SinyalDtoSemasi>;
export type IlerlemeDersDto = z.infer<typeof IlerlemeDersDtoSemasi>;

/** BigInt (P1X · epoch ms) → sayı; güvenli tamsayı değilse hata (sessiz kesme yok). */
export function guvenliSayi(b: bigint): number {
  const n = Number(b);
  if (!Number.isSafeInteger(n)) throw new RangeError(`train: güvenli tamsayı değil: ${b}`);
  return n;
}
const sayiYaDaNull = (b: bigint | null) => (b === null ? null : guvenliSayi(b));
const iso = (d: Date | null) => (d === null ? null : d.toISOString());
/** Json sütunu → düz nesne; nesne değilse hata (uydurma boş nesne yok). */
function nesne(j: Prisma.JsonValue): Record<string, unknown>;
function nesne(j: Prisma.JsonValue | null): Record<string, unknown> | null;
function nesne(j: Prisma.JsonValue | null): Record<string, unknown> | null {
  if (j === null) return null;
  if (typeof j !== 'object' || Array.isArray(j)) throw new RangeError('train: JSON sütunu nesne değil');
  return j as Record<string, unknown>;
}

export function dolumDto(d: SkTrainDolum): DolumDto {
  return DolumDtoSemasi.parse({
    zaman: d.zaman.toISOString(), fiyat: d.fiyat.toString(), adet: d.adet.toString(), yon: d.yon,
    ucretP1x: guvenliSayi(d.ucretP1x), kaynak: d.kaynak,
  });
}

/** `odul` YALNIZ KARAR 4 tablosu satır verdiyse geçilir; yoksa alan hiç yazılmaz (§3.9). */
export function turDto(t: SkTrainTur & { dolumlar: SkTrainDolum[] }, odul?: OdulDto, gorunurDurum: Record<string, unknown> | null = null): TurDto {
  return TurDtoSemasi.parse({
    id: t.id, sira: t.sira, kalip: t.kalip, durum: t.durum, sembol: t.sembol, aralik: t.aralik,
    acilisMumMs: sayiYaDaNull(t.acilisMumMs), kapanisMumMs: sayiYaDaNull(t.kapanisMumMs),
    karar: nesne(t.kararJson), sonuc: nesne(t.sonucJson), netP1x: sayiYaDaNull(t.netP1x), ucretP1x: guvenliSayi(t.ucretP1x),
    oyuncuKarari: t.oyuncuKarari, kararAni: iso(t.kararAni), kapatan: t.kapatan, sinyalId: t.sinyalId,
    olusturuldu: t.olusturuldu.toISOString(), kapandi: iso(t.kapandi),
    dolumlar: [...t.dolumlar].sort((a, b) => a.zaman.getTime() - b.zaman.getTime()).map(dolumDto),
    gorunurDurum,
    ...(odul ? { odul } : {}),
  });
}

/** Defter = turların akan listesi (sıraya göre). `siradakiTur` sunucunun mum takviminden. */
export function seferDto(
  s: SkTrainSefer & { turlar: Array<SkTrainTur & { dolumlar: SkTrainDolum[] }> },
  siradakiTur: Date | null,
  odul?: OdulDto,
  gorunurDurum?: (t: SkTrainTur) => Record<string, unknown> | null,
  araKarne: Record<string, unknown> | null = null,
  bekleme: { p05Olcer: SeferDto['p05Olcer']; p03Izleme: SeferDto['p03Izleme']; p15Izleme?: SeferDto['p15Izleme']; p16Izleme?: SeferDto['p16Izleme']; p18Izleme?: SeferDto['p18Izleme'] } = { p05Olcer: null, p03Izleme: null },
): SeferDto {
  return SeferDtoSemasi.parse({
    id: s.id, dersId: s.dersId, durum: s.durum, baslangicP1x: guvenliSayi(s.baslangicP1x), bakiyeP1x: guvenliSayi(s.bakiyeP1x),
    hedefTur: s.hedefTur, bitenTur: s.bitenTur, acildi: s.acildi.toISOString(), bitti: iso(s.bitti),
    turlar: [...s.turlar].sort((a, b) => a.sira - b.sira).map((t) => turDto(t, undefined, gorunurDurum ? gorunurDurum(t) : null)),
    karne: nesne(s.karneJson), araKarne: s.durum === 'ACIK' ? araKarne : null, siradakiTur: iso(siradakiTur),
    p05Olcer: s.durum === 'ACIK' ? bekleme.p05Olcer : null, p03Izleme: s.durum === 'ACIK' ? bekleme.p03Izleme : null,
    p15Izleme: s.durum === 'ACIK' ? (bekleme.p15Izleme ?? null) : null,
    p16Izleme: s.durum === 'ACIK' ? (bekleme.p16Izleme ?? null) : null,
    p18Izleme: s.durum === 'ACIK' ? (bekleme.p18Izleme ?? null) : null,
    ...(odul ? { odul } : {}),
  });
}

export function sinyalDto(s: SkTrainSinyal): SinyalDto {
  return SinyalDtoSemasi.parse({
    id: s.id, dersId: s.dersId, sembol: s.sembol, aralik: s.aralik, mumMs: guvenliSayi(s.mumMs), yon: s.yon,
    pencereBitis: s.pencereBitis.toISOString(), kural: nesne(s.kuralJson), olusturuldu: s.olusturuldu.toISOString(),
  });
}

export function ilerlemeDersDto(i: SkTrainIlerleme): IlerlemeDersDto {
  return IlerlemeDersDtoSemasi.parse({
    dersId: i.dersId, bitenSefer: i.bitenSefer, enIyiKarne: nesne(i.enIyiKarneJson), sonOynama: iso(i.sonOynama),
  });
}
