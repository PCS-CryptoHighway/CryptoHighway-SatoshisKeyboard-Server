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
} from '../sk-onboarding/arcade.controller';
import {
  strikeAcHandler,
  strikeAcSchema,
  strikeDurumuHandler,
  strikeKapatHandler,
} from '../sk-onboarding/strike.controller';
import {
  acilisDefteriHandler,
  paketAcHandler,
  paketAcSchema,
  paketGeriSatHandler,
  paketListesiHandler,
} from '../sk-paket/paket.controller';
import { skKapisi, skModulKapisi } from './sk.controller';

export const SK_CUZDAN_BAYRAGI = 'SK_WALLET_ENABLED';
export const SK_ONBOARDING_BAYRAGI = 'SK_ONBOARDING_ENABLED';
/** Arcade turu: onboarding ŞEMSİYESİNİN altında, kendi bayrağıyla (kapalı doğar). */
export const SK_ARCADE_BAYRAGI = 'SK_ARCADE_ENABLED';

const router = Router();

router.use(skKapisi);
router.use('/wallet', skModulKapisi(SK_CUZDAN_BAYRAGI));
router.use('/onboarding', skModulKapisi(SK_ONBOARDING_BAYRAGI));
router.use('/onboarding/arcade', skModulKapisi(SK_ARCADE_BAYRAGI));

/**
 * @openapi
 * /sk/wallet:
 *   get:
 *     summary: Cüzdan sheet'inin durumu (bağlı mı, hangi kimlik, kaç kez ertelendi) + M2 gövdesi
 *     description: >
 *       M2 (§4.5) — üç cüzdan ucunun gövdesi aynı: `balances {usdCents, gold, h2oCenti}`
 *       (100 P1X = 1 $ ⇒ P1X = cent; H2O centi) · `keyboard {equipped: SkKeyboardDTO|null}` ·
 *       `starterKit {grantedAt}` (G4: gold 300 · H2O 40 · Standard klavye · Master · 3 Copy/1 Boost,
 *       hesap başına bir kez; M2 öncesi bağlanmış hesap ilk okumada alır) · `activity` (son 30 `SK_*`
 *       geçit kaydı). Adres yok; KEYS alanı M3'te.
 *     tags: [SK]
 *     responses:
 *       200: { description: Sunucu-otoriter sheet durumu + bakiye/klavye/kit/etkinlik; adres TAŞIMAZ }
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
 *     summary: Çağrılan arcade turu (BTC · 1 dk · UP/DOWN) — havuz yalnız gerçek girişlerden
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
 *     summary: Tura gir — stake sanal $ (100 P1X = 1 $) + entryGold gold, tek transaction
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
 *               roundId: { type: string, example: BTC-60s-1790460000000 }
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
 *     summary: Girişin canlı hâli — kilit ve kapanış vadesi gelmişse sunucu işler ve sonucu döner
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "{ status: OPEN|LOCKED|SETTLED|VOID, side, stake, lockAt, closeAt, remainingMs, live, multiple?, lockPrice?, price?, finalPools?, outcome?, winningSide?, payout?, profit?, jackpot?, closePrice?, streakDays? } — VOID: fiyat ölçülemedi, stake + gold iade" }
 *       404: { description: ENTRY_NOT_FOUND · bayrak kapalı }
 */
router.get('/onboarding/arcade/entry/:id', arcadeDurumHandler);


// ── M2 · S2-c PAKET (`sk-paket`, bayrak `SK_PACKS_ENABLED`, kapalı doğar) ─────
// Kendi bloğu: S2-b/S2-d mount satırları ayrı bloklarda (birleşimde ikisi de kalır).
export const SK_PAKET_BAYRAGI = 'SK_PACKS_ENABLED';
router.use('/packs', skModulKapisi(SK_PAKET_BAYRAGI));

/**
 * @openapi
 * /sk/packs:
 *   get:
 *     summary: Açık oranlı SK paketleri (Scroll · Cosmetic) — oranlar yalnız buradan
 *     description: >
 *       Çıplak dizi. `price`/`chainFee`/`buyback` `{gold, h2o}` (gold tam, H2O centi);
 *       `odds` `[{id, label, weightBps, rarity}]`, toplam 10 000 bps. KEYS yok (M3).
 *     tags: [SK]
 *     responses:
 *       200: { description: Paket listesi }
 *       404: { description: SK_BOOTSTRAP_ENABLED ya da SK_PACKS_ENABLED kapalı }
 */
router.get('/packs', paketListesiHandler);

/**
 * @openapi
 * /sk/packs/open:
 *   post:
 *     summary: Bir paket aç (openingId ile idempotent; ücret = fiyat + zincir ücreti)
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [openingId, packId, currency]
 *             properties:
 *               openingId: { type: string, description: "İstemci üretir, 8–64 [A-Za-z0-9_-]" }
 *               packId: { type: string, enum: [scroll, cosmetic] }
 *               currency: { type: string, enum: [gold, h2o] }
 *     responses:
 *       201: { description: "{opening, balances} — açıldı" }
 *       200: { description: Aynı openingId — aynı açılış, ikinci ücret yok }
 *       400: { description: Gövde geçersiz }
 *       404: { description: Bayrak kapalı }
 *       409: { description: INSUFFICIENT_GOLD · INSUFFICIENT_H2O · ACCOUNT_REQUIRED }
 */
router.post('/packs/open', validator(paketAcSchema), paketAcHandler);

/**
 * @openapi
 * /sk/packs/openings:
 *   get:
 *     summary: Açılış defteri (yeniden eskiye, keyset; cursor = son görülen id)
 *     tags: [SK]
 *     parameters:
 *       - { in: query, name: cursor, schema: { type: string } }
 *     responses:
 *       200: { description: Çıplak dizi, 20'lik sayfa }
 *       400: { description: INVALID_CURSOR }
 *       404: { description: Bayrak kapalı }
 */
router.get('/packs/openings', acilisDefteriHandler);

/**
 * @openapi
 * /sk/packs/{openingId}/sell-back:
 *   post:
 *     summary: "%85 geri alım — yalnız son açılış, buybackUntil içinde, bir kez"
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: openingId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "{refund, currency, balances}" }
 *       404: { description: OPENING_NOT_FOUND ya da bayrak kapalı }
 *       409: { description: BUYBACK_CLOSED }
 */
router.post('/packs/:openingId/sell-back', paketGeriSatHandler);

export default router;
