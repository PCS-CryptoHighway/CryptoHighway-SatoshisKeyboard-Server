/**
 * `/sk` denetleyicileri (M1-B1, 2026-09-21).
 * Karar YOK: kapı ve veri `sk.service.ts`te; burası yalnız HTTP'ye çevirir.
 */
import { NextFunction, Request, Response } from 'express';

import { AuthRequest } from '../../core/types/request';
import { canliOlc, oyuncuYuku } from './kaynak-izi.service';
import { bayrakAcikMi, bootstrap, skAcikMi, skModulAcikMi, sunucuZamani } from './sk.service';

/**
 * Bayrak kapalıysa yüzey YOKTUR: 404. Gerekçe `sk.service.ts` başlığında
 * (403/503 2.0'ın varlığını ilan ederdi).
 */
export async function skKapisi(_req: Request, res: Response, next: NextFunction) {
  try {
    if (!(await skAcikMi())) {
      res.status(404).json({ message: 'Not Found' });
      return;
    }
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Kimlikli bir SK modülünün kapısı (M1-C · S1). Şemsiye kapısından SONRA
 * ve `authenticator`dan SONRA koşar; modül bayrağı bu kullanıcı için
 * kapalıysa yine **404** — şemsiyeyle aynı gerekçe.
 */
export function skModulKapisi(bayrak: string) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const uid = req.user?.uid;
      if (!uid || !(await skModulAcikMi(uid, bayrak))) {
        res.status(404).json({ message: 'Not Found' });
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Kimlik ÖNCESİ bir SK modülünün kapısı (KAYNAK İZİ, 2026-09-25). Şemsiye
 * kapısından SONRA koşar; oturum olmadığı için bayrak GLOBAL okunur
 * (`bayrakAcikMi`, belirsizlikte kapalı). Kapalıysa **404** — şemsiyeyle
 * aynı gerekçe.
 */
export function skGlobalModulKapisi(bayrak: string) {
  return async (_req: Request, res: Response, next: NextFunction) => {
    try {
      if (!(await bayrakAcikMi(bayrak))) {
        res.status(404).json({ message: 'Not Found' });
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function timeHandler(_req: Request, res: Response) {
  res.json(sunucuZamani());
}

export async function bootstrapHandler(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await bootstrap());
  } catch (error) {
    next(error);
  }
}

/** `GET /sk/kaynak-izi` — oyuncu yükü (iç alan yok; bkz. `kaynak-izi.service.ts`). */
export function kaynakIziHandler(_req: Request, res: Response) {
  res.json(oyuncuYuku());
}

/**
 * `GET /sk/kaynak-izi/:kod/canli` — kayıttaki uca canlı gider. Ölçülemezse
 * 503 OFFLINE; değer UYDURULMAZ.
 */
export async function kaynakIziCanliHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const cevap = await canliOlc(String(req.params.kod ?? ''));
    switch (cevap.tur) {
      case 'BILINMEYEN':
        res.status(404).json({ hata: 'bilinmeyen kod' });
        return;
      case 'CANLI_YOK':
        res.status(400).json({ hata: 'canlı ölçüm yok' });
        return;
      case 'OFFLINE':
        res.status(503).json({ durum: 'OFFLINE' });
        return;
      case 'OLCULDU':
        res.json(cevap.sonuc);
        return;
    }
  } catch (error) {
    next(error);
  }
}
