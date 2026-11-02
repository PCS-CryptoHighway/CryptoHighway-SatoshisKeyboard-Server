/**
 * `/sk/train/*` — TRAIN · TS-0 iskeleti (2026-10-02, TRAIN-MIMARI-NOTU §3.1 · §3.4).
 * `sk.kimlikli.route.ts`ye tek mount satırıyla, `SK_TRAIN_ENABLED` kapısının
 * arkasına (kapalıyken 404; istemci "kapalı" okur, hata göstermez).
 *
 * UÇ AÇMA KURALI: yapılmamış şey gösterilmez. Bu router bugün BOŞTUR — bayrak
 * açık olsa da her yol 404. Uç, gövdesi gerçek servisle yazıldığı commit'te
 * buraya eklenir; sahte/boş cevap dönen iskelet uç YOK. Sözleşme (gövde ve
 * cevap şemaları) `train.schema.ts`te. Dilimler (§8.1):
 *   GET  /home · /yollar · /ilerleme ............................ TS-5
 *   (TS-5 2026-10-02: üçü yazıldı — `ilerleme.service.ts`; yazılmamış her yol yine 404.)
 *   POST /sefer/:id/tur · POST /tur/:id/karar ................... TS-1 + TS-2x (kalıp işleyicisi)
 *   GET  /sinyaller ............................................. TS-2b
 *   GET  /dersler · /dersler/:id · POST /dersler/:id/sefer · GET /sefer/:id — §8.1'de sahibi yazılı değil (orkestra)
 *
 * TS-1 (2026-10-02): orkestra kapsam eki (d) dört sahipsiz ucu TS-1'e verdi;
 * tur uçları da tur makinesiyle birlikte açıldı. Kalıba özgü karar gövdesi
 * kalıbın `dogrula`/`kararVer`inde (TS-2x); kalıbı kayıtlı olmayan ders
 * oynanamaz → listede yok, 404 (uç açık ama yapılmamış ders gösterilmez).
 */
import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';

import { authenticatedKeyGenerator, createRateLimiter } from '../../core/middlewares/rate-limit';
import { ErrorCode, HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { dilOf } from '../sk-ilerleme/ilerleme.metin.tr';
import { trainIcerigi } from './icerik.yukleyici';
import type { DersSabitleri } from './kalip.arayuz';
import { trainKalipKaydi } from './kalip.kayit';
import { trainHome, trainIlerleme, trainYollar } from './ilerleme.service';

import { dersHandler, derslerHandler, kararHandler, onizlemeHandler, seferAcHandler, seferHandler, turAcHandler } from './tur.controller';
import { sinyallerUcu } from './sinyal.service'; // TS-2b

export const SK_TRAIN_BAYRAGI = 'SK_TRAIN_ENABLED';

const router = Router();
router.get('/sinyaller', sinyallerUcu); // TS-2b · P02 açık sinyal pencereleri

/**
 * @openapi
 * /sk/train/dersler:
 *   get:
 *     summary: Train dersleri — yalnız yayındaki ve oynanabilir (DersKartiDto[])
 *     description: '`?yol=` yol kimliğine süzer. Kilit yalnız ustalık dersinde (KARAR 31). Accept-Language tr → TR metin.'
 *     tags: [SK]
 *     responses:
 *       200: { description: '{ data: DersKartiDto[] }' }
 *       404: { description: SK_TRAIN_ENABLED kapalı }
 */
router.get('/dersler', derslerHandler);

/**
 * @openapi
 * /sk/train/dersler/{id}:
 *   get:
 *     summary: Ders kartı + nasıl çalışır + kaynak izli sabitler (DersDetayDto)
 *     tags: [SK]
 *     responses:
 *       200: { description: '{ data: DersDetayDto }' }
 *       404: { description: Bayrak kapalı · ders yok/yayında değil/oynanamaz (LESSON_NOT_FOUND) }
 */
router.get('/dersler/:id', dersHandler);

/**
 * @openapi
 * /sk/train/dersler/{id}/sefer:
 *   post:
 *     summary: Sefer aç — idempotent (açık sefer varsa o döner)
 *     tags: [SK]
 *     responses:
 *       201: { description: '{ data: SeferDto } yeni' }
 *       200: { description: '{ data: SeferDto } açık sefer' }
 *       404: { description: LESSON_NOT_FOUND }
 *       409: { description: 'LESSON_LOCKED (details.kosul tek satır) · MARKET_OFFLINE' }
 */
router.post('/dersler/:id/sefer', seferAcHandler);

/**
 * @openapi
 * /sk/train/sefer/{id}:
 *   get:
 *     summary: Sefer — defter (turlar, dolumlar, ücretler), bakiye, karne, sıradaki değerlendirme anı
 *     tags: [SK]
 *     responses:
 *       200: { description: '{ data: SeferDto }' }
 *       404: { description: CAMPAIGN_NOT_FOUND (başkasının seferi de) }
 */
router.get('/sefer/:id', seferHandler);

/**
 * @openapi
 * /sk/train/sefer/{id}/onizleme:
 *   get:
 *     summary: Tur açılmadan kararın sunucu sayıları (Blok 528 · P01 TP/SL fiyatı + ATR · S-P06 zamana-yayma kurulum özeti · S-P07 likidite tahmin defterleri)
 *     description: 'Sorguyu dersin kalıbı doğrular. P01 `?tpAtr=&slAtr=` kaydırıcı ızgarasında (yoksa ders sabiti TP_SL_VARSAYILAN); canlı fiyat bayat ya da ATR ölçülemezse alan null (409 değil). Zamana-yayma `?sembol=&tutar=&parca=&aralik=` ders seçeneklerinden (yoksa CFG_*): tutarlar, plan başına ücret, bitiş anı, sembol başına canlı fiyat. Likidite sorgusuz, yalnız tahmin bekleyen açık turda: gösterim sırasıyla parite defteri (orta · makas · merdiven noktaları) + 24 saat hacmi; alınamayan null.'
 *     tags: [SK]
 *     responses:
 *       200: { description: '{ data: P01OnizlemeDto | ZamanaYaymaOnizlemeDto | LikiditeOnizlemeDto }' }
 *       400: { description: INVALID_DECISION (ızgara/seçenek dışı ya da bozuk sorgu) }
 *       404: { description: 'CAMPAIGN_NOT_FOUND · PREVIEW_NOT_FOUND (ders önizleme vermiyor)' }
 *       409: { description: 'CAMPAIGN_CLOSED · WINDOW_CLOSED (likidite: tahmin bekleyen tur yok)' }
 */
/**
 * 528-d1 · uca özel sınır: önizleme Binance klines'a gider (memo aynı mum sınırında tekler). Oyuncu başına
 * dakikada `ONIZLEME_DAKIKA_SINIRI` (genel 300/dk sınırı Binance IP tavanını korumaz). Test ortamında
 * diğer sınırlar gibi 10.000; davranış `tests/sk/sk-train-onizleme-siniri.test.ts`te küçük tavanla.
 */
export const ONIZLEME_DAKIKA_SINIRI = 20;
/**
 * S-P07 · P07-PLAN §4 S1: ritmi ders sabitinden gelen önizleme (P07 tahmin defterleri `YENILEME_TUR_MS`'de bir) taban
 * sınırı aşarsa tavan dersin ritminden kurulur: ⌈60 000 ÷ ritim⌉ + `ONIZLEME_PAYI` (ekrana dönüşte ve ağ hatasında
 * yeniden okuma). Kova oyuncu başınadır; Binance yükü depth önbelleği sembol başına ortak olduğundan oyuncu sayısından
 * bağımsız kalır.
 */
export const ONIZLEME_PAYI = 10;
export function onizlemeDakikaSiniri(
  dersler: Iterable<{ kalip?: string; sabitler: Record<string, { deger: unknown }> }>,
  kalipTavani: (kalip: string, sabitler: Record<string, { deger: unknown }>) => number | undefined = () => undefined,
): number {
  let tavan = ONIZLEME_DAKIKA_SINIRI;
  for (const d of dersler) {
    const ritim = d.sabitler.YENILEME_TUR_MS?.deger;
    if (typeof ritim === 'number' && ritim > 0) tavan = Math.max(tavan, Math.ceil(60_000 / ritim) + ONIZLEME_PAYI);
    // S-P08 · §4 S4: kalıbın kendi önizleme tavanı (P08 kaldıraç kaydırıcısı 4/sn → 240/dk) + pay.
    const k = d.kalip ? kalipTavani(d.kalip, d.sabitler) : undefined;
    if (k !== undefined) tavan = Math.max(tavan, k + ONIZLEME_PAYI);
  }
  return tavan;
}
/** Ürün tavanı: içeriğin en sık önizleme ritmi (P07 3000 ms → 30; P08 kaydırıcı 240 → 250). */
export const ONIZLEME_URUN_SINIRI = onizlemeDakikaSiniri(trainIcerigi().dersler.values(), (kalip, sabitler) =>
  trainKalipKaydi().find((k) => k.id === kalip)?.onizlemeDakikaTavani?.(sabitler as DersSabitleri),
);
export const onizlemeSiniriKur = (limit: number) =>
  createRateLimiter({
    windowMs: 60_000,
    limit,
    keyGenerator: authenticatedKeyGenerator,
    code: ErrorCode.RATE_LIMITED_USER,
    message: 'Too many preview requests. Please try again in a minute.',
  });
export const onizlemeSiniri = onizlemeSiniriKur(process.env.NODE_ENV === 'test' ? 10_000 : ONIZLEME_URUN_SINIRI);
router.get('/sefer/:id/onizleme', onizlemeSiniri, onizlemeHandler);

/**
 * @openapi
 * /sk/train/sefer/{id}/tur:
 *   post:
 *     summary: Tur aç — gövde { kalip, karar }; karar kalıbın kendi şemasıyla doğrulanır
 *     parameters:
 *       - in: header
 *         name: Idempotency-Key
 *         required: false
 *         schema: { type: string, pattern: '^[A-Za-z0-9_-]{8,64}$' }
 *     tags: [SK]
 *     responses:
 *       201: { description: '{ data: TurDto }' }
 *       200: { description: '{ data: TurDto } aynı Idempotency-Key' }
 *       400: { description: INVALID_DECISION }
 *       404: { description: CAMPAIGN_NOT_FOUND }
 *       409: { description: 'MARKET_OFFLINE (details.yasMs) · CAMPAIGN_CLOSED' }
 */
router.post('/sefer/:id/tur', turAcHandler);

/**
 * @openapi
 * /sk/train/tur/{id}/karar:
 *   post:
 *     summary: Açık tur içindeki karar (P02 giriş, P03 çağrı, P06 durdurma) — gövde { karar }
 *     tags: [SK]
 *     responses:
 *       200: { description: '{ data: TurDto }' }
 *       400: { description: INVALID_DECISION (kalıp tur içi karar almıyor ya da gövde geçersiz) }
 *       404: { description: ROUND_NOT_FOUND }
 *       409: { description: 'ROUND_CLOSED · WINDOW_CLOSED · MARKET_OFFLINE' }
 */
router.post('/tur/:id/karar', kararHandler);

/** `{ data }` zarfı; uid authenticator'dan (Firebase ID token). */
const oku = (f: (uid: string, req: Request) => Promise<unknown>) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    const uid = (req as AuthRequest).user?.uid;
    if (!uid) throw new HttpError(401, 'Unauthorized');
    res.json({ data: await f(uid, req) });
  } catch (e) {
    next(e);
  }
};

// TS-5 (§3.4 · §3.9): ilerleme + yol/ustalık kilidi. Satın alma/claim/kilit açtırma ucu YOK.
router.get('/home', oku((uid, req) => trainHome(uid, dilOf(req.locale))));
router.get('/yollar', oku((uid, req) => trainYollar(uid, dilOf(req.locale))));
router.get('/ilerleme', oku((uid) => trainIlerleme(uid)));

export default router;
