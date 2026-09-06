import { Router, Request, Response, NextFunction } from 'express';
import { getUserCount } from '../user/user.service';
import {
  EARLY_USER_TOTAL_SLOTS,
  getEarlyUserSlotsUsed,
} from '../reward/early-user-reward.service';

const router = Router();

/**
 * 🔴 SAHTE KITLIK — ÖLÇÜLDÜ VE KAPATILDI (18.14, 2026-09-06).
 *
 * ═══ KUSUR ═══════════════════════════════════════════════════════════════
 * Bu uç `prisma.user.count()` döndürüyordu ve `remaining`i ondan çıkarıyordu.
 * Ama "ilk 10.000" kontenjanını TÜKETEN şey bir `User` satırı değil, bir
 * `EarlyUserReward` satırıdır (`early-user-reward.service` kapısı onu sayar).
 * İki farklı büyüklük, tek bir cümlede birleşiyordu.
 *
 * PROD ÖLÇÜMÜ (2026-09-06): `User` 108 ↔ tüketilmiş kontenjan **18**.
 * Yani uç *"108 alındı, 9.892 yer kaldı"* diyordu; gerçek **9.982**'ydi.
 * Şişmenin kaynağı bir kaza değil, YAPISAL:
 *   · 77 misafir — ödül `if (!user?.email) return` ile korunuyor, misafir
 *     kontenjan TÜKETEMEZ ama sayıyı şişiriyordu,
 *   · 1 sistem botu (kervan tüccarı),
 *   · Firebase karşılığı ölmüş 11 eski satır (18.11 ölçümü).
 *
 * ═══ NEDEN SADECE BİR "SAYI HATASI" DEĞİL ════════════════════════════════
 * Bu sayı bir KITLIK İDDİASIDIR: RN istemcisinde giriş ekranındaki
 * `EarlyBirdBanner` bundan besleniyor. Tüketimi 6 kat fazla göstermek,
 * aciliyeti OLMAYAN yerden üretmektir. Proje yasası açık: **sahte kıtlık
 * yok.** Bu yüzden düzeltme bir cila değil, yasa gereğidir.
 *
 * ═══ SÖZLEŞME KORUNDU ════════════════════════════════════════════════════
 * `count/limit/remaining/isEarlyBirdActive` alanları AYNI kaldı (istemci
 * arayüzü kırılmadı); `totalUsers` EK bir alan olarak eklendi ki eski sayı
 * gizlenmiş olmasın — hiçbir şey saklanmıyor, doğru yere yazılıyor.
 * `limit` artık kapının KENDİ sabitinden okunur; yerel kopya SÖKÜLDÜ.
 */

/**
 * @openapi
 * /stats/user-count:
 *   get:
 *     summary: Erken kuş kullanıcı sayısı
 *     tags: [Statistics]
 *     security: []
 *     responses:
 *       200:
 *         description: Kullanıcı sayısı bilgisi
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     count:
 *                       type: integer
 *                     limit:
 *                       type: integer
 *                       example: 10000
 *                     remaining:
 *                       type: integer
 *                     isEarlyBirdActive:
 *                       type: boolean
 */
/**
 * GET /stats/user-count
 * Public endpoint - İlk 10.000 kullanıcı için sayaç
 * Response: { count: number, limit: number, remaining: number }
 */
router.get('/user-count', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [count, totalUsers] = await Promise.all([getEarlyUserSlotsUsed(), getUserCount()]);
    const remaining = Math.max(0, EARLY_USER_TOTAL_SLOTS - count);

    res.status(200).json({
      data: {
        count,
        limit: EARLY_USER_TOTAL_SLOTS,
        remaining,
        isEarlyBirdActive: remaining > 0,
        // EK ALAN: eski sayı gizlenmedi, yalnız kıtlık iddiasından ÇIKARILDI.
        totalUsers,
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
