/**
 * `/sk/sunum/*` — Presenter (M5 · S6-c, 2026-10-01). Kayıt `sk.kimlikli.route.ts`:
 * şemsiye (`SK_BOOTSTRAP_ENABLED`) + `authenticator` bu router'dan ÖNCE koşar.
 * Bu router'ın kendi kapısı (`sunumKapisi`) her uçta: ADMIN rolü VE
 * `SK_PRESENTER_ENABLED` (bu kullanıcı için) — biri yoksa 404.
 * Kurallar ve gerekçe `sunum.service.ts` başlığında.
 */
import { NextFunction, Response, Router } from 'express';

import { hasRole } from '../../core/services/permission.service';
import { AuthRequest } from '../../core/types/request';
import { skModulAcikMi } from '../sk/sk.service';
import { SK_PRESENTER_BAYRAGI, SUNUM_ROLU, saatKur, sunumDurumu, zorla } from './sunum.service';

/** Rol VE bayrak; biri yoksa 404 (presenter'ın varlığı sızmaz). */
export async function sunumKapisi(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const uid = req.user?.uid;
    if (!uid || !hasRole(SUNUM_ROLU) || !(await skModulAcikMi(uid, SK_PRESENTER_BAYRAGI))) {
      res.status(404).json({ message: 'Not Found' });
      return;
    }
    next();
  } catch (error) {
    next(error);
  }
}

const sar =
  (f: (req: AuthRequest, uid: string) => Promise<unknown>) =>
  async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.json(await f(req, req.user!.uid));
    } catch (error) {
      next(error);
    }
  };

const router = Router();
router.use(sunumKapisi);

/**
 * @openapi
 * /sk/sunum/durum:
 *   get:
 *     summary: Presenter durumu — kim, hangi sunucu, hangi güçler
 *     description: >
 *       Yalnız ADMIN rolü VE SK_PRESENTER_ENABLED (kullanıcı-bazlı) ile; biri yoksa 404.
 *       guc her ortamda beat · bilgi · sessiz · gecikme; saat · zorla yalnız üretim dışı sunucuda
 *       ve yalnız kum havuzu hesabında (o zaman zorlaTurleri dolu). saatOfsetMs = GET /sk/time ofseti
 *       (üretimde her zaman 0).
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ acik:true, roller[], sunucuOrtami: production|staging|local, guc[], kumHavuzu, saatOfsetMs, zorlaTurleri[] }" }
 *       404: { description: Rol ya da SK_PRESENTER_ENABLED yok }
 */
router.get('/durum', sar((_req, uid) => sunumDurumu(uid)));

/**
 * @openapi
 * /sk/sunum/saat:
 *   post:
 *     summary: GET /sk/time ofsetini kur (yalnız üretim dışı + kum havuzu)
 *     description: >
 *       Ofset süreç belleğindedir (yeniden başlatınca 0) ve o sunucunun bütün /sk/time okuyucularına
 *       uygulanır; arena ve kesim saatleri kaymaz. Her çağrı önce SkSunumKaydi'na yazılır.
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [ofsetMs], properties: { ofsetMs: { type: integer, description: "ms; |ofsetMs| ≤ 31 gün; 0 = sıfırla" } } }
 *     responses:
 *       200: { description: "{ kayitId, oncekiMs, ofsetMs, epochMs, iso }" }
 *       400: { description: CLOCK_OFFSET_INVALID (tamsayı değil ya da tavan dışı) }
 *       403: { description: PRESENTER_PRODUCTION (üretim sunucusu) · SANDBOX_ONLY (kum havuzu dışı hesap) }
 *       404: { description: Rol ya da SK_PRESENTER_ENABLED yok }
 */
// Gövde serviste denetlenir: önce üretim/kum havuzu kapısı (403), sonra gövde (400).
router.post('/saat', sar((req, uid) => saatKur(uid, (req.body as { ofsetMs?: unknown } | undefined)?.ofsetMs)));

/**
 * @openapi
 * /sk/sunum/zorla/{tur}:
 *   post:
 *     summary: Mevcut kancanın zorlanmış sonucu (yalnız üretim dışı + kum havuzu)
 *     description: >
 *       relic = lfa.rules rollDrop force relic · item = LASER forceItem garantili eşyası. Gerçek kural,
 *       sunucu tohumu (cevapta); eşya verilmez, para yazılmaz; satır SkSunumKaydi'na.
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: tur, required: true, schema: { type: string, enum: [relic, item] } }
 *     responses:
 *       200: { description: "{ kayitId, tur, seed, runId, sonuc: LfaDrop }" }
 *       400: { description: UNKNOWN_FORCE_KIND }
 *       403: { description: PRESENTER_PRODUCTION · SANDBOX_ONLY }
 *       404: { description: Rol ya da SK_PRESENTER_ENABLED yok }
 */
router.post('/zorla/:tur', sar((req, uid) => zorla(uid, String(req.params.tur ?? ''))));

export default router;
