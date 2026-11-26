/**
 * `/sk` — kimlik ÖNCESİ iki uç (M1-B1, 2026-09-21)
 *
 * Kayıt yeri `app.ts`te `app.use(authenticator)` satırının **ÜSTÜdür**:
 * uyanış (M1-C) bu iki cevabı oturum açılmadan önce ister. Bu yüzden
 * kullanıcı-bazlı hiçbir şey dönmez (bkz. `sk.service.ts` başlığı).
 *
 * Bütün yüzey tek bayrağın arkasında: kapalıyken **404** (gerekçe serviste).
 */
import { Router } from 'express';

import {
  bootstrapHandler,
  kaynakIziCanliHandler,
  kaynakIziHandler,
  skGlobalModulKapisi,
  skKapisi,
  timeHandler,
} from './sk.controller';
import { SK_KAYNAK_IZI_BAYRAGI } from './sk.service';

const router = Router();

// Kapı ROUTER düzeyinde: yeni bir `/sk` ucu eklendiğinde onu bayrağın
// arkasına koymayı HATIRLAMAK gerekmesin. Unutulabilen koruma, koruma değildir.
router.use(skKapisi);

/**
 * @openapi
 * /sk/time:
 *   get:
 *     summary: Sunucu saati (Satoshi's Keyboard · kimlik öncesi)
 *     tags: [SK]
 *     security: []
 *     responses:
 *       200:
 *         description: Sunucunun kendi saati
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 iso: { type: string, format: date-time }
 *                 epochMs: { type: integer, format: int64 }
 *                 saatOfsetMs: { type: integer, description: 'Sunum ofseti (ms); üretimde 0. Duvar saati = epochMs − saatOfsetMs (#436)' }
 *       404:
 *         description: SK yüzeyi kapalı (bayrak kapalı doğar)
 */
router.get('/time', timeHandler);

/**
 * @openapi
 * /sk/bootstrap:
 *   get:
 *     summary: Uyanışın ilk isteği — saat, SK bayrakları, iOS ve Android sürümü
 *     tags: [SK]
 *     security: []
 *     responses:
 *       200:
 *         description: Yalnız gerçekten var olan veri; kayıt yoksa alan null
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 time:
 *                   type: object
 *                   properties:
 *                     iso: { type: string, format: date-time }
 *                     epochMs: { type: integer, format: int64 }
 *                     saatOfsetMs: { type: integer, description: 'Sunum ofseti (ms); üretimde 0 (#436)' }
 *                 globalFlags:
 *                   type: object
 *                   additionalProperties: { type: boolean }
 *                 ios:
 *                   nullable: true
 *                   type: object
 *                   properties:
 *                     minVersion: { type: string }
 *                     currentVersion: { type: string }
 *                 android:
 *                   nullable: true
 *                   description: Android sürüm kapısı (S-A1) — `/app-info/ANDROID` satırı; yoksa null
 *                   type: object
 *                   properties:
 *                     minVersion: { type: string }
 *                     currentVersion: { type: string }
 *       404:
 *         description: SK yüzeyi kapalı (bayrak kapalı doğar)
 */
router.get('/bootstrap', bootstrapHandler);

// KAYNAK İZİ (DERSLER KARAR 13) — şemsiyenin ALTINDA kendi bayrağı, kapalı
// doğar. Kimlik ÖNCESİ: içerik kullanıcıya göre değişmez, bayrak global okunur.
const kaynakIziKapisi = skGlobalModulKapisi(SK_KAYNAK_IZI_BAYRAGI);

/**
 * @openapi
 * /sk/kaynak-izi:
 *   get:
 *     summary: KAYNAK İZİ kaydı — oyundaki her sayının kaynağı (oyuncu yükü)
 *     tags: [SK]
 *     security: []
 *     responses:
 *       200:
 *         description: "{ surum, kayitlar[] } — iç alanlar (kullanim, kanit, karar_satiri, anahtar, olgu, gercek_deger) yok"
 *       404:
 *         description: SK yüzeyi ya da SK_KAYNAK_IZI_ENABLED kapalı (kapalı doğar)
 */
router.get('/kaynak-izi', kaynakIziKapisi, kaynakIziHandler);

/**
 * @openapi
 * /sk/kaynak-izi/{kod}/canli:
 *   get:
 *     summary: KAYNAK İZİ canlı ölçüm — kayıttaki kamu uca şimdi gider
 *     tags: [SK]
 *     security: []
 *     parameters:
 *       - in: path
 *         name: kod
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: "{ kod, saat_utc, sonuc {en,tr}, kayitla_ayni }"
 *       400:
 *         description: Kayıtta canlı ölçer yok
 *       404:
 *         description: Bilinmeyen kod ya da yüzey kapalı
 *       503:
 *         description: "Dış uç 5 sn içinde cevap vermedi ya da hata — { durum: OFFLINE }"
 */
router.get('/kaynak-izi/:kod/canli', kaynakIziKapisi, kaynakIziCanliHandler);

export default router;
