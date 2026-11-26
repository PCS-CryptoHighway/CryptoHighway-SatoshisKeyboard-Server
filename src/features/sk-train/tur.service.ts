/**
 * TRAIN · TUR MAKİNESİ (DB) + DERS/SEFER SERVİSİ (TS-1, 2026-10-02) —
 * TRAIN-MIMARI-NOTU §3.2–§3.8 · §3.11 · DERSLER KARAR 5 · 9 · 32 · 33.
 *
 * `kalip.arayuz.ts › BellekTurMotoru`nun (test ikizi) DB'li eşi; anlam aynı:
 *  · Tur makinesi BEKLIYOR → ACIK → KAPANDI | VOID (+ sinyal: → KACIRILDI_*).
 *    Her geçiş sefer → tur satır kilidi (`FOR UPDATE`, hep bu sırada; worker
 *    ile API yarışmaz) + koşullu `UPDATE … WHERE durum = <önceki>` (sayım 1
 *    değilse işlem geri alınır) → aynı tur iki kez kapanmaz.
 *  · `idemKey @unique` → aynı tur iki kez açılmaz (istemci `Idempotency-Key`
 *    verirse `tur:<uid>:<anahtar>`; vermezse `tur:<seferId>:<sıra>`).
 *  · Kapanmamış mum karar vermez (`closeTime < şimdi`); tura verilen ilk mum
 *    açılış anını İÇEREN mumdur, sonrakiler sırayla, bir kez.
 *  · Canlı fiyat bayatsa yeni tur BAŞLAMAZ (409 `MARKET_OFFLINE`).
 *  · Biten deneyim = `oyuncuKarari ∧ KAPANDI` (`bitenDeneyimMi`); VOID ve
 *    kaçırma sefere/seriye/ödüle yazılmaz. Seri/görev/ödül YAZIMI TS-5'in.
 *  · Saat enjekte (`TurOrtami.saat`); `Date.now()` yalnız varsayılan ortamda.
 *
 * İkizden bilinçli farklar (DB'nin koşullu yazım ilkesi; DURUM'da):
 *  (1) Sefer durumu yalnız ACIK'tan değişir (ikiz IFLAS'ı sonradan BITTI'ye
 *      çevirebilir). (2) Kalıp hata atarsa işlem geri alınır, tur dokunulmaz
 *      (ikizde imleç alanları önceden yazılırdı). (3) Sefer `hedefTur`unu
 *      aşan tur açılmaz: biten + açık tur < hedefTur (409 CAMPAIGN_CLOSED).
 *
 * İÇ DURUM (göç yok, orkestra (e)): kalıbın `durumVerisi`, mum imleci,
 * açılış anı ve turun AÇILDIĞI kuralın sabitleri `sonucJson._motor`da durur
 * (tur hangi kuralla açıldıysa onunla sonuçlanır — içerik sürümü sonradan
 * değişse de). DTO'ya gitmez: `turDtoTemiz` / `seferDtoTemiz` (`_motor`
 * sökülür; açık turda `sonuc` null).
 *
 * KALIP KAYDI: `sk-train/kalip/*.ts` dizinden okunur (TS-2x paralel dilimleri
 * ortak bir kayıt dosyasına dokunmasın diye). Dışa aktarılan her
 * `TrainKalibi` nesnesi kayda girer. Ek (isteğe bağlı) yüzey `KalipEki`:
 * `seferTanimi` (başlangıç bakiyesi, hedef tur, mum aralığı — DERS LİSTESİ ve
 * sefer açılışı bunu ister; yoksa ders OYNANAMAZ, listede yok, 404) ·
 * `canliSembol` (giriş fiyatının sembolü; yoksa `karar.sembol`, o da yoksa
 * `seferTanimi.sembol`).
 *
 * BİLDİRİM + WS: tur kapanınca (terminal) kullanıcıya `sk` konusunda tek kare
 * `train:tur {turId, seferId, durum}`; SUNUCU'nun kapattığı oyuncu turunun
 * sonucu ve VOID zile yazılır (push yok, §9 D6 — `bildirim.ts`).
 *
 * TS-1b EKLERİ (2026-10-02):
 *  · JSON yazımı KAYIPSIZ: Prisma'nın Json YAZIMI double'ı 16 anlamlı haneye
 *    kırpar (TS-2b ölçtü: 291.57555175935573 → 291.5755517593557; 0.1 + 0.2 →
 *    0.3). `kararJson` / `sonucJson` (iç durum dahil) ham SQL
 *    `${JSON.stringify(x)}::jsonb` ile yazılır (`jsonbYaz`); okuma birebirdir.
 *  · KANCALAR (TS-5): `turKapanisi(turId)` → KAPANDI geçişini yapan işlemin
 *    commit'inden SONRA bir kez; `seferSonu(seferId, {kosulTuttu})` sefer
 *    ACIK → BITTI|IFLAS geçişini yapan işlemden sonra bir kez. Geçiş koşullu
 *    yazımla tek işleme düştüğü için çift çağrı yok; kanca hatası geçişi geri
 *    almaz (loglanır — outbox yok, göç yasak).
 *  · Örnek akışlı tur (`aralik = '1s'`, TS-2a) ve mum içi işlem kaydı
 *    (`islemKaydiGerekir`): `mum.service.ts` › ÖRNEK AKIŞI.
 */
import { existsSync, readdirSync } from 'fs';
import { join } from 'path';
import { NotificationTopic, Prisma, PrismaClient, type SkTrainDolum, type SkTrainSefer, type SkTrainTur } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { publisher } from '../../core/config/redis';
import { HttpError } from '../../core/types/error';
import type { Mum } from '../market/klines.service';
import { TAZE_MS } from '../sk-onboarding/strike.fiyat';
import { derinlikAl } from './derinlik';
import { hacim24Al, type Hacim24Sonucu } from './hacim24';
import type { DerinlikSonucu } from './kalip/likidite';
import { bayrakAcikMi } from '../sk/sk.service';
import { SK_WS_KARE_TURU, SK_YAYIN_KANALI } from '../sk/sk.yayin';
import { TRAIN_VARISI, bekleyenPushuIptalEt, bildir, turOlayiAnahtari, type TrainBildirimi, type TrainBildirimMetni, type TrainDil } from './bildirim';
import { redisCanliFiyat, sembolTabani, sonIslemFiyati, type CanliFiyatKaynagi } from './canli.fiyat';
import { binancePerpKaynagi, markAraligi, perpGirdisi, perpIslemMumKaynagi, type PerpKaynagi } from './perp.kaynak';
import { P15_KAYNAK_ONEKI, perpSonIslemFiyati } from './p15.perp';
import { oyuncuYolu, trainIcerigi, type TrainIcerigi } from './icerik.yukleyici';
import { ustalikDurumu } from './ilerleme.service';
import { kartAdimi, kartAkisi, kartAkisKapsami, kartAynaYeri, kartBolgesi, kartItkisi, kartMumSecimi, kartOkumasi, kartTahmini, kartYaymasi, sunucuAcarMi, trainKalipKaydi } from './kalip.kayit';
import type { CumleSatiri } from './sonuc.cumlesi';
import { olayZilMetni, zilMetni } from './zil.metni';
import { turYeriAta } from './tur.atama';
import {
  AnlikDegistiHatasi,
  TERMINAL_TUR_DURUMLARI,
  TRAIN_KALIPLARI,
  TUR_GECISLERI,
  TrainHatasi,
  canliTazeMi,
  type CanliFiyat,
  type DersSabitleri,
  type HerhangiKalip,
  type KalipAdimi,
  type KalipDolumu,
  type TrainKalipId,
  type TrainKapatan,
  type TrainTurDurumu,
  type TurGorunumu,
} from './kalip.arayuz';
import {
  ISLEM_KAYDI_SAYFA_TAVANI,
  IslemKaydiYok,
  MUM_GECIKME_MS,
  aralikMs,
  binanceIslemKaydi,
  binanceMumKaynagi,
  farkOkuyucu,
  ilkMumMs,
  kapanmisMumlar as kapanmisMumAraligi,
  onbellekliIslemKaydi,
  sonHazirMumMs,
  sonKapanmisMumlar,
  sonKapanmisMumlarEnFazla,
  uyananImlec,
  kanitSirasi,
  kaynakBicimi,
  ORNEK_ARALIGI,
  ornekAraligiMi,
  ornekMi,
  type FarkMumu,
  type FarkOkuyucu,
  type HatServisi,
  type HatTuru,
  type IslemKaydiKaynagi,
  type MumIsleSecenegi,
  type MumKaynagi,
  type OrnekKipi,
  tikTutmayanFark,
  type TikFarkOkuyucusu,
} from './mum.service';
import { izlemeAdimi, type IzlemeSonrasi } from './izleme';
import {
  DersDetayDtoSemasi,
  DersKartiDtoSemasi,
  KararGovdesiSemasi,
  TurAcGovdesiSemasi,
  seferDto,
  turDto,
  type KartAkisKapsami,
  type OdulDto,
  type SeferDto,
  type TrainDersi,
  type TurDto,
  type KartBitisi,
} from './train.schema';

// ─── Kalıp eki + kayıt ──────────────────────────────────────────────────────

/** Seferin tanımı — ders sabitlerinden KALIP türetir (pilotların sabit adları farklı). */
export interface TrainSeferTanimi {
  /** Dersin başlangıç bakiyesi (P1X; MAIN'den rezerv yok, KARAR 11). */
  baslangicP1x: number;
  /** Seferi bitiren biten tur sayısı (P01 10 tur …); null = ders sayı vermiyor, sefer kalıpla biter (KARAR 39: P08). */
  hedefTur: number | null;
  /** Mum aralığı ("15m" …) ya da anlık kalıpta "-" (kart süresi = aralık × tur). */
  aralik: string;
  /** Sefer açılışında piyasa tazeliği bu sembolde ölçülür (yoksa ölçülmez; tur açılışı yine ölçer). */
  sembol?: string;
}

/** Sefer kapanışında kalıba verilen tur özeti (TS-2a `TpSlTurOzeti` biçimi). */
/** Kalıbın sefer koşuluna verilen oyuncu geçmişi (KARAR 48). */
export interface SeferGecmisi {
  bitenSefer: number;
}

export interface SeferTurOzeti {
  durum: TrainTurDurumu;
  oyuncuKarari: boolean;
  netP1x: number | null;
  sonuc: Record<string, unknown> | null;
  /** Blok 533: turun ödediği ücret (karne VOID satırı); yalnız karne girdisinde dolu. */
  ucretP1x?: number;
  /** Blok 542-b: oyuncunun karar anı (P02 açık karne `bugun` sayımı); yalnız karne girdisinde dolu. */
  kararAniMs?: number | null;
  /**
   * S-P09-2: turun iç durumu (`_motor.durumVerisi`; açık turda da) — P09 tur karnesi süren turda da okumaları gösterir
   * (pilot kare 4 «AÇIK»), açık turun `sonuc`u boştur. Yalnız karne girdisinde dolu; iç durum okunamazsa yok.
   */
  durumVerisi?: unknown;
}

export interface KalipEki {
  /**
   * Ders sabitlerinden sefer tanımı. **null = ders bu sayıyı (başlangıç
   * değeri / tur sayısı) henüz VERMİYOR** → ders liste dışı, sefer ucu 409
   * `LESSON_NOT_READY` (sayı uydurulmaz; karar ders dilimi). Hata atmak =
   * kalıp kusuru (404, loglanır).
   */
  seferTanimi?(sabitler: DersSabitleri, dersId: string): TrainSeferTanimi | null;
  canliSembol?(sabitler: DersSabitleri, karar: unknown): string;
  /**
   * B2 · Tur içi karar canlı fiyat ister mi (yoksa `canliFiyatGerekir`).
   * İstemiyorsa (P06 bırakma) bayat fiyat 409 DEĞİLDİR: taze varsa verilir, yoksa null.
   */
  kararCanliFiyatGerekir?: boolean | ((karar: unknown) => boolean);
  /** B4 · Kopuş/askıda tur VOID yüklemi; worker her tikte bütün açık turlara sorar ("-" aralık dahil). */
  kopusVoidEdilirMi?(sabitler: DersSabitleri, tur: TurGorunumu<unknown, unknown>, simdiMs: number, canliTaze: boolean): boolean;
  /**
   * B8 · Bu kapanmış mum, sıra için gerçek işlem kaydı ister mi (TS-2a
   * `tpSlIslemKaydiGerekir`)? Evetse mum YERİNE o mumun aggTrades örnekleri
   * gerçek sırayla verilir; kayıt alınamazsa deneme, sonra VOID "veri yok".
   */
  islemKaydiGerekir?(sabitler: DersSabitleri, tur: TurGorunumu<unknown, unknown>, mum: Mum): boolean;
  /**
   * B8 · Örnek akışlı (`1s`) turun kanıtı: `canli` (varsayılan; canlı 1s +
   * boşlukta aggTrades) ya da `islem` (yalnız aggTrades — ders "ilk işlem"
   * diyorsa: P01/P05 "The first trade that touches TP or SL closes it").
   */
  ornekKaynagi?: OrnekKipi;
  /**
   * B8 · Olay saatli kalıp (P06 `zamanaYaymaSiradakiOlayMs`): sıradaki olayın
   * anı (yoksa null). Worker o an geçince olaydan sonraki İLK gerçek fiyat
   * örneğini (canlı 1s, yoksa aggTrades) mumlarla zaman sırasında verir.
   */
  siradakiOlayMs?(sabitler: DersSabitleri, durumVerisi: unknown): number | null;
  /**
   * Sefer BITTI|IFLAS olurken dersin kendi başarı koşulu (TS-5 T4 `kosulTuttu`); yoksa söylenmez.
   * `gecmis.bitenSefer` = oyuncunun bu dersteki BITTI|IFLAS sefer sayısı, bu sefer DAHİL
   * (aynı işlemde satırlardan; KARAR 48 — P04 koşulu seferler arası sayılır).
   */
  kosulTuttu?(sabitler: DersSabitleri, turlar: readonly SeferTurOzeti[], gecmis: SeferGecmisi): boolean;
  /**
   * TS-K · POST /sefer/:id/tur: oyuncu gövdesini iç karara çevirir — sunucunun
   * ölçtüğü bağlam (ATR mumları, defter, bakiye) eklenir; istemci hesap/bağlam
   * GÖNDEREMEZ (§3.11). Oyuncu bu kalıpta tur açamıyorsa 400 `INVALID_DECISION`
   * atar (P02 sinyal, P03 kırılım, P05 işaret sunucudan açılır). P04: sunucu
   * yeni tur mu açık tura ekleme mi seçer (`eylem: 'karar'`). Yoksa gövde aynen.
   */
  istemciTurAc?(b: IstemciTurBaglami): Promise<IstemciTurEylemi>;
  /**
   * X57 (DENETIM-INIS-SP17-2 N3): `istemciTurAc`ın okuduğu sefer anlığının imzası (`b.turlar()` sonucundan). Tanımlıysa motor
   * aynı imzayı yazım işleminin sefer KİLİDİ İÇİNDE yeniden ölçer; farklıysa (aynı oyuncunun eşzamanlı ikinci isteği araya
   * girdi) karar yazılmaz, istek taze okumayla baştan kurulur (`ANLIK_DENEME`). P04 · P17: `bolgeAnlikImzasi` (X58: tur durumu da).
   */
  anlikImzasi?(turlar: readonly SeferTuru[]): string;
  /**
   * P11 KUYRUK K4 (Y3): sefer başına tek AÇIK oyuncu turu; değer = red mesajı (400 `INVALID_DECISION`). Kapıyı motor sorar,
   * tek yardımcıyla (`tekAcikTurKapisi`) iki kez: `istemciTurAc`tan ÖNCE (mum okunmadan hızlı ret) ve tur açma işleminin
   * sefer KİLİDİ İÇİNDE (eşzamanlı iki istek: ikincisi kilidi bekler, birincinin turunu görür, reddedilir). Kalıp ayrıca
   * okumaz. Yalnız oyuncunun açtığı tur (`turAc`); sunucunun açtığı turlar (P05 işaret, P02 sinyal) kapıya girmez. Kalıbı
   * paylaşan derslerden yalnız oyuncunun açtığı ders mesaj döner (P01 evet, P05 null: P05'in kendi reddi aynen kalır).
   */
  tekAcikTur?(dersId: string): string | null;
  /** TS-K · POST /tur/:id/karar: oyuncunun verebileceği kararı iç karara çevirir (P07 `kilit`; `dolum` yalnız sunucunun; P04 hep 400 — 541-c). */
  istemciKarari?(karar: unknown): unknown;
  /** TS-K · Oyuncu kararından SONRA aynı istekte sunucunun işi (P07: KILIT_SN bekle → gerçek defterle doldur ya da VOID). */
  kararSonrasi?(b: KararSonrasiBaglami): Promise<void>;
  /** TS-K · Karardan ÖNCE turun kapanmış mumları işlenir (P08: oyuncu yokken çizgiye değdiyse tur zaten tasfiye olmuştur). */
  kararOncesiMumlar?: boolean;
  /**
   * P08-perp · KARAR 40/41: kalıbın piyasası Binance USDⓈ-M perpetual. Canlı fiyat = perp son işlem + mark
   * (`perp.kaynak.ts`), bütün mumlar (bağlam, hat, karar öncesi) 1m/1h MARK mumu, `siradakiOlayMs` = funding
   * anı (olay = gerçek funding kaydı). Spot `market:ticks` bu kalıba hiç gitmez.
   * P15 · S-P15-M (P15-PLAN d1 E1): `usdm-perp-islem` — canlı = YALNIZ perp son işlem (mark okunmaz, mark
   * bayatlığı OFFLINE yapmaz), bütün mumlar (bağlam, önizleme, bekleme, hat) perp SON-İŞLEM mumu
   * (`fapi/v1/klines`), kopuş taraması perp son-işlem tazeliği. `usdm-perp` dalları dokunulmaz (P08 diff 0).
   */
  piyasa?: 'usdm-perp' | 'usdm-perp-islem';
  /**
   * TS-K · Sefer karnesi (BITTI|IFLAS anında, `karneJson`; istemci hesaplamaz §3.11).
   * `dersTurlari` = oyuncunun bu dersteki BÜTÜN turları (P04 ana cümlesi bütün bölgelerden).
   * Karne `puan: number | null` taşır (0–100; pilotta puan yoksa null — uydurma yok).
   */
  karne?(sabitler: DersSabitleri, g: KarneGirdisi): Record<string, unknown> | null;
  /**
   * S-P12-0 (P12-PLAN d1 E3 · orkestra DENETIM-P13 E1): bu DERSİN tur içi kararında karar anı saati sefer + tur kilidi
   * ALINDIKTAN SONRA okunur (hattın tiki kilidi tutarken imleç dokunuşu geçemez → «istekten sonraki ilk işlem», KARAR 42 a).
   * Ders başına (kalıp geneli değil): kalıbı paylaşan öteki derslerde saat yeri değişmez. Canlı fiyat kapısı (409) yine kilitten önce.
   */
  kararAniKilitte?(dersId: string): boolean;
  /**
   * S-P12-0 (d1 E1 · S1-a): bu dersin turları sonrası izleme açabilir mi — karne girdisine `izlemeler` yalnız o zaman
   * okunur (öteki derslerde ek sorgu yok; `dersTurlariGerekir` gibi kalıp geneline açılmaz).
   */
  izlemeDersi?(dersId: string): boolean;
  /**
   * Blok 533: karne `dersTurlari`ni (oyuncunun o dersteki BÜTÜN turları) okur mu — yalnız P04 (KARAR 39 ana cümle).
   * Okumayan kalıpta `dersTurlari` = seferin turları; tek sorgu (GET /sefer/:id `araKarne` maliyeti).
   */
  dersTurlariGerekir?: boolean;
  /**
   * TS-K · KARAR 42 d: oyuncunun kararını bekleyen (BEKLIYOR) tur şu an "görülebilir" mi (P05 işaret
   * penceresi). Evetse `GET /sefer/:id` turun `kararJson.gorulduMs`unu BİR KEZ yazar → pencere
   * kararsız biterse kaçırma türü HATA (görüldü) / GEÇERLİ (görülmedi). P02 aynı izi `GET /sinyaller`de yazar.
   */
  gorulebilir?(sabitler: DersSabitleri, tur: TurGorunumu<unknown, unknown>, simdiMs: number): boolean;
  /**
   * Blok 532: bu dersin turunu SUNUCU açar (canlı olay; oyuncunun `POST /sefer/:id/tur`u 400).
   * Ders kartında `sunucuAcar` olarak gider; istemci tur yokken de sefer ritmini sürdürür.
   */
  sunucuAcar?(sabitler: DersSabitleri): boolean;
  /**
   * S-P07 d1: tur DTO'sunun `karar`ı — kararın istemciye görünen kısmı (tanımlı değilse karar aynen). DB'deki
   * `kararJson` değişmez (kanıt kalır); yalnız `turDtoTemiz` / `seferDtoTemiz` çıktısı.
   */
  kararGorunur?(karar: Record<string, unknown>): Record<string, unknown>;
  /**
   * P06 kapanış Z1: kart süresi mumla değil parçayla ölçülür (varsayılan plan). Tanımlıysa kartın `sure`si
   * null, `yayma` bu değer; tanımlı değilse `yayma` null.
   */
  kartYayma?(sabitler: DersSabitleri): { parca: number; aralik: string } | null;
  /** P07 kapanış K1: kart süresi tur başına yaklaşık dakika (mumla/parçayla ölçülmez). Tanımlıysa `sure` null. */
  kartTurSuresi?(sabitler: DersSabitleri): { yaklasikDk: number };
  /** S-P08 · §4 S2: sefer bir koşulla biter (tur/mum sayısı yok) → kart `bitis` (`train:kart.bitis.<bitis>`). */
  kartBitis?(sabitler: DersSabitleri): KartBitisi;
  /**
   * P09-PLAN §4 S4: sefer okuma sayısıyla ölçülür, her okuma kilitten ~`pencereSaat` sa sonra puanlanır → kart `okuma`
   * (`train:kart.okuma`). Tanımlıysa `sure` null. Tek kaynak: `kalip.kayit.ts` › `kartOkumasi` (iki kart üreticisi).
   */
  kartOkuma?(sabitler: DersSabitleri): { sayi: number; pencereSaat: number };
  /**
   * S-P04k (Onay 218; KUYRUK P09 K8): sefer turla değil bölgeyle ölçülür (P04 tur = sefer, oyuncu bölge çizer) → kart
   * `bolge` (`train:kart.bolge`: «5M CANDLES · MAX 3 ZONES», pilot kare 1). Tanımlıysa `sure` null. Tek kaynak:
   * `kalip.kayit.ts` › `kartBolgesi` (iki kart üreticisi).
   */
  kartBolge?(sabitler: DersSabitleri): { aralik: string; enCok: number };
  /**
   * P10-PLAN §4 S5: sefer ölçülen tahmin sayısıyla biter → kart `tahmin` (`train:kart.tahmin`). Tanımlıysa `sure` null.
   * Tek kaynak: `kalip.kayit.ts` › `kartTahmini` (iki kart üreticisi).
   */
  kartTahmin?(sabitler: DersSabitleri): { sayi: number };
  /**
   * S-P16-M (P16-PLAN d1 E1): sefer itki çağrısıyla biter (`hedefTur` null) → kart `itki` {sayi, sembol, aralik}. Tek kaynak:
   * `kalip.kayit.ts` › `kartItkisi` (iki kart üreticisi); kanca atsa ya da bozuk sayı verse kart `itki` null (ATMAZ).
   */
  kartItki?(sabitler: DersSabitleri): { sayi: number; sembol: number; aralik: string };
  /**
   * S-P18-2 (P18-PLAN §3 «Uçlar»): sefer `sayi` sayılan pencereyle biter → kart `akis` {sayi, sembolSayisi, aralik}. Tek kaynak:
   * `kalip.kayit.ts` › `kartAkisi` (iki kart üreticisi); kanca atsa ya da bozuk sayı verse kart `akis` null (ATMAZ).
   */
  kartAkis?(sabitler: DersSabitleri): { sayi: number; sembolSayisi: number; aralik: string };
  /**
   * P11-PLAN §4 S5: tur başına mumu oyuncu seçer → kart `mumSecimi` (`train:kart.mumSecimi`). Kalıp düzeyinde değil DERS
   * düzeyinde (`tp-sl-tur` P01 · P05 · P11): null = bu ders mum seçtirmiyor. Doluysa `sure` null. Tek kaynak:
   * `kalip.kayit.ts` › `kartMumSecimi` (iki kart üreticisi).
   */
  kartMumSecimi?(sabitler: DersSabitleri): { tur: number; araliklar: string[] } | null;
  /** S-P12-3: kartın «sonuç şurada» satırı (`train:kart.aynaYeri`) — ders sabitlerinden; yoksa null. `sure`u etkilemez. */
  kartAynaYeri?(sabitler: DersSabitleri): 'ilerleme' | null;
  /** S-P14-2c (K7): `zamana-yayma` P14 kipinin kart süresi (adım × aralık) → kart `adim`. null = bu kip değil. Atmaz (E4 b). */
  kartAdim?(sabitler: DersSabitleri): { sayi: number; aralik: string } | null;
  /**
   * X20 · S-P15-K (P15-PLAN §2 kare 1): kartın CANLI akış kapsam satırı («FULL · FLOOR / TAM · ALT SINIR»). Tanımlıysa kart
   * `akisKapsam {olcum}`; okunamazsa `olcum` null («—»). Tek kaynak: `kalip.kayit.ts` › `kartAkisKapsami` (ATMAZ, liste düşmez).
   */
  kartAkisKapsam?(b: { sabitler: DersSabitleri; simdiMs: number }): Promise<{ tam: boolean; kapsamBas: number | null } | null>;
  /**
   * P10-PLAN §3 «Kaçan seri» (TRAIN-MIMARI :212 arayüz istisnası, gerekçe planda): '-' aralıklı turda `bekliyor` tahmini
   * yeniden deneme anı. Worker'ın her tikinde `kopusTara` ile aynı tikte, yalnız bekleyen tahmini olan açık turlar için
   * çağrılır; deneme yoksa null. Ağ çağrısı DB işleminin DIŞINDA, yazım kilit altında (S-P10-2).
   */
  bekleyenleriDene?(b: {
    sabitler: DersSabitleri; tur: TurGorunumu<unknown, unknown>; simdiMs: number; kaynak: MumKaynagi; butce: BekleyenButcesi;
    /** S-P18-M: kline alan 9'lu kapanmış mumlar (`IstemciTurBaglami.farkMumlari` ile aynı okuyucu; tik zaman aşımlı). */
    farkMumlari(sembol: string, aralik: string, basMs: number, n: number): Promise<FarkMumu[] | null>;
  }): Promise<KalipAdimi<unknown> | null>;
  /**
   * S-P10-2 d1 (denetim Z3): `bekleyenleriDene` taramasının DB süzgeci — yalnız iç durumu (`_motor` altında `yol`) `icerir`i
   * kapsayan (jsonb @>) açık turlar okunur. P10: `durumVerisi.tahminler` içinde `{st: 'bekliyor'}`.
   */
  bekleyenSuzgeci?: { yol: readonly string[]; icerir: Prisma.InputJsonValue };
  /** X104 (Y8): kalıbın tik başına ayrı ağ payı. Ortak `BEKLEYEN_TIK_TAVANI`ndan yemez; pay bitince kalıp sonraki tike kalır (ortağa taşmaz). */
  bekleyenPayi?: number;
  /**
   * S-P10-2 d1 (denetim Z6): bu yazımda kalıbın olay zili yazıldıysa sunucunun genel tur zili («round closed») yazılmaz —
   * olay zili sonucu zaten söyler (P10: gecikmeli 5. ölçüm tek zil). Tanımsız = iki zil (P04/P09 bugünkü yol).
   */
  olayTurZiliniKarsilar?: boolean;
  /**
   * X56 (P04 olay rolü, dar kanca): kapanan ya da VOID turun olay cümlesi — turun herkese açık `sonuc`u + sırasından (iç durum
   * geçişi bunu göremez: çıkış nedeni ve net yalnız `sonuc`ta). İki yerde aynı cümle: `gorunurDurum.olay` (ekranda) ve terminal
   * yazımın olay zili (`kapanis:<durum>`; `olayTurZiliniKarsilar` ile tek zil). null = olay yok (genel tur zili kalır). Saf.
   */
  kapanisOlayi?(sabitler: DersSabitleri, tur: KapanisGorunumu): CumleSatiri | null;
  /**
   * S-P08 · §4 S6: sunucunun kapattığı turun zili push da taşısın mı (aksiyon; P08 tasfiye — pozisyonu borsa kapattı).
   * Tanımlı değilse false (§9 D6: tur sonucu push istemez). Girdi turun herkese açık `sonuc`u.
   */
  turZiliAksiyon?(sonuc: Record<string, unknown> | null): boolean;
  /** S-P08 · §4 S4: önizlemenin dakikalık tavanı (kaydırıcı ritmi); `train.route › onizlemeDakikaSiniri` okur. */
  onizlemeDakikaTavani?(sabitler: DersSabitleri): number;
  /**
   * TS-K · B9: `durumVerisi`nin istemciye görünür kısmı (P03 "puanlanıyor n/5"); yoksa null.
   * Blok 533: `canliGorunur` kalıbında açık tur için son TAZE fiyat (`null` = taze değil, OFFLINE;
   * `undefined` = bu yolda okunmadı) → kalıp canlı hâli (açık net, P05 ENTRY DELAY) kendisi hesaplar.
   */
  gorunurDurum?(sabitler: DersSabitleri, tur: TurGorunumu<unknown, unknown>, canli?: CanliFiyat | null): Record<string, unknown> | null;
  /** Blok 533: görünür durum açık turda canlı fiyat ister (GET /sefer/:id okur; mutasyon cevabı okumaz). */
  canliGorunur?: boolean;
  /**
   * Blok 533 · KARAR 139: son biten sefere göre yeni seferin açılacağı an (ms); açılabiliyorsa null. Tanımlı değilse
   * yeni sefer hemen açılır. `POST /dersler/:id/sefer` bu andan önce 409 LESSON_LOCKED `{neden: 'ERTESI_GUN', acilis}`.
   */
  yeniSeferAcilisMs?(sabitler: DersSabitleri, son: { durum: SkTrainSefer['durum']; bittiMs: number | null } | null, simdiMs: number): number | null;
  /**
   * Blok 528 · GET /sefer/:id/onizleme: tur açılmadan kararın sunucu sayıları (P01 TP/SL fiyatı + ATR).
   * Veri yoksa alan null (409 değil); geçersiz sorgu 400. Yoksa uç 404 `PREVIEW_NOT_FOUND`.
   */
  onizleme?(b: OnizlemeBaglami): Promise<Record<string, unknown>>;
  /**
   * R3-PLAN (c): bir yazımın iç durum geçişindeki olaylar (P04 bölge değdi · tuttu · kırıldı · tepkisiz ·
   * sınanmadı · VOID). Her olay zile TEK kayıt (`tur:<turId>:<olay>` tekil), aksiyon değil → push yok.
   * Oyuncu ekranda olmasa da yazılır (worker yolu). Hata geçişi geri almaz (loglanır, olay yok sayılır).
   */
  olayZilleri?(sabitler: DersSabitleri, onceki: unknown, sonraki: unknown): readonly KalipZilOlayi[];
  /**
   * S-P09-4 (EXPIRE d1 §2.1–2.2 · §2.11): uykudaki yarım turun süre tavanı. Kopuş taramasına biner, yalnız kapalı
   * doğan `SK_TRAIN_SURE_TAVANI` açıkken. `zil` = tek dönüş zili (olay anahtarı uyku başına tekil; kapanış anı
   * gelmişse null — kapanacak tura «7 gün sonra kapanır» denmez). `kapanis` doluysa tur + sefer SURESI_DOLDU
   * (ödülsüz, karne yazılır) ve bu olay kapanışın TEK zilidir (genel tur zili «round closed» yanıltır). null = an yok.
   * Saf; `sabitler` = turun açılış kopyası, eksik anahtar dersin güncel değeriyle tamamlanır.
   */
  sureTavani?(sabitler: DersSabitleri, durumVerisi: unknown, simdiMs: number): { zil: KalipZilOlayi | null; kapanis: KalipZilOlayi | null } | null;
  /**
   * S-P10-2 · kabul (i) · KARAR 149: süre tavanı yalnız ders `yayinda` iken uygulanır (P10: ortak bayrak açıkken de
   * S-P10-3'e kadar kapalı). Motor ders durumunu tur açılış kopyasından değil içerikten okur; tanımsız = her durumda (P04/P09).
   */
  sureYalnizYayinda?: boolean;
  /**
   * S-P10-2 · kabul (h) · KARAR 32: KAPANDI turun seri günü kalıbın verdiği andan (P10: ROUND'uncu ölçülen tahminin KİLİT
   * anı; gecikmeli ölçümde de kilit anı). Motor terminal yazımda `kararAni`yi buna çeker; ödül/seri yolu (`ilerleme.service`)
   * aynen `kararAni`yi okur. Tanımsız = `kararAni` turun ilk kararı (bugünkü yol).
   */
  turKararAni?(sabitler: DersSabitleri, durumVerisi: unknown): number | null;
  /**
   * 4c S-P04-SURE: SURESI_DOLDU adımının `sonuc`u (herkese açık), kalıp karnesi sonuçtan okuyorsa (P04 `bolgeKayitlari`).
   * Tanımsız = yalnız `{ suresiDoldu }` (P09: karne iç durumdan okur). Sonuca her zaman `suresiDoldu: { olay }` eklenir.
   */
  sureSonucu?(sabitler: DersSabitleri, durumVerisi: unknown): Record<string, unknown>;
  /**
   * R3-PLAN (g) · KARAR 146: açık seferin bekleme/izleme görünür durumu (P05 ölçer · P03 izleme) — algılayıcının
   * kendi saf hesabı, worker'ın okuduğu mumlarla. GET /sefer/:id okur; veri yoksa alan null (OFFLINE).
   */
  bekleme?(b: BeklemeBaglami): Promise<Partial<SeferBeklemesi>>;
}

/** Kalıbın zil olayı: `olay` tur içinde tekil parça; metin `cumle`den (`zil.metni.ts` › `olayZilMetni`). */
export interface KalipZilOlayi {
  olay: string;
  cumle: CumleSatiri;
  /**
   * Olayın kendi anı (ms; P04 değme `touchT` · sonuç `resT`) → satırın `queuedAt`i (kayıt; gelen kutusu onu sıralamaz).
   * Kutudaki sıra yazım sırasıdır (`createdAt`) → kalıp olayları ana göre sıralı döndürür.
   */
  anMs?: number;
  veri?: Record<string, string>;
}

export type SeferBeklemesi = { p05Olcer: SeferDto['p05Olcer']; p03Izleme: SeferDto['p03Izleme']; p15Izleme: SeferDto['p15Izleme']; p16Izleme: SeferDto['p16Izleme']; p18Izleme: SeferDto['p18Izleme'] };
/** Bekleme bağlamı: önizlemeninki + seferin turları (iç durum; yalnız sunucu okur) + tazelik eşiği. */
export interface BeklemeBaglami extends Omit<OnizlemeBaglami, 'sorgu'> {
  tazeMs: number;
  turlar: readonly TurGorunumu<unknown, unknown>[];
}

/** Önizleme bağlamı (sunucu ölçer). `canli` yalnız TAZE fiyatı verir, yoksa null. */
export interface OnizlemeBaglami {
  dersId: string;
  sabitler: DersSabitleri;
  sorgu: Record<string, unknown>;
  simdiMs: number;
  /** X22 (N3) · X49: `kisaGecmis` true ise geçmişi `n`den kısa sembolde listelemeden bu yana olanlar (kaç gün yettiğine çağıran karar verir; `sonKapanmisMumlarEnFazla`, tek istek). */
  kapanmisMumlar(sembol: string, aralik: string, n: number, kisaGecmis?: boolean): Promise<Mum[] | null>;
  canli(sembol: string): Promise<CanliFiyat | null>;
  /**
   * P10 KUYRUK K3: yalnız GÖSTERİM için son GERÇEK işlem (`canli.fiyat.ts` › `sonIslemFiyati`) — seyrek işlem gören
   * sembolde bağlantı canlıyken son işlem (gerçek zamanıyla); bağlantı ölü ya da 10 dk işlem yok → null.
   */
  sonIslem?(sembol: string): Promise<CanliFiyat | null>;
  /** S-P07: seferin açık (terminal olmayan) son turu — iç durum, yalnız sunucu okur; yoksa null. */
  acikTur?(): Promise<{ durum: TrainTurDurumu; durumVerisi: unknown } | null>;
  /** S-P07: gerçek defter (`derinlik.ts`); `enErkenMs`ten önce alınmış önbellek defteri kullanılmaz. */
  derinlik?(sembol: string, limit: number, secenek: { enErkenMs?: number }): Promise<DerinlikSonucu>;
  /** S-P07: 24 saat özeti (`hacim24.ts`), önbellek ömrü `omurMs`. */
  hacim24?(sembol: string, omurMs: number): Promise<Hacim24Sonucu>;
  /** S-P08: kalıbın piyasası perp ise (KARAR 40) taze perp son işlem + mark; taze değilse null. */
  perpCanli?(sembol: string): Promise<CanliFiyat | null>;
  /** S-P08: seferin şu anki bakiyesi (P1X). */
  bakiyeP1x?: number;
}

/** S-P09-4: yarım tur süre tavanı bayrağı — KAPALI DOĞAR (eski iOS build yeni ham değeri çözemez, EXPIRE d1 Z2). */
export const SK_TRAIN_SURE_TAVANI_BAYRAGI = 'SK_TRAIN_SURE_TAVANI';

/** S-P10-2 d1 (Z2): bir tikte `bekleyenleriDene`nin en çok ağ denemesi (kalanlar sonraki tiklerde; denenen 30 sn dinlenir). */
export const BEKLEYEN_TIK_TAVANI = 8;
/** S-P10-2 d1 (Z2): yeniden deneme mum isteğinin zaman aşımı — Binance askıdayken tik bu süreyi aşmaz (cevap yok = deneme). */
export const BEKLEYEN_ZAMAN_ASIMI_MS = 3_000;
/** Kancanın ağa gitmeden önce aldığı hak; tikin tavanı dolduysa false (kanca null döner, ağ yok). */
export interface BekleyenButcesi {
  al(): boolean;
}
/** Bayrağın worker'da yeniden okunma aralığı (her tik DB sorgusu olmasın). */
export const SURE_BAYRAGI_MEMO_MS = 60_000;

/** S-P08: önizleme perp canlısının sembol başına paylaşım süresi (ms; `TAZE_MS`ten kısa). */
export const PERP_ONIZLEME_MEMO_MS = 1000;

/** Karne girdisi (sefer sonu; Blok 533: `ACIK` = sefer sürerken `araKarne`). */
export interface KarneGirdisi {
  dersId: string;
  durum: 'BITTI' | 'IFLAS' | 'ACIK' | 'SURESI_DOLDU';
  baslangicP1x: number;
  turlar: readonly SeferTurOzeti[];
  dersTurlari: readonly SeferTurOzeti[];
  /** Blok 542-b: açık karnenin hesaplandığı an (P02 `bugun`); sefer sonu karnesinde yok. */
  simdiMs?: number;
  /** S-P12-0: seferin izleme kayıtları (tur sırasıyla); yalnız `izlemeDersi` derslerde dolu, ötekilerde yok. */
  izlemeler?: readonly KarneIzlemesi[];
}

/** S-P12-0 · karnenin gördüğü izleme (DB `SkTrainIzleme`; durum istemciye çıkmaz, `sonra` null = izleniyor). */
export interface KarneIzlemesi {
  turSira: number;
  tp: number;
  sl: number;
  t1Ms: number;
  sonra: IzlemeSonrasi | null;
  sonraMs: number | null;
}

/** POST /sefer/:id/tur bağlamı (sunucu ölçer; istemci veremez). */
export interface IstemciTurBaglami {
  dersId: string;
  seferId: string;
  sabitler: DersSabitleri;
  /** İstemci zarfının `karar`ı (kalıp kendi Zod'uyla ayrıştırır). */
  karar: Record<string, unknown>;
  simdiMs: number;
  /** Seferin karar anındaki bakiyesi (P1X). */
  bakiyeP1x: number;
  /** Seferin hedef turu (null = kalıp bitirir) ve biten tur sayısı — sunucunun satırı (Blok 531-d1, P04 TUR_DOLU). */
  hedefTur: number | null;
  bitenTur: number;
  /** İstemcinin `Idempotency-Key`i; yoksa null. */
  anahtar: string | null;
  /** Son `n` KAPANMIŞ mum (önbelleksiz, sınır + 5 sn); eksiksiz gelmezse null. */
  /** X22 (N3) · X49: `kisaGecmis` true ise geçmişi `n`den kısa sembolde listelemeden bu yana olanlar (kaç gün yettiğine çağıran karar verir; `sonKapanmisMumlarEnFazla`, tek istek). */
  kapanmisMumlar(sembol: string, aralik: string, n: number, kisaGecmis?: boolean): Promise<Mum[] | null>;
  /** Oluşan (kapanmamış) mum — yalnız bağlam (P08 saat mumu); yoksa null. */
  olusanMum(sembol: string, aralik: string): Promise<Mum | null>;
  /**
   * S-P18-M (P18-PLAN d1 E3): [basMs, basMs + (n − 1)·aralık] penceresinin KAPANMIŞ mumları, kline alan 9 (taker alış)
   * ve ondalık dizgiyle (`mum.service.ts › farkOkuyucu`; `sonHazirMumMs` süzgeci, `sembol|aralık|basMs|n` önbelleği).
   * Delik dizide eksik kalır; ağ hatası → null.
   */
  farkMumlari(sembol: string, aralik: string, basMs: number, n: number): Promise<FarkMumu[] | null>;
  derinlik(sembol: string, limit: number, secenek: { enErkenMs?: number }): Promise<DerinlikSonucu>;
  /** [0, 1) — yalnız gösterim sırası (P07). */
  rastgele(): number;
  /** Bu seferin turları (sıra ile; iç durum dahil — yalnız sunucu okur). */
  turlar(): Promise<SeferTuru[]>;
}

export interface SeferTuru {
  id: string;
  sira: number;
  durum: TrainTurDurumu;
  sembol: string;
  oyuncuKarari: boolean;
  durumVerisi: unknown;
}

export type IstemciTurEylemi =
  | { eylem: 'ac'; karar: unknown; oyuncuKarari?: boolean; idemKey?: string }
  | { eylem: 'karar'; turId: string; karar: unknown };

/** Oyuncu kararından sonraki sunucu işi (aynı istek). */
export interface KararSonrasiBaglami {
  turId: string;
  sabitler: DersSabitleri;
  durum: TrainTurDurumu;
  durumVerisi: unknown;
  saat(): number;
  uyu(ms: number): Promise<void>;
  derinlik(sembol: string, limit: number, secenek: { enErkenMs?: number }): Promise<DerinlikSonucu>;
  /** Aynı tura SUNUCU kararı (oyuncu kararı sayılmaz; kapatan SUNUCU). */
  sunucuKarari(karar: unknown): Promise<void>;
  voidEt(neden: string, ayrinti: Record<string, unknown>): Promise<void>;
}
/** X56 · `kapanisOlayi` girdisi: turun sırası, son durumu, neti, herkese açık sonucu ve iç durumu (ders adı için). */
export interface KapanisGorunumu {
  sira: number;
  durum: TrainTurDurumu;
  netP1x: number | null;
  sonuc: Record<string, unknown> | null;
  durumVerisi: unknown;
}

export type KayitliKalip = HerhangiKalip & KalipEki;

export const KALIP_KLASORU = join(__dirname, 'kalip');

export function kalipMi(v: unknown): v is KayitliKalip {
  const k = v as Partial<KayitliKalip> | null;
  return (
    !!k && typeof k === 'object' && (TRAIN_KALIPLARI as readonly string[]).includes(k.id as string) &&
    typeof k.canliFiyatGerekir === 'boolean' && typeof k.dogrula === 'function' && typeof k.ac === 'function' && typeof k.ilerlet === 'function'
  );
}

/** `kalip/` dizinindeki modüllerin dışa aktardığı her kalıp. Aynı kimlik iki kez → hata (sessiz ezme yok). */
export function kaliplariYukle(klasor: string = KALIP_KLASORU): KayitliKalip[] {
  if (!existsSync(klasor)) return [];
  const bulunan = new Map<TrainKalipId, KayitliKalip>();
  const dosyalar = readdirSync(klasor).filter((f) => /\.(ts|js)$/.test(f) && !/\.d\.ts$/.test(f) && !/\.(test|spec)\./.test(f)).sort();
  for (const f of dosyalar) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const modul = require(join(klasor, f)) as Record<string, unknown>;
    for (const v of Object.values(modul)) {
      if (!kalipMi(v)) continue;
      const onceki = bulunan.get(v.id);
      if (onceki && onceki !== v) throw new RangeError(`train: kalıp iki kez kayıtlı: ${v.id} (${f})`);
      bulunan.set(v.id, v);
    }
  }
  return [...bulunan.values()];
}

// ─── İç durum (`sonucJson._motor`) ──────────────────────────────────────────

const MOTOR = '_motor';

export interface MotorDurumu {
  durumVerisi: unknown;
  sonIslenenMumMs: number | null;
  acilisAniMs: number;
  /** Turun açıldığı kuralın sabitleri (sonuç bu kuralla hesaplanır). */
  sabitler: DersSabitleri;
}

const jsonKopya = <T>(v: T): T => {
  if (v === undefined) return null as T;
  const s = JSON.stringify(v, (_k, x) => {
    if (typeof x === 'bigint') throw new RangeError('train: durumVerisi BigInt taşıyamaz (JSON)');
    return x;
  });
  return JSON.parse(s) as T;
};

function nesneMi(j: unknown): j is Record<string, unknown> {
  return !!j && typeof j === 'object' && !Array.isArray(j);
}

export function motorOku(sonucJson: Prisma.JsonValue | null): MotorDurumu {
  const m = nesneMi(sonucJson) ? sonucJson[MOTOR] : undefined;
  if (!nesneMi(m) || !nesneMi(m.sabitler) || typeof m.acilisAniMs !== 'number') throw new RangeError('train: tur iç durumu yok (_motor)');
  return m as unknown as MotorDurumu;
}

/** S-P09-2: karne girdisinin iç durumu (`SeferTurOzeti.durumVerisi`); `_motor` yoksa alan yok. */
function icDurum(sonucJson: Prisma.JsonValue | null): { durumVerisi?: unknown } {
  try {
    return { durumVerisi: motorOku(sonucJson).durumVerisi };
  } catch {
    return {};
  }
}

/** Oyuncuya giden sonuç: `_motor` sökülür; geriye bir şey kalmazsa null. */
/** X56 · `kapanisOlayi` girdisi (tur satırı + motor durumu). */
function kapanisGorunumu(t: Pick<SkTrainTur, 'sira' | 'durum' | 'netP1x' | 'sonucJson'>, m: MotorDurumu): KapanisGorunumu {
  return { sira: t.sira, durum: t.durum, netP1x: t.netP1x === null ? null : Number(t.netP1x), sonuc: herkeseAcikSonuc(t.sonucJson), durumVerisi: m.durumVerisi };
}

export function herkeseAcikSonuc(sonucJson: Prisma.JsonValue | null): Record<string, unknown> | null {
  if (!nesneMi(sonucJson)) return null;
  const acik = Object.fromEntries(Object.entries(sonucJson).filter(([k]) => k !== MOTOR));
  return Object.keys(acik).length ? acik : null;
}

const sonucNesnesi = (motor: MotorDurumu, sonuc: Record<string, unknown> | null): Record<string, unknown> => ({ ...(sonuc ?? {}), [MOTOR]: motor });

/**
 * TS-K: tur satırını başka bir yoldan açan servisler (P02 `p02KapanistaIsle`)
 * için iç durumun BAŞLANGIÇ hâli — turAcIc ile aynı (`_motor`); yoksa worker
 * turu işleyemez ("tur iç durumu yok"). Kayıpsız ham SQL ile yazılmalı.
 */
export function motorBaslangicSonucu(durumVerisi: unknown, acilisAniMs: number, sabitler: DersSabitleri): Record<string, unknown> {
  return sonucNesnesi({ durumVerisi: jsonKopya(durumVerisi), sonIslenenMumMs: null, acilisAniMs, sabitler: jsonKopya(sabitler) }, null);
}

/**
 * Kayıpsız JSON yazımı (B1): Prisma Json YAZIMI double'ı 16 haneye kırpar;
 * metin `JSON.stringify` (en kısa gidiş-dönüş gösterimi) olarak `::jsonb`.
 */
async function jsonbYaz(tx: Tx, turId: string, alanlar: { karar?: unknown; sonuc?: Record<string, unknown> }): Promise<void> {
  if (alanlar.karar !== undefined) await tx.$executeRaw`UPDATE "SkTrainTur" SET "kararJson" = ${JSON.stringify(alanlar.karar)}::jsonb WHERE "id" = ${turId}`;
  if (alanlar.sonuc !== undefined) await tx.$executeRaw`UPDATE "SkTrainTur" SET "sonucJson" = ${JSON.stringify(alanlar.sonuc)}::jsonb WHERE "id" = ${turId}`;
}

type TurSatiri = SkTrainTur & { dolumlar: SkTrainDolum[] };

export function turSatiriniTemizle<T extends SkTrainTur>(t: T): T {
  // S-P07 d1: kalıbın karar görünümü (P07 seçim kanıtı grup sırasıyla — DB'de kalır, DTO'ya gitmez).
  const gorunur = trainKalipKaydi().find((k) => k.id === t.kalip)?.kararGorunur;
  const karar = gorunur && nesneMi(t.kararJson) ? (gorunur(t.kararJson as Record<string, unknown>) as Prisma.JsonValue) : t.kararJson;
  return { ...t, kararJson: karar, sonucJson: herkeseAcikSonuc(t.sonucJson) as Prisma.JsonValue };
}
export const turDtoTemiz = (t: TurSatiri, odul?: OdulDto, gorunurDurum: Record<string, unknown> | null = null): TurDto =>
  turDto(turSatiriniTemizle(t), odul, gorunurDurum);
export const seferDtoTemiz = (
  s: SkTrainSefer & { turlar: TurSatiri[] },
  siradakiTur: Date | null,
  odul?: OdulDto,
  gorunurDurum?: (t: SkTrainTur) => Record<string, unknown> | null,
  araKarne: Record<string, unknown> | null = null,
  bekleme?: SeferBeklemesi,
): SeferDto => seferDto({ ...s, turlar: s.turlar.map(turSatiriniTemizle) }, siradakiTur, odul, gorunurDurum ? (t) => gorunurDurum(s.turlar.find((x) => x.id === t.id) ?? t) : undefined, araKarne, bekleme);

// ─── Ortam ──────────────────────────────────────────────────────────────────

export interface TurOrtami {
  db: PrismaClient;
  /** Enjekte saat (epoch ms). */
  saat: () => number;
  /** Canlı fiyat tazelik sınırı — `strike.fiyat.ts › TAZE_MS` (tek sayı). */
  tazeMs: number;
  canli: CanliFiyatKaynagi;
  kaliplar: () => readonly KayitliKalip[];
  icerik: () => TrainIcerigi;
  bildir: (b: TrainBildirimi, an: Date) => Promise<unknown>;
  pushIptal: (userId: string, olay: string) => Promise<unknown>;
  /** `sk` konusunda kullanıcıya yönlü kare (en iyi çaba). */
  yayinla: (userId: string, alanlar: Record<string, unknown>, an: Date) => Promise<void>;
  /** TS-5 kancaları (B3): commit'ten sonra, geçişi yapan işlem bir kez. */
  kancalar: TrainKancalari;
  /** Mum içi gerçek sıra (B8): Binance aggTrades. */
  islemKaydi: IslemKaydiKaynagi;
  /** TS-K · uç bağlamı: kapanmış mum kaynağı (varsayılan Binance geçmiş kaydı, önbelleksiz). */
  mumlar?: MumKaynagi;
  /** S-P18-M · fark okuyucu (kline alan 9; varsayılan `farkOkuyucu()` — Binance, önbellekli). Test taklidi buradan. */
  farkMumlari?: FarkOkuyucu;
  /** P08-perp · USDⓈ-M perp kaynağı (varsayılan Binance fapi, anahtarsız). */
  perp?: PerpKaynagi;
  /** P15 · `usdm-perp-islem`: perp son-işlem mum kaynağı (varsayılan Binance `fapi/v1/klines`, anahtarsız). */
  perpIslemMumlari?: MumKaynagi;
  /** S-P15-M2: `usdm-perp-islem` canlı fiyatı (varsayılan `p15.perp.ts` › `perpSonIslemFiyati`: ortak bellek + IP bütçesi). */
  perpIslemFiyati?: (sembol: string, simdiMs: number) => Promise<{ fiyat: number; zamanMs: number } | null>;
  /** TS-K · P07 defteri (varsayılan `derinlik.ts › derinlikAl`). */
  derinlik?: (sembol: string, limit: number, secenek: { enErkenMs?: number }) => Promise<DerinlikSonucu>;
  /** S-P07 · P07 24 saat özeti (varsayılan `hacim24.ts › hacim24Al`). */
  hacim24?: (sembol: string, omurMs: number) => Promise<Hacim24Sonucu>;
  uyu?: (ms: number) => Promise<void>;
  rastgele?: () => number;
  /** S-P09-4: global bayrak okuyucu (varsayılan `sk.service › bayrakAcikMi`); yoksa kapalı sayılır. */
  bayrak?: (key: string) => Promise<boolean>;
}

export interface TrainKancalari {
  turKapanisi(turId: string): Promise<unknown>;
  seferSonu(seferId: string, secenek: { kosulTuttu?: boolean }): Promise<unknown>;
  /** Nereden geldi: `ilerleme.service` (TS-5) ya da `yok`. */
  readonly kaynak: string;
}

/**
 * Varsayılan kancalar: TS-5'in `ilerleme.service` modülü bu klasördeyse onun
 * `turKapanisi` / `seferSonu`su (birleşimde kendiliğinden bağlanır; tembel
 * `require` — döngüsel içe aktarım yok). Yoksa (bu dal) kanca yok: yazım
 * yapılmaz ve BİR KEZ uyarı loglanır — sessiz değil.
 */
export function varsayilanKancalar(klasor: string = __dirname): TrainKancalari {
  const yol = ['ilerleme.service.ts', 'ilerleme.service.js'].map((f) => join(klasor, f)).find(existsSync);
  if (yol) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const m = require(yol) as Partial<Record<'turKapanisi' | 'seferSonu', unknown>>;
    if (typeof m.turKapanisi === 'function' && typeof m.seferSonu === 'function') {
      const tk = m.turKapanisi as TrainKancalari['turKapanisi'];
      const ss = m.seferSonu as TrainKancalari['seferSonu'];
      return { kaynak: 'ilerleme.service', turKapanisi: (id) => tk(id), seferSonu: (id, sc) => ss(id, sc) };
    }
    logger.error('sk.train.kanca_imzasi_yok', { yol });
  } else {
    logger.warn('sk.train.kanca_yok', { neden: 'ilerleme.service yok (TS-5 birleşmedi)' });
  }
  return { kaynak: 'yok', turKapanisi: async () => undefined, seferSonu: async () => undefined };
}

export const TRAIN_WS_OLAYI = 'train:tur';

/** `sk.yayin.ts` kanalı + `yon.to` (M4 S5-0 yönlendirmesi): yalnız o kullanıcının soketleri alır. Gizli veri yok. */
export async function redisYayini(userId: string, alanlar: Record<string, unknown>, an: Date): Promise<void> {
  try {
    if (!publisher.isOpen) return;
    const kare = { type: SK_WS_KARE_TURU, payload: { ...alanlar, tur: TRAIN_WS_OLAYI, at: an.toISOString() }, yon: { to: [userId] } };
    await publisher.publish(SK_YAYIN_KANALI, JSON.stringify(kare));
  } catch (error) {
    logger.warn('sk.train.yayin_failed', { error: String((error as Error)?.message ?? error) });
  }
}

let kayitOnbellegi: readonly KayitliKalip[] | null = null;
export function varsayilanOrtam(): TurOrtami {
  return {
    db: prisma,
    // #436 yol 1: Train DUVAR saatinde — karar penceresi borsa tik/mum zamanından doğar (`cagri.ts:334`, `itki.ts:264`, `akis.ts:323`);
    // sunum ofseti buraya girmez. İstemci geri sayımı `/sk/time` `epochMs − saatOfsetMs` ile aynı saati bulur.
    saat: () => Date.now(),
    tazeMs: TAZE_MS,
    canli: redisCanliFiyat(),
    // TS-K: kalıp + bağları TEK kayıttan (kalip.kayit.ts); dizin taraması testte kayda eşitlenir.
    kaliplar: () => (kayitOnbellegi ??= trainKalipKaydi()),
    icerik: trainIcerigi,
    bildir: (b, an) => bildir(b, an),
    pushIptal: (u, o) => bekleyenPushuIptalEt(u, o),
    yayinla: redisYayini,
    kancalar: varsayilanKancalar(),
    // S-P17-M2: turlar arası dakika önbelleği (aynı pencere tek istek; yalnız tam sonuç tutulur).
    islemKaydi: onbellekliIslemKaydi(binanceIslemKaydi()),
    mumlar: binanceMumKaynagi(),
    // S-P18-M: süreç başına tek fark okuyucu (önbellek N oyuncuda paylaşılır).
    farkMumlari: farkOkuyucu(),
    derinlik: (sembol, limit, secenek) => derinlikAl(sembol, limit, secenek),
    uyu: (ms) => new Promise((r) => setTimeout(r, ms)),
    rastgele: Math.random,
    bayrak: bayrakAcikMi,
  };
}

/**
 * R3-PLAN (c): kalıp olayının zil kaydı — aksiyon değil → push yok (`bildir` tercih kapısı aynen); tekillik
 * `tur:<turId>:<olay>`. Cümle metni çözülmezse null (satır yazılmaz). `cumle` istemci kendi dilinde basabilsin
 * diye `dataJson`da da taşınır (FCM `data` dize ister → JSON dizesi).
 */
export function olayZilBildirimi(
  tur: { id: string; userId: string; seferId: string }, dersId: string, o: KalipZilOlayi,
  dersCumleleri: Readonly<Record<TrainDil, Readonly<Record<string, string>>>> | undefined,
): TrainBildirimi | null {
  const metin = olayZilMetni(o.cumle, dersId, dersCumleleri);
  if (!metin) return null;
  return {
    userId: tur.userId,
    olay: `tur:${tur.id}:${o.olay}`,
    aksiyon: false, // olay eylem istemez → push yok (R3-PLAN (c) · §9 D6)
    konu: NotificationTopic.TRADE,
    metin,
    veri: { ...(o.veri ?? {}), turId: tur.id, seferId: tur.seferId, cumle: JSON.stringify(o.cumle) },
    ...TRAIN_VARISI,
  };
}

/** Sunucunun kapattığı (oyuncu kararlı) turun zil kaydı: aksiyon değil → push yok (§9 D6); varış Train kökü. */
export function turZilBildirimi(
  tur: { id: string; userId: string; seferId: string; durum: TrainTurDurumu; sira: number; netP1x: bigint | null },
  dersId: string,
  aksiyon = false,
): TrainBildirimi {
  return {
    userId: tur.userId,
    olay: `tur:${tur.id}:${tur.durum === 'VOID' ? 'void' : 'sonuc'}`,
    aksiyon, // tur sonucu eylem istemez → push yok (§9 D6); S-P08: kalıp söylerse (P08 tasfiye) push da

    konu: NotificationTopic.TRADE,
    metin: zilMetni(tur, dersId, tur.durum),
    veri: { turId: tur.id, seferId: tur.seferId },
    ...TRAIN_VARISI,
  };
}

// ─── Servis ─────────────────────────────────────────────────────────────────

export interface OynanabilirDers {
  ders: TrainDersi;
  kalip: KayitliKalip;
  tanim: TrainSeferTanimi;
}

interface SeferOzeti {
  acik: boolean;
  biten: boolean;
  /** Blok 533: en son biten (BITTI · IFLAS · VOID) sefer — KARAR 139 bekleme kuralı. */
  son: { durum: SkTrainSefer['durum']; bittiMs: number | null } | null;
}

type Tx = Prisma.TransactionClient;
type TurAcGovdesi = { kalip: TrainKalipId; karar: Record<string, unknown> };
/**
 * X57: anlık değişince `turAc`ın toplam deneme sayısı. Her yeniden deneme araya giren bir yazımdan doğar (P04: yeni bölge);
 * seferin bölge sayısı tur boyu × hedef tur ile sınırlı olduğundan yazımlar biter ve kalıbın kendi reddi (TUR_DOLU · MAXZ ·
 * hedef-tur) gelir. Tavan yalnız sonsuz döngüye karşı; aşılırsa 400 `ESZAMANLI` (500 değil).
 */
export const ANLIK_DENEME = 5;

const HAZIR_DEGIL = 'hazir-degil' as const;

const ACIK_DURUMLAR: TrainTurDurumu[] = ['BEKLIYOR', 'ACIK'];

/**
 * P11 KUYRUK K4 (Y3) · tek açık tur kapısı — TEK yardımcı (`KalipEki.tekAcikTur`). `db` işlem nesnesi (`tx`) ise sefer kilidi
 * (`kilitle` › `FOR UPDATE`) altında okunur; kilit dışı çağrı yalnız hızlı rettir (yarışı kilit içi çağrı kapatır).
 */
export async function tekAcikTurKapisi(db: Pick<Tx, 'skTrainTur'>, seferId: string, mesaj: string): Promise<void> {
  const acik = await db.skTrainTur.findFirst({ where: { seferId, durum: { in: ACIK_DURUMLAR } }, select: { id: true } });
  if (acik) throw new TrainHatasi('INVALID_DECISION', mesaj, { acikTurId: acik.id });
}

export class TurServisi implements HatServisi {
  constructor(private readonly o: TurOrtami = varsayilanOrtam()) {}

  /** S-P18-M: ortamın fark okuyucusu; verilmemişse servis başına bir tane (önbellek çağrılar arası paylaşılır). */
  private farkVarsayilani?: FarkOkuyucu;
  private tikFarkiOkuyucu?: TikFarkOkuyucusu;
  private fark(): FarkOkuyucu {
    return this.o.farkMumlari ?? (this.farkVarsayilani ??= farkOkuyucu());
  }

  /** X103: bekleyen taramasının fark okuması tiki tutmaz (`tikTutmayanFark`). */
  private tikFarki(): TikFarkOkuyucusu {
    return (this.tikFarkiOkuyucu ??= tikTutmayanFark((s, a, bas, n, t) => this.fark().oku(s, a, bas, n, t)));
  }

  // ── Ders ────────────────────────────────────────────────────────────────

  private kalip(id: string): KayitliKalip | null {
    return this.o.kaliplar().find((k) => k.id === id) ?? null;
  }

  /** 4a: tur uyuyor mu (`TrainKalibi.uykuda`; mum aralıklı, örnek akışsız tur). */
  private uyuyorMu(t: { kalip: string; aralik: string }, m: MotorDurumu): boolean {
    const kalip = this.kalip(t.kalip);
    return !!kalip?.uykuda && aralikMs(t.aralik) !== null && !ornekAraligiMi(t.aralik) && kalip.uykuda(m.sabitler, m.durumVerisi);
  }

  /** 4a: uykudaki turun motoru imleci hattın şimdi ulaşacağı yerde görür (`uyananImlec`); uyumayan tur aynen. */
  private uyanik(t: { kalip: string; aralik: string }, m: MotorDurumu, simdi: number): MotorDurumu {
    if (!this.uyuyorMu(t, m)) return m;
    const imlec = uyananImlec(t.aralik, m.sonIslenenMumMs, simdi);
    return imlec === m.sonIslenenMumMs ? m : { ...m, sonIslenenMumMs: imlec };
  }

  /** Yayında + kalıbı kayıtlı + `seferTanimi` geçerli → oynanabilir; değilse null (listede yok). */
  oynanabilir(dersId: string): OynanabilirDers | null {
    const h = this.hazirlik(dersId);
    return h === HAZIR_DEGIL ? null : h;
  }

  /**
   * B6: `seferTanimi` null döndüyse ders HAZIR DEĞİL (başlangıç değeri / tur
   * sayısı derste yok — sayı uydurulmaz): liste dışı, detay + sefer ucu 409
   * `LESSON_NOT_READY`. Yoksa / kusurluysa null (404).
   */
  private hazirlik(dersId: string): OynanabilirDers | typeof HAZIR_DEGIL | null {
    const ders = this.o.icerik().dersler.get(dersId);
    if (!ders || ders.durum !== 'yayinda') return null;
    const kalip = this.kalip(ders.kalip);
    if (!kalip?.seferTanimi) return null;
    let tanim: TrainSeferTanimi | null;
    try {
      tanim = kalip.seferTanimi(ders.sabitler, ders.id);
    } catch (error) {
      logger.warn('sk.train.sefer_tanimi_failed', { dersId, error: String((error as Error)?.message ?? error) });
      return null;
    }
    if (tanim === null) return HAZIR_DEGIL;
    const gecerli =
      // KARAR 39: başlangıç ≥ 0 (pilotta bakiye yoksa 0) · hedefTur ≥ 1 ya da null (kalıp bitirir).
      Number.isSafeInteger(tanim.baslangicP1x) && tanim.baslangicP1x >= 0 && (tanim.hedefTur === null || (Number.isInteger(tanim.hedefTur) && tanim.hedefTur >= 1)) &&
      (tanim.aralik === '-' || aralikMs(tanim.aralik) !== null) && (tanim.sembol === undefined || sembolTabani(tanim.sembol) !== null);
    if (!gecerli) {
      logger.warn('sk.train.sefer_tanimi_gecersiz', { dersId });
      return null;
    }
    return { ders, kalip, tanim };
  }

  private async seferOzeti(userId: string): Promise<Map<string, SeferOzeti>> {
    const satirlar = await this.o.db.skTrainSefer.groupBy({ by: ['dersId', 'durum'], where: { userId }, _count: { _all: true }, _max: { bitti: true } });
    const m = new Map<string, SeferOzeti>();
    for (const s of satirlar) {
      const o = m.get(s.dersId) ?? { acik: false, biten: false, son: null };
      if (s.durum === 'ACIK') o.acik = true;
      if (s.durum === 'BITTI' || s.durum === 'IFLAS') o.biten = true; // kâr şartı yok; VOID sayılmaz (KARAR 31)
      const b = s._max.bitti?.getTime() ?? null;
      if (s.durum !== 'ACIK' && b !== null && (o.son === null || (o.son.bittiMs ?? -1) < b)) o.son = { durum: s.durum, bittiMs: b };
      m.set(s.dersId, o);
    }
    return m;
  }

  /**
   * Ustalık kilidi (KARAR 31) — TEK KURAL `ilerleme.service › ustalikDurumu`
   * (TS-K: iki yerdeki kilit tek yere indi; koşul satırı da oradan). Oyuncu izi
   * bu servisin DB'sinden: biten = BITTI|IFLAS sefer (kâr şartı yok, VOID sayılmaz).
   */
  private ustalikKilidi(ozet: Map<string, SeferOzeti>): { kilitli: boolean; kosul: Record<TrainDil, string> | null } {
    const icerik = this.o.icerik();
    if (icerik.manifest.ustalik.dersler.length === 0) return { kilitli: false, kosul: null };
    const iz = {
      biten: new Map([...ozet].filter(([, o]) => o.biten).map(([id]) => [id, 1])),
      acik: new Set([...ozet].filter(([, o]) => o.acik).map(([id]) => id)),
    };
    const en = ustalikDurumu(icerik, iz, 'en');
    if (en.acik) return { kilitli: false, kosul: null };
    const tr = ustalikDurumu(icerik, iz, 'tr');
    return { kilitli: true, kosul: en.kosul !== null && tr.kosul !== null ? { en: en.kosul, tr: tr.kosul } : null };
  }

  private kart(o: OynanabilirDers, dil: TrainDil, ozet: Map<string, SeferOzeti>, kilit: ReturnType<TurServisi['ustalikKilidi']>, akisKapsam: KartAkisKapsami | null) {
    const { ders, tanim } = o;
    const ustalik = this.o.icerik().manifest.ustalik.dersler.includes(ders.id);
    const kilitli = ustalik && kilit.kilitli;
    const s = ozet.get(ders.id);
    const yayma = kartYaymasi(o.kalip, ders.sabitler);
    const turSuresi = o.kalip.kartTurSuresi?.(ders.sabitler) ?? null;
    const bitis = o.kalip.kartBitis?.(ders.sabitler) ?? null;
    const okuma = kartOkumasi(o.kalip, ders.sabitler);
    const bolge = kartBolgesi(o.kalip, ders.sabitler);
    const tahmin = kartTahmini(o.kalip, ders.sabitler);
    const mumSecimi = kartMumSecimi(o.kalip, ders.sabitler);
    const adim = kartAdimi(o.kalip, ders.sabitler);
    const itki = kartItkisi(o.kalip, ders.sabitler);
    const akis = kartAkisi(o.kalip, ders.sabitler);
    return {
      id: ders.id,
      baslik: ders.metin[dil].baslik,
      vaat: ders.metin[dil].vaat,
      kalip: ders.kalip,
      tur: ders.tur,
      yol: oyuncuYolu(this.o.icerik(), ders.yol), // KARAR 174: listelenmeyen yol oyuncuya gitmez
      // KARAR 39: null → kart süresi yok · Z1: parçalı kalıpta süre `yayma`da
      sure: tanim.hedefTur === null || yayma !== null || turSuresi !== null || okuma !== null || bolge !== null || tahmin !== null || mumSecimi !== null || adim !== null || akis !== null ? null : { aralik: tanim.aralik, tur: tanim.hedefTur },
      yayma,
      turSuresi, // P07 K1: tur başına kalıpta süre burada
      bitis, // S-P08: koşulla biten sefer (KARAR 39)
      okuma, // P09 §4 S4: okuma sayısı · puanlama penceresi
      bolge, // S-P04k: mum aralığı · en çok bölge
      tahmin, // P10 §4 S5: ölçülen tahmin sayısı
      mumSecimi, // P11 §4 S5: tur sayısı · oyuncunun seçtiği iki mum
      adim, // S-P14-2c K7: P14 adım sayısı · aralık
      itki, // S-P16-M: itki çağrısı sayısı · coin · mum
      akis, // S-P18-2: sayılan pencere · coin · mum
      aynaYeri: kartAynaYeri(o.kalip, ders.sabitler), // S-P12-3: «MIRROR IN · TRAIN › PROGRESS» (P12)
      akisKapsam, // X20 · S-P15-K: P15 canlı akış kapsam satırı (öteki kalıplar null)
      kaynakIzleri: [...new Set(Object.values(ders.sabitler).map((x) => x.kaynakIzi))].sort(),
      oyuncuDurumu: kilitli ? 'kilitli' : s?.acik ? 'devam' : s?.biten ? 'bitti' : 'acik',
      kosul: kilitli ? kilit.kosul?.[dil] ?? null : null,
      sunucuAcar: sunucuAcarMi(o.kalip, ders.sabitler),
      yeniSeferAcilis: this.yeniSeferAcilis(o, s ?? null),
    } as const;
  }

  /** Blok 533 · KARAR 139: açık sefer yokken yeni seferin gerçek açılış anı (ISO); hemen açılabiliyorsa null. */
  private yeniSeferAcilis(o: OynanabilirDers, s: SeferOzeti | null): string | null {
    if (!s || s.acik || !o.kalip.yeniSeferAcilisMs) return null;
    const ms = o.kalip.yeniSeferAcilisMs(o.ders.sabitler, s.son, this.o.saat());
    return ms === null ? null : new Date(ms).toISOString();
  }

  /** Manifest sırası: yollar (sıra) → ustalık → kalanlar (kimlik). */
  private sirali(): TrainDersi[] {
    const { manifest, dersler } = this.o.icerik();
    const sira: string[] = [];
    for (const y of [...manifest.yollar].sort((a, b) => a.sira - b.sira)) sira.push(...y.dersler);
    sira.push(...manifest.ustalik.dersler);
    const kalan = [...dersler.keys()].filter((id) => !sira.includes(id)).sort();
    return [...sira, ...kalan].map((id) => dersler.get(id)).filter((d): d is TrainDersi => !!d);
  }

  /** GET /dersler?yol= — yalnız yayındaki ve oynanabilir dersler (§3.4 · §9 D10). */
  async dersler(userId: string, dil: TrainDil, yol?: string) {
    const ozet = await this.seferOzeti(userId);
    const kilit = this.ustalikKilidi(ozet);
    const oynanabilir = this.sirali()
      .filter((d) => !yol || oyuncuYolu(this.o.icerik(), d.yol) === yol) // KARAR 174: listelenmeyen yol süzülemez
      .map((d) => this.oynanabilir(d.id))
      .filter((o): o is OynanabilirDers => !!o);
    // X20: yalnız kancası olan kalıp (P15) okur; kanca kendi 1 sn belleğiyle Redis'e en çok 2 okuma bindirir.
    const simdiMs = this.o.saat();
    const kapsamlar = await Promise.all(oynanabilir.map((o) => kartAkisKapsami(o.kalip, o.ders.sabitler, simdiMs)));
    return oynanabilir.map((o, i) => DersKartiDtoSemasi.parse(this.kart(o, dil, ozet, kilit, kapsamlar[i]!)));
  }

  /** Oynanabilir ders ya da 409 LESSON_NOT_READY / 404 LESSON_NOT_FOUND. */
  private oynanabilirYaDaHata(dersId: string): OynanabilirDers {
    const h = this.hazirlik(dersId);
    if (h === HAZIR_DEGIL) throw new HttpError(409, 'Lesson is not ready', undefined, 'LESSON_NOT_READY');
    if (!h) throw new HttpError(404, 'Lesson not found', undefined, 'LESSON_NOT_FOUND');
    return h;
  }

  /** GET /dersler/:id — kart + nasıl çalışır + sabitler (kaynak izli). */
  async ders(userId: string, dersId: string, dil: TrainDil) {
    const o = this.oynanabilirYaDaHata(dersId);
    const ozet = await this.seferOzeti(userId);
    const akisKapsam = await kartAkisKapsami(o.kalip, o.ders.sabitler, this.o.saat());
    return DersDetayDtoSemasi.parse({ ...this.kart(o, dil, ozet, this.ustalikKilidi(ozet), akisKapsam), nasilCalisir: o.ders.metin[dil].nasilCalisir, sonucCumleleri: o.ders.metin[dil].sonucCumleleri, sabitler: o.ders.sabitler });
  }

  // ── Sefer ───────────────────────────────────────────────────────────────

  private async seferDtosu(seferId: string): Promise<SeferDto> {
    const s = await this.o.db.skTrainSefer.findUniqueOrThrow({ where: { id: seferId }, include: { turlar: { include: { dolumlar: true } } } });
    const canli = await this.canliHaritasi(s.turlar);
    return seferDtoTemiz(s, this.siradakiDegerlendirme(s), undefined, (t) => this.gorunurDurum(t, canli.get(t.id)), await this.araKarne(s), await this.bekleme(s));
  }

  /** R3-PLAN (g) · KARAR 146: açık seferin bekleme/izleme alanları (kalıp kancası); hata seferi düşürmez (null, loglanır). */
  private async bekleme(s: SkTrainSefer & { turlar: SkTrainTur[] }): Promise<SeferBeklemesi> {
    const bos: SeferBeklemesi = { p05Olcer: null, p03Izleme: null, p15Izleme: null, p16Izleme: null, p18Izleme: null };
    const o = s.durum === 'ACIK' ? this.oynanabilir(s.dersId) : null;
    if (!o?.kalip.bekleme) return bos;
    const simdi = this.o.saat();
    const islemMi = o.kalip.piyasa === 'usdm-perp-islem'; // S-P15-M: P15 izleme perp son-işlem mumu + canlısı
    const kaynak = islemMi ? this.perpIslemMumlari() : (this.o.mumlar ?? binanceMumKaynagi());
    try {
      return { ...bos, ...(await o.kalip.bekleme({
        dersId: o.ders.id, sabitler: o.ders.sabitler, simdiMs: simdi, tazeMs: this.o.tazeMs,
        turlar: s.turlar.map((t) => this.gorunum({ ...t, dolumlar: [] }, motorOku(t.sonucJson))),
        kapanmisMumlar: (sembol, aralik, n, kisaGecmis) => this.onizlemeMumlari(sembol, aralik, n, simdi, kaynak, islemMi ? 'perp' : 'spot', kisaGecmis),
        canli: (sembol) => this.canliVarsa(sembol, simdi, o.kalip.piyasa),
      })) };
    } catch (error) {
      logger.error('sk.train.bekleme_failed', { seferId: s.id, error: String((error as Error)?.message ?? error) });
      return bos;
    }
  }

  /** Blok 533: `canliGorunur` kalıbının açık turları → son taze fiyat (taze değilse null; okunamazsa null). */
  private async canliHaritasi(turlar: readonly SkTrainTur[]): Promise<Map<string, CanliFiyat | null>> {
    const out = new Map<string, CanliFiyat | null>();
    const simdi = this.o.saat();
    for (const t of turlar) {
      const kalip = this.kalip(t.kalip);
      if (!ACIK_DURUMLAR.includes(t.durum) || !kalip?.canliGorunur) continue;
      try {
        // S-P08: perp kalıbının canlısı perp son işlem + mark (KARAR 40); spot fiyat görünür duruma giremez.
        // S-P08 d1 · D1: önizlemeyle AYNI sembol memosu (1 sn) — 1 Hz GET /sefer × oyuncu Binance'e çarpılmaz.
        if (kalip.piyasa === 'usdm-perp') {
          out.set(t.id, await this.perpCanliPaylasimli(t.sembol, simdi));
          continue;
        }
        if (kalip.piyasa === 'usdm-perp-islem') {
          out.set(t.id, await this.perpIslemCanliVarsa(t.sembol, simdi)); // S-P15-M: yalnız son işlem, mark yok
          continue;
        }
        const c = await this.o.canli.son(t.sembol, simdi);
        out.set(t.id, canliTazeMi(c, simdi, this.o.tazeMs) ? c : null);
      } catch {
        out.set(t.id, null);
      }
    }
    return out;
  }

  /** Blok 533: açık seferin o anki karnesi (kalıp karnesi, durum ACIK); hata seferi düşürmez (null, loglanır). */
  private async araKarne(s: SkTrainSefer & { turlar: SkTrainTur[] }): Promise<Record<string, unknown> | null> {
    if (s.durum !== 'ACIK') return null;
    const o = this.oynanabilir(s.dersId);
    if (!o) return null;
    try {
      // Sefer sonundaki karne gibi turun kilitli sabitleriyle (içerik sürümü değişse de aynı sayı).
      const sabitler = s.turlar.length ? motorOku(s.turlar[0]!.sonucJson).sabitler : o.ders.sabitler;
      return await this.karneKur(this.o.db, o.ders.kalip, sabitler, s, 'ACIK', s.turlar, this.o.saat());
    } catch (error) {
      logger.error('sk.train.ara_karne_failed', { seferId: s.id, error: String((error as Error)?.message ?? error) });
      return null;
    }
  }

  /**
   * "Sıradaki tur ne zaman" = açık turun bir sonraki mumunun sunucuda
   * değerlendirileceği an (mum kapanışı + `MUM_GECIKME_MS`). Açık tur yoksa
   * ya da sefer bittiyse null (uydurma saat yok). Örnek akışlı tur (`1s`)
   * mum sınırı beklemez (her tik işlenir) → bu saate girmez.
   */
  private siradakiDegerlendirme(s: SkTrainSefer & { turlar: SkTrainTur[] }): Date | null {
    if (s.durum !== 'ACIK') return null;
    const simdi = this.o.saat();
    const anlar = s.turlar
      .filter((t) => ACIK_DURUMLAR.includes(t.durum) && aralikMs(t.aralik) !== null && !ornekAraligiMi(t.aralik))
      .map((t) => {
        const ms = aralikMs(t.aralik)!;
        const m = this.uyanik(t, motorOku(t.sonucJson), simdi);
        const siradaki = m.sonIslenenMumMs !== null ? m.sonIslenenMumMs + ms : ilkMumMs(t.aralik, m.acilisAniMs);
        return siradaki + ms + MUM_GECIKME_MS;
      });
    return anlar.length ? new Date(Math.min(...anlar)) : null;
  }

  /** POST /dersler/:id/sefer — idempotent: açık sefer varsa o döner (`yeni: false`). */
  async seferAc(userId: string, dersId: string, dil: TrainDil): Promise<{ sefer: SeferDto; yeni: boolean }> {
    const simdi = this.o.saat();
    const o = this.oynanabilirYaDaHata(dersId);
    if (this.o.icerik().manifest.ustalik.dersler.includes(dersId)) {
      const kilit = this.ustalikKilidi(await this.seferOzeti(userId));
      if (kilit.kilitli) throw new TrainHatasi('LESSON_LOCKED', 'Lesson is locked', { kosul: kilit.kosul?.[dil] ?? null });
    }
    const mevcut = await this.o.db.skTrainSefer.findFirst({ where: { userId, dersId, durum: 'ACIK' }, select: { id: true } });
    if (mevcut) return { sefer: await this.seferDtosu(mevcut.id), yeni: false };
    if (o.kalip.yeniSeferAcilisMs) {
      const son = await this.o.db.skTrainSefer.findFirst({ where: { userId, dersId, durum: { not: 'ACIK' } }, orderBy: { bitti: { sort: 'desc', nulls: 'last' } }, select: { durum: true, bitti: true } });
      const acilisMs = o.kalip.yeniSeferAcilisMs(o.ders.sabitler, son ? { durum: son.durum, bittiMs: son.bitti?.getTime() ?? null } : null, simdi);
      if (acilisMs !== null) {
        throw new TrainHatasi('LESSON_LOCKED', 'A new campaign opens on the next UTC day', { neden: 'ERTESI_GUN', acilis: new Date(acilisMs).toISOString(), kosul: null });
      }
    }
    if (o.kalip.canliFiyatGerekir && o.tanim.sembol) await this.canliTaze(o.tanim.sembol, simdi, o.kalip.piyasa);
    try {
      const s = await this.o.db.skTrainSefer.create({
        data: {
          userId, dersId, icerikSurumu: o.ders.icerikSurumu, baslangicP1x: BigInt(o.tanim.baslangicP1x), bakiyeP1x: BigInt(o.tanim.baslangicP1x),
          hedefTur: o.tanim.hedefTur, acildi: new Date(simdi),
        },
      });
      return { sefer: await this.seferDtosu(s.id), yeni: true };
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002') throw error;
      // Eşzamanlı ikinci istek: kısmi tekil `SkTrainSefer_tek_acik` → açık seferi döndür.
      const s = await this.o.db.skTrainSefer.findFirstOrThrow({ where: { userId, dersId, durum: 'ACIK' }, select: { id: true } });
      return { sefer: await this.seferDtosu(s.id), yeni: false };
    }
  }

  /** GET /sefer/:id — yalnız sahibine (başkasınınki 404). Karar bekleyen görülebilir tur "görüldü" olur (KARAR 42 d). */
  async sefer(userId: string, seferId: string): Promise<SeferDto> {
    const s = await this.o.db.skTrainSefer.findFirst({ where: { id: seferId, userId }, select: { id: true } });
    if (!s) throw new HttpError(404, 'Campaign not found', undefined, 'CAMPAIGN_NOT_FOUND');
    await this.gorulduIsaretle(s.id);
    return this.seferDtosu(s.id);
  }

  /** GET /sefer/:id/onizleme — yalnız sahibine (başkasınınki 404); açık seferde; kalıp önizleme vermiyorsa 404. */
  async onizleme(userId: string, seferId: string, sorgu: Record<string, unknown>): Promise<Record<string, unknown>> {
    const sefer = await this.o.db.skTrainSefer.findFirst({ where: { id: seferId, userId } });
    if (!sefer) throw new HttpError(404, 'Campaign not found', undefined, 'CAMPAIGN_NOT_FOUND');
    if (sefer.durum !== 'ACIK') throw new TrainHatasi('CAMPAIGN_CLOSED', 'Campaign is closed', { durum: sefer.durum });
    const o = this.oynanabilir(sefer.dersId);
    if (!o?.kalip.onizleme) throw new HttpError(404, 'Preview not available', undefined, 'PREVIEW_NOT_FOUND');
    const simdi = this.o.saat();
    // S-P08: perp kalıbında ATR mumları da MARK mumu (açılış bağlamıyla aynı kaynak; memo anahtarı kaynağı taşır).
    const kaynak = this.baglamMumKaynagi(o.kalip.piyasa);
    return o.kalip.onizleme({
      dersId: o.ders.id, sabitler: o.ders.sabitler, sorgu, simdiMs: simdi, bakiyeP1x: Number(sefer.bakiyeP1x),
      kapanmisMumlar: (sembol, aralik, n, kisaGecmis) => this.onizlemeMumlari(sembol, aralik, n, simdi, kaynak, this.memoEtiketi(o.kalip.piyasa), kisaGecmis),
      perpCanli: (sembol) => (o.kalip.piyasa === 'usdm-perp-islem' ? this.perpIslemCanliVarsa(sembol, simdi) : this.perpCanliPaylasimli(sembol, simdi)),
      canli: (sembol) => this.canliVarsa(sembol, simdi, o.kalip.piyasa),
      sonIslem: (sembol) => sonIslemFiyati(this.o.canli, sembol, simdi, this.o.tazeMs),
      // S-P07: açık turun iç durumu (P07 gösterim sırası) + defter ve 24 saat özeti (kalıp sorar; öteki kalıplar okumaz).
      acikTur: async () => {
        const t = await this.o.db.skTrainTur.findFirst({ where: { seferId: sefer.id, durum: { notIn: [...TERMINAL_TUR_DURUMLARI] } }, orderBy: { sira: 'desc' } });
        return t ? { durum: t.durum, durumVerisi: motorOku(t.sonucJson).durumVerisi } : null;
      },
      derinlik: this.o.derinlik ?? ((sembol, limit, sc) => derinlikAl(sembol, limit, { ...sc, saat: this.o.saat })),
      hacim24: this.o.hacim24 ?? ((sembol, omurMs) => hacim24Al(sembol, omurMs, { saat: this.o.saat })),
    });
  }

  /**
   * 528-d1 · önizleme mum memosu (süreç içi). Anahtar `sembol|aralik|n|sonHazirMumMs` → aynı mum sınırı
   * içinde tek Binance isteği; değer Promise (eşzamanlı istekler teklenir). Sonuç `sonKapanmisMumlar`ın
   * KENDİSİ (tur açılışıyla birebir aynı kapanmış mumlar); sınır geçince anahtar değişir, eski kayıtlar
   * atılır. Eksik veri (null) ya da hata memoda KALMAZ — sonraki istek yeniden dener (bayat/sahte yok).
   */
  private readonly onizlemeMemo = new Map<string, { son: number; p: Promise<Mum[] | null> }>();
  private onizlemeMumlari(sembol: string, aralik: string, n: number, simdi: number, kaynak: MumKaynagi, tur: 'spot' | 'mark' | 'perp' = 'spot', kisaGecmis = false): Promise<Mum[] | null> {
    const son = sonHazirMumMs(aralik, simdi);
    // S-P11-2 (plan Q6): eskiyen kayıt yalnız AYNI kaynak · sembol · aralığın önceki sınırı. Önceden her çağrı sınırı farklı
    // BÜTÜN kayıtları siliyordu → iki aralık okuyan önizleme (P11: 1m + 15m) her istekte öbür aralığın memosunu düşürüp iki
    // kline isteğini her 5 sn'de yineliyordu (ölçüldü: ikinci önizleme 2 okuma). Tek aralıklı kalıplarda davranış aynı.
    const onek = `${tur}|${sembol}|${aralik}|`;
    for (const [k, v] of this.onizlemeMemo) if (v.son !== son && k.startsWith(onek)) this.onizlemeMemo.delete(k);
    const anahtar = `${onek}${n}${kisaGecmis ? '~kisa' : ''}|${son}`;
    const var_ = this.onizlemeMemo.get(anahtar);
    if (var_) return var_.p;
    const p = kisaGecmis ? sonKapanmisMumlarEnFazla(sembol, aralik, n, simdi, kaynak) : sonKapanmisMumlar(sembol, aralik, n, simdi, kaynak);
    this.onizlemeMemo.set(anahtar, { son, p });
    const birak = () => {
      if (this.onizlemeMemo.get(anahtar)?.p === p) this.onizlemeMemo.delete(anahtar);
    };
    p.then((m) => (m === null ? birak() : undefined), birak);
    return p;
  }

  /**
   * S-P08 · §4 S4 + d1 D1: perp canlısı (son işlem + mark) sembol başına `PERP_ONIZLEME_MEMO_MS` paylaşılır — önizleme
   * (kaydırıcı saniyede 4) ve GET /sefer görünür durumu (1 Hz × oyuncu) AYNI memo; Binance'e oyuncudan bağımsız ≤ 1/sn/sembol. Taze değilse
   * ya da okunamazsa null (OFFLINE; hata memoda kalmaz). Tazelik yine `TAZE_MS` (memo ondan kısa).
   */
  private readonly perpPaylasimMemo = new Map<string, { ms: number; p: Promise<CanliFiyat | null> }>();
  private perpCanliPaylasimli(sembol: string, simdi: number): Promise<CanliFiyat | null> {
    const v = this.perpPaylasimMemo.get(sembol);
    if (v && simdi - v.ms < PERP_ONIZLEME_MEMO_MS && simdi >= v.ms) return v.p;
    const p = this.perpCanliTaze(sembol, simdi, null).catch(() => null);
    this.perpPaylasimMemo.set(sembol, { ms: simdi, p });
    p.then((c) => (c === null && this.perpPaylasimMemo.get(sembol)?.p === p ? this.perpPaylasimMemo.delete(sembol) : undefined));
    return p;
  }

  /** Oyuncu turu gördü: pencere içindeki BEKLIYOR turun `kararJson.gorulduMs`u bir kez (ham SQL, koşullu). */
  private async gorulduIsaretle(seferId: string): Promise<void> {
    const simdi = this.o.saat();
    const bekleyen = await this.o.db.skTrainTur.findMany({ where: { seferId, durum: 'BEKLIYOR' }, include: { dolumlar: true } });
    for (const t of bekleyen) {
      const kalip = this.kalip(t.kalip);
      if (!kalip?.gorulebilir) continue;
      const k = t.kararJson as Record<string, unknown> | null;
      if (k && k.gorulduMs !== undefined && k.gorulduMs !== null) continue;
      const m = motorOku(t.sonucJson);
      if (!kalip.gorulebilir(m.sabitler, this.gorunum(t, m), simdi)) continue;
      await this.o.db.$executeRaw`UPDATE "SkTrainTur" SET "kararJson" = jsonb_set("kararJson", '{gorulduMs}', to_jsonb(${simdi}::bigint), true)
        WHERE "id" = ${t.id} AND "durum" = 'BEKLIYOR' AND COALESCE("kararJson"->>'gorulduMs', '') = ''`;
    }
  }

  // ── Tur ─────────────────────────────────────────────────────────────────

  private perpOnbellegi: PerpKaynagi | null = null;
  private perp(): PerpKaynagi {
    return this.o.perp ?? (this.perpOnbellegi ??= binancePerpKaynagi());
  }

  private perpIslemOnbellegi: MumKaynagi | null = null;
  /** S-P15-M: `usdm-perp-islem` mum kaynağı (perp son-işlem `fapi/v1/klines`). */
  private perpIslemMumlari(): MumKaynagi {
    return this.o.perpIslemMumlari ?? (this.perpIslemOnbellegi ??= perpIslemMumKaynagi());
  }

  /** Bağlam/önizleme mum kaynağı: P08 mark · P15 perp son işlem · öteki spot (P08 dalı bayt bayt eski davranış). */
  private baglamMumKaynagi(piyasa: KalipEki['piyasa']): MumKaynagi {
    if (piyasa === 'usdm-perp') return this.perp().markMumlari;
    if (piyasa === 'usdm-perp-islem') return this.perpIslemMumlari();
    return this.o.mumlar ?? binanceMumKaynagi();
  }

  /** Önizleme memo anahtarının kaynak etiketi (aynı sembol/aralık iki piyasada karışmaz). */
  private memoEtiketi(piyasa: KalipEki['piyasa']): 'spot' | 'mark' | 'perp' {
    return piyasa === 'usdm-perp' ? 'mark' : piyasa === 'usdm-perp-islem' ? 'perp' : 'spot';
  }

  /** S-P15-M: perp SON İŞLEM (mark okunmaz); `tazeMs` içinde değilse ya da okunamazsa null. */
  private async perpIslemCanliVarsa(sembol: string, simdi: number): Promise<CanliFiyat | null> {
    // S-P15-M2 (Ş2): ağırlık 20'lik `aggTrades` değil — ortak 1 sn bellekli, bütçeli `ticker/price` (ağırlık 2, üç sembol tek istek).
    const islem = await (this.o.perpIslemFiyati ?? perpSonIslemFiyati)(sembol, simdi).catch(() => null);
    const c: CanliFiyat | null = islem ? { sembol, fiyat: islem.fiyat, zamanMs: islem.zamanMs, kaynak: `${P15_KAYNAK_ONEKI}${islem.zamanMs}` } : null; // N2: P08 `perp-son-islem:<kimlik>`ten ayrı
    return canliTazeMi(c, simdi, this.o.tazeMs) ? c : null;
  }

  /**
   * P08-perp canlı fiyatı: borsanın son perp işlemi (dolum) + canlı mark (tetik, sıradaki funding anı);
   * ikisi de `tazeMs` içinde olmalı. `araBasMs` verilirse (tur içi karar) işlenmemiş dakikaların mark
   * aralığı da okunur — okunamazsa durum bilinmeden karar yok: 409.
   */
  private async perpCanliTaze(sembol: string, simdi: number, araBasMs: number | null): Promise<CanliFiyat> {
    const k = this.perp();
    const [islem, mark, aralik] = await Promise.all([
      k.sonIslem(sembol), k.mark(sembol), araBasMs === null ? Promise.resolve(null) : markAraligi(k, sembol, araBasMs, simdi),
    ]);
    const c: CanliFiyat | null = islem ? { sembol, fiyat: islem.fiyat, zamanMs: islem.zamanMs, kaynak: `perp-son-islem:${islem.kimlik}` } : null;
    const m: CanliFiyat | null = mark ? { sembol, fiyat: mark.fiyat, zamanMs: mark.zamanMs } : null;
    if (!canliTazeMi(c, simdi, this.o.tazeMs) || !canliTazeMi(m, simdi, this.o.tazeMs)) {
      throw new TrainHatasi('MARKET_OFFLINE', 'Live price is stale', { neden: 'CANLI_BAYAT', yasMs: c ? simdi - c.zamanMs : null, markYasMs: m ? simdi - m.zamanMs : null });
    }
    if (araBasMs !== null && !aralik) throw new TrainHatasi('MARKET_OFFLINE', 'Mark price candles are unavailable', { neden: 'MARK_MUMU_YOK', basMs: araBasMs });
    return { ...c!, mark: { fiyat: mark!.fiyat, zamanMs: mark!.zamanMs, sonrakiFundingMs: mark!.sonrakiFundingMs, ...(araBasMs !== null ? { aralik } : {}) } };
  }

  private async canliTaze(sembol: string, simdi: number, piyasa?: KalipEki['piyasa'], araBasMs: number | null = null): Promise<CanliFiyat> {
    if (piyasa === 'usdm-perp') return this.perpCanliTaze(sembol, simdi, araBasMs);
    if (piyasa === 'usdm-perp-islem') {
      // S-P15-M (d1 E1): yalnız son işlem; mark bayatlığı P15'i OFFLINE yapmaz.
      const c = await this.perpIslemCanliVarsa(sembol, simdi);
      if (!c) throw new TrainHatasi('MARKET_OFFLINE', 'Live price is stale', { neden: 'CANLI_BAYAT', piyasa });
      return c;
    }
    const c = await this.o.canli.son(sembol, simdi);
    if (!canliTazeMi(c, simdi, this.o.tazeMs)) {
      throw new TrainHatasi('MARKET_OFFLINE', 'Live price is stale', { yasMs: c ? simdi - c.zamanMs : null });
    }
    return c!;
  }

  /** Taze canlı ya da null (409 değil). `usdm-perp-islem` → perp son işlem; öteki piyasalar (P08 dahil) spot — eski davranış. */
  private async canliVarsa(sembol: string, simdi: number, piyasa?: KalipEki['piyasa']): Promise<CanliFiyat | null> {
    if (piyasa === 'usdm-perp-islem') return this.perpIslemCanliVarsa(sembol, simdi);
    if (!sembolTabani(sembol)) return null;
    const c = await this.o.canli.son(sembol, simdi);
    return canliTazeMi(c, simdi, this.o.tazeMs) ? c : null;
  }

  private canliSembol(o: OynanabilirDers, karar: unknown): string {
    const aday = o.kalip.canliSembol?.(o.ders.sabitler, karar) ?? (nesneMi(karar) && typeof karar.sembol === 'string' ? karar.sembol : undefined) ?? o.tanim.sembol;
    if (!aday || !sembolTabani(aday)) throw new TrainHatasi('INVALID_DECISION', 'Unknown symbol', { sembol: aday ?? null });
    return aday;
  }

  private async kilitle(tx: Tx, seferId: string, turId?: string): Promise<void> {
    await tx.$queryRaw`SELECT "id" FROM "SkTrainSefer" WHERE "id" = ${seferId} FOR UPDATE`;
    if (turId) await tx.$queryRaw`SELECT "id" FROM "SkTrainTur" WHERE "id" = ${turId} FOR UPDATE`;
  }

  private gorunum(t: SkTrainTur & { dolumlar: SkTrainDolum[] }, m: MotorDurumu): TurGorunumu<unknown, unknown> {
    return {
      kalip: t.kalip as TrainKalipId, durum: t.durum, sembol: t.sembol, aralik: t.aralik, karar: t.kararJson, durumVerisi: m.durumVerisi,
      acilisMumMs: t.acilisMumMs === null ? null : Number(t.acilisMumMs), sonIslenenMumMs: m.sonIslenenMumMs,
      dolumlar: [...t.dolumlar]
        .sort((a, b) => a.zaman.getTime() - b.zaman.getTime())
        .map((d) => ({ zamanMs: d.zaman.getTime(), fiyat: Number(d.fiyat), adet: Number(d.adet), yon: d.yon as KalipDolumu['yon'], ucretP1x: Number(d.ucretP1x), kaynak: d.kaynak })),
      oyuncuKarari: t.oyuncuKarari, kapandiMs: t.kapandi === null ? null : t.kapandi.getTime(),
    };
  }

  /**
   * Tur aç (§3.4 POST /sefer/:id/tur; oyuncu kararı). Sunucunun açtığı tur
   * (P02 sinyal bekleyişi, P03 çağrısı) `turAcSunucu`dan, `oyuncuKarari=false`.
   */
  async turAc(userId: string, seferId: string, govde: unknown, istemciAnahtari?: string): Promise<{ tur: TurDto; yeni: boolean }> {
    const g = TurAcGovdesiSemasi.safeParse(govde);
    if (!g.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid round body', { sorunlar: g.error.issues.map((i) => i.path.join('.')) });
    // X57: anlık kilit altında değiştiyse (eşzamanlı ikinci istek) yazım yok → sefer ve turlar TAZE okunup karar yeniden kurulur.
    // Her yeniden deneme araya giren bir yazımın sonucudur; tavan aşılırsa yine 500 değil, dürüst ret.
    for (let deneme = 1; ; deneme++) {
      try {
        return await this.turAcDene(userId, seferId, g, istemciAnahtari);
      } catch (e) {
        if (!(e instanceof AnlikDegistiHatasi)) throw e;
        if (deneme >= ANLIK_DENEME) throw new TrainHatasi('INVALID_DECISION', 'The campaign changed while deciding; try again', { neden: 'ESZAMANLI' });
      }
    }
  }

  private async turAcDene(userId: string, seferId: string, g: { data: TurAcGovdesi }, istemciAnahtari?: string): Promise<{ tur: TurDto; yeni: boolean }> {
    const sefer = await this.o.db.skTrainSefer.findFirst({ where: { id: seferId, userId } });
    if (!sefer) throw new HttpError(404, 'Campaign not found', undefined, 'CAMPAIGN_NOT_FOUND');
    const idemKey = istemciAnahtari ? `tur:${userId}:${istemciAnahtari}` : null;
    const o = sefer.durum === 'ACIK' ? this.oynanabilir(sefer.dersId) : null;
    if (o && o.ders.kalip === g.data.kalip && o.kalip.istemciTurAc) {
      // TS-K uç bağı: kalıp oyuncu gövdesini iç karara çevirir (sunucu bağlamı eklenir) ya da 400.
      const onceki = idemKey ? await this.o.db.skTrainTur.findUnique({ where: { idemKey }, include: { dolumlar: true } }) : null;
      if (onceki) return { tur: this.dto(onceki), yeni: false };
      const tekAcikTur = o.kalip.tekAcikTur?.(sefer.dersId) ?? null;
      if (tekAcikTur) await tekAcikTurKapisi(this.o.db, sefer.id, tekAcikTur); // hızlı ret: mum okunmadan (kilit içinde yeniden)
      const gozlem: { turlar: SeferTuru[] | null } = { turlar: null };
      const e = await o.kalip.istemciTurAc(this.istemciBaglami(o, sefer, g.data.karar, istemciAnahtari ?? null, gozlem));
      const anlikKapisi = this.anlikKapisi(o, sefer.id, gozlem.turlar);
      if (e.eylem === 'karar') {
        // Blok 541-c: `e.karar` sunucunun kurduğu iç karardır (bağlam ölçüldü) → `istemciKarari` süzgeci uygulanmaz.
        const tur = await this.kararVerIc(userId, e.turId, e.karar, { oyuncu: true, icKarar: true, anlikKapisi });
        return { tur, yeni: false };
      }
      return this.turAcIc({ sefer, kalipId: g.data.kalip, karar: e.karar, idemKey: e.idemKey ?? idemKey, oyuncuKarari: e.oyuncuKarari ?? true, sinyalId: null, tekAcikTur, anlikKapisi });
    }
    return this.turAcIc({ sefer, kalipId: g.data.kalip, karar: g.data.karar, idemKey, oyuncuKarari: true, sinyalId: null });
  }

  /** Uç bağlamı: sunucunun ölçtüğü veri (kapanmış mum, defter, bakiye, sefer turları). İstemci bunları veremez. */
  /** X57: kilit altında sefer turları — `istemciBaglami.turlar` ile aynı şekil (anlık imzası iki yerde aynı girdiden). */
  private async seferTurlari(db: Pick<Tx, 'skTrainTur'>, seferId: string): Promise<SeferTuru[]> {
    return (await db.skTrainTur.findMany({ where: { seferId }, orderBy: { sira: 'asc' } })).map((t) => ({
      id: t.id, sira: t.sira, durum: t.durum, sembol: t.sembol, oyuncuKarari: t.oyuncuKarari, durumVerisi: motorOku(t.sonucJson).durumVerisi,
    }));
  }

  /** X57: `istemciTurAc`ın gördüğü anlık değiştiyse (kilit altında ölçülür) `AnlikDegistiHatasi` — çağıran tazeden kurar. */
  private anlikKapisi(o: OynanabilirDers, seferId: string, gorulen: SeferTuru[] | null): ((tx: Tx) => Promise<void>) | undefined {
    const imza = o.kalip.anlikImzasi;
    if (!imza || gorulen === null) return undefined;
    const beklenen = imza(gorulen);
    return async (tx) => {
      if (imza(await this.seferTurlari(tx, seferId)) !== beklenen) throw new AnlikDegistiHatasi('anlık imzası');
    };
  }

  private istemciBaglami(o: OynanabilirDers, sefer: SkTrainSefer, karar: Record<string, unknown>, anahtar: string | null, gozlem?: { turlar: SeferTuru[] | null }): IstemciTurBaglami {
    const simdi = this.o.saat();
    // P08-perp: ATR bağlamı da MARK mumlarından (tetik ve uyarı aynı fiyatla ölçülür).
    const kaynak = this.baglamMumKaynagi(o.kalip.piyasa);
    return {
      dersId: o.ders.id, seferId: sefer.id, sabitler: o.ders.sabitler, karar, simdiMs: simdi, bakiyeP1x: Number(sefer.bakiyeP1x), hedefTur: sefer.hedefTur, bitenTur: sefer.bitenTur, anahtar,
      // P09 tur hızı: kilit, önizlemeyle AYNI memodan okur (aynı `sonHazirMumMs` sınırında kapanmış mumlar aynıdır; önizleme
      // aynı `n`i ister) → oyuncu önizlemeyi görüp kilitlediğinde Binance'e yeni istek yok. Memo yoksa `sonKapanmisMumlar` aynen.
      kapanmisMumlar: (sembol, aralik, n, kisaGecmis) => this.onizlemeMumlari(sembol, aralik, n, simdi, kaynak, this.memoEtiketi(o.kalip.piyasa), kisaGecmis),
      olusanMum: async (sembol, aralik) => {
        const ms = aralikMs(aralik);
        if (ms === null) return null;
        const bas = Math.floor(simdi / ms) * ms;
        const r = await kaynak.getir(sembol, aralik, bas, 1);
        const m = r?.[0];
        return m && m.openTime === bas && m.closeTime >= simdi ? m : null;
      },
      farkMumlari: (sembol, aralik, basMs, n) => this.fark().oku(sembol, aralik, basMs, n, simdi),
      derinlik: this.o.derinlik ?? ((sembol, limit, sc) => derinlikAl(sembol, limit, sc)),
      rastgele: this.o.rastgele ?? Math.random,
      turlar: async () => {
        const turlar = await this.seferTurlari(this.o.db, sefer.id);
        if (gozlem) gozlem.turlar = turlar; // X57: anlık imzası bu okumadan
        return turlar;
      },
    };
  }

  /** Sunucunun açtığı tur (oyuncu yokken; KARAR 5). `idemKey` zorunlu (aynı olay iki tur doğurmaz). */
  async turAcSunucu(g: { seferId: string; karar: unknown; idemKey: string; sinyalId?: string | null }): Promise<{ tur: TurDto; yeni: boolean }> {
    const sefer = await this.o.db.skTrainSefer.findUniqueOrThrow({ where: { id: g.seferId } });
    const o = this.oynanabilir(sefer.dersId);
    return this.turAcIc({ sefer, kalipId: o?.ders.kalip ?? '', karar: g.karar, idemKey: g.idemKey, oyuncuKarari: false, sinyalId: g.sinyalId ?? null });
  }

  private async turAcIc(g: { sefer: SkTrainSefer; kalipId: string; karar: unknown; idemKey: string | null; oyuncuKarari: boolean; sinyalId: string | null; tekAcikTur?: string | null; anlikKapisi?: (tx: Tx) => Promise<void> }): Promise<{ tur: TurDto; yeni: boolean }> {
    const { sefer } = g;
    const simdi = this.o.saat();
    const tekrar = async () => {
      if (!g.idemKey) return null;
      const t = await this.o.db.skTrainTur.findUnique({ where: { idemKey: g.idemKey }, include: { dolumlar: true } });
      return t ? { tur: this.dto(t), yeni: false } : null;
    };
    const onceki = await tekrar();
    if (onceki) return onceki; // ikiz: aynı idemKey → ilk tur, yan etki yok
    if (sefer.durum !== 'ACIK') throw new TrainHatasi('CAMPAIGN_CLOSED', 'Campaign is closed', { durum: sefer.durum });
    const o = this.oynanabilir(sefer.dersId);
    if (!o) throw new TrainHatasi('CAMPAIGN_CLOSED', 'Lesson is not playable', { neden: 'ders-oynanamaz' });
    if (g.kalipId !== o.ders.kalip) throw new TrainHatasi('INVALID_DECISION', 'Wrong round kind for this lesson', { kalip: o.ders.kalip });
    const sabitler = o.ders.sabitler;
    const karar = o.kalip.dogrula(sabitler, g.karar);
    if (!nesneMi(karar)) throw new RangeError('train: kalıbın kararı düz nesne olmalı (kararJson)');
    const canli = o.kalip.canliFiyatGerekir ? await this.canliTaze(this.canliSembol(o, karar), simdi, o.kalip.piyasa) : null;

    try {
      const turId = await this.o.db.$transaction(async (tx) => {
        await this.kilitle(tx, sefer.id);
        const s = await tx.skTrainSefer.findUniqueOrThrow({ where: { id: sefer.id } });
        if (s.durum !== 'ACIK') throw new TrainHatasi('CAMPAIGN_CLOSED', 'Campaign is closed', { durum: s.durum });
        if (g.idemKey && (await tx.skTrainTur.findUnique({ where: { idemKey: g.idemKey }, select: { id: true } }))) return null; // aynı anahtar ikizi kilidi bekledi: ilk tur döner
        if (g.tekAcikTur) await tekAcikTurKapisi(tx, s.id, g.tekAcikTur); // Y3: kapı kilit İÇİNDE (birincinin turu görünür)
        if (g.anlikKapisi) await g.anlikKapisi(tx); // X57: istemciTurAc'ın anlığı kilit altında hâlâ geçerli mi
        const acik = await tx.skTrainTur.count({ where: { seferId: s.id, durum: { in: ACIK_DURUMLAR } } });
        if (s.hedefTur !== null && s.bitenTur + acik >= s.hedefTur) throw new TrainHatasi('CAMPAIGN_CLOSED', 'Campaign has all its rounds', { neden: 'hedef-tur', hedefTur: s.hedefTur });
        const son = await tx.skTrainTur.aggregate({ where: { seferId: s.id }, _max: { sira: true } });
        const sira = (son._max.sira ?? 0) + 1;
        const acilis = o.kalip.ac(sabitler, karar, canli);
        if (acilis.durum !== 'ACIK' && acilis.durum !== 'BEKLIYOR') throw new RangeError(`train: açılış durumu ${String(acilis.durum)}`);
        if (acilis.aralik !== '-' && aralikMs(acilis.aralik) === null) throw new RangeError(`train: açılış aralığı ${acilis.aralik}`);
        const dolumlar = acilis.dolumlar.map(dolumDogrula);
        const motor: MotorDurumu = { durumVerisi: jsonKopya(acilis.durumVerisi), sonIslenenMumMs: null, acilisAniMs: simdi, sabitler: jsonKopya(sabitler) };
        const t = await tx.skTrainTur.create({
          data: {
            seferId: s.id, userId: s.userId, sira, kalip: o.ders.kalip, durum: acilis.durum, sembol: acilis.sembol, aralik: acilis.aralik,
            kararJson: {}, // gerçek değer hemen aşağıda ham SQL ile (B1 · kayıpsız)
            ucretP1x: BigInt(dolumlar.reduce((a, d) => a + d.ucretP1x, 0)), oyuncuKarari: g.oyuncuKarari,
            kararAni: g.oyuncuKarari ? new Date(simdi) : null, sinyalId: g.sinyalId, idemKey: g.idemKey ?? `tur:${s.id}:${sira}`,
            olusturuldu: new Date(simdi),
            dolumlar: { create: dolumlar.map(dolumVerisi) },
          },
        });
        await jsonbYaz(tx, t.id, { karar: jsonKopya(karar), sonuc: sonucNesnesi(motor, null) });
        return t.id;
      });
      if (turId === null) return (await tekrar())!;
      const t = await this.o.db.skTrainTur.findUniqueOrThrow({ where: { id: turId }, include: { dolumlar: true } });
      return { tur: this.dto(t), yeni: true };
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        const t = await tekrar(); // eşzamanlı aynı idemKey
        if (t) return t;
      }
      throw error;
    }
  }

  /** POST /tur/:id/karar — açık tur içindeki oyuncu kararı (P02 giriş, P03 çağrı, P06 durdurma). */
  async kararVer(userId: string, turId: string, govde: unknown): Promise<TurDto> {
    const g = KararGovdesiSemasi.safeParse(govde);
    if (!g.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid decision body');
    return this.kararVerIc(userId, turId, g.data.karar, { oyuncu: true });
  }

  /**
   * S-P15-M (P15-PLAN d1 §3 ders 10 b): sunucunun iç kararı — oyuncu yokken (P15 seçimsiz çağrının donmuş
   * akış rozeti). `turAcSunucu` eşi; motorun kilit yolu (`kararVerIc`) aynen: süzgeç yok, oyuncu kararı
   * sayılmaz, `kararSonrasi` yok. Kalıbın `kararVer`'i iç kararı kendisi doğrular.
   */
  async kararVerSunucu(turId: string, karar: unknown): Promise<TurDto> {
    return this.kararVerIc(null, turId, karar, { oyuncu: false, icKarar: true });
  }

  /**
   * Tur içi karar. `oyuncu`: oyuncunun kararı (kalıbın `istemciKarari` süzgeci
   * uygulanır, tur oyuncu kararı sayılır, ardından `kararSonrasi`); değilse
   * aynı isteğin SUNUCU devamı (P07 dolumu: oyuncu kilitledi, sunucu gerçek
   * defterle doldurur) — süzgeç/bayrak/sonrası yok; kapatan yine OYUNCU
   * (oyuncu yanıtı bu istekte görür → zil satırı yazılmaz, ikizle aynı).
   * `icKarar`: gövde istemciden değil `istemciTurAc`ın kurduğu iç karardan gelir
   * (P04 açık tura bölge ekler) — süzgeç atlanır, öteki oyuncu adımları aynen.
   */
  private async kararVerIc(userId: string | null, turId: string, kararGovdesi: unknown, ayar: { oyuncu: boolean; icKarar?: true; anlikKapisi?: (tx: Tx) => Promise<void> }): Promise<TurDto> {
    const t0 = await this.o.db.skTrainTur.findFirst({ where: userId === null ? { id: turId } : { id: turId, userId } });
    if (!t0) throw new HttpError(404, 'Round not found', undefined, 'ROUND_NOT_FOUND');
    // X58 (DENETIM-INIS-X57 N1): iç karar `istemciTurAc`ın anlığından geldiyse (kapı tanımlı) tur o okumadan sonra kapanmış
    // demektir → 409 ROUND_CLOSED değil, istek taze okumayla baştan kurulur. Kilit altındaki aynı durumu imza yakalar (tur durumu imzada).
    const kapaliTur = (durum: string) =>
      ayar.anlikKapisi ? new AnlikDegistiHatasi('tur kapandı') : new TrainHatasi('ROUND_CLOSED', 'Round is closed', { durum });
    if (TERMINAL_TUR_DURUMLARI.has(t0.durum)) throw kapaliTur(t0.durum);
    const kalip = this.kalip(t0.kalip);
    if (!kalip?.kararVer) throw new TrainHatasi('INVALID_DECISION', 'This round takes no in-round decision');
    const karar = ayar.oyuncu && !ayar.icKarar && kalip.istemciKarari ? kalip.istemciKarari(kararGovdesi) : kararGovdesi;
    let araBasMs: number | null = null;
    if (ayar.oyuncu && kalip.kararOncesiMumlar) {
      await this.kararOncesiIsle(t0, kalip);
      const t1 = await this.o.db.skTrainTur.findUniqueOrThrow({ where: { id: t0.id } });
      if (TERMINAL_TUR_DURUMLARI.has(t1.durum)) throw kapaliTur(t1.durum);
      if (kalip.piyasa === 'usdm-perp') araBasMs = this.siradaki(t1.aralik, motorOku(t1.sonucJson));
    }
    let simdi = this.o.saat();
    const k = kalip.kararCanliFiyatGerekir;
    const gerekir = k === undefined ? kalip.canliFiyatGerekir : typeof k === 'function' ? k(karar) : k;
    // B2: gerekmiyorsa bayat fiyat 409 değildir — taze varsa verilir, yoksa null.
    const canli = gerekir ? await this.canliTaze(t0.sembol, simdi, kalip.piyasa, araBasMs) : await this.canliVarsa(t0.sembol, simdi, kalip.piyasa);

    const sonuc = await this.o.db.$transaction(async (tx) => {
      await this.kilitle(tx, t0.seferId, t0.id);
      if (ayar.anlikKapisi) await ayar.anlikKapisi(tx); // X57: istemciTurAc'ın anlığı kilit altında hâlâ geçerli mi
      // S-P12-0 (d1 E3): dersin bayrağı açıksa karar anı kilit ALINDIKTAN sonra (hattın son tiki < simdi; KARAR 42 a).
      if (kalip.kararAniKilitte) {
        const { dersId } = await tx.skTrainSefer.findUniqueOrThrow({ where: { id: t0.seferId }, select: { dersId: true } });
        if (kalip.kararAniKilitte(dersId)) simdi = this.o.saat();
      }
      const t = await tx.skTrainTur.findUniqueOrThrow({ where: { id: t0.id }, include: { dolumlar: true } });
      if (TERMINAL_TUR_DURUMLARI.has(t.durum)) throw new TrainHatasi('ROUND_CLOSED', 'Round is closed', { durum: t.durum });
      // 4a: uykudaki tura yeni öğe → imleç bu yazımla hattın ulaşacağı yere atlar (aradaki mumlar işlenmez).
      const m = this.uyanik(t, motorOku(t.sonucJson), simdi);
      const b = birikimBaslat(t, m);
      adimEkle(b, kalip.kararVer!(m.sabitler, this.gorunum(t, m), karar, canli, simdi));
      if (kalip.turYeri) {
        // Blok 517 A3: yer kilit ALTINDA, adım sonrası, yazım öncesi (iki çağrı aynı yeri alamaz).
        const kardes = await tx.skTrainTur.findMany({ where: { seferId: t.seferId, kalip: t.kalip, NOT: { id: t.id } }, orderBy: { sira: 'asc' }, select: { sonucJson: true } });
        const k = { boyu: kalip.turYeri.boyu(m.sabitler), sayildiMi: kalip.turYeri.sayildiMi };
        b.motor.durumVerisi = turYeriAta(k, m.durumVerisi, b.motor.durumVerisi, kardes.map((x) => motorOku(x.sonucJson).durumVerisi));
      }
      const r = await this.yaz(tx, t, b, 'OYUNCU', simdi);
      if (ayar.oyuncu && !t.oyuncuKarari) {
        await tx.skTrainTur.update({ where: { id: t.id }, data: { oyuncuKarari: true, kararAni: new Date(simdi) } });
      }
      return r;
    });
    if (ayar.oyuncu && t0.sinyalId) await this.o.pushIptal(t0.userId, `sinyal:${t0.sinyalId}`); // 14c: oyuncu harekete geçti
    // Blok 533 · KARAR 138: sunucunun açtığı P03 çağrısı / P05 işareti — aynı iptal.
    else if (ayar.oyuncu && !t0.oyuncuKarari) await this.o.pushIptal(t0.userId, turOlayiAnahtari(t0.id));
    await this.sonrasi(sonuc, simdi);
    if (ayar.oyuncu && kalip.kararSonrasi && !sonuc.terminal) {
      const t2 = await this.o.db.skTrainTur.findUniqueOrThrow({ where: { id: turId } });
      const m2 = motorOku(t2.sonucJson);
      await kalip.kararSonrasi({
        turId, sabitler: m2.sabitler, durum: t2.durum, durumVerisi: m2.durumVerisi, saat: this.o.saat,
        uyu: this.o.uyu ?? ((ms) => new Promise((r) => setTimeout(r, ms))),
        derinlik: this.o.derinlik ?? ((sembol, limit, sc) => derinlikAl(sembol, limit, sc)),
        sunucuKarari: async (k2) => {
          await this.kararVerIc(null, turId, k2, { oyuncu: false });
        },
        voidEt: async (neden, ayrinti) => {
          await this.voidEt(turId, neden, ayrinti, new Date(this.o.saat()));
        },
      });
    }
    return this.dto(await this.o.db.skTrainTur.findUniqueOrThrow({ where: { id: turId }, include: { dolumlar: true } }));
  }

  /**
   * Karar öncesi (P08): turun imlecinden sonra KAPANMIŞ mumlar sırayla işlenir
   * (oyuncu yokken çizgiye değdiyse tur kapanır → karar ROUND_CLOSED). Kaynak
   * eksiksiz veremezse karar verilmez: 409 MARKET_OFFLINE (durum bilinmeden yok).
   */
  private async kararOncesiIsle(t0: SkTrainTur, kalip: KayitliKalip): Promise<void> {
    if (aralikMs(t0.aralik) === null || ornekAraligiMi(t0.aralik)) return;
    if (kalip.piyasa === 'usdm-perp') return this.perpOncesiIsle(t0, kalip);
    const simdi = this.o.saat();
    const m = this.uyanik(t0, motorOku(t0.sonucJson), simdi); // 4a: uykudaki tur → bas > son, mum istenmez
    const bas = this.siradaki(t0.aralik, m);
    const son = sonHazirMumMs(t0.aralik, simdi);
    if (bas > son) return;
    const r = await kapanmisMumAraligi(this.o.mumlar ?? binanceMumKaynagi(), t0.sembol, t0.aralik, bas, son, simdi);
    if (r.eksikMs !== null) throw new TrainHatasi('MARKET_OFFLINE', 'Candles before the decision are unavailable', { neden: 'MUM_EKSIK', eksikMs: r.eksikMs });
    await this.mumlariIsle(t0.id, r.mumlar, new Date(simdi));
  }

  /**
   * P08-perp karar öncesi: kapanmış 1m MARK mumları + geçmiş funding anları (gerçek kayıt) sırayla
   * işlenir (`perpGirdisi`, hatla aynı yol). Mum ya da kayıt eksikse ya da funding kaydı henüz
   * yayımlanmadıysa karar verilmez: 409 MARKET_OFFLINE (durum bilinmeden yok; KARAR 33 bekle).
   */
  private async perpOncesiIsle(t0: SkTrainTur, kalip: KayitliKalip): Promise<void> {
    const simdi = this.o.saat();
    for (let adim = 0; adim < PERP_ONCESI_ADIM; adim++) {
      const t = await this.o.db.skTrainTur.findUniqueOrThrow({ where: { id: t0.id } });
      if (TERMINAL_TUR_DURUMLARI.has(t.durum)) return;
      const m = motorOku(t.sonucJson);
      const olayMs = kalip.siradakiOlayMs ? kalip.siradakiOlayMs(m.sabitler, m.durumVerisi) : null;
      const g = await perpGirdisi(this.perp(), t.sembol, this.siradaki(t.aralik, m), olayMs, simdi);
      if (g.girdi.length > 0) await this.mumlariIsle(t.id, g.girdi, new Date(simdi));
      if (g.eksikMs !== null) throw new TrainHatasi('MARKET_OFFLINE', 'Candles before the decision are unavailable', { neden: 'MUM_EKSIK', eksikMs: g.eksikMs });
      if (g.fundingBekliyorMs !== null) throw new TrainHatasi('MARKET_OFFLINE', 'Funding record is pending', { neden: 'FUNDING_BEKLIYOR', fundingMs: g.fundingBekliyorMs });
      if (g.girdi.length === 0 || !g.girdi.some((x) => (x as { olay?: unknown }).olay === 'funding')) return;
    }
    throw new TrainHatasi('MARKET_OFFLINE', 'Too much unprocessed history before the decision', { neden: 'GECMIS_COK' });
  }

  /** DTO + kalıbın görünür durumu (B9). */
  private dto(t: TurSatiri): TurDto {
    return turDtoTemiz(t, undefined, this.gorunurDurum(t));
  }

  private gorunurDurum(t: SkTrainTur, canli?: CanliFiyat | null): Record<string, unknown> | null {
    const kalip = this.kalip(t.kalip);
    if (!kalip?.gorunurDurum) return null;
    try {
      const m = this.uyanik(t, motorOku(t.sonucJson), this.o.saat()); // 4a d1 Z1: uykudaki tur bayat imleç göstermez
      const g = kalip.gorunurDurum(m.sabitler, this.gorunum({ ...t, dolumlar: [] }, m), canli);
      // X56: kalıbın kapanış olayı görünür durumun `olay`ı (alanı taşıyan kalıpta; P04 `bolgeler[].olay` rolü).
      if (g && kalip.kapanisOlayi && 'olay' in g) return { ...g, olay: kalip.kapanisOlayi(m.sabitler, kapanisGorunumu(t, m)) };
      return g;
    } catch (error) {
      logger.warn('sk.train.gorunur_durum_failed', { turId: t.id, error: String((error as Error)?.message ?? error) });
      return null;
    }
  }

  // ── Hat (worker) ────────────────────────────────────────────────────────

  /**
   * Sıradaki girdinin alt sınırı. Mum: imleç + aralık; ilk mum açılışı İÇEREN
   * mum. Örnek akışı (`1s`): kanıt kapsamı + 1 ms; ilk kapsam açılıştan
   * `tazeMs` önce (giriş örneği o kadar eski olabilir; kalıp girişten öncekini
   * kendisi eler).
   */
  private siradaki(aralik: string, m: MotorDurumu): number {
    if (ornekAraligiMi(aralik)) return (m.sonIslenenMumMs ?? m.acilisAniMs - this.o.tazeMs) + 1;
    const ms = aralikMs(aralik)!;
    // İmleç bir örnekte (olay saatli kalıp) durabilir: sıradaki mum, imleçten SONRA açılan ilk mumdur.
    return m.sonIslenenMumMs !== null ? Math.floor(m.sonIslenenMumMs / ms) * ms + ms : ilkMumMs(aralik, m.acilisAniMs);
  }

  /** Açık (BEKLIYOR/ACIK) turlar + sıradaki mumları. */
  async acikTurlar(): Promise<HatTuru[]> {
    const satirlar = await this.o.db.skTrainTur.findMany({
      where: { durum: { in: ACIK_DURUMLAR } },
      select: { id: true, sembol: true, aralik: true, kalip: true, sonucJson: true },
    });
    const out: HatTuru[] = [];
    for (const t of satirlar) {
      if (aralikMs(t.aralik) === null) continue;
      try {
        const m = motorOku(t.sonucJson);
        const kalip = this.kalip(t.kalip);
        out.push({
          id: t.id, sembol: t.sembol, aralik: t.aralik, siradakiMumMs: this.siradaki(t.aralik, m),
          ornekKaynagi: kalip?.ornekKaynagi ?? 'canli', olayMs: kalip?.siradakiOlayMs ? kalip.siradakiOlayMs(m.sabitler, m.durumVerisi) : null,
          ...(kalip?.piyasa ? { piyasa: kalip.piyasa } : {}),
          ...(this.uyuyorMu(t, m) ? { uykuda: true as const } : {}),
        });
      } catch (error) {
        logger.error('sk.train.tur_ic_durum_yok', { turId: t.id, error: String((error as Error)?.message ?? error) });
      }
    }
    // S-P12-0 (d1 E1 · K5): izlemeler hatta AYRI grupla girer (`izleme: true` → `sembol|1s|islem|izleme`); kanıt yalnız işlem kaydı.
    const izlemeler = await this.o.db.skTrainIzleme.findMany({ where: { durum: 'IZLENIYOR' }, select: { id: true, sembol: true, sonIslenenMs: true } });
    for (const z of izlemeler) {
      out.push({ id: z.id, sembol: z.sembol, aralik: ORNEK_ARALIGI, siradakiMumMs: Number(z.sonIslenenMs) + 1, ornekKaynagi: 'islem', izleme: true });
    }
    return out;
  }

  /**
   * S-P12-0 · izleme yolu (hat, `HatServisi.izlemeIsle`): imleçten sonraki işlem kanıtı saf `izlemeAdimi`ne gider.
   * Değmediyse imleç ilerler (koşullu: çözülmüş ya da başka işleyicinin ilerlettiği satır değişmez). Değdiyse
   * `izlemeCoz` (tek geçiş + kilit altında yeniden karne). Tur ve sefer DEĞİŞMEZ.
   */
  async izlemeIsle(izlemeId: string, ornekler: readonly Mum[], an: Date, secenek: MumIsleSecenegi = {}): Promise<void> {
    const simdi = an.getTime();
    const z = await this.o.db.skTrainIzleme.findUnique({ where: { id: izlemeId } });
    if (!z || z.durum !== 'IZLENIYOR') return;
    const imlec = Number(z.sonIslenenMs);
    const yeni = ornekler.filter((o) => o.openTime > imlec && o.closeTime < simdi);
    const a = izlemeAdimi({ tp: z.tp.toNumber(), sl: z.sl.toNumber(), t1Ms: Number(z.t1Ms) }, yeni);
    if (a === 'devam') {
      const son = Math.max(imlec, secenek.kapsamSonuMs ?? imlec, ...yeni.map((o) => o.openTime));
      if (son > imlec) {
        await this.o.db.skTrainIzleme.updateMany({ where: { id: z.id, durum: 'IZLENIYOR', sonIslenenMs: z.sonIslenenMs }, data: { sonIslenenMs: BigInt(son) } });
      }
      return;
    }
    await this.izlemeCoz(z, a.sonra, a.sonraMs);
  }

  /** S-P12-0 · izleme kanıtı alınamadı (hattın kopuş kuralı, S6 · KARAR 33): `sonra = VOID`; tur ve sefer değişmez. */
  async izlemeVoidEt(izlemeId: string, neden: string, ayrinti: Record<string, unknown>, an: Date): Promise<void> {
    const z = await this.o.db.skTrainIzleme.findUnique({ where: { id: izlemeId } });
    if (!z || z.durum !== 'IZLENIYOR') return;
    logger.warn('sk.train.izleme_void', { izlemeId, turId: z.turId, neden, ...ayrinti });
    await this.izlemeCoz(z, 'VOID', an.getTime());
  }

  /**
   * S-P12-0 · tek geçiş + yeniden karne (d1 E1 · K2 · KARAR 32 a / 148): SEFER KİLİDİ altında `IZLENIYOR` satırı koşullu
   * çözülür (ikinci işleyici 0 satır, no-op). Sefer bittiyse karne aynı işlemde yeniden yazılır — kilit sırayla alındığı
   * için aynı seferde aynı anda çözülen iki izlemeden SONRAKİ yazım ikisini de görür. Ödül/seri/push kancası YOK:
   * `sonrasi` · `seferSonu` · `enIyiKarneyiYaz` · `odulYaz` bu yoldan çağrılmaz (nöbet).
   */
  private async izlemeCoz(z: { id: string; turId: string; seferId: string; sonIslenenMs: bigint }, sonra: IzlemeSonrasi, sonraMs: number): Promise<boolean> {
    return this.o.db.$transaction(async (tx) => {
      await this.kilitle(tx, z.seferId);
      const r = await tx.skTrainIzleme.updateMany({
        where: { id: z.id, durum: 'IZLENIYOR' },
        data: { durum: sonra, sonra, sonraMs: BigInt(sonraMs), sonIslenenMs: BigInt(Math.max(Number(z.sonIslenenMs), sonraMs)) },
      });
      if (r.count !== 1) return false;
      const sefer = await tx.skTrainSefer.findUniqueOrThrow({ where: { id: z.seferId } });
      if (sefer.durum === 'BITTI' || sefer.durum === 'IFLAS' || sefer.durum === 'SURESI_DOLDU') {
        const t = await tx.skTrainTur.findUniqueOrThrow({ where: { id: z.turId } });
        await this.karneYaz(tx, t, sefer, sefer.durum);
      }
      return true;
    });
  }

  /**
   * Kapanmış mumları / örnekleri işle (ikiz `mumlariIsle`). Yalnız
   * `closeTime < şimdi` olan VE bu tura daha önce verilmemiş girdiler,
   * eskiden yeniye (aynı ms'de gerçek sıra) TEK TEK kalıba gider. Terminal tur
   * no-op. Kalıp bir mum için işlem kaydı isterse (`islemKaydiGerekir`) o mum
   * yerine aggTrades örnekleri verilir — HTTP işlem DIŞINDA alınır (satır
   * kilidi beklemez); alınamazsa `IslemKaydiYok` (hat: deneme, sonra VOID).
   * `kapsamSonuMs` (örnek akışı): tur kapanmadıysa imleç oraya ilerler.
   */
  async mumlariIsle(turId: string, mumlar: readonly Mum[], an: Date, secenek: MumIsleSecenegi = {}): Promise<SkTrainTur> {
    const simdi = an.getTime();
    const t0 = await this.o.db.skTrainTur.findUniqueOrThrow({ where: { id: turId } });
    if (TERMINAL_TUR_DURUMLARI.has(t0.durum)) return t0;
    const kalip = this.kalip(t0.kalip);
    if (!kalip) throw new RangeError(`train: kalıp yok: ${t0.kalip}`);
    let girdi = [...mumlar].sort(kanitSirasi);
    for (;;) {
      const r = await this.isle(t0, kalip, girdi, simdi, secenek.kapsamSonuMs ?? null, null);
      if (r.yazim) await this.sonrasi(r.yazim, simdi);
      if (!r.bekleyen || r.yazim?.terminal) break;
      const x = r.bekleyen;
      const kayit = await this.o.islemKaydi.getir(t0.sembol, x.openTime, x.closeTime, ISLEM_KAYDI_SAYFA_TAVANI);
      if (!kayit || kayit.tamamMs < x.closeTime) throw new IslemKaydiYok(x);
      const r2 = await this.isle(t0, kalip, kayit.ornekler, simdi, null, x);
      if (r2.yazim) await this.sonrasi(r2.yazim, simdi);
      if (!r2.yazim || r2.yazim.terminal) break;
      girdi = girdi.filter((m) => m.openTime > x.openTime);
    }
    return this.o.db.skTrainTur.findUniqueOrThrow({ where: { id: turId } });
  }

  /**
   * Tek işlem: girdileri sırayla ver. `yerine` verilmişse girdi o mumun işlem
   * kaydıdır: mum hâlâ sıradaki değilse (başka işlem ilerletti) dokunulmaz;
   * tur kapanmazsa imleç o mumun açılışına gelir (mum tüketildi).
   */
  private async isle(
    t0: SkTrainTur, kalip: KayitliKalip, girdi: readonly Mum[], simdi: number, kapsamSonu: number | null, yerine: Mum | null,
  ): Promise<{ yazim: Yazim | null; bekleyen: Mum | null }> {
    return this.o.db.$transaction(async (tx) => {
      await this.kilitle(tx, t0.seferId, t0.id);
      const t = await tx.skTrainTur.findUniqueOrThrow({ where: { id: t0.id }, include: { dolumlar: true } });
      if (TERMINAL_TUR_DURUMLARI.has(t.durum)) return { yazim: null, bekleyen: null };
      const m = motorOku(t.sonucJson);
      const siradaki = this.siradaki(t.aralik, m);
      const b = birikimBaslat(t, m);
      const gor = this.gorunum(t, m);
      const anlik = (): TurGorunumu<unknown, unknown> => ({
        ...gor, durum: b.durum, durumVerisi: b.motor.durumVerisi, acilisMumMs: b.acilisMumMs, sonIslenenMumMs: b.motor.sonIslenenMumMs, dolumlar: [...gor.dolumlar, ...b.dolumlar],
      });
      let bekleyen: Mum | null = null;
      let degisti = false;
      if (yerine) {
        if (yerine.openTime !== siradaki) return { yazim: null, bekleyen: null };
        b.acilisMumMs ??= yerine.openTime;
        const ornekler = girdi.filter((o) => o.openTime >= yerine.openTime && o.openTime <= yerine.closeTime).sort(kanitSirasi);
        for (const o of ornekler) {
          adimEkle(b, kalip.ilerlet(m.sabitler, anlik(), [o]), o.openTime);
          if (b.terminal) break;
        }
        if (!b.terminal) b.motor = { ...b.motor, sonIslenenMumMs: yerine.openTime };
        degisti = true;
      } else {
        // Mumlar TEK TEK verilir: canlıda her sınırda bir mum gelir, geri dolum
        // aynı yoldan geçer (sonuç aynı) ve kapanış mumu kesin olur.
        const alt = m.sonIslenenMumMs !== null ? m.sonIslenenMumMs + 1 : siradaki;
        const yeni = girdi.filter((x) => x.closeTime < simdi && x.openTime >= alt);
        for (const x of yeni) {
          if (!ornekMi(x) && kalip.islemKaydiGerekir?.(m.sabitler, anlik(), x)) {
            bekleyen = x;
            break;
          }
          adimEkle(b, kalip.ilerlet(m.sabitler, anlik(), [x]), x.openTime);
          degisti = true;
          if (b.terminal) break;
        }
        if (!b.terminal && !bekleyen && kapsamSonu !== null && kapsamSonu > (b.motor.sonIslenenMumMs ?? alt - 1)) {
          b.motor = { ...b.motor, sonIslenenMumMs: kapsamSonu };
          degisti = true;
        }
      }
      if (!degisti) return { yazim: null, bekleyen };
      return { yazim: await this.yaz(tx, t, b, 'SUNUCU', simdi), bekleyen };
    });
  }

  /**
   * Gerçek veri alınamadı (§3.7 · KARAR 33): VOID, kayıt kalır, bakiye/seri/ödül yok; zil. Terminal tur no-op.
   * KARAR 140: kalıbın `kismiVoid`i önce sorulur — yalnız kaydı eksik parça VOID, imleç boşluğu geçer
   * (bellek ikizi `BellekTurMotoru.voidEt` ile aynı yol); null ise bütün tur VOID.
   */
  async voidEt(turId: string, neden: string, ayrinti: Record<string, unknown>, an: Date): Promise<SkTrainTur> {
    const simdi = an.getTime();
    const t0 = await this.o.db.skTrainTur.findUniqueOrThrow({ where: { id: turId } });
    if (TERMINAL_TUR_DURUMLARI.has(t0.durum)) return t0;
    const sonuc = await this.o.db.$transaction(async (tx) => {
      await this.kilitle(tx, t0.seferId, t0.id);
      const t = await tx.skTrainTur.findUniqueOrThrow({ where: { id: turId }, include: { dolumlar: true } });
      if (TERMINAL_TUR_DURUMLARI.has(t.durum)) return null;
      const m = motorOku(t.sonucJson);
      const b = birikimBaslat(t, m);
      const k = this.kalip(t.kalip)?.kismiVoid?.(m.sabitler, this.gorunum(t, m), neden, ayrinti) ?? null;
      if (k) adimEkle(b, k.adim, k.sonIslenenMumMs ?? undefined); // X22 N4: null = imleç yerinde (işlenmemiş mum yazılmaz)
      else adimEkle(b, { durum: 'VOID', dolumlar: [], durumVerisi: m.durumVerisi, sonuc: { void: neden, ...ayrinti } });
      return this.yaz(tx, t, b, 'SUNUCU', simdi);
    });
    if (sonuc) await this.sonrasi(sonuc, simdi);
    return this.o.db.skTrainTur.findUniqueOrThrow({ where: { id: turId } });
  }

  /**
   * B4 · Kopuş taraması (worker her tik): kalıbın `kopusVoidEdilirMi` yüklemi
   * tutan açık turlar ("-" aralık dahil: P07 kilit–dolum arası düşen süreç ·
   * P03 karar penceresi) VOID `offline`. Yüklemi olan kalıp yoksa sorgu yok.
   * Canlı tazelik sembol başına bir kez ölçülür.
   */
  async kopusTara(an: Date): Promise<number> {
    const simdi = an.getTime();
    await this.sureTara(an); // S-P09-4: bayrak kapalıyken sorgu yok (bugünkü tarama aynen aşağıda)
    const kaliplar = this.o.kaliplar().filter((k) => typeof k.kopusVoidEdilirMi === 'function');
    if (kaliplar.length === 0) return 0;
    const satirlar = await this.o.db.skTrainTur.findMany({
      where: { durum: { in: ACIK_DURUMLAR }, kalip: { in: kaliplar.map((k) => k.id) } },
      include: { dolumlar: true },
    });
    const taze = new Map<string, boolean>();
    let sayi = 0;
    for (const t of satirlar) {
      try {
        const kalip = kaliplar.find((k) => k.id === t.kalip)!;
        const m = motorOku(t.sonucJson);
        // S-P15-M: tazelik turun piyasasında ölçülür (P15 perp son işlem); anahtar piyasayı taşır.
        const tk = `${kalip.piyasa ?? 'spot'}|${t.sembol}`;
        if (!taze.has(tk)) taze.set(tk, (await this.canliVarsa(t.sembol, simdi, kalip.piyasa)) !== null);
        const canliTaze = taze.get(tk)!;
        if (!kalip.kopusVoidEdilirMi!(m.sabitler, this.gorunum(t, m), simdi, canliTaze)) continue;
        const v = await this.voidEt(t.id, KOPUS_VOID_NEDENI, { canliTaze }, an);
        if (v.durum === 'VOID' && v.kapandi?.getTime() === simdi) sayi += 1;
      } catch (error) {
        logger.error('sk.train.kopus_failed', { turId: t.id, error: String((error as Error)?.message ?? error) });
      }
    }
    return sayi;
  }

  /**
   * S-P10-2 · kaçan seri (P10-PLAN §3, TRAIN-MIMARI :212 arayüz istisnası): `bekleyenleriDene` kalıbının açık turları.
   * d1 (denetim Z2 · Z3): mum hattı tikinin SONUNDA koşar (öteki derslerin mum işlemesi beklemez); yalnız `bekleyenSuzgeci`
   * tutan turlar okunur; kancalar paralel, tik başına en çok `BEKLEYEN_TIK_TAVANI` ağ denemesi; mum isteği
   * `BEKLEYEN_ZAMAN_ASIMI_MS`te kesilir (null = deneme sayılır) ve aynı istek tik içinde bir kez gider (çift/pencere memo).
   * Adım tur kilidi altında, iç durum okumadan bu yana değişmediyse yazılır (`sureDoldur` emsali). Sayılar: okunan tur ·
   * ağa giden deneme · yazılan tur.
   */
  async bekleyenTara(an: Date): Promise<{ okunan: number; denenen: number; yazilan: number }> {
    const simdi = an.getTime();
    const sayac = { okunan: 0, denenen: 0, yazilan: 0 };
    const kaliplar = this.o.kaliplar().filter((k) => typeof k.bekleyenleriDene === 'function');
    if (kaliplar.length === 0) return sayac;
    const satirlar = (
      await Promise.all(
        kaliplar.map((k) =>
          this.o.db.skTrainTur.findMany({
            where: {
              durum: 'ACIK',
              kalip: k.id,
              ...(k.bekleyenSuzgeci ? { sonucJson: { path: [MOTOR, ...k.bekleyenSuzgeci.yol], array_contains: k.bekleyenSuzgeci.icerir } } : {}),
            },
            include: { dolumlar: true },
            orderBy: { olusturuldu: 'asc' },
          }),
        ),
      )
    ).flat();
    sayac.okunan = satirlar.length;
    if (!satirlar.length) return sayac;
    const ham = this.o.mumlar ?? binanceMumKaynagi();
    const memo = new Map<string, Promise<Mum[] | null>>();
    const kaynak: MumKaynagi = {
      getir: (sembol, aralik, bas, limit) => {
        const k = `${sembol}|${aralik}|${bas}|${limit}`;
        if (!memo.has(k)) memo.set(k, zamanAsimli(ham.getir(sembol, aralik, bas, limit), BEKLEYEN_ZAMAN_ASIMI_MS));
        return memo.get(k)!;
      },
    };
    let ortakKullanilan = 0;
    const ortakButce: BekleyenButcesi = { al: () => (ortakKullanilan < BEKLEYEN_TIK_TAVANI ? (ortakKullanilan += 1, sayac.denenen += 1, true) : false) };
    const payKullanilan = new Map<string, number>();
    const butceOf = (k: KayitliKalip): BekleyenButcesi => {
      const pay = k.bekleyenPayi;
      if (pay === undefined) return ortakButce;
      return {
        al: () => {
          const kullanilan = payKullanilan.get(k.id) ?? 0;
          if (kullanilan >= pay) return false;
          payKullanilan.set(k.id, kullanilan + 1);
          sayac.denenen += 1;
          return true;
        },
      };
    };
    const adimlar = await Promise.all(
      satirlar.map(async (t) => {
        try {
          const kalip = kaliplar.find((k) => k.id === t.kalip)!;
          const m = motorOku(t.sonucJson);
          const adim = await kalip.bekleyenleriDene!({ sabitler: m.sabitler, tur: this.gorunum(t, m), simdiMs: simdi, kaynak, butce: butceOf(kalip), farkMumlari: (s, a, bas, n) => this.tikFarki()(s, a, bas, n, simdi) });
          return adim ? { t, adim, okunan: JSON.stringify(m.durumVerisi) } : null;
        } catch (error) {
          logger.error('sk.train.bekleyen_failed', { turId: t.id, error: String((error as Error)?.message ?? error) });
          return null;
        }
      }),
    );
    for (const x of adimlar) {
      if (!x) continue;
      try {
        const yazim = await this.o.db.$transaction(async (tx) => {
          await this.kilitle(tx, x.t.seferId, x.t.id);
          const t2 = await tx.skTrainTur.findUniqueOrThrow({ where: { id: x.t.id }, include: { dolumlar: true } });
          if (t2.durum !== 'ACIK') return null;
          const m2 = motorOku(t2.sonucJson);
          if (JSON.stringify(m2.durumVerisi) !== x.okunan) return null; // arada yazım: koşul tutmadı, sonraki tik
          const b = birikimBaslat(t2, m2);
          adimEkle(b, x.adim);
          return this.yaz(tx, t2, b, 'SUNUCU', simdi);
        });
        if (!yazim) continue;
        await this.sonrasi(yazim, simdi);
        sayac.yazilan += 1;
      } catch (error) {
        logger.error('sk.train.bekleyen_failed', { turId: x.t.id, error: String((error as Error)?.message ?? error) });
      }
    }
    return sayac;
  }

  // ── S-P09-4 · süre tavanı (EXPIRE d1) ───────────────────────────────────

  private sureBayragi: { ms: number; acik: boolean } | null = null;
  /** Gönderilmiş dönüş zilleri (`turId:olay`) — her tik `bildir`e gitmesin; yeniden başlatmada `bildir` tekilliği korur. */
  private readonly sureZilleri = new Set<string>();

  /** `SK_TRAIN_SURE_TAVANI` (kapalı doğar), dakikada bir okunur; okunamazsa kapalı. */
  private async sureTavaniAcik(simdi: number): Promise<boolean> {
    if (this.sureBayragi && simdi >= this.sureBayragi.ms && simdi - this.sureBayragi.ms < SURE_BAYRAGI_MEMO_MS) return this.sureBayragi.acik;
    let acik = false;
    try {
      acik = (await this.o.bayrak?.(SK_TRAIN_SURE_TAVANI_BAYRAGI)) === true;
    } catch {
      acik = false;
    }
    this.sureBayragi = { ms: simdi, acik };
    return acik;
  }

  /** KARAR 149: `sureYalnizYayinda` kalıbında süre yolu yalnız ders yayındayken (S-P10-3 açar). */
  private sureYolAcik(kalip: Pick<KalipEki, 'sureYalnizYayinda'>, dersId: string): boolean {
    return !kalip.sureYalnizYayinda || this.o.icerik().dersler.get(dersId)?.durum === 'yayinda';
  }

  /** Turun açılış sabit kopyası, eksik anahtar dersin güncel değeriyle (bu sabitlerden önce açılan tur). */
  private sureSabitleri(dersId: string, m: MotorDurumu): DersSabitleri {
    return { ...(this.o.icerik().dersler.get(dersId)?.sabitler ?? {}), ...m.sabitler };
  }

  /** Worker her tik (kopuş taramasıyla): uykudaki yarım turlara dönüş zili · süresi dolanı kapat. Kapattığı tur sayısı. */
  async sureTara(an: Date): Promise<number> {
    const simdi = an.getTime();
    const kaliplar = this.o.kaliplar().filter((k) => typeof k.sureTavani === 'function');
    if (kaliplar.length === 0 || !(await this.sureTavaniAcik(simdi))) return 0;
    const satirlar = await this.o.db.skTrainTur.findMany({
      where: { durum: 'ACIK', kalip: { in: kaliplar.map((k) => k.id) } },
      select: { id: true, userId: true, seferId: true, kalip: true, sonucJson: true, sefer: { select: { dersId: true } } },
    });
    let sayi = 0;
    for (const t of satirlar) {
      try {
        const kalip = kaliplar.find((k) => k.id === t.kalip)!;
        if (!this.sureYolAcik(kalip, t.sefer.dersId)) continue;
        const m = motorOku(t.sonucJson);
        const k = kalip.sureTavani!(this.sureSabitleri(t.sefer.dersId, m), m.durumVerisi, simdi);
        if (!k) continue;
        if (k.zil && !this.sureZilleri.has(`${t.id}:${k.zil.olay}`)) {
          await this.sureZiliYaz(t, t.sefer.dersId, k.zil, simdi);
          this.sureZilleri.add(`${t.id}:${k.zil.olay}`);
        }
        if (k.kapanis && (await this.sureDoldur(t.id, an))) sayi += 1;
      } catch (error) {
        logger.error('sk.train.sure_failed', { turId: t.id, error: String((error as Error)?.message ?? error) });
      }
    }
    return sayi;
  }

  private async sureZiliYaz(tur: { id: string; userId: string; seferId: string }, dersId: string, o: KalipZilOlayi, simdi: number): Promise<void> {
    const d = this.o.icerik().dersler.get(dersId);
    const b = olayZilBildirimi(tur, dersId, o, d ? { en: d.metin.en.sonucCumleleri, tr: d.metin.tr.sonucCumleleri } : undefined);
    if (b) await this.o.bildir(b, new Date(Math.min(o.anMs ?? simdi, simdi)));
    else logger.error('sk.train.olay_metni_yok', { turId: tur.id, olay: o.olay, anahtar: o.cumle.anahtar });
  }

  /**
   * Süresi dolan yarım tur → SURESI_DOLDU (kilit altında koşul yeniden: arada kilit geldiyse no-op). Sefer de
   * SURESI_DOLDU (`seferSonu`), bitenTur/bakiye değişmez, `turKapanisi` yok, `seferSonu` kancası sayılmaz
   * (`ilerleme.service` yalnız BITTI|IFLAS), karne yazılır. Kapanış zili kalıbın olayı. Kapandıysa true.
   */
  async sureDoldur(turId: string, an: Date): Promise<boolean> {
    const simdi = an.getTime();
    const t0 = await this.o.db.skTrainTur.findUniqueOrThrow({ where: { id: turId } });
    if (TERMINAL_TUR_DURUMLARI.has(t0.durum)) return false;
    const sonuc = await this.o.db.$transaction(async (tx) => {
      await this.kilitle(tx, t0.seferId, t0.id);
      const t = await tx.skTrainTur.findUniqueOrThrow({ where: { id: turId }, include: { dolumlar: true } });
      if (t.durum !== 'ACIK') return null;
      const { dersId } = await tx.skTrainSefer.findUniqueOrThrow({ where: { id: t.seferId }, select: { dersId: true } });
      const m = motorOku(t.sonucJson);
      const kalip = this.kalip(t.kalip);
      if (kalip && !this.sureYolAcik(kalip, dersId)) return null;
      const s = this.sureSabitleri(dersId, m);
      const k = kalip?.sureTavani?.(s, m.durumVerisi, simdi);
      if (!k?.kapanis) return null;
      const b = birikimBaslat(t, m);
      const sonuc = { ...(kalip?.sureSonucu?.(s, m.durumVerisi) ?? {}), suresiDoldu: { olay: k.kapanis.olay } };
      adimEkle(b, { durum: 'SURESI_DOLDU', dolumlar: [], durumVerisi: m.durumVerisi, sonuc, seferSonu: 'SURESI_DOLDU' });
      return { yazim: await this.yaz(tx, t, b, 'SUNUCU', simdi), dersId, kapanis: k.kapanis };
    });
    if (!sonuc) return false;
    await this.sonrasi(sonuc.yazim, simdi);
    try {
      await this.sureZiliYaz(sonuc.yazim.tur, sonuc.dersId, sonuc.kapanis, simdi);
    } catch (error) {
      logger.error('sk.train.sure_zil_failed', { turId, error: String((error as Error)?.message ?? error) });
    }
    return true;
  }

  // ── Geçiş ───────────────────────────────────────────────────────────────

  /**
   * Biriken adımları TEK koşullu yazımla uygula (ikiz `uygula`): `UPDATE …
   * WHERE durum = <önceki>` sayımı 1 değilse hata → işlem geri alınır.
   * Terminalde kapatan + an yazılır; KAPANDI sefere bakiye + biten tur ekler;
   * sefer sonu yalnız ACIK seferde (ikizden fark 1). İç durum + sonuç ham SQL
   * (B1). Dönüş, kancaların (B3) çağrılıp çağrılmayacağını taşır: yalnız bu
   * işlem geçişi yaptıysa.
   */
  private async yaz(tx: Tx, t: TurSatiri, b: Birikim, kapatan: TrainKapatan, simdi: number): Promise<Yazim> {
    const onceki = t.durum;
    const veri: Prisma.SkTrainTurUpdateManyMutationInput = {
      ucretP1x: { increment: BigInt(b.dolumlar.reduce((a, d) => a + d.ucretP1x, 0)) },
    };
    if (t.acilisMumMs === null && b.acilisMumMs !== null) veri.acilisMumMs = BigInt(b.acilisMumMs);
    if (b.durum !== onceki) veri.durum = b.durum;
    if (b.terminal) {
      veri.kapatan = kapatan;
      veri.kapandi = new Date(simdi);
      if (b.kapanisMumMs !== null) veri.kapanisMumMs = BigInt(b.kapanisMumMs);
      if (b.durum === 'KAPANDI') veri.netP1x = BigInt(b.netP1x!);
      const kararAniMs = b.durum === 'KAPANDI' ? this.kalip(t.kalip)?.turKararAni?.(b.motor.sabitler, b.motor.durumVerisi) ?? null : null;
      if (kararAniMs !== null) veri.kararAni = new Date(kararAniMs);
    }
    const r = await tx.skTrainTur.updateMany({ where: { id: t.id, durum: onceki }, data: veri });
    if (r.count !== 1) throw new Error(`train: koşullu geçiş tutmadı (${t.id} ${onceki})`);
    await jsonbYaz(tx, t.id, { sonuc: sonucNesnesi(b.motor, b.terminal ? b.sonuc : null) });
    if (b.dolumlar.length) await tx.skTrainDolum.createMany({ data: b.dolumlar.map((d) => ({ turId: t.id, ...dolumVerisi(d) })) });
    // S-P12-0 (d1 E1): KAPANDI ile izleme satırı AYNI işlemde — biri olmadan öteki yok (tekil `turId`).
    if (b.terminal && b.durum === 'KAPANDI' && b.izlemeAc) {
      const z = b.izlemeAc;
      await tx.skTrainIzleme.create({
        data: { turId: t.id, userId: t.userId, seferId: t.seferId, sembol: t.sembol, tp: z.tp, sl: z.sl, t1Ms: BigInt(z.t1Ms), sonIslenenMs: BigInt(z.t1Ms) },
      });
    }

    const sefer = await tx.skTrainSefer.findUniqueOrThrow({ where: { id: t.seferId } });
    let seferSonu: Yazim['seferSonu'] = null;
    const tamamMi = this.kalip(t.kalip)?.seferTamamMi;
    // Blok 517 A3: kancalı kalıpta VOID de sefer bitişini değerlendirir (ikiz `uygula` ile hizalı).
    if (b.terminal && (b.durum !== 'VOID' || tamamMi)) {
      const kapandi = b.durum === 'KAPANDI';
      const bitenTur = sefer.bitenTur + (kapandi ? 1 : 0);
      const seferVeri: Prisma.SkTrainSeferUpdateInput = {};
      if (kapandi) {
        seferVeri.bakiyeP1x = { increment: BigInt(b.netP1x!) };
        seferVeri.bitenTur = { increment: 1 };
      }
      if (sefer.durum === 'ACIK') {
        const son = b.seferSonu ?? (tamamMi ? ((await this.seferTamamMi(tx, t, sefer.id, tamamMi)) ? 'BITTI' : null) : sefer.hedefTur !== null && bitenTur >= sefer.hedefTur ? 'BITTI' : null);
        if (son) {
          seferVeri.durum = son;
          seferVeri.bitti = new Date(simdi);
          seferSonu = { seferId: sefer.id, durum: son };
        }
      }
      if (Object.keys(seferVeri).length) await tx.skTrainSefer.update({ where: { id: sefer.id }, data: seferVeri });
      if (seferSonu) {
        seferSonu.kosulTuttu = await this.kosulTuttu(tx, t, sefer);
        // 4c: süresi dolan sefer ders koşuluna sayılmaz (KARAR 48 sayımı BITTI|IFLAS; önceki 5 bitişle «eşit» tutmasın).
        if (seferSonu.durum === 'SURESI_DOLDU' && seferSonu.kosulTuttu === true) seferSonu.kosulTuttu = false;
        await this.karneYaz(tx, t, sefer, seferSonu.durum);
      }
    }
    const tur = await tx.skTrainTur.findUniqueOrThrow({ where: { id: t.id } });
    const olaylar = b.terminal ? [...this.olaylar(t, b), ...this.kapanisOlaylari(tur)] : this.olaylar(t, b);
    return { tur, dersId: sefer.dersId, terminal: b.terminal, turKapandi: b.terminal && b.durum === 'KAPANDI', seferSonu, olaylar };
  }

  /** R3-PLAN (c): kalıbın bu yazımdaki olayları (önceki iç durum → `b`); kanca yoksa ya da hata atarsa boş. */
  private olaylar(t: SkTrainTur, b: Birikim): readonly KalipZilOlayi[] {
    const kanca = this.kalip(t.kalip)?.olayZilleri;
    if (!kanca) return [];
    try {
      const m = motorOku(t.sonucJson);
      return kanca(m.sabitler, m.durumVerisi, b.motor.durumVerisi);
    } catch (error) {
      logger.error('sk.train.olay_failed', { turId: t.id, error: String((error as Error)?.message ?? error) });
      return [];
    }
  }

  /** X56: terminal yazımın kapanış olayı (kalıbın `kapanisOlayi`; yazılmış satırdan). Kanca yoksa, null dönerse ya da hata atarsa boş. */
  private kapanisOlaylari(tur: SkTrainTur): readonly KalipZilOlayi[] {
    const kanca = this.kalip(tur.kalip)?.kapanisOlayi;
    if (!kanca) return [];
    try {
      const m = motorOku(tur.sonucJson);
      const cumle = kanca(m.sabitler, kapanisGorunumu(tur, m));
      return cumle ? [{ olay: `kapanis:${tur.durum}`, cumle, ...(tur.kapandi ? { anMs: tur.kapandi.getTime() } : {}) }] : [];
    } catch (error) {
      logger.error('sk.train.kapanis_olayi_failed', { turId: tur.id, error: String((error as Error)?.message ?? error) });
      return [];
    }
  }

  /** Blok 517 A3: kalıbın sefer-tamam kancası; turlar bu işlemin geçişinden SONRAKİ hâl (aynı tx). */
  private async seferTamamMi(tx: Tx, t: SkTrainTur, seferId: string, kanca: NonNullable<KayitliKalip['seferTamamMi']>): Promise<boolean> {
    const turlar = await tx.skTrainTur.findMany({ where: { seferId, kalip: t.kalip }, orderBy: { sira: 'asc' }, select: { durum: true, sonucJson: true } });
    const m = motorOku(t.sonucJson);
    return kanca(turlar.map((x) => ({ durum: x.durum, durumVerisi: motorOku(x.sonucJson).durumVerisi })), m.sabitler);
  }

  /** Kalıbın sefer koşulu (TS-5 T4); kalıp söylemiyorsa ya da hata atarsa undefined (geçiş geri alınmaz). */
  private async kosulTuttu(tx: Tx, t: SkTrainTur, sefer: { id: string; userId: string; dersId: string }): Promise<boolean | undefined> {
    const kalip = this.kalip(t.kalip);
    if (!kalip?.kosulTuttu) return undefined;
    try {
      const turlar = await tx.skTrainTur.findMany({ where: { seferId: sefer.id }, orderBy: { sira: 'asc' }, select: { durum: true, oyuncuKarari: true, netP1x: true, sonucJson: true } });
      const ozet = turlar.map((x) => ({ durum: x.durum, oyuncuKarari: x.oyuncuKarari, netP1x: x.netP1x === null ? null : Number(x.netP1x), sonuc: herkeseAcikSonuc(x.sonucJson) }));
      // KARAR 48: bu seferin durumu yukarıda yazıldı → sayım onu da içerir. Tek açık sefer
      // (`SkTrainSefer_tek_acik`) aynı dersin iki seferinin aynı anda kapanmasını engeller.
      const bitenSefer = await tx.skTrainSefer.count({ where: { userId: sefer.userId, dersId: sefer.dersId, durum: { in: ['BITTI', 'IFLAS'] } } });
      return kalip.kosulTuttu(motorOku(t.sonucJson).sabitler, ozet, { bitenSefer });
    } catch (error) {
      logger.error('sk.train.kosul_failed', { turId: t.id, error: String((error as Error)?.message ?? error) });
      return undefined;
    }
  }

  /**
   * TS-K · Sefer karnesi (`karneJson`, BITTI|IFLAS anında; aynı işlem): kalıbın
   * `karne`si seferin turlarından + oyuncunun bu dersteki bütün turlarından.
   * Kalıp karne vermiyorsa yazılmaz (null kalır — uydurma karne yok). Kayıpsız
   * JSON (B1). Hata geçişi geri almaz (loglanır; karne sonradan yeniden kurulabilir).
   */
  private async karneYaz(tx: Tx, t: SkTrainTur, sefer: SkTrainSefer, durum: 'BITTI' | 'IFLAS' | 'SURESI_DOLDU'): Promise<void> {
    try {
      const karne = await this.karneKur(tx, t.kalip, motorOku(t.sonucJson).sabitler, sefer, durum);
      if (karne === null) return;
      await tx.$executeRaw`UPDATE "SkTrainSefer" SET "karneJson" = ${JSON.stringify(karne)}::jsonb WHERE "id" = ${sefer.id}`;
    } catch (error) {
      logger.error('sk.train.karne_failed', { seferId: sefer.id, error: String((error as Error)?.message ?? error) });
    }
  }

  /** Kalıbın karnesi (sefer sonu ve `araKarne` aynı yoldan); kalıp karne vermiyorsa null. */
  private async karneKur(
    db: Tx | PrismaClient, kalipAdi: string, sabitler: DersSabitleri,
    sefer: Pick<SkTrainSefer, 'id' | 'userId' | 'dersId' | 'baslangicP1x'>, durum: KarneGirdisi['durum'],
    /** Blok 533: seferin zaten yüklü turları (GET yolu) — verilirse yeniden çekilmez. */
    yukluTurlar?: readonly SkTrainTur[],
    /** Blok 542-b: açık karnenin anı (GET yolu). */
    simdiMs?: number,
  ): Promise<Record<string, unknown> | null> {
    const kalip = this.kalip(kalipAdi);
    if (!kalip?.karne) return null;
    {
      const ozet = (x: { durum: TrainTurDurumu; oyuncuKarari: boolean; netP1x: bigint | null; ucretP1x: bigint; sonucJson: Prisma.JsonValue; kararAni: Date | null }): SeferTurOzeti => ({
        durum: x.durum, oyuncuKarari: x.oyuncuKarari, netP1x: x.netP1x === null ? null : Number(x.netP1x), ucretP1x: Number(x.ucretP1x), sonuc: herkeseAcikSonuc(x.sonucJson),
        kararAniMs: x.kararAni ? x.kararAni.getTime() : null,
        ...icDurum(x.sonucJson),
      });
      const sec = { durum: true, oyuncuKarari: true, netP1x: true, ucretP1x: true, sonucJson: true, kararAni: true } as const;
      const turlar = yukluTurlar ? [...yukluTurlar].sort((a, b) => a.sira - b.sira) : await db.skTrainTur.findMany({ where: { seferId: sefer.id }, orderBy: { sira: 'asc' }, select: sec });
      const dersTurlari = kalip.dersTurlariGerekir
        ? await db.skTrainTur.findMany({
          where: { userId: sefer.userId, sefer: { dersId: sefer.dersId } }, orderBy: [{ olusturuldu: 'asc' }, { sira: 'asc' }], select: sec,
        })
        : turlar;
      const izlemeler = kalip.izlemeDersi?.(sefer.dersId) ? await this.karneIzlemeleri(db, sefer.id) : null;
      return kalip.karne(sabitler, {
        dersId: sefer.dersId, durum, baslangicP1x: Number(sefer.baslangicP1x), turlar: turlar.map(ozet), dersTurlari: dersTurlari.map(ozet),
        ...(simdiMs === undefined ? {} : { simdiMs }),
        ...(izlemeler === null ? {} : { izlemeler }),
      });
    }
  }

  /** S-P12-0: seferin izlemeleri, tur sırasıyla (karne girdisi). */
  private async karneIzlemeleri(db: Tx | PrismaClient, seferId: string): Promise<KarneIzlemesi[]> {
    const z = await db.skTrainIzleme.findMany({ where: { seferId }, include: { tur: { select: { sira: true } } } });
    return z
      .map((x) => ({
        turSira: x.tur.sira, tp: x.tp.toNumber(), sl: x.sl.toNumber(), t1Ms: Number(x.t1Ms),
        sonra: x.sonra as IzlemeSonrasi | null, sonraMs: x.sonraMs === null ? null : Number(x.sonraMs),
      }))
      .sort((a, b) => a.turSira - b.turSira);
  }

  /** İşlem SONRASI (commit'ten sonra; en iyi çaba): WS karesi + zil + TS-5 kancaları. */
  private async sonrasi(s: Yazim, simdi: number): Promise<void> {
    const { tur } = s;
    const an = new Date(simdi);
    // R3-PLAN (c): olay zilleri (terminal olmayan yazımda da), olay sırasıyla, tur zilinden önce.
    let olayZili = 0;
    if (s.olaylar.length) {
      const dersCumleleri = (() => {
        const d = this.o.icerik().dersler.get(s.dersId);
        return d ? { en: d.metin.en.sonucCumleleri, tr: d.metin.tr.sonucCumleleri } : undefined;
      })();
      for (const o of s.olaylar) {
        try {
          const b = olayZilBildirimi(tur, s.dersId, o, dersCumleleri);
          if (b) {
            await this.o.bildir(b, new Date(Math.min(o.anMs ?? simdi, simdi))); // gelecek anlı satır yok
            olayZili += 1;
          }
          else logger.error('sk.train.olay_metni_yok', { turId: tur.id, olay: o.olay, anahtar: o.cumle.anahtar });
        } catch (error) {
          logger.error('sk.train.olay_zil_failed', { turId: tur.id, olay: o.olay, error: String((error as Error)?.message ?? error) });
        }
      }
    }
    if (!s.terminal) return;
    await this.o.yayinla(tur.userId, { turId: tur.id, seferId: tur.seferId, durum: tur.durum }, an);
    const zil = tur.kapatan === 'SUNUCU' && tur.oyuncuKarari && (tur.durum === 'KAPANDI' || tur.durum === 'VOID') &&
      !(olayZili > 0 && this.kalip(tur.kalip)?.olayTurZiliniKarsilar === true); // d1 Z6: olay zili sonucu söylediyse tek zil
    if (zil) {
      try {
        const aksiyon = this.kalip(tur.kalip)?.turZiliAksiyon?.(herkeseAcikSonuc(tur.sonucJson) as Record<string, unknown> | null) === true;
        await this.o.bildir(turZilBildirimi(tur, s.dersId, aksiyon), an);
      } catch (error) {
        logger.error('sk.train.zil_failed', { turId: tur.id, error: String((error as Error)?.message ?? error) });
      }
    }
    if (s.turKapandi) await kancaGuvenli('turKapanisi', tur.id, () => this.o.kancalar.turKapanisi(tur.id));
    if (s.seferSonu) {
      const { seferId, kosulTuttu } = s.seferSonu;
      await kancaGuvenli('seferSonu', tur.id, () => this.o.kancalar.seferSonu(seferId, kosulTuttu === undefined ? {} : { kosulTuttu }));
    }
  }
}

/** Geçişi yapan işlemin çıktısı. */
interface Yazim {
  tur: SkTrainTur;
  dersId: string;
  terminal: boolean;
  /** Bu işlem turu KAPANDI'ya geçirdi → `turKapanisi` bir kez. */
  turKapandi: boolean;
  /** Bu işlem seferi ACIK → BITTI|IFLAS'a geçirdi → `seferSonu` bir kez. */
  seferSonu: { seferId: string; durum: 'BITTI' | 'IFLAS' | 'SURESI_DOLDU'; kosulTuttu?: boolean } | null;
  /** R3-PLAN (c): bu yazımın kalıp olayları → işlem sonrası zile (`sonrasi`). */
  olaylar: readonly KalipZilOlayi[];
}

/** B4 kopuş VOID nedeni. */
export const KOPUS_VOID_NEDENI = 'offline';
/** P08-perp karar öncesi: bir istekte en çok kaç funding anı geri doldurulur (8 sa aralıkta 8 = 64 saatlik yokluk); fazlası hattın işi. */
export const PERP_ONCESI_ADIM = 8;

async function kancaGuvenli(ad: string, turId: string, f: () => Promise<unknown>): Promise<void> {
  try {
    await f();
  } catch (error) {
    // Geçiş commit'lendi; kanca hatası onu geri almaz. Outbox yok (göç yasak) → kayıp loglanır.
    logger.error('sk.train.kanca_failed', { kanca: ad, turId, error: String((error as Error)?.message ?? error) });
  }
}

// ─── Adım birikimi (saf; ikizin `uygula` kuralları) ─────────────────────────

/** Bir işlemde biriken adımlar: tur durumu, yeni dolumlar, iç durum, (terminalse) sonuç. */
export interface Birikim {
  durum: TrainTurDurumu;
  terminal: boolean;
  dolumlar: KalipDolumu[];
  motor: MotorDurumu;
  acilisMumMs: number | null;
  kapanisMumMs: number | null;
  netP1x: number | null;
  sonuc: Record<string, unknown> | null;
  seferSonu?: 'BITTI' | 'IFLAS' | 'SURESI_DOLDU';
  /** S-P12-0: KAPANDI geçişinin izlemesi (yalnız kalıbın `izlemeAc` adımı). */
  izlemeAc?: { tp: number; sl: number; t1Ms: number };
}

export function birikimBaslat(t: SkTrainTur, m: MotorDurumu): Birikim {
  return {
    durum: t.durum, terminal: false, dolumlar: [], motor: { ...m }, acilisMumMs: t.acilisMumMs === null ? null : Number(t.acilisMumMs),
    kapanisMumMs: null, netP1x: null, sonuc: null,
  };
}

/**
 * Adımı biriktir: yalnız izinli geçiş (aynı durumda kalmak "devam"); KAPANDI
 * tamsayı net ister; sonuç `_motor` anahtarı taşıyamaz; dolum Dec(36,6)'ya
 * sığmalı. `mumMs` verilirse (mum adımı) imleç ilerler; terminal adımda
 * kapanış mumu odur. Terminalden sonra adım eklenemez.
 */
export function adimEkle(b: Birikim, adim: KalipAdimi<unknown>, mumMs?: number): void {
  if (b.terminal) throw new RangeError('train: terminal turdan sonra adım');
  if (adim.durum !== b.durum && !TUR_GECISLERI[b.durum].includes(adim.durum)) throw new RangeError(`train: izinsiz geçiş ${b.durum} → ${adim.durum}`);
  if (adim.durum === 'KAPANDI' && adim.durum !== b.durum && !Number.isSafeInteger(adim.netP1x)) throw new RangeError('train: KAPANDI tur tamsayı netP1x ister');
  if (adim.sonuc && MOTOR in adim.sonuc) throw new RangeError(`train: sonuç "${MOTOR}" anahtarını taşıyamaz (iç durum)`);
  if (adim.izlemeAc && (adim.durum !== 'KAPANDI' || adim.durum === b.durum)) throw new RangeError('train: izleme yalnız KAPANDI geçişinde açılır');
  if (adim.izlemeAc && ![adim.izlemeAc.tp, adim.izlemeAc.sl].every((x) => Number.isFinite(x) && x > 0) || adim.izlemeAc && !Number.isSafeInteger(adim.izlemeAc.t1Ms)) {
    throw new RangeError('train: izleme seviyeleri pozitif sayı, t1Ms tamsayı ms');
  }
  b.dolumlar.push(...adim.dolumlar.map(dolumDogrula));
  b.motor = { ...b.motor, durumVerisi: jsonKopya(adim.durumVerisi) };
  if (mumMs !== undefined) {
    b.motor.sonIslenenMumMs = mumMs;
    b.acilisMumMs ??= mumMs;
  }
  const degisti = adim.durum !== b.durum;
  b.durum = adim.durum;
  if (!degisti || !TERMINAL_TUR_DURUMLARI.has(adim.durum)) return;
  b.terminal = true;
  b.sonuc = jsonKopya(adim.sonuc ?? null);
  b.kapanisMumMs = mumMs ?? null;
  if (adim.durum === 'KAPANDI') b.netP1x = adim.netP1x!;
  if (adim.seferSonu) b.seferSonu = adim.seferSonu;
  if (adim.izlemeAc) b.izlemeAc = { ...adim.izlemeAc };
}

// ─── Dolum doğrulama ────────────────────────────────────────────────────────

/**
 * Fiyat/adet sütunu Dec(36,6) (terminalin `ActiveMission`ı, TS-0). TS-K
 * (2026-10-02): kalıplar fiyat/adedi pilotun tam kesriyle hesaplar (P01 adet =
 * RISK ÷ mesafe; TP dolumu = seviye, KARAR 42 c) — 6 ondalığa zorlamak pilotun
 * parasını sent mertebesinde değiştirirdi (ölçüldü: BTC'de 1e-6 adet ≈ 8 P1X).
 * Ölçüm: hiçbir kalıp dolum fiyat/adedini DB'den GERİ OKUMAZ (yalnız tamsayı
 * `ucretP1x`; tam değerler iç durumda + sonuçta kayıpsız JSON) → defter satırı
 * 6 ondalığa YUVARLANARAK yazılır (gösterim hassasiyeti), hesap tam değerle.
 * Nöbet: `sk-train-k.test` "kalıp dolum fiyat/adedini okumaz". Yuvarlanınca
 * sıfıra inen değer reddedilir (satır anlamsızlaşır).
 */
const alti = (x: number) => Number(x.toFixed(6));

/** X15: dışa açık — dolum fikstürü (`tests/sk/sk-train-p11-dolum-fikstur.test.ts`) üretimin AYNI doğrulama + DB biçimini kullansın. */
export function dolumDogrula(d: KalipDolumu): KalipDolumu {
  const ok =
    Number.isFinite(d.zamanMs) && Number.isFinite(d.fiyat) && d.fiyat > 0 && Number.isFinite(d.adet) && d.adet > 0 &&
    (d.yon === 'BUY' || d.yon === 'SELL') && Number.isSafeInteger(d.ucretP1x) && d.ucretP1x >= 0 && typeof d.kaynak === 'string' && d.kaynak.length > 0;
  if (!ok) throw new RangeError('train: geçersiz dolum');
  if (!(alti(d.fiyat) > 0) || !(alti(d.adet) > 0)) throw new RangeError('train: dolum fiyat/adet 6 ondalıkta sıfıra iniyor (Dec(36,6))');
  return { ...d, kaynak: kaynakBicimi(d.kaynak) }; // tek biçim: `aggTrade:<id>` → `gecmis-aggTrades:<id>`
}

export const dolumVerisi = (d: KalipDolumu) => ({
  zaman: new Date(d.zamanMs), fiyat: new Prisma.Decimal(d.fiyat.toFixed(6)), adet: new Prisma.Decimal(d.adet.toFixed(6)),
  yon: d.yon, ucretP1x: BigInt(d.ucretP1x), kaynak: d.kaynak,
});

let tekil: TurServisi | null = null;
/** Süreç başına tek servis (uçlar + worker). Testler `turServisiniKur` ile ortam enjekte eder. */
export function turServisi(): TurServisi {
  tekil ??= new TurServisi();
  return tekil;
}
export function turServisiniKur(s: TurServisi | null): void {
  tekil = s;
}

/** S-P10-2 d1 (Z2): söz `ms` içinde gelmezse null (kaynağın «cevap yok» şekli); zamanlayıcı her durumda temizlenir. */
export function zamanAsimli<T>(p: Promise<T | null>, ms: number): Promise<T | null> {
  let zaman: ReturnType<typeof setTimeout> | undefined;
  const bekle = new Promise<null>((coz) => {
    zaman = setTimeout(() => coz(null), ms);
  });
  return Promise.race([p.catch(() => null), bekle]).finally(() => clearTimeout(zaman));
}
