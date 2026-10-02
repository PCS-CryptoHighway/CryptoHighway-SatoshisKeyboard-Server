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
import { SK_WS_KARE_TURU, SK_YAYIN_KANALI } from '../sk/sk.yayin';
import { bekleyenPushuIptalEt, bildir, type TrainBildirimi, type TrainBildirimMetni, type TrainDil } from './bildirim';
import { redisCanliFiyat, sembolTabani, type CanliFiyatKaynagi } from './canli.fiyat';
import { trainIcerigi, type TrainIcerigi } from './icerik.yukleyici';
import {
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
  ilkMumMs,
  kanitSirasi,
  kaynakBicimi,
  ornekAraligiMi,
  ornekMi,
  type HatServisi,
  type HatTuru,
  type IslemKaydiKaynagi,
  type MumIsleSecenegi,
  type OrnekKipi,
} from './mum.service';
import {
  DersDetayDtoSemasi,
  DersKartiDtoSemasi,
  KararGovdesiSemasi,
  TurAcGovdesiSemasi,
  seferDto,
  turDto,
  type OdulDto,
  type SeferDto,
  type TrainDersi,
  type TurDto,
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
export interface SeferTurOzeti {
  durum: TrainTurDurumu;
  oyuncuKarari: boolean;
  netP1x: number | null;
  sonuc: Record<string, unknown> | null;
}

export interface KalipEki {
  /**
   * Ders sabitlerinden sefer tanımı. **null = ders bu sayıyı (başlangıç
   * değeri / tur sayısı) henüz VERMİYOR** → ders liste dışı, sefer ucu 409
   * `LESSON_NOT_READY` (sayı uydurulmaz; karar ders dilimi). Hata atmak =
   * kalıp kusuru (404, loglanır).
   */
  seferTanimi?(sabitler: DersSabitleri): TrainSeferTanimi | null;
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
  /** Sefer BITTI|IFLAS olurken dersin kendi başarı koşulu (TS-5 T4 `kosulTuttu`); yoksa söylenmez. */
  kosulTuttu?(sabitler: DersSabitleri, turlar: readonly SeferTurOzeti[]): boolean;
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

/** Oyuncuya giden sonuç: `_motor` sökülür; geriye bir şey kalmazsa null. */
export function herkeseAcikSonuc(sonucJson: Prisma.JsonValue | null): Record<string, unknown> | null {
  if (!nesneMi(sonucJson)) return null;
  const acik = Object.fromEntries(Object.entries(sonucJson).filter(([k]) => k !== MOTOR));
  return Object.keys(acik).length ? acik : null;
}

const sonucNesnesi = (motor: MotorDurumu, sonuc: Record<string, unknown> | null): Record<string, unknown> => ({ ...(sonuc ?? {}), [MOTOR]: motor });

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
  return { ...t, sonucJson: herkeseAcikSonuc(t.sonucJson) as Prisma.JsonValue };
}
export const turDtoTemiz = (t: TurSatiri, odul?: OdulDto): TurDto => turDto(turSatiriniTemizle(t), odul);
export const seferDtoTemiz = (s: SkTrainSefer & { turlar: TurSatiri[] }, siradakiTur: Date | null, odul?: OdulDto): SeferDto =>
  seferDto({ ...s, turlar: s.turlar.map(turSatiriniTemizle) }, siradakiTur, odul);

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
    saat: () => Date.now(),
    tazeMs: TAZE_MS,
    canli: redisCanliFiyat(),
    kaliplar: () => (kayitOnbellegi ??= kaliplariYukle()),
    icerik: trainIcerigi,
    bildir: (b, an) => bildir(b, an),
    pushIptal: (u, o) => bekleyenPushuIptalEt(u, o),
    yayinla: redisYayini,
    kancalar: varsayilanKancalar(),
    islemKaydi: binanceIslemKaydi(),
  };
}

// ─── Metin (zil satırları; ders metni değil — i18n `train.json` TS-3'te) ────

const dolar = (p1x: number) => `${p1x < 0 ? '−' : '+'}$${(Math.abs(p1x) / 100).toFixed(2)}`;

function zilMetni(tur: { sira: number; netP1x: bigint | null }, dersId: string, durum: TrainTurDurumu): Record<TrainDil, TrainBildirimMetni> {
  if (durum === 'VOID') {
    return {
      en: { baslik: 'VOID · market data unavailable', govde: `${dersId} · round ${tur.sira}` },
      tr: { baslik: 'VOID · piyasa verisi alınamadı', govde: `${dersId} · tur ${tur.sira}` },
    };
  }
  const net = tur.netP1x === null ? '' : ` · net ${dolar(Number(tur.netP1x))} VIRTUAL $`;
  return {
    en: { baslik: 'Train · round closed', govde: `${dersId} · round ${tur.sira}${net}` },
    tr: { baslik: 'Train · tur kapandı', govde: `${dersId} · tur ${tur.sira}${net}` },
  };
}

function kosulMetni(yolAdi: Record<TrainDil, string>): Record<TrainDil, string> {
  return { en: `Opens after the ${yolAdi.en} closing campaign`, tr: `${yolAdi.tr} kapanış seferinden sonra açılır` };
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
}

type Tx = Prisma.TransactionClient;

const HAZIR_DEGIL = 'hazir-degil' as const;

const ACIK_DURUMLAR: TrainTurDurumu[] = ['BEKLIYOR', 'ACIK'];

export class TurServisi implements HatServisi {
  constructor(private readonly o: TurOrtami = varsayilanOrtam()) {}

  // ── Ders ────────────────────────────────────────────────────────────────

  private kalip(id: string): KayitliKalip | null {
    return this.o.kaliplar().find((k) => k.id === id) ?? null;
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
      tanim = kalip.seferTanimi(ders.sabitler);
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
    const satirlar = await this.o.db.skTrainSefer.groupBy({ by: ['dersId', 'durum'], where: { userId }, _count: { _all: true } });
    const m = new Map<string, SeferOzeti>();
    for (const s of satirlar) {
      const o = m.get(s.dersId) ?? { acik: false, biten: false };
      if (s.durum === 'ACIK') o.acik = true;
      if (s.durum === 'BITTI' || s.durum === 'IFLAS') o.biten = true; // kâr şartı yok; VOID sayılmaz (KARAR 31)
      m.set(s.dersId, o);
    }
    return m;
  }

  /** Ustalık kilidi (KARAR 31): `ustalik.onKosul` yolunun kapanış seferi BITTI|IFLAS olmadıkça kilitli. */
  private ustalikKilidi(ozet: Map<string, SeferOzeti>): { kilitli: boolean; kosul: Record<TrainDil, string> | null } {
    const { manifest } = this.o.icerik();
    const yol = manifest.yollar.find((y) => y.id === manifest.ustalik.onKosul);
    if (!yol) return { kilitli: false, kosul: null };
    return { kilitli: !ozet.get(yol.kapanis)?.biten, kosul: kosulMetni(yol.ad) };
  }

  private kart(o: OynanabilirDers, dil: TrainDil, ozet: Map<string, SeferOzeti>, kilit: ReturnType<TurServisi['ustalikKilidi']>) {
    const { ders, tanim } = o;
    const ustalik = this.o.icerik().manifest.ustalik.dersler.includes(ders.id);
    const kilitli = ustalik && kilit.kilitli;
    const s = ozet.get(ders.id);
    return {
      id: ders.id,
      baslik: ders.metin[dil].baslik,
      vaat: ders.metin[dil].vaat,
      kalip: ders.kalip,
      tur: ders.tur,
      yol: ders.yol,
      sure: tanim.hedefTur === null ? null : { aralik: tanim.aralik, tur: tanim.hedefTur }, // KARAR 39: null → kart süresi yok
      kaynakIzleri: [...new Set(Object.values(ders.sabitler).map((x) => x.kaynakIzi))].sort(),
      oyuncuDurumu: kilitli ? 'kilitli' : s?.acik ? 'devam' : s?.biten ? 'bitti' : 'acik',
      kosul: kilitli ? kilit.kosul![dil] : null,
    } as const;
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
    return this.sirali()
      .filter((d) => !yol || d.yol === yol)
      .map((d) => this.oynanabilir(d.id))
      .filter((o): o is OynanabilirDers => !!o)
      .map((o) => DersKartiDtoSemasi.parse(this.kart(o, dil, ozet, kilit)));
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
    return DersDetayDtoSemasi.parse({ ...this.kart(o, dil, ozet, this.ustalikKilidi(ozet)), nasilCalisir: o.ders.metin[dil].nasilCalisir, sabitler: o.ders.sabitler });
  }

  // ── Sefer ───────────────────────────────────────────────────────────────

  private async seferDtosu(seferId: string): Promise<SeferDto> {
    const s = await this.o.db.skTrainSefer.findUniqueOrThrow({ where: { id: seferId }, include: { turlar: { include: { dolumlar: true } } } });
    return seferDtoTemiz(s, this.siradakiDegerlendirme(s));
  }

  /**
   * "Sıradaki tur ne zaman" = açık turun bir sonraki mumunun sunucuda
   * değerlendirileceği an (mum kapanışı + `MUM_GECIKME_MS`). Açık tur yoksa
   * ya da sefer bittiyse null (uydurma saat yok). Örnek akışlı tur (`1s`)
   * mum sınırı beklemez (her tik işlenir) → bu saate girmez.
   */
  private siradakiDegerlendirme(s: SkTrainSefer & { turlar: SkTrainTur[] }): Date | null {
    if (s.durum !== 'ACIK') return null;
    const anlar = s.turlar
      .filter((t) => ACIK_DURUMLAR.includes(t.durum) && aralikMs(t.aralik) !== null && !ornekAraligiMi(t.aralik))
      .map((t) => {
        const ms = aralikMs(t.aralik)!;
        const m = motorOku(t.sonucJson);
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
      if (kilit.kilitli) throw new TrainHatasi('LESSON_LOCKED', 'Lesson is locked', { kosul: kilit.kosul![dil] });
    }
    const mevcut = await this.o.db.skTrainSefer.findFirst({ where: { userId, dersId, durum: 'ACIK' }, select: { id: true } });
    if (mevcut) return { sefer: await this.seferDtosu(mevcut.id), yeni: false };
    if (o.kalip.canliFiyatGerekir && o.tanim.sembol) await this.canliTaze(o.tanim.sembol, simdi);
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

  /** GET /sefer/:id — yalnız sahibine (başkasınınki 404). */
  async sefer(userId: string, seferId: string): Promise<SeferDto> {
    const s = await this.o.db.skTrainSefer.findFirst({ where: { id: seferId, userId }, select: { id: true } });
    if (!s) throw new HttpError(404, 'Campaign not found', undefined, 'CAMPAIGN_NOT_FOUND');
    return this.seferDtosu(s.id);
  }

  // ── Tur ─────────────────────────────────────────────────────────────────

  private async canliTaze(sembol: string, simdi: number): Promise<CanliFiyat> {
    const c = await this.o.canli.son(sembol, simdi);
    if (!canliTazeMi(c, simdi, this.o.tazeMs)) {
      throw new TrainHatasi('MARKET_OFFLINE', 'Live price is stale', { yasMs: c ? simdi - c.zamanMs : null });
    }
    return c!;
  }

  private async canliVarsa(sembol: string, simdi: number): Promise<CanliFiyat | null> {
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
      oyuncuKarari: t.oyuncuKarari,
    };
  }

  /**
   * Tur aç (§3.4 POST /sefer/:id/tur; oyuncu kararı). Sunucunun açtığı tur
   * (P02 sinyal bekleyişi, P03 çağrısı) `turAcSunucu`dan, `oyuncuKarari=false`.
   */
  async turAc(userId: string, seferId: string, govde: unknown, istemciAnahtari?: string): Promise<{ tur: TurDto; yeni: boolean }> {
    const g = TurAcGovdesiSemasi.safeParse(govde);
    if (!g.success) throw new TrainHatasi('INVALID_DECISION', 'Invalid round body', { sorunlar: g.error.issues.map((i) => i.path.join('.')) });
    const sefer = await this.o.db.skTrainSefer.findFirst({ where: { id: seferId, userId } });
    if (!sefer) throw new HttpError(404, 'Campaign not found', undefined, 'CAMPAIGN_NOT_FOUND');
    const idemKey = istemciAnahtari ? `tur:${userId}:${istemciAnahtari}` : null;
    return this.turAcIc({ sefer, kalipId: g.data.kalip, karar: g.data.karar, idemKey, oyuncuKarari: true, sinyalId: null });
  }

  /** Sunucunun açtığı tur (oyuncu yokken; KARAR 5). `idemKey` zorunlu (aynı olay iki tur doğurmaz). */
  async turAcSunucu(g: { seferId: string; karar: unknown; idemKey: string; sinyalId?: string | null }): Promise<{ tur: TurDto; yeni: boolean }> {
    const sefer = await this.o.db.skTrainSefer.findUniqueOrThrow({ where: { id: g.seferId } });
    const o = this.oynanabilir(sefer.dersId);
    return this.turAcIc({ sefer, kalipId: o?.ders.kalip ?? '', karar: g.karar, idemKey: g.idemKey, oyuncuKarari: false, sinyalId: g.sinyalId ?? null });
  }

  private async turAcIc(g: { sefer: SkTrainSefer; kalipId: string; karar: unknown; idemKey: string | null; oyuncuKarari: boolean; sinyalId: string | null }): Promise<{ tur: TurDto; yeni: boolean }> {
    const { sefer } = g;
    const simdi = this.o.saat();
    const tekrar = async () => {
      if (!g.idemKey) return null;
      const t = await this.o.db.skTrainTur.findUnique({ where: { idemKey: g.idemKey }, include: { dolumlar: true } });
      return t ? { tur: turDtoTemiz(t), yeni: false } : null;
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
    const canli = o.kalip.canliFiyatGerekir ? await this.canliTaze(this.canliSembol(o, karar), simdi) : null;

    try {
      const turId = await this.o.db.$transaction(async (tx) => {
        await this.kilitle(tx, sefer.id);
        const s = await tx.skTrainSefer.findUniqueOrThrow({ where: { id: sefer.id } });
        if (s.durum !== 'ACIK') throw new TrainHatasi('CAMPAIGN_CLOSED', 'Campaign is closed', { durum: s.durum });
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
      const t = await this.o.db.skTrainTur.findUniqueOrThrow({ where: { id: turId }, include: { dolumlar: true } });
      return { tur: turDtoTemiz(t), yeni: true };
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
    const t0 = await this.o.db.skTrainTur.findFirst({ where: { id: turId, userId } });
    if (!t0) throw new HttpError(404, 'Round not found', undefined, 'ROUND_NOT_FOUND');
    if (TERMINAL_TUR_DURUMLARI.has(t0.durum)) throw new TrainHatasi('ROUND_CLOSED', 'Round is closed', { durum: t0.durum });
    const kalip = this.kalip(t0.kalip);
    if (!kalip?.kararVer) throw new TrainHatasi('INVALID_DECISION', 'This round takes no in-round decision');
    const simdi = this.o.saat();
    const k = kalip.kararCanliFiyatGerekir;
    const gerekir = k === undefined ? kalip.canliFiyatGerekir : typeof k === 'function' ? k(g.data.karar) : k;
    // B2: gerekmiyorsa bayat fiyat 409 değildir — taze varsa verilir, yoksa null.
    const canli = gerekir ? await this.canliTaze(t0.sembol, simdi) : await this.canliVarsa(t0.sembol, simdi);

    const sonuc = await this.o.db.$transaction(async (tx) => {
      await this.kilitle(tx, t0.seferId, t0.id);
      const t = await tx.skTrainTur.findUniqueOrThrow({ where: { id: t0.id }, include: { dolumlar: true } });
      if (TERMINAL_TUR_DURUMLARI.has(t.durum)) throw new TrainHatasi('ROUND_CLOSED', 'Round is closed', { durum: t.durum });
      const m = motorOku(t.sonucJson);
      const b = birikimBaslat(t, m);
      adimEkle(b, kalip.kararVer!(m.sabitler, this.gorunum(t, m), g.data.karar, canli, simdi));
      const r = await this.yaz(tx, t, b, 'OYUNCU', simdi);
      if (!t.oyuncuKarari) {
        await tx.skTrainTur.update({ where: { id: t.id }, data: { oyuncuKarari: true, kararAni: new Date(simdi) } });
      }
      return r;
    });
    if (t0.sinyalId) await this.o.pushIptal(userId, `sinyal:${t0.sinyalId}`); // 14c: oyuncu harekete geçti
    await this.sonrasi(sonuc, simdi);
    return turDtoTemiz(await this.o.db.skTrainTur.findUniqueOrThrow({ where: { id: turId }, include: { dolumlar: true } }));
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
        });
      } catch (error) {
        logger.error('sk.train.tur_ic_durum_yok', { turId: t.id, error: String((error as Error)?.message ?? error) });
      }
    }
    return out;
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
      if (!kayit || kayit.tamamMs < x.closeTime) throw new IslemKaydiYok(x.openTime);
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

  /** Gerçek veri alınamadı (§3.7 · KARAR 33): VOID, kayıt kalır, bakiye/seri/ödül yok; zil. Terminal tur no-op. */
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
      adimEkle(b, { durum: 'VOID', dolumlar: [], durumVerisi: m.durumVerisi, sonuc: { void: neden, ...ayrinti } });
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
        if (!taze.has(t.sembol)) taze.set(t.sembol, (await this.canliVarsa(t.sembol, simdi)) !== null);
        const canliTaze = taze.get(t.sembol)!;
        if (!kalip.kopusVoidEdilirMi!(m.sabitler, this.gorunum(t, m), simdi, canliTaze)) continue;
        const v = await this.voidEt(t.id, KOPUS_VOID_NEDENI, { canliTaze }, an);
        if (v.durum === 'VOID' && v.kapandi?.getTime() === simdi) sayi += 1;
      } catch (error) {
        logger.error('sk.train.kopus_failed', { turId: t.id, error: String((error as Error)?.message ?? error) });
      }
    }
    return sayi;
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
    }
    const r = await tx.skTrainTur.updateMany({ where: { id: t.id, durum: onceki }, data: veri });
    if (r.count !== 1) throw new Error(`train: koşullu geçiş tutmadı (${t.id} ${onceki})`);
    await jsonbYaz(tx, t.id, { sonuc: sonucNesnesi(b.motor, b.terminal ? b.sonuc : null) });
    if (b.dolumlar.length) await tx.skTrainDolum.createMany({ data: b.dolumlar.map((d) => ({ turId: t.id, ...dolumVerisi(d) })) });

    const sefer = await tx.skTrainSefer.findUniqueOrThrow({ where: { id: t.seferId } });
    let seferSonu: Yazim['seferSonu'] = null;
    if (b.terminal && b.durum !== 'VOID') {
      const kapandi = b.durum === 'KAPANDI';
      const bitenTur = sefer.bitenTur + (kapandi ? 1 : 0);
      const seferVeri: Prisma.SkTrainSeferUpdateInput = {};
      if (kapandi) {
        seferVeri.bakiyeP1x = { increment: BigInt(b.netP1x!) };
        seferVeri.bitenTur = { increment: 1 };
      }
      if (sefer.durum === 'ACIK') {
        const son = b.seferSonu ?? (sefer.hedefTur !== null && bitenTur >= sefer.hedefTur ? 'BITTI' : null);
        if (son) {
          seferVeri.durum = son;
          seferVeri.bitti = new Date(simdi);
          seferSonu = { seferId: sefer.id, durum: son };
        }
      }
      if (Object.keys(seferVeri).length) await tx.skTrainSefer.update({ where: { id: sefer.id }, data: seferVeri });
      if (seferSonu) seferSonu.kosulTuttu = await this.kosulTuttu(tx, t, sefer.id);
    }
    const tur = await tx.skTrainTur.findUniqueOrThrow({ where: { id: t.id } });
    return { tur, dersId: sefer.dersId, terminal: b.terminal, turKapandi: b.terminal && b.durum === 'KAPANDI', seferSonu };
  }

  /** Kalıbın sefer koşulu (TS-5 T4); kalıp söylemiyorsa ya da hata atarsa undefined (geçiş geri alınmaz). */
  private async kosulTuttu(tx: Tx, t: SkTrainTur, seferId: string): Promise<boolean | undefined> {
    const kalip = this.kalip(t.kalip);
    if (!kalip?.kosulTuttu) return undefined;
    try {
      const turlar = await tx.skTrainTur.findMany({ where: { seferId }, orderBy: { sira: 'asc' }, select: { durum: true, oyuncuKarari: true, netP1x: true, sonucJson: true } });
      const ozet = turlar.map((x) => ({ durum: x.durum, oyuncuKarari: x.oyuncuKarari, netP1x: x.netP1x === null ? null : Number(x.netP1x), sonuc: herkeseAcikSonuc(x.sonucJson) }));
      return kalip.kosulTuttu(motorOku(t.sonucJson).sabitler, ozet);
    } catch (error) {
      logger.error('sk.train.kosul_failed', { turId: t.id, error: String((error as Error)?.message ?? error) });
      return undefined;
    }
  }

  /** İşlem SONRASI (commit'ten sonra; en iyi çaba): WS karesi + zil + TS-5 kancaları. */
  private async sonrasi(s: Yazim, simdi: number): Promise<void> {
    if (!s.terminal) return;
    const { tur } = s;
    const an = new Date(simdi);
    await this.o.yayinla(tur.userId, { turId: tur.id, seferId: tur.seferId, durum: tur.durum }, an);
    const zil = tur.kapatan === 'SUNUCU' && tur.oyuncuKarari && (tur.durum === 'KAPANDI' || tur.durum === 'VOID');
    if (zil) {
      try {
        await this.o.bildir(
          {
            userId: tur.userId,
            olay: `tur:${tur.id}:${tur.durum === 'VOID' ? 'void' : 'sonuc'}`,
            aksiyon: false, // tur sonucu eylem istemez → push yok (§9 D6)
            konu: NotificationTopic.TRADE,
            metin: zilMetni(tur, s.dersId, tur.durum),
            veri: { turId: tur.id, seferId: tur.seferId },
          },
          an,
        );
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
  seferSonu: { seferId: string; durum: 'BITTI' | 'IFLAS'; kosulTuttu?: boolean } | null;
}

/** B4 kopuş VOID nedeni. */
export const KOPUS_VOID_NEDENI = 'offline';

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
  seferSonu?: 'BITTI' | 'IFLAS';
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
}

// ─── Dolum doğrulama ────────────────────────────────────────────────────────

/**
 * Fiyat/adet sütunu Dec(36,6) (terminalin `ActiveMission`ı, TS-0). 6 ondalığı
 * AŞAN değer sessizce yuvarlanmaz, REDDEDİLİR: kalıbın sonraki hesabı DB'den
 * okunan değerle aynı sayıyı görmeli (kalıp adedi kendisi 6 ondalığa indirir).
 * Kayan nokta artığı (…0000000003) tolere edilir.
 */
const altiOndalik = (x: number) => Math.abs(x * 1e6 - Math.round(x * 1e6)) <= 1e-3;

function dolumDogrula(d: KalipDolumu): KalipDolumu {
  const ok =
    Number.isFinite(d.zamanMs) && Number.isFinite(d.fiyat) && d.fiyat > 0 && Number.isFinite(d.adet) && d.adet > 0 &&
    (d.yon === 'BUY' || d.yon === 'SELL') && Number.isSafeInteger(d.ucretP1x) && d.ucretP1x >= 0 && typeof d.kaynak === 'string' && d.kaynak.length > 0;
  if (!ok) throw new RangeError('train: geçersiz dolum');
  if (!altiOndalik(d.fiyat) || !altiOndalik(d.adet)) throw new RangeError('train: dolum fiyat/adet 6 ondalığı aşıyor (Dec(36,6))');
  return { ...d, kaynak: kaynakBicimi(d.kaynak) }; // tek biçim: `aggTrade:<id>` → `gecmis-aggTrades:<id>`
}

const dolumVerisi = (d: KalipDolumu) => ({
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
