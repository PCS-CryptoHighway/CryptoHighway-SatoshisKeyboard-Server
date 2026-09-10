/**
 * WHAT REMAINS — sıfırlanmayan defterin uçları.
 *
 * ⚠ BAYRAK YOK, BİLEREK. Quest/season/events/daily uçları bir `*_ENABLED`
 * arkasında doğar; bu hat doğmaz. Sebebi ölçüm: `QUESTS_ENABLED`in canlı
 * değeri KODDAN OKUNAMIYOR (feature-flag seed'i "prod'da CANLI" diyor,
 * 08-26 envanteri ve LAUNCH_FLAGS_RUNBOOK satırın DB'de olmadığını söylüyor).
 * Karanlığı ölçülemeyen bir bayrağa yaslanan içerik, doğduğu gün ölü olabilir.
 * Bu defterin beslendiği zincir (`lfa.socket.ts` → `mission.progress.service`
 * → `user-record.service`) uçtan uca bayraksızdır ve ölçüldü.
 */
import { Router } from 'express';
import { claimBasamakHandler, getDefterHandler } from './defter.controller';

const router = Router();

/**
 * @openapi
 * /ledger:
 *   get:
 *     summary: WHAT REMAINS — ömür sayaçları + basamak durumları
 *     tags: [Ledger]
 *     responses:
 *       200:
 *         description: Sayaçlar, basamaklar (ulaşıldı/toplandı) ve katalog metni
 */
router.get('/', getDefterHandler);

/**
 * @openapi
 * /ledger/claim:
 *   post:
 *     summary: Bir basamağı topla — eşik sunucuda doğrulanır, ödeme idempotent
 *     tags: [Ledger]
 *     responses:
 *       200:
 *         description: Toplandı ya da (aynı basamak daha önce alınmışsa) tekrar
 *       400:
 *         description: Basamağa ulaşılmadı ya da kod geçersiz
 *       403:
 *         description: ACCOUNT_LINK_REQUIRED — misafir hesap ödül alamaz
 */
router.post('/claim', claimBasamakHandler);

export default router;
