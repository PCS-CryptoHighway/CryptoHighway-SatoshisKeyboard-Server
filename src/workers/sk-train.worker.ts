/**
 * SK TRAIN WORKER — oyuncu yokken açık turları yürütür (TS-1, 2026-10-02) —
 * TRAIN-MIMARI-NOTU §3.6 · DERSLER KARAR 5 + 33.
 *
 * `sk-arcade.worker.ts` kalıbı: `tikle()` test edilebilir (enjekte saat),
 * `setInterval` + `mesgul` (tikler üst üste binmez), periyot 1 sn. BullMQ ve
 * cron yok (SK emsali; API süreci yüklenmez).
 *
 * Her tik: açık turlar (sembol, aralık) gruplarına ayrılır; aralık sınırı +
 * `MUM_GECIKME_MS` geçmiş ve sıradaki mumu bekleyen grup için Binance geçmiş
 * kaydından KAPANMIŞ mumlar sırayla alınır, turlara verilir; kaynak veremezse
 * aralıklı yeniden deneme, `GERI_DOLUM_DENEME` sonra VOID (`mum.service.ts`).
 * Bayrak kapısı YOK: testçinin (`allowUserIds`) açtığı tur da yürümeli;
 * açık tur yoksa tik tek bir indeksli sorgudur, kaynağa istek gitmez.
 *
 * TS-1b: tik başında kopuş taraması (kalıp yüklemi, "-" aralık dahil) ·
 * örnek akışlı turlar (`1s`) canlı `1s` örnekleri + boşlukta Binance
 * aggTrades ile · mum içi sıra isteyen mum yerine aggTrades (`mum.service.ts`).
 *
 * TS-K: tik sonunda sunucu işleri (`sunucu.isleri.ts`) — oyuncu yokken turu
 * AÇAN piyasa olayları: P02 sinyal (15m kapanışı), P05 işaret (15m kapanışı),
 * P03 aralık kırılımı (canlı fiyat, her tik). Açık sefer yoksa istek yok.
 *
 * Ölçüm: iş yapan tik `sk.train.tick.duration` basar; boş tik sessiz.
 */
import logger from '../core/config/logger';
import { redisCanliOrnekler } from '../features/sk-train/canli.fiyat';
import prisma from '../core/config/db';
import redisClient from '../core/config/redis';
import { trainIcerigi } from '../features/sk-train/icerik.yukleyici';
import { MumHatti, binanceIslemKaydi, binanceMumKaynagi, spotMumButcesi, type TikSonucu } from '../features/sk-train/mum.service';
import { perpHatKaynagi, perpIslemMumKaynagi } from '../features/sk-train/perp.kaynak';
import { P15_KAYNAK_ONEKI, perpSonIslemFiyati } from '../features/sk-train/p15.perp';
import { KLINES_KAYNAK_URL } from '../features/market/klines.service';
import { P16_SPOT_TAVANI } from '../features/market/spot.butce';
import { p16SpotBekleMs, spotButcesiVarMi } from '../features/sk-train/p16.okuma';
import { redisCanliFiyat } from '../features/sk-train/canli.fiyat';
import { TrainSunucuIsleri, trainSinyalBildirici, type SunucuIsiSonucu } from '../features/sk-train/sunucu.isleri';
import { turServisi } from '../features/sk-train/tur.service';
import { TAZE_MS } from '../features/sk-onboarding/strike.fiyat';
import { ucustakiIs } from '../core/process/surec-kapanisi';

export const SK_TRAIN_TIK_MS = 1_000;

/** Tek tik: açık turlar (mum hattı), sonra turu açan sunucu işleri (verilmişse). */
export async function tikle(hat: MumHatti, now: Date = new Date(), isler?: TrainSunucuIsleri): Promise<TikSonucu & Partial<SunucuIsiSonucu>> {
  const bas = Date.now();
  const s = await hat.tikle(now);
  const i = isler ? await isler.tikle(now) : null;
  if (s.sorgu > 0 || s.kopusVoid > 0 || (i && i.p02 + i.p03 + i.p05 + i.p15 + i.p15Akis + i.p16 > 0)) logger.info('sk.train.tick.duration', { durationMs: Date.now() - bas, ...s, ...(i ?? {}) });
  return { ...s, ...(i ?? {}) };
}

export const varsayilanHat = (): MumHatti =>
  new MumHatti(turServisi(), binanceMumKaynagi(), { canli: redisCanliOrnekler(), islemKaydi: binanceIslemKaydi(), perp: perpHatKaynagi(), perpIslem: perpIslemMumKaynagi() });

export const varsayilanIsler = (): TrainSunucuIsleri =>
  new TrainSunucuIsleri({
    db: prisma, servis: turServisi(), icerik: trainIcerigi, mumlar: binanceMumKaynagi(), canli: redisCanliFiyat(), tazeMs: TAZE_MS,
    bildirici: trainSinyalBildirici(),
    perpIslem: p15PerpKaynagi(),
    p16Butce: (simdiMs) => spotButcesiVarMi(redisClient, simdiMs), // X37: yeniden deneme spot sayacını aşmaz
    p16Mumlar: binanceMumKaynagi(KLINES_KAYNAK_URL, spotMumButcesi(P16_SPOT_TAVANI, 'p16-klines')), // X43: ilk okuma da ortak spot kapısından
    p16BekleMs: (simdiMs) => p16SpotBekleMs(redisClient, simdiMs), // X52 N1: bütçe reddi kapanışı yakmaz, kapı açılana dek erteler
  });

/**
 * S-P15-2 · S-P15-M2: P15 sunucu işinin perp kaynağı — son-işlem 15m mumları + son perp işlemi (mark okunmaz). Fiyat
 * `p15.perp.ts` ortak 1 sn belleğinden (API süreciyle Redis üzerinden paylaşılır; ağırlık 2/sn, IP bütçesine bağlı).
 */
function p15PerpKaynagi() {
  return {
    mumlar: perpIslemMumKaynagi(),
    async canli(sembol: string, simdiMs: number) {
      const i = await perpSonIslemFiyati(sembol, simdiMs);
      return i ? { sembol, fiyat: i.fiyat, zamanMs: i.zamanMs, kaynak: `${P15_KAYNAK_ONEKI}${i.zamanMs}` } : null;
    },
  };
}

export function startSkTrainWorker(hat: MumHatti = varsayilanHat(), periyotMs = SK_TRAIN_TIK_MS, isler: TrainSunucuIsleri = varsayilanIsler()): () => void {
  let mesgul = false;
  let ustUsteHata = 0;
  const zamanlayici = setInterval(() => {
    if (mesgul) return;
    mesgul = true;
    ucustakiIs(tikle(hat, new Date(), isler))
      .then(() => {
        ustUsteHata = 0;
      })
      .catch((error) => {
        ustUsteHata += 1;
        logger.error('sk.train.tick_failed', { ustUsteHata, error: String((error as Error)?.message ?? error) });
      })
      .finally(() => {
        mesgul = false;
      });
  }, periyotMs);
  logger.info('[SkTrainWorker] started', { periyotMs });
  return () => clearInterval(zamanlayici);
}
