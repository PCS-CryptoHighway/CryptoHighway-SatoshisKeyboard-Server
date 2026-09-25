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
  strikeAcHandler,
  strikeAcSchema,
  strikeDurumuHandler,
  strikeKapatHandler,
} from '../sk-onboarding/strike.controller';
import { skKapisi, skModulKapisi } from './sk.controller';

export const SK_CUZDAN_BAYRAGI = 'SK_WALLET_ENABLED';
export const SK_ONBOARDING_BAYRAGI = 'SK_ONBOARDING_ENABLED';

const router = Router();

router.use(skKapisi);
router.use('/wallet', skModulKapisi(SK_CUZDAN_BAYRAGI));
router.use('/onboarding', skModulKapisi(SK_ONBOARDING_BAYRAGI));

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
 *       Başlangıç paketi VERİLMEZ (h.34 açık).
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

export default router;
