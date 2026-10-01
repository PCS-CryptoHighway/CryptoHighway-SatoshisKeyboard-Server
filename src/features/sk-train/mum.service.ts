/**
 * TRAIN · MUM HATTI (TS-1, 2026-10-02) — TRAIN-MIMARI-NOTU §3.6 · §3.7 ·
 * DERSLER KARAR 5 + 33 (eski §9 D7).
 *
 * Oyuncu yokken açık turu SUNUCU yürütür; sonuç yalnız KAPANMIŞ gerçek
 * mumdan. Kline WS eklenmez (`binance.service.ts` paylaşılan dosya); worker
 * her aralık sınırından `MUM_GECIKME_MS` sonra kapanmış mumu Binance'in
 * geçmiş kaydından (REST klines, `startTime`) alır.
 *
 * ⚠ `klines.service.ts › getKlines` BURADA KULLANILMAZ: önbellek anahtarı
 *   (sembol, aralık, limit) ve TTL aralığın yarısı → önbellekteki cevabın son
 *   mumu, önbelleğe yazıldığı an AÇIK olan mumdur; okunduğu an `closeTime`ı
 *   geçmiş olabilir ve yarım OHLC "kapanmış" sanılırdı (kapanmamış mum karar
 *   verirdi). Ayrıca `startTime` almaz (geri dolum ister). Kaynak aynıdır
 *   (`KLINES_KAYNAK_URL`, anahtarsız public uç); burada önbelleksiz okunur,
 *   kapanmışlık İSTEK anına göre süzülür.
 *
 * GERİ DOLUM (KARAR 33): mum gelmezse tur BEKLER; bağlantı dönünce kaçan
 * kapanmış mumlar aynı borsanın geçmiş kaydından SIRAYLA (boşluk atlanmaz)
 * işlenir. Kaynak bir mumu veremezse aynı mum için `GERI_DOLUM_DENEME`
 * deneme, aralarında `denemeAraligiMs(aralik)`; hepsi düşerse o mumu bekleyen
 * turlar VOID (kayıt kalır, ödül/seri yok, zil). Tahmini mum, ara değer,
 * sessiz sabit fiyat, replay YOK.
 *
 * Sabitler (kaynak izi kodları kuraldan türedi — `kayit.json` › kod_kurali;
 * kayıt satırları TS-3'ün dosyasına devredildi, metin `DURUM.md` TS-1):
 *   `MUM_GECIKME_MS` SZ1YFECZ · `GERI_DOLUM_DENEME` + `denemeAraligiMs`
 *   SZ1ZSKQ8 — ölçüm DURUM'da (2026-10-02, data-api.binance.vision).
 */
import axios from 'axios';

import logger from '../../core/config/logger';
import { KLINES_KAYNAK_URL, type Mum } from '../market/klines.service';
import { KLINE_ARALIK_MS, KLINE_LIMIT_UST, type KlineAraligi } from '../market/klines.schema';

/** Aralık sınırından sonra bekleme (§3.6 "+5 sn"; ölçüm: kapanan mum sınırdan ≤ 0,3 sn sonra kesin). Kaynak izi SZ1YFECZ. */
export const MUM_GECIKME_MS = 5_000;
/** Aynı eksik mum için deneme sayısı; sonra VOID (TS-1 · KARAR 33). Kaynak izi SZ1ZSKQ8. */
export const GERI_DOLUM_DENEME = 3;
/** Tek istek tavanı (ölçülen p95 ≪ bu; `klines.service.ts` ile aynı). */
export const ISTEK_ZAMAN_ASIMI_MS = 10_000;
/** Bir tikte bir grup için en çok sayfa (1000 mum/sayfa). Kalan bir sonraki tikte — eksik SAYILMAZ. */
export const TIK_BASI_SAYFA = 5;
export const VOID_NEDENI = 'market-data-unavailable';

export const aralikMs = (aralik: string): number | null =>
  Object.prototype.hasOwnProperty.call(KLINE_ARALIK_MS, aralik) ? KLINE_ARALIK_MS[aralik as KlineAraligi] : null;

function iv(aralik: string): number {
  const ms = aralikMs(aralik);
  if (ms === null) throw new RangeError(`train: mum aralığı değil: ${aralik}`);
  return ms;
}

/**
 * Denemeler arası bekleme = aralığın kendisi (Kaynak izi SZ1ZSKQ8): her yeni
 * mum sınırı doğal bir yeniden deneme anıdır ve tek istek kaçan bütün
 * mumları birlikte ister. Süre tavanı ⇒ eksik mumun beklenen anından
 * itibaren (GERI_DOLUM_DENEME − 1) × aralık; 15m'de 30 dk.
 */
export const denemeAraligiMs = (aralik: string): number => iv(aralik);

/** `simdi`de güvenle okunabilen SON kapanmış mumun açılışı (sınır + gecikme geçmiş olmalı). */
export function sonHazirMumMs(aralik: string, simdiMs: number): number {
  const ms = iv(aralik);
  return Math.floor((simdiMs - MUM_GECIKME_MS) / ms) * ms - ms;
}

/** Turun ilk mumu: açılış anını İÇEREN mum (kalıp giriş anını `dolumlar[0].zamanMs`ten bilir). */
export function ilkMumMs(aralik: string, acilisAniMs: number): number {
  const ms = iv(aralik);
  return Math.floor(acilisAniMs / ms) * ms;
}

/** Kaynak: `startTime`dan itibaren en çok `limit` mum. Cevap yok/bozuk → null (boş dizi başarının şekli değildir). */
export interface MumKaynagi {
  getir(sembol: string, aralik: string, baslangicMs: number, limit: number): Promise<Mum[] | null>;
}

const sayi = (v: unknown): number => (typeof v === 'number' ? v : Number(v));

/** Binance satırı → Mum; biçim bozuksa ya da `closeTime ≠ openTime + aralık − 1` ise null. */
export function binanceSatiri(satir: unknown, aralik: string): Mum | null {
  if (!Array.isArray(satir) || satir.length < 7) return null;
  const m: Mum = {
    openTime: sayi(satir[0]), open: sayi(satir[1]), high: sayi(satir[2]), low: sayi(satir[3]),
    close: sayi(satir[4]), volume: sayi(satir[5]), closeTime: sayi(satir[6]),
  };
  if (!Object.values(m).every(Number.isFinite)) return null;
  return m.closeTime === m.openTime + iv(aralik) - 1 ? m : null;
}

export function binanceMumKaynagi(url: string = KLINES_KAYNAK_URL): MumKaynagi {
  return {
    async getir(sembol, aralik, baslangicMs, limit) {
      try {
        const { data } = await axios.get(url, {
          params: { symbol: sembol, interval: aralik, startTime: baslangicMs, limit },
          headers: { 'User-Agent': 'CryptoHighway-Server/Train' },
          timeout: ISTEK_ZAMAN_ASIMI_MS,
        });
        if (!Array.isArray(data)) return null;
        const mumlar = data.map((s) => binanceSatiri(s, aralik));
        return mumlar.every((m): m is Mum => m !== null) ? mumlar : null;
      } catch (error) {
        logger.warn('sk.train.klines_failed', { sembol, aralik, baslangicMs, error: String((error as Error)?.message ?? error) });
        return null;
      }
    },
  };
}

export interface KapanmisMumlar {
  /** `baslangicMs`ten başlayan, boşluksuz, kapanmış mumlar (eskiden yeniye). */
  mumlar: Mum[];
  /** Kaynağın veremediği ilk mum (ağ hatası, bozuk gövde, borsa kaydında boşluk); yoksa null. */
  eksikMs: number | null;
}

/**
 * [baslangic, sonHazir] aralığının kapanmış mumlarını SIRAYLA al. Kapanmışlık
 * `simdiMs`e göre: `closeTime < simdi` olmayan mum hiç dönmez. Bir mum eksikse
 * ondan sonrası verilmez (sırayla işlenir, boşluk atlanmaz).
 */
export async function kapanmisMumlar(
  kaynak: MumKaynagi, sembol: string, aralik: string, baslangicMs: number, sonHazirMs: number, simdiMs: number,
): Promise<KapanmisMumlar> {
  const ms = iv(aralik);
  const mumlar: Mum[] = [];
  let imlec = baslangicMs;
  for (let sayfa = 0; sayfa < TIK_BASI_SAYFA && imlec <= sonHazirMs; sayfa++) {
    const istenen = Math.min(KLINE_LIMIT_UST, Math.floor((sonHazirMs - imlec) / ms) + 1);
    const gelen = await kaynak.getir(sembol, aralik, imlec, istenen);
    if (!gelen) return { mumlar, eksikMs: imlec };
    const tekil = new Map<number, Mum>();
    for (const m of gelen) {
      if (m.openTime >= imlec && m.openTime <= sonHazirMs && m.closeTime < simdiMs && !tekil.has(m.openTime)) tekil.set(m.openTime, m);
    }
    const sirali = [...tekil.values()].sort((a, b) => a.openTime - b.openTime);
    let alinan = 0;
    for (const m of sirali) {
      if (m.openTime !== imlec) return { mumlar, eksikMs: imlec }; // borsa kaydında boşluk: atlanmaz
      mumlar.push(m);
      imlec += ms;
      alinan += 1;
    }
    if (alinan < istenen) return { mumlar, eksikMs: imlec };
  }
  return { mumlar, eksikMs: null };
}

// ─── HAT: açık turları gruplar, sınırda mum alır, geri doldurur, VOID eder ───

/** Hattın gördüğü tur (tur.service doldurur). */
export interface HatTuru {
  id: string;
  sembol: string;
  aralik: string;
  /** Bu tura verilecek sıradaki mumun açılışı. */
  siradakiMumMs: number;
}

export interface HatServisi {
  acikTurlar(): Promise<HatTuru[]>;
  mumlariIsle(turId: string, mumlar: readonly Mum[], simdi: Date): Promise<unknown>;
  voidEt(turId: string, neden: string, ayrinti: Record<string, unknown>, simdi: Date): Promise<unknown>;
}

interface GrupDurumu {
  eksikMs: number;
  denemeler: number;
  sonrakiDenemeMs: number;
}

export interface TikSonucu {
  /** Mum verilen tur sayısı. */
  islenen: number;
  /** Bu tikte VOID edilen tur. */
  voidEdilen: number;
  /** Bu tikte düşen (sayılan) deneme. */
  dusenDeneme: number;
  /** Kaynağa giden grup sorgusu. */
  sorgu: number;
}

export class MumHatti {
  /** (sembol|aralık) → eksik mum deneme durumu. Süreç yeniden başlarsa sayaç sıfırlanır (tur daha UZUN bekler, kısa değil). */
  private readonly gruplar = new Map<string, GrupDurumu>();
  /** İşlerken hata veren tur (kalıp kusuru) — veri eksiği DEĞİL: VOID edilmez, aralıkla yeniden denenir. */
  private readonly hataliTurlar = new Map<string, number>();

  constructor(
    private readonly servis: HatServisi,
    private readonly kaynak: MumKaynagi,
  ) {}

  /** Test/ölçüm: grubun bekleyen deneme durumu. */
  grupDurumu(sembol: string, aralik: string): Readonly<GrupDurumu> | undefined {
    return this.gruplar.get(`${sembol}|${aralik}`);
  }

  async tikle(simdi: Date): Promise<TikSonucu> {
    const t = simdi.getTime();
    const sonuc: TikSonucu = { islenen: 0, voidEdilen: 0, dusenDeneme: 0, sorgu: 0 };
    for (const [id, bitis] of this.hataliTurlar) if (bitis <= t) this.hataliTurlar.delete(id);

    const gruplar = new Map<string, HatTuru[]>();
    for (const tur of await this.servis.acikTurlar()) {
      if (aralikMs(tur.aralik) === null || this.hataliTurlar.has(tur.id)) continue; // anlık kalıp (P07) mum beklemez
      const k = `${tur.sembol}|${tur.aralik}`;
      gruplar.set(k, [...(gruplar.get(k) ?? []), tur]);
    }

    for (const [anahtar, turlar] of gruplar) {
      const { sembol, aralik } = turlar[0]!;
      const ms = iv(aralik);
      const sonHazir = sonHazirMumMs(aralik, t);
      const gerekli = Math.min(...turlar.map((x) => x.siradakiMumMs));
      if (gerekli > sonHazir) continue;
      const durum = this.gruplar.get(anahtar);
      if (durum && t < durum.sonrakiDenemeMs) continue;

      sonuc.sorgu += 1;
      const { mumlar, eksikMs } = await kapanmisMumlar(this.kaynak, sembol, aralik, gerekli, sonHazir, t);
      const sonraki = new Map<string, number>();
      for (const tur of turlar) {
        const bas = (tur.siradakiMumMs - gerekli) / ms;
        const kendi = Number.isInteger(bas) && bas >= 0 ? mumlar.slice(bas) : [];
        sonraki.set(tur.id, tur.siradakiMumMs + kendi.length * ms);
        if (kendi.length === 0) continue;
        try {
          await this.servis.mumlariIsle(tur.id, kendi, simdi);
          sonuc.islenen += 1;
        } catch (error) {
          this.hataliTurlar.set(tur.id, t + denemeAraligiMs(aralik));
          logger.error('sk.train.tur_isleme_failed', { turId: tur.id, error: String((error as Error)?.message ?? error) });
        }
      }

      if (eksikMs === null) {
        this.gruplar.delete(anahtar);
        continue;
      }
      const yeni: GrupDurumu = durum && durum.eksikMs === eksikMs ? { ...durum } : { eksikMs, denemeler: 0, sonrakiDenemeMs: 0 };
      yeni.denemeler += 1;
      sonuc.dusenDeneme += 1;
      logger.warn('sk.train.mum_eksik', { sembol, aralik, eksikMs, deneme: yeni.denemeler });
      if (yeni.denemeler < GERI_DOLUM_DENEME) {
        yeni.sonrakiDenemeMs = t + denemeAraligiMs(aralik);
        this.gruplar.set(anahtar, yeni);
        continue;
      }
      this.gruplar.delete(anahtar);
      for (const tur of turlar) {
        if ((sonraki.get(tur.id) ?? tur.siradakiMumMs) > eksikMs) continue; // eksik mumu beklemiyor
        try {
          await this.servis.voidEt(tur.id, VOID_NEDENI, { sembol, aralik, eksikMumMs: eksikMs, deneme: yeni.denemeler }, simdi);
          sonuc.voidEdilen += 1;
        } catch (error) {
          logger.error('sk.train.void_failed', { turId: tur.id, error: String((error as Error)?.message ?? error) });
        }
      }
    }
    return sonuc;
  }
}
