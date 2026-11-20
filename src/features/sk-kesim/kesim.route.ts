/**
 * SK kesim uçları — `/sk/boards*` · `/sk/cutoff*` (M3 · S3-A; sözleşme
 * `M3-MIMARI-NOTU.md` §4.1 sk-kesim; DTO tablosu `Server-m3-kesim/DURUM.md`).
 *
 * Bu yönlendirici `sk.kimlikli.route` içinde `skModulKapisi(SK_CUTOFF_ENABLED)`
 * ARKASINA bağlanır: bayrak kapalıyken yüzey yoktur (404). Kesim runner'ı
 * (`jobs/scheduler.ts` › `sk.cutoff.tick`) bayraktan BAĞIMSIZ koşar: kazanılmış
 * ödül bayrak kapalı diye bekletilmez; yalnız okuma yüzeyi kapalıdır.
 */
import { Router } from 'express';

import { validator } from '../../core/middlewares/validator';
import {
  benimBoardlarimHandler,
  boardHandler,
  boardSchema,
  gecmisSchema,
  kesimGecmisiHandler,
  kesimKaydiHandler,
  sonrakiKesimHandler,
} from './kesim.controller';

export { SK_KESIM_BAYRAGI } from './kesim.bayrak'; // #272: tek tanım, controller'sız modülde

const router = Router();

/**
 * @openapi
 * /sk/boards:
 *   get:
 *     summary: Bir kulvarın board'u — bugün canlı (kaynaktan), geçmiş pencere donmuş (SkLaneEntry)
 *     description: >
 *       Yalnız KAYNAĞI kurulu kulvarlar (`lanes`); kurulmamış kulvar 404 LANE_NOT_INSTALLED.
 *       İlk 100 satır + `me`. Ödül yok: ödemeyi kesim runner'ı yapar.
 *     tags: [SK]
 *     parameters:
 *       - { in: query, name: lane, schema: { type: string }, description: "play · arcade · … (varsayılan ilk kurulu)" }
 *       - { in: query, name: window, schema: { type: string }, description: "today (varsayılan) · epoch ms · ISO tarih" }
 *     responses:
 *       200: { description: "{ lane, lanes, window, windowStart, cutoffAt, frozen, source, players, rows:[{rank,userId,handle,score,you,reward:{key,h2o,gold}}], me }" }
 *       404: { description: "SK_CUTOFF_ENABLED kapalı ya da LANE_NOT_INSTALLED" }
 *       409: { description: "ACCOUNT_REQUIRED" }
 */
router.get('/boards', validator(boardSchema), boardHandler);

/**
 * @openapi
 * /sk/boards/me:
 *   get:
 *     summary: Bugün her kurulu kulvardaki sıram + saf önizleme ödülü
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ windowStart, cutoffAt, lanes:[{lane,label,rank,score,players,preview:{key,h2o,gold}}], notInstalled }" }
 *       404: { description: "SK_CUTOFF_ENABLED kapalı" }
 */
router.get('/boards/me', benimBoardlarimHandler);

/**
 * @openapi
 * /sk/cutoff/next:
 *   get:
 *     summary: Sıradaki kesim — an, kulvar havuzları, sıram ve önizleme, kaynak izi kodları
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ nextCutoffAt, windowStart, remainingMs, closesWeek, closesMonth, lanes:[…+pool], notInstalled, rentDue, lastCutoffAt, kaynakIzi }" }
 *       404: { description: "SK_CUTOFF_ENABLED kapalı" }
 */
router.get('/cutoff/next', sonrakiKesimHandler);

/**
 * @openapi
 * /sk/cutoff/history:
 *   get:
 *     summary: Kendi kesim kayıtlarım (yeni → eski, imleçli)
 *     tags: [SK]
 *     parameters:
 *       - { in: query, name: cursor, schema: { type: string }, description: "epoch ms (windowStart) — bundan eski" }
 *       - { in: query, name: limit, schema: { type: integer }, description: "1..50, varsayılan 20" }
 *     responses:
 *       200: { description: "{ records:[KesimKaydi], nextCursor }" }
 *       404: { description: "SK_CUTOFF_ENABLED kapalı" }
 */
router.get('/cutoff/history', validator(gecmisSchema), kesimGecmisiHandler);

/**
 * @openapi
 * /sk/cutoff/{windowStart}:
 *   get:
 *     summary: Bir pencerenin imzalı kesim kaydım
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: windowStart, required: true, schema: { type: string }, description: "epoch ms ya da ISO tarih (UTC gün başına yuvarlanır)" }
 *     responses:
 *       200: { description: "KesimKaydi + canon (imzanın konusu `sk-cutoff:<digest>`)" }
 *       404: { description: "SK_CUTOFF_ENABLED kapalı ya da CUTOFF_NOT_FOUND" }
 */
router.get('/cutoff/:windowStart', kesimKaydiHandler);

export default router;
