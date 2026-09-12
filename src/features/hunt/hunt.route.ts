/**
 * AV DEFTERİ (THE HUNT) — defterin uçları.
 *
 * ⚠ BAYRAK YOK, BİLEREK. Beslediği üç kanal da bayraksızdır: günün ilk
 * zinciri (`mission.progress.service`), seri günü ve mühürlü tahta
 * (`LeaderboardRewardDistribution` COMPLETED). Karanlığı ölçülemeyen bir
 * bayrağa yaslanan içerik, doğduğu gün ölü olabilir.
 *
 * ⚠ SATIŞ UCU YOK ve olmayacak: slot açan, hak üreten, mesafe kısaltan ya da
 * menzili yaklaştıran bir ödeme yolu YOKTUR. Üç uç var — durum · bildir ·
 * bırak.
 */
import { Router } from 'express';

import {
  deleteHuntHandler,
  getHuntDurumHandler,
  postHuntBildirHandler,
} from './hunt.controller';

const router = Router();

/**
 * @openapi
 * /hunt/durum:
 *   get:
 *     summary: Hedef slotları, slot tavanı ve bildirim hakkının durumu
 *     tags: [Hunt]
 *     responses:
 *       200:
 *         description: Slot satırları + tavan + hak durumu
 */
router.get('/durum', getHuntDurumHandler);

/**
 * @openapi
 * /hunt/bildir:
 *   post:
 *     summary: Hedef bildir — boş slota ilk bildirim BEDELSİZ, değiştirmek hak ister
 *     tags: [Hunt]
 *     responses:
 *       200:
 *         description: Bildirildi (hükümle birlikte — bedelsiz mi hak mı harcandı)
 *       422:
 *         description: Slot açık değil · bugün zincir kapanmadı · hak harcandı
 */
router.post('/bildir', postHuntBildirHandler);

/**
 * @openapi
 * /hunt/{slot}:
 *   delete:
 *     summary: Hedefi bırak — HAK İSTEMEZ, satır silinmez BOŞALIR
 *     tags: [Hunt]
 *     responses:
 *       200:
 *         description: Bırakıldı
 *       404:
 *         description: O slotta hedef yok
 */
router.delete('/:slot', deleteHuntHandler);

export default router;
