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
 *   POST /sefer/:id/tur · POST /tur/:id/karar ................... TS-1 + TS-2x (kalıp işleyicisi)
 *   GET  /sinyaller ............................................. TS-2b
 *   GET  /dersler · /dersler/:id · POST /dersler/:id/sefer · GET /sefer/:id — §8.1'de sahibi yazılı değil (orkestra)
 */
import { Router } from 'express';

import { sinyallerUcu } from './sinyal.service'; // TS-2b

export const SK_TRAIN_BAYRAGI = 'SK_TRAIN_ENABLED';

const router = Router();
router.get('/sinyaller', sinyallerUcu); // TS-2b · P02 açık sinyal pencereleri

export default router;
