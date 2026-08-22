import { NextFunction, Request, Response } from 'express';
import {
  createTopUp,
  updateTopUp,
  deleteTopUp,
  getTopUp,
  listTopUp,
} from './caravan.topup.service';
import { listItemRequestSchema } from '../../../core/types/schema';

export async function createTopUpHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await createTopUp(req.body);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

/** TopUp günceller. */
export async function updateTopUpHandler(req: Request, res: Response, next: NextFunction) {
  const { id } = req.params;
  try {
    const result = await updateTopUp({ id, ...req.body });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

/** TopUp siler. */
export async function deleteTopUpHandler(req: Request, res: Response, next: NextFunction) {
  const { id } = req.params;
  try {
    await deleteTopUp(id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

/** Tekil TopUp getirir. */
export async function getTopUpHandler(req: Request, res: Response, next: NextFunction) {
  const { id } = req.params;
  try {
    const result = await getTopUp(id);

    // 🔴 AYNI ALAN İKİ UÇTAN İKİ FARKLI TİPTE GİDİYORDU (2026-08-22)
    //
    // Liste yolu (`listTopUp#mapRow`) `amount` · `currency` · `defaultPrice`
    // alanlarını `.toString()` ile STRING gönderiyor; tekil yol ise servisin
    // HAM dönüşünü basıyordu — `TopUp.amount` Prisma `Decimal`, `defaultPrice`
    // ise şemada **`Float`** (⇒ JSON'da SAYI). iOS `CaravanTopups` her ikisini
    // de `let … : String` olarak **non-optional** okuyor: Swift `JSONDecoder`
    // sayıyı `String`e sokmayı REDDEDER ve hatayı TÜM yanıta yayar — ekran
    // boş açılır. (`goldValue: Int` kusurunun birebir aynısı.)
    //
    // ⚠ BUGÜN CANLI DEĞİL: iOS tekil ucu HİÇ çağırmıyor (repo taraması:
    // `"/topups/<id>"` → 0). GEREK-0065 gereği bu bir latent kusurdur — ama
    // uç açık ve çağrıldığı gün sebebi görünmeyen bir boş ekran üretir.
    //
    // ⚠ DÖNÜŞÜM SERVİSE DEĞİL BURAYA AİT: `getTopUp` aynı zamanda
    // `purchase.service`ten İÇ ÇAĞRIYLA kullanılıyor ve orada `amount`
    // **Decimal olarak** hesaba giriyor. Serviste `.toString()` yapmak para
    // yolunu kırardı. Tek fonksiyon, iki sözleşme ⇒ dönüşüm HTTP SINIRINDA.
    res.status(200).json({
      ...result,
      amount: result.amount.toString(),
      currency: result.currency.toString(),
      defaultPrice: result.defaultPrice?.toString(),
    });
  } catch (error) {
    next(error);
  }
}

/** TopUp listesini döner. */
export const listTopUpHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await listTopUp(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
