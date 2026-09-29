/**
 * `/sk` — kimlik SONRASI uçlar (M1-C · S1, 2026-09-24)
 *
 * Kayıt yeri `app.ts`te `app.use(authenticator)` satırının ALTIdır. Kimlik
 * öncesi router (`sk.route.ts`) şemsiye bayrağını her `/sk` isteğinde zaten
 * sınar ve kapalıysa 404 ile keser; bu router şemsiyeyi YİNE sınar (savunma:
 * iki router'dan biri bir gün başka yere taşınırsa kapı düşmesin) ve her
 * modülü KENDİ bayrağının arkasına koyar — kullanıcı-bazlı, `allowUserIds`
 * testçiler için.
 *
 * Kapalı modül = **404** (şemsiyeyle aynı gerekçe, `sk.service.ts` başlığı).
 */
import { Router } from 'express';

import { validator } from '../../core/middlewares/validator';
import {
  cuzdanBaglaHandler,
  cuzdanBaglaSchema,
  cuzdanDurumuHandler,
  cuzdanErteleHandler,
} from '../sk-cuzdan/cuzdan.controller';
import {
  beatKaydetHandler,
  beatKaydetSchema,
  onboardingDurumuHandler,
  onboardingTamamlaHandler,
} from '../sk-onboarding/onboarding.controller';
import {
  arcadeDurumHandler,
  arcadeGirisHandler,
  arcadeGirisSchema,
  arcadeTurHandler,
} from '../sk-arcade/arcade.controller';
import arcadeRouter from '../sk-arcade/arcade.route';
import {
  strikeAcHandler,
  strikeAcSchema,
  strikeDurumuHandler,
  strikeKapatHandler,
} from '../sk-onboarding/strike.controller';
import terminalRouter, { SK_TERMINAL_BAYRAGI } from '../sk-terminal/terminal.route';
import skPiyasaRouter from '../sk-piyasa/piyasa.route';
import akisRouter, { SK_FLOW_BAYRAGI } from '../sk-akis/akis.route'; // M3-S4-D
import seffaflikRouter, { SK_TRANSPARENCY_BAYRAGI } from '../sk-seffaflik/seffaflik.route'; // M3-S4-D
import arenaRouter, { SK_ARENA_BAYRAGI } from '../sk-arena/arena.route'; // M4 · S5-c
import { skKapisi, skModulKapisi } from './sk.controller';
// M3-B · efsane · konsey · oy · hall — kendi bayrağı router'ın içinde.
import efsaneRouter from '../sk-efsane/efsane.route';
import etkinlikRouter from '../sk-etkinlik/etkinlik.route'; // M3-S4-B
import { SK_EVENTS_BAYRAGI } from '../sk-etkinlik/etkinlik.service'; // M3-S4-B
import davetRouter from '../sk-buyume/davet.route';
import hediyeRouter from '../sk-buyume/hediye.route';
import lfkRouter from '../sk-lfk/lfk.route'; // M4 · S5-a (kendi bayrağı router'ın içinde)
import mergeFallRouter, { SK_MERGE_FALL_BAYRAGI } from '../sk-merge-fall/merge-fall.route'; // M4-S5-b

export const SK_CUZDAN_BAYRAGI = 'SK_WALLET_ENABLED';
export const SK_ONBOARDING_BAYRAGI = 'SK_ONBOARDING_ENABLED';
/** Arcade turu: onboarding ŞEMSİYESİNİN altında, kendi bayrağıyla (kapalı doğar). */
export const SK_ARCADE_BAYRAGI = 'SK_ARCADE_ENABLED';
/** M3-E · davet ve hediye — ikisi de kendi bayrağıyla (kapalı doğar). */
export const SK_DAVET_BAYRAGI = 'SK_INVITES_ENABLED';
export const SK_HEDIYE_BAYRAGI = 'SK_GIFTS_ENABLED';

const router = Router();

router.use(skKapisi);
router.use('/wallet', skModulKapisi(SK_CUZDAN_BAYRAGI));
router.use('/onboarding', skModulKapisi(SK_ONBOARDING_BAYRAGI));
router.use('/onboarding/arcade', skModulKapisi(SK_ARCADE_BAYRAGI));
// M1-D (2026-09-27): CryptoTerminal — kendi bayrağı, KAPALI DOĞAR.
router.use('/terminal', skModulKapisi(SK_TERMINAL_BAYRAGI), terminalRouter);
// M3 · S4-A: Arcade modülü kendi kökünde; eski `/onboarding/arcade/*` uçları aşağıda takma ad.
router.use('/arcade', skModulKapisi(SK_ARCADE_BAYRAGI), arcadeRouter);
router.use(efsaneRouter); // M3-B
router.use('/events', skModulKapisi(SK_EVENTS_BAYRAGI), etkinlikRouter); // M3-S4-B
// M3-C · sk-piyasa: /launch + /manip, her biri kendi bayrağının arkasında (piyasa.route.ts).
router.use(skPiyasaRouter);
// M3-E · davet + hediye (sk-m3-buyume): kapı + kendi router'ı.
router.use('/invite', skModulKapisi(SK_DAVET_BAYRAGI), davetRouter);
router.use(['/gift', '/gifts'], skModulKapisi(SK_HEDIYE_BAYRAGI));
router.use(hediyeRouter);
router.use('/flow', skModulKapisi(SK_FLOW_BAYRAGI), akisRouter); // M3-S4-D
router.use('/transparency', skModulKapisi(SK_TRANSPARENCY_BAYRAGI), seffaflikRouter); // M3-S4-D
router.use('/lfk', lfkRouter); // M4 · S5-a: LASER · LSA · LFK eşyaları
router.use('/merge-fall', skModulKapisi(SK_MERGE_FALL_BAYRAGI), mergeFallRouter); // M4-S5-b
router.use('/arena', skModulKapisi(SK_ARENA_BAYRAGI), arenaRouter); // M4 · S5-c

/**
 * @openapi
 * /sk/wallet:
 *   get:
 *     summary: Cüzdan sheet'inin durumu (bağlı mı, hangi kimlik, kaç kez ertelendi)
 *     tags: [SK]
 *     responses:
 *       200: { description: Sunucu-otoriter sheet durumu; bakiye/adres TAŞIMAZ }
 *       404: { description: SK_BOOTSTRAP_ENABLED ya da SK_WALLET_ENABLED kapalı }
 *       409: { description: ACCOUNT_REQUIRED — CH hesabı yok (önce POST /users/guest) }
 */
router.get('/wallet', cuzdanDurumuHandler);

/**
 * @openapi
 * /sk/wallet/link:
 *   post:
 *     summary: Apple/Google bağlamasını kaydet (Firebase linkWithCredential SONRASI)
 *     description: >
 *       Token'ın firebase.identities alanı iddia edilen sağlayıcıyı taşımalı.
 *       Misafir hesap CH'nin kendi linkGuestAccount yoluyla kalıcı hesaba geçer.
 *       h.34 KARAR: ilk bağlanmada 10.000 sanal $ (1.000.000 P1X) başlangıç
 *       paketi bir kez verilir (starterPack.grantedAt); "Not now" vermez.
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [provider]
 *             properties:
 *               provider: { type: string, enum: [APPLE, GOOGLE] }
 *     responses:
 *       201: { description: İlk bağlama yazıldı }
 *       200: { description: Zaten bağlıydı — ilk kayıt değişmedi }
 *       403: { description: PROVIDER_PROOF_REQUIRED · EMAIL_PROOF_REQUIRED · ACCOUNT_LINK_REQUIRED }
 *       404: { description: Bayrak kapalı }
 *       409: { description: ACCOUNT_REQUIRED · EMAIL_TAKEN }
 */
router.post('/wallet/link', validator(cuzdanBaglaSchema), cuzdanBaglaHandler);

/**
 * @openapi
 * /sk/wallet/defer:
 *   post:
 *     summary: Cüzdan sheet'inde "Not now"
 *     tags: [SK]
 *     responses:
 *       200: { description: Erteleme sayısı ve anı; bağlı cüzdanda değişmez }
 *       404: { description: Bayrak kapalı }
 */
router.post('/wallet/defer', cuzdanErteleHandler);

/**
 * @openapi
 * /sk/onboarding:
 *   get:
 *     summary: Uyanış ilerlemesi (13 beat sırası, ulaşılan en ileri beat, bitti mi)
 *     tags: [SK]
 *     responses:
 *       200: { description: Kayıt yoksa lastBeat/startedAt null }
 *       404: { description: SK_BOOTSTRAP_ENABLED ya da SK_ONBOARDING_ENABLED kapalı }
 */
router.get('/onboarding', onboardingDurumuHandler);

/**
 * @openapi
 * /sk/onboarding/beat:
 *   post:
 *     summary: Ulaşılan beat'i kaydet — monoton, geri beat düşürmez
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [beat]
 *             properties:
 *               beat: { type: string, example: strike-offer }
 *     responses:
 *       200: { description: "advanced=true ilerledi; false = kayıt aynı kaldı" }
 *       400: { description: Tanınmayan beat }
 */
router.post('/onboarding/beat', validator(beatKaydetSchema), beatKaydetHandler);

/**
 * @openapi
 * /sk/onboarding/complete:
 *   post:
 *     summary: '"Open the terminal" — uyanış bitti (bir kez yazılır)'
 *     tags: [SK]
 *     responses:
 *       201: { description: İlk tamamlanma yazıldı }
 *       200: { description: Zaten tamamlanmıştı }
 *       409: { description: ONBOARDING_NOT_STARTED }
 */
router.post('/onboarding/complete', onboardingTamamlaHandler);

/**
 * @openapi
 * /sk/onboarding/strike:
 *   post:
 *     summary: İlk strike — canlı BTC işaret fiyatından sunucu açar ("revenge" aynı uç)
 *     description: >
 *       Marj 1.000 sanal $, Paragon +30 deneme klavyesi (5×), 15 sn. Ücret affı
 *       YOK — %0,1 her dolumda (DERSLER KARAR 3 · plan h.30 · KARAR 10).
 *       Marj hesap bakiyesinden düşülmez.
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [side]
 *             properties:
 *               side: { type: string, enum: [long, short] }
 *     responses:
 *       201: { description: "{ strikeId, openedAt, endsAt, entryPrice, markAtOpen, margin, leverage, size, openFee, feeBps, side }" }
 *       400: { description: side geçersiz }
 *       404: { description: Bayrak kapalı }
 *       409: { description: PRICE_OFFLINE (canlı fiyat yok) · STRIKE_OPEN · ACCOUNT_REQUIRED }
 */
router.post('/onboarding/strike', validator(strikeAcSchema), strikeAcHandler);

/**
 * @openapi
 * /sk/onboarding/strike/{id}:
 *   get:
 *     summary: Strike'ın canlı hâli — süre dolduysa sunucu kapatır ve sonucu döner
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "OPEN: { live, price, pnlNet, pnlPct, remainingMs } (fiyat yoksa live=false, sayılar null) · SETTLED/VOID: sonuç gövdesi" }
 *       404: { description: STRIKE_NOT_FOUND · bayrak kapalı }
 */
router.get('/onboarding/strike/:id', strikeDurumuHandler);

/**
 * @openapi
 * /sk/onboarding/strike/{id}/close:
 *   post:
 *     summary: Manuel kapanış → sonuç (tekrar çağrı aynı sonucu döner)
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "{ pnlNet, pnlPct, won, gold, gross, costs, movePct, breakEvenMovePct, field } — field gerçek oyunculardan ya da boş (strikers 0)" }
 *       404: { description: STRIKE_NOT_FOUND · bayrak kapalı }
 *       409: { description: PRICE_OFFLINE — strike açık kalır, süre dolunca sunucu kapatır }
 */
router.post('/onboarding/strike/:id/close', strikeKapatHandler);

/**
 * @openapi
 * /sk/onboarding/arcade/round:
 *   get:
 *     summary: "TAKMA AD (M3): = GET /sk/arcade/round?pool=BTC-1m — uyanış beat'inin turu"
 *     description: >
 *       Saat hizalı tur; kilide en az callLeadMs kalan ilk tur çağrılır. Oyuncunun
 *       henüz kilitlenmemiş bir girişi varsa o tur döner (myEntryId dolu).
 *       Kalabalık üretilmez: kimse yoksa pools 0/0, entries 0. live = taze BTC tiki var.
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ id, market, openAt, lockAt, closeAt, roundMs, callLeadMs, entryGold, stakes, defaultStake, pools:{up,down}, entries, live, myEntryId }" }
 *       404: { description: SK_ARCADE_ENABLED ya da SK_ONBOARDING_ENABLED kapalı }
 *       409: { description: ACCOUNT_REQUIRED }
 */
router.get('/onboarding/arcade/round', arcadeTurHandler);

/**
 * @openapi
 * /sk/onboarding/arcade/entry:
 *   post:
 *     summary: "TAKMA AD (M3): = POST /sk/arcade/entry (roundId zorunlu) — uyanış beat'inin girişi"
 *     description: >
 *       Kilitte ve kapanışta fiyat canlı BTC tikinden (strike ile aynı kaynak);
 *       taze tik yoksa giriş alınmaz (PRICE_OFFLINE). Turda oyuncu başına tek giriş.
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [roundId, side, stake]
 *             properties:
 *               roundId: { type: string, example: BTC-1m-1790460000000 }
 *               side: { type: string, enum: [up, down] }
 *               stake: { type: number, enum: [10, 50, 100, 500] }
 *     responses:
 *       201: { description: "{ id, round, side, stake, lockAt, closeAt }" }
 *       400: { description: side/stake geçersiz }
 *       404: { description: Bayrak kapalı }
 *       409: { description: ROUND_LOCKED · ALREADY_IN · NO_GOLD · NO_FUNDS · PRICE_OFFLINE · ACCOUNT_REQUIRED }
 */
router.post('/onboarding/arcade/entry', validator(arcadeGirisSchema), arcadeGirisHandler);

/**
 * @openapi
 * /sk/onboarding/arcade/entry/{id}:
 *   get:
 *     summary: "TAKMA AD (M3): = GET /sk/arcade/entry/{id}"
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "{ status: OPEN|LOCKED|SETTLED|VOID, side, stake, lockAt, closeAt, remainingMs, live, multiple?, lockPrice?, price?, finalPools?, outcome?, winningSide?, payout?, profit?, jackpot?, closePrice?, streakDays? } — VOID: fiyat ölçülemedi, stake + gold iade" }
 *       404: { description: ENTRY_NOT_FOUND · bayrak kapalı }
 */
router.get('/onboarding/arcade/entry/:id', arcadeDurumHandler);

export default router;
