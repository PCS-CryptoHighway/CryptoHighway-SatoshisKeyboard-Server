/**
 * ENVANTER HARİTASI — UÇ NOKTA.
 *
 * 🔴 NİYE BİR UÇ NOKTA GEREKTİ: bugünkü `GET /users/:id/items` YALNIZ sahip
 * olunan satırları döndürüyor. Yani "sahip olunmayan kart kendi kanalını
 * söyler" fikrinin taşıyacağı bir yük YOK. Kanalı olmayan içerik ölüdür
 * ([[feedback_icerik_kazanimla_gelir]]) — ve kanalı olmayan bir SÖZLEŞME de
 * öyle. Bu uç, haritanın oyuncuya ulaşan tek yoludur.
 *
 * Yetki: rota `/users/:id/items` altına asılıdır; `requirePermission` +
 * `requireSelfOrAdmin` kapıları PARENT rotada zaten duruyor (user.route.ts).
 * Burada ikinci bir kapı YAZILMAZ — kapıyı iki yere yazmak, birini
 * gevşetmenin sessiz yoludur.
 */

import { NextFunction, Response } from 'express';

import { AuthRequest } from '../../../core/types/request';
import { bosDurumMetni } from './envanter-haritasi.kurulum';
import { envanterHaritasi } from './envanter-haritasi.service';

/**
 * `GET /users/:id/items/harita`
 *
 * Katalogun TAMAMI (ACTIVE) — sahip olunan da, olunmayan da. Sahip olunmayan
 * GİZLENMEZ: katalogu gizlemek "zorluk gizlenemez" hükmünü çiğner. Kazanılan
 * şey ekran değil HÜCREdir.
 */
export async function getEnvanterHaritasiHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id: userId } = req.params;
    const dil = req.locale === 'tr' ? 'tr' : 'en';
    const kartlar = await envanterHaritasi(userId);

    res.status(200).json({
      data: kartlar.map(kart => ({
        ...kart,
        // Boş/eksik hâlin metni SUNUCUDA çözülür: istemcinin kendi cümlesini
        // uydurması, aynı hükmün iki yerde yaşaması demektir.
        bosDurumMetni: bosDurumMetni(kart.bosDurum, dil),
      })),
      meta: { toplam: kartlar.length, sahipOlunan: kartlar.filter(k => k.sahip).length },
    });
  } catch (error) {
    next(error);
  }
}
