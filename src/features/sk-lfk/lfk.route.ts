/**
 * `/sk/lfk/*` — LASER · LSA odak seansı · LFK eşyaları (M4 · S5-a, 2026-09-29)
 *
 * Kapı: `sk.kimlikli.route.ts` şemsiyeyi sınar; bu router kendi bayrağını
 * (`SK_LFK_ENABLED`, kapalı doğar) KENDİ başında sınar — kayıt tek satırdır.
 * Kapalı = 404. Gövde `{ data }` zarfında (M4-MIMARI-NOTU §4 başlığı).
 */
import { Router } from 'express';

import { validator } from '../../core/middlewares/validator';
import { skModulKapisi } from '../sk/sk.controller';
import {
  esyaDemirciDefteriHandler,
  esyaDemirciSchema,
  esyaPlusHandler,
  esyaReforgeHandler,
  esyaTakHandler,
  esyaTakSchema,
  laserBaslaHandler,
  laserBitirHandler,
  laserBitisSchema,
  lfkBenHandler,
  odakBaslaHandler,
  odakBaslatSchema,
  odakDurumHandler,
  odakErkenBitirHandler,
  odakGucuHandler,
  odakGucuSchema,
} from './lfk.controller';
import { SK_LFK_BAYRAGI } from './lfk.service';

const router = Router();

router.use(skModulKapisi(SK_LFK_BAYRAGI));

/**
 * @openapi
 * /sk/lfk/me:
 *   get:
 *     summary: LFK sayfası — eşyalar, takılı yuvalar, son koşular, açık koşu/seans, bugünün kurulu
 *     description: >
 *       Kurul yalnız gerçek DONE koşu ve seanslardan (bot yok); kimse yoksa rows boş, total 0.
 *       S5-a′: forge.open=true (M2 zarı; seed = sıradaki atışın taahhüdü, clientSeed); board satırları
 *       tier/plus taşır (kuşanılmış klavye, yoksa Standard +0); focusKeyboard = sıradaki LSA seansının
 *       klavyesi/kaldıracı/bataryası; eşyalar serial/season/reforges taşır.
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ data: { items, loadout, slots, runs, openRun, openFocus, board:{windowStart,rows,you,total}, forge, focusKeyboard } }" }
 *       404: { description: SK_LFK_ENABLED kapalı }
 *       409: { description: ACCOUNT_REQUIRED }
 */
router.get('/me', lfkBenHandler);

/**
 * @openapi
 * /sk/lfk/laser/start:
 *   post:
 *     summary: LASER koşusu — sunucu tohumu verir (açık koşu varsa onu döndürür)
 *     description: >
 *       Koşu başındaki takılı eşyalar koşuya donar. İlk hedef 250 ms'de doğar; çizelge
 *       `laser-replay.rules.ts` (sürekli zaman). 10 dk içinde bitmeyen koşu VOID.
 *     tags: [SK]
 *     responses:
 *       201: { description: "{ data: { runId, seed, targetSeed, rules, loadout, startedAt, expiresAt, resumed:false } }" }
 *       200: { description: Açık koşu geri döndü (resumed:true) }
 *       404: { description: Bayrak kapalı }
 */
router.post('/laser/start', laserBaslaHandler);

/**
 * @openapi
 * /sk/lfk/laser/finish:
 *   post:
 *     summary: Vuruş defteri → sunucu koşuyu yeniden oynar; skor/not/gold/drop sunucunun
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [runId, hits, misses, endedMs]
 *             properties:
 *               runId: { type: string }
 *               hits: { type: array, items: { type: object, properties: { i: { type: integer }, tMs: { type: number } } } }
 *               misses: { type: array, description: Yanlış tuş anları (sönmeleri sunucu sayar), items: { type: number } }
 *               powers: { type: array, items: { type: object, properties: { itemId: { type: string }, tMs: { type: number } } } }
 *               endedMs: { type: number }
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ data: { runId, status:DONE, points, quality, grade, gold, runGold, pouchGold, hits, misses, wrong, maxCombo, avgReactionRatio, drops, items, finishedAt, streak } } — tekrar çağrı aynı sonucu döner (streak yalnız ilk bitişte dolu, S5-a′)" }
 *       404: { description: RUN_NOT_FOUND }
 *       409: { description: RUN_EXPIRED (10 dk) }
 *       422: { description: "LASER_REPLAY_MISMATCH — details.reason: DEAD_TARGET · PAST_CLOCK · WALL_CLOCK · UNKNOWN_POWER · BAD_LEDGER; koşu VOID, ödül yok" }
 */
router.post('/laser/finish', validator(laserBitisSchema), laserBitirHandler);

/**
 * @openapi
 * /sk/lfk/focus/start:
 *   post:
 *     summary: LSA odak seansı — 1.000 $ bankrol MAIN'den + batarya gold, tek açık seans
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [durationS, market]
 *             properties:
 *               durationS: { type: integer, enum: [60, 180, 300] }
 *               market: { type: string, enum: [BTC, ETH, SOL, JUP] }
 *               clientKey: { type: string, description: Ağ tekrarı ikinci seans açmaz }
 *     tags: [SK]
 *     responses:
 *       201: { description: "{ data: { sessionId, status, market, durationS, startedAt, endsAt, remainingMs, bankrollP1x, stakeP1x, battery, leverage, keyboardId, loadout, powers, result:null, streak } } — S5-a′: kaldıraç/batarya kuşanılmış klavyeden (SK_TERMINAL_KLAVYE_ENABLED), streak = tek Daily Streak" }
 *       200: { description: Aynı clientKey — aynı seans }
 *       400: { description: durationS/market geçersiz }
 *       409: { description: MARKET_OFFLINE · FOCUS_OPEN · NO_BATTERY · NO_FUNDS · ACCOUNT_REQUIRED }
 */
router.post('/focus/start', validator(odakBaslatSchema), odakBaslaHandler);

/**
 * @openapi
 * /sk/lfk/focus/{id}:
 *   get:
 *     summary: Seansın hâli; vadesi geçtiyse sunucu bitirir (worker yedeği) ve sonucu döner
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "{ data: OdakSeansi } — DONE/VOID'de result dolu; OPEN'da position = açık odak pozisyonu (terminal PositionDTO, seansa donmuş kaldıraç + seansın klavyesi) ya da null" }
 *       404: { description: SESSION_NOT_FOUND }
 */
router.get('/focus/:id', odakDurumHandler);

/**
 * @openapi
 * /sk/lfk/focus/{id}/power:
 *   post:
 *     summary: Lock-on ya da Lucky Strike — seansta eşya başına bir kez, sunucu saatiyle
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "{ data: OdakSeansi } (powers güncel)" }
 *       404: { description: SESSION_NOT_FOUND }
 *       409: { description: SESSION_ENDED · POWER_USED }
 *       422: { description: ITEM_NOT_IN_LOADOUT · POWER_NOT_FOCUS }
 */
router.post('/focus/:id/power', validator(odakGucuSchema), odakGucuHandler);

/**
 * @openapi
 * /sk/lfk/focus/{id}/end:
 *   post:
 *     summary: LSA erken bitiş — oyuncu seansı vadeden önce bitirir; sonuç vade bitişiyle aynı hesap
 *     description: >
 *       Açık odak pozisyonları terminalin kendi kapanış yolundan canlı fiyatla kapanır (ücret gerçek).
 *       Seans DONE olur; not, puan, gold ve drop vade bitişiyle AYNI hesapla çıkar (focusResult) —
 *       erken bitişin puana ayrı bir etkisi yok (prototip "End session" = finishFocus). Bankrol MAIN'e
 *       döner (SK_FOCUS_PAYOUT), endsAt gerçek bitiş anı olur, sahibine sk:lfk ended yayını gider.
 *       İdempotent: DONE ya da VOID seans değişmeden aynı gövdeyle döner. Açık pozisyon varken canlı
 *       fiyat yoksa seans değişmez ve 409 MARKET_OFFLINE döner (tekrar denenebilir).
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "{ data: OdakSeansi } — status DONE (ya da zaten VOID), result dolu, remainingMs 0" }
 *       404: { description: SESSION_NOT_FOUND (yok ya da başkasının seansı) }
 *       409: { description: "MARKET_OFFLINE — details { market, sessionId }; seans OPEN kalır" }
 */
router.post('/focus/:id/end', odakErkenBitirHandler);

/**
 * @openapi
 * /sk/lfk/items/{id}/equip:
 *   post:
 *     summary: Eşyayı tak/çıkar (equipped verilmezse tak); en çok 3 yuva
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "{ data: { item, loadout } } — açık koşu/seans kendi anlık görüntüsüyle sürer" }
 *       404: { description: ITEM_NOT_FOUND }
 *       409: { description: LOADOUT_FULL }
 */
router.post('/items/:id/equip', validator(esyaTakSchema), esyaTakHandler);

/**
 * @openapi
 * /sk/lfk/items/{id}/plus:
 *   post:
 *     summary: "+ denemesi — M2 doğrulanabilir zarıyla (S5-a′)"
 *     description: >
 *       Bedel plusCostGold(plus) gold, tek atış (SkRoll purpose LFK_PLUS); bps < plusChanceBps(plus) ⇒ +1.
 *       Başarısızlıkta eşya olduğu gibi kalır, bedel gider. Adalet kaydı SkLfkForgeLog.
 *       attemptId verilirse aynı kimlik aynı cevabı alır (ikinci bedel yok).
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               attemptId: { type: string, description: "8–64 harf/rakam/-/_ — idempotent deneme kimliği" }
 *     responses:
 *       201: { description: "{ data: { attemptId, action:'plus', success, costGold, chanceBps, rolls:[{nonce,clientSeed,bps,seedHash,serverSeed|null}], seed:{hash,rotated}, item, createdAt } }" }
 *       200: { description: Aynı attemptId — ilk cevap aynen }
 *       400: { description: INVALID_ATTEMPT_ID }
 *       402: { description: "NO_GOLD — details { costGold, action }" }
 *       404: { description: ITEM_NOT_FOUND }
 *       409: { description: "MAX_PLUS — details { plus, maxPlus } · ATTEMPT_ID_REUSED" }
 */
router.post('/items/:id/plus', validator(esyaDemirciSchema), esyaPlusHandler);

/**
 * @openapi
 * /sk/lfk/items/{id}/reforge:
 *   post:
 *     summary: İkincil gücü yeniden zarla — M2 doğrulanabilir zarıyla (S5-a′)
 *     description: >
 *       Bedel reforgeCostGold(rarity) gold, iki atış (SkRoll purpose LFK_REFORGE) → reforgeAffix(a, b):
 *       yeni ikincil güç + aralıktaki yeri; eşyanın reforges sayısı +1. Eşya yanmaz.
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               attemptId: { type: string }
 *     responses:
 *       201: { description: "{ data: { attemptId, action:'reforge', success:true, costGold, chanceBps:null, rolls:[2], seed, item, createdAt } }" }
 *       200: { description: Aynı attemptId — ilk cevap aynen }
 *       402: { description: "NO_GOLD — details { costGold, action }" }
 *       404: { description: ITEM_NOT_FOUND }
 *       409: { description: ATTEMPT_ID_REUSED }
 */
router.post('/items/:id/reforge', validator(esyaDemirciSchema), esyaReforgeHandler);

/**
 * @openapi
 * /sk/lfk/items/{id}/forge-log:
 *   get:
 *     summary: Eşyanın demirci geçmişi — adalet kaydı (S5-a′)
 *     description: >
 *       Yeniden eskiye en çok 20 deneme; atışlar tazelenir (tohum o günden beri açığa çıktıysa serverSeed dolu,
 *       verifyRoll ile yeniden hesaplanabilir).
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "{ data: DemirciSonucu[] }" }
 *       404: { description: ITEM_NOT_FOUND }
 */
router.get('/items/:id/forge-log', esyaDemirciDefteriHandler);

export default router;
