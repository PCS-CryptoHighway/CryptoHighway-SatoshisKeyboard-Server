/**
 * SEFER (THE OUTBOUND) — yolun uçları.
 *
 * ⚠ BAYRAK YOK, BİLEREK. Beslendiği iki kanal da bayraksızdır: seri günü
 * (`mission.progress.service`) ve kazanım izi (`UserItem.acquisition`).
 * Karanlığı ölçülemeyen bir bayrağa yaslanan içerik, doğduğu gün ölü olabilir.
 *
 * ⚠ SATIŞ UCU YOK ve olmayacak: bu router'da ödeme, paket, hızlandırma ya da
 * slot satın alma yolu YOKTUR. Üç uç var — gönder · durum · topla — ve bayrak
 * arkasında dördüncüsü: kalibrasyon (KARAR 128). O da satış değildir: bedel
 * yalnız P1X'tir (emek parası, satılmaz) ve basamağı yalnız zincir açar.
 */
import { Router } from 'express';

import {
  getSeferDurumHandler,
  postSeferGonderHandler,
  postSeferKalibrasyonHandler,
  postSeferToplaHandler,
} from './sefer.controller';

const router = Router();

/**
 * @openapi
 * /sefer/durum:
 *   get:
 *     summary: Açık seferler, slot tavanı ve katalog
 *     tags: [Sefer]
 *     responses:
 *       200:
 *         description: Açık sefer satırları + slot tavanı + içerik kataloğu
 */
router.get('/durum', getSeferDurumHandler);

/**
 * @openapi
 * /sefer/gonder:
 *   post:
 *     summary: Bir parçayı sefere yolla — kırılım GÖNDERİM anında yazılır
 *     tags: [Sefer]
 *     responses:
 *       200:
 *         description: Sefer açıldı; dönüş anı ve kırılım döner
 *       409:
 *         description: SEFER_ZATEN_ACIK — parça zaten yolda
 *       422:
 *         description: Pencere kapalı · slot yok · kuşanık · kazanılmamış parça
 */
router.post('/gonder', postSeferGonderHandler);

/**
 * @openapi
 * /sefer/topla:
 *   post:
 *     summary: Dönen seferi topla — ödeme idempotent, erken toplama YOK
 *     tags: [Sefer]
 *     responses:
 *       200:
 *         description: Toplandı ya da (daha önce alınmışsa) tekrar
 *       422:
 *         description: SEFER_DONMEDI — dönüş anı geçmedi
 */
router.post('/topla', postSeferToplaHandler);

/**
 * @openapi
 * /sefer/kalibrasyon:
 *   post:
 *     summary: Kalibrasyonun sıradaki basamağına P1X yatır — pencere açılır (KARAR 128)
 *     tags: [Sefer]
 *     responses:
 *       200:
 *         description: Pencere açıldı; hedef basamak, bedel ve güncel merdiven döner
 *       404:
 *         description: SEFER_KALIBRASYON_KAPALI — bayrak kapalı
 *       409:
 *         description: SEFER_KALIBRASYON_PENCERE_ACIK · SEFER_KALIBRASYON_TAVAN
 */
router.post('/kalibrasyon', postSeferKalibrasyonHandler);

export default router;
