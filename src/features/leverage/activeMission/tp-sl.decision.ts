/**
 * TP/SL TEK KARAR NOKTASI — `liquidation.safety.decideLiquidation`'ın ikizi.
 *
 * HER İKİ değerlendirme döngüsü (`liquidation.watcher`, `activeMission.worker`)
 * yalnız bunu çağırır. HAM KARŞILAŞTIRMA YASAK — likidasyon eşiğinde tam olarak
 * bu kural ihlal edildiği için prod'da iki farklı eşik oluşmuştu (bkz.
 * liquidation.safety.ts başlığı, tests/side/side.liquidation-two-paths.test.ts).
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * YÖN — `directionOf()`'tan. Ham enum yorumu (`side === 'ATTACK'`)
 * TEKRARLANMAZ; `side` burada BİLEREK `unknown` tiplidir ki çağıranın kendi
 * yorumunu yapması imkânsız olsun.
 *
 *   LONG  (REINFORCE): TP ⇔ tick ≥ takeProfit ,  SL ⇔ tick ≤ stopLoss
 *   SHORT (ATTACK)   : TP ⇔ tick ≤ takeProfit ,  SL ⇔ tick ≥ stopLoss
 *
 * Yön çözülemezse `{ fire: false }` + `error` log: belirsiz yönle pozisyon
 * KAPATILMAZ.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * ÇAĞRI SIRASI (çağıranın sorumluluğu, burada zorlanamaz):
 *   1. `decideLiquidation` ÖNCE. 'LIQUIDATE' veya 'OBSERVE_ONLY' ⇒ TP/SL'e
 *      HİÇ BAKILMAZ.
 *      • LIQUIDATE önce, çünkü `closeActiveMission` `finalPnl = max(pnl,
 *        −baseEnergy)` tavanını YALNIZ LIQUIDATION için uygular. Boşluklu bir
 *        tick'i STOP_LOSS diye kapatmak `craftedP1x`'i teminattan daha negatif
 *        yazar ve liderlik tablosuna −%180 gibi bir kayıt düşer.
 *      • OBSERVE_ONLY de susturur, çünkü pencerenin amacı eşiği aşmış
 *        pozisyonu KAPATMAMAKTIR; aynı pozisyonu SL üzerinden kapatmak
 *        pencereyi bypass eder — hem de LIQUIDATION tavanı olmadan.
 *        DÜRÜST TAKAS: bu, oyuncunun seçtiği stop yerine (pencere kapandıktan
 *        sonra) −%100 likidasyon demektir. "Yalnız oyuncu lehine" DEĞİLDİR;
 *        seçilme sebebi tavansız-negatif kaydın daha büyük bir yalan olmasıdır.
 *   2. `pnlAtTick` çağıranın ZATEN hesapladığı değerdir; burada yeniden
 *      hesaplanmaz (tek fiyat, tek PnL).
 */
import { Decimal } from '@prisma/client/runtime/library';
import logger from '../../../core/config/logger';
import { directionOf } from '../sanitize-side';

export type TpSlCloseReason = 'TAKE_PROFIT' | 'STOP_LOSS';

export type TpSlDecision =
  | { fire: false }
  | { fire: true; closeReason: TpSlCloseReason };

const NO_FIRE: TpSlDecision = { fire: false };

const toDecimal = (v: Decimal | string | number | null | undefined): Decimal | null => {
  if (v == null) return null;
  if (v instanceof Decimal) return v;
  try {
    const d = new Decimal(v as string | number);
    return d.isFinite() ? d : null;
  } catch {
    return null;
  }
};

export const decideTpSl = (params: {
  /** DB enum. Yorum BU FONKSİYONUN İÇİNDE, `directionOf` ile. */
  side: unknown;
  takeProfit: Decimal | string | number | null | undefined;
  stopLoss: Decimal | string | number | null | undefined;
  tickPrice: Decimal;
  /** Çağıran ZATEN hesapladı — yeniden hesaplanmaz. */
  pnlAtTick: Decimal;
  /** Yalnız log künyesi. */
  positionId?: string;
}): TpSlDecision => {
  const { side, tickPrice, pnlAtTick, positionId } = params;
  const takeProfit = toDecimal(params.takeProfit);
  const stopLoss = toDecimal(params.stopLoss);
  if (!takeProfit && !stopLoss) return NO_FIRE;

  const direction = directionOf(side);
  if (!direction) {
    logger.error('tpsl.decide.unresolved_direction', { positionId, side: String(side) });
    return NO_FIRE;
  }

  const tpHit = takeProfit
    ? direction === 'LONG'
      ? tickPrice.gte(takeProfit)
      : tickPrice.lte(takeProfit)
    : false;

  const slHit = stopLoss
    ? direction === 'LONG'
      ? tickPrice.lte(stopLoss)
      : tickPrice.gte(stopLoss)
    : false;

  if (!tpHit && !slHit) return NO_FIRE;
  if (tpHit && !slHit) return { fire: true, closeReason: 'TAKE_PROFIT' };
  if (slHit && !tpHit) return { fire: true, closeReason: 'STOP_LOSS' };

  /* İKİSİ BİRDEN — bu mimaride ERİŞİLEMEZ, savunma katmanı olarak duruyor.
   * Değerlendirme TEK anlık tick fiyatından yapılır (bar high/low yok) ve
   * bantlar girişle KESİN olarak ayrılmıştır (LONG: SL ≤ E−g < E < E+g ≤ TP),
   * dolayısıyla `P ≥ TP` VE `P ≤ SL` aynı anda olamaz — boşluklu bir tick
   * fiyatı uzağa taşır ama TEK tarafa taşır.
   * Yine de tetiklenirse: para İKİ DALDA DA BİREBİR AYNIDIR (closePrice = tick,
   * finalPnl = calculatePnL(pos, tick)); fark yalnız ETİKETTİR. Zararlı bir
   * kapanışa "TAKE_PROFIT" demek yeni bir yalan olurdu (kartta "TP" rozeti
   * görünür), o yüzden etiket GERÇEKLEŞEN PnL'in işaretinden türetilir. */
  return {
    fire: true,
    closeReason: pnlAtTick.gte(0) ? 'TAKE_PROFIT' : 'STOP_LOSS',
  };
};
