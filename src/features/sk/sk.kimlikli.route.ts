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
import kesimRouter, { SK_KESIM_BAYRAGI } from '../sk-kesim/kesim.route'; // M3-A
import ajanRouter, { SK_AJAN_BAYRAGI } from '../sk-ajan/ajan.route'; // S6 · sk-ajan
import { skKapisi, skModulKapisi } from './sk.controller';
// M3-B · efsane · konsey · oy · hall — kendi bayrağı router'ın içinde.
import efsaneRouter from '../sk-efsane/efsane.route';
import etkinlikRouter from '../sk-etkinlik/etkinlik.route'; // M3-S4-B
import { SK_EVENTS_BAYRAGI } from '../sk-etkinlik/etkinlik.service'; // M3-S4-B
import davetRouter from '../sk-buyume/davet.route';
import hediyeRouter from '../sk-buyume/hediye.route';
import lfkRouter from '../sk-lfk/lfk.route'; // M4 · S5-a (kendi bayrağı router'ın içinde)
import mergeFallRouter, { SK_MERGE_FALL_BAYRAGI } from '../sk-merge-fall/merge-fall.route'; // M4-S5-b
// ── M2 · S2-b Quantum Reforge (SK motoru) ──
import {
  forgeDefterHandler,
  forgeDefterSchema,
  forgeEsyalarHandler,
  forgeIstemciTohumuHandler,
  forgeIstemciTohumuSchema,
  forgeKitHandler,
  forgeOnizlemeHandler,
  forgeOnizlemeSchema,
  forgeTohumlarHandler,
  forgeVurusHandler,
  forgeVurusSchema,
} from '../sk-forge/forge.controller';
import {
  acilisDefteriHandler,
  paketAcHandler,
  paketAcSchema,
  paketGeriSatHandler,
  paketListesiHandler,
} from '../sk-paket/paket.controller';
import skIlerlemeRouter from '../sk-ilerleme/ilerleme.route';
import sunumRouter from '../sk-sunum/sunum.route'; // M5 · S6-c (rol + SK_PRESENTER_ENABLED kapısı router'ın içinde)
import kusanmaRouter from '../sk-klavye/kusanma.route'; // S2-b'
import { SK_TERMINAL_KLAVYE_BAYRAGI } from '../sk-klavye/kusanma.service'; // S2-b'
import trainRouter, { SK_TRAIN_BAYRAGI } from '../sk-train/train.route'; // TRAIN · TS-0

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
// S2-b' (2026-10-01): klavye kuşanma — kendi bayrağı, KAPALI DOĞAR.
router.use('/keyboard', skModulKapisi(SK_TERMINAL_KLAVYE_BAYRAGI), kusanmaRouter);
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
// M3-A (S3-A): kesim + kulvarlar + board'lar — `/sk/boards*` · `/sk/cutoff*`; kapalı doğar.
router.use(['/boards', '/cutoff'], skModulKapisi(SK_KESIM_BAYRAGI));
// S6 · sk-ajan: SK·AI izleme/koşul uyarıları + üç an — `/sk/agent*`; kapalı doğar.
router.use('/agent', skModulKapisi(SK_AJAN_BAYRAGI), ajanRouter);
router.use('/', kesimRouter);
router.use('/sunum', sunumRouter); // M5 · S6-c presenter
router.use('/train', skModulKapisi(SK_TRAIN_BAYRAGI), trainRouter); // TRAIN · TS-0 (uçlar yazıldıkça açılır)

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
 *       S2-e' — `balances.keyUnits` (KEYS defteri `SkWallet.keyUnits`, 1 KEYS = 1e8) ·
 *       `connectPrompt {canAsk, asksLeft}` (plan §0.3: iki soru hakkı — strike sonu + trial
 *       bitişi; erteleme düşer, bağlıyken 0; ne zaman sorulacağı istemcinin kararı).
 *       KARAR 55 (2026-10-02) — `keysEarnable: boolean` (add-only, üç cüzdan ucunda): KEYS
 *       ödeyen bir kesim kulvarı açık mı (`keysKazanilir()`, sahibi sk-craft-kulvar); paket kataloğunun `keys`
 *       sütunuyla aynı yüklem. KEYS kaynak satırının iki hâli bundan seçilir.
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
 *       KARAR 36 — "bağlı" tek tanım: Apple/Google token kanıtı. Bağlama + paket + kit +
 *       trial hesap başına BİR kez, üç yoldan aynı tek fonksiyonla: bu uç ·
 *       `POST /users/me/link` · `POST /users` (ikisinde de yalnız Apple/Google kanıtlı
 *       token; e-posta yolu almaz). Zaten bağlıysa 200 (created false). Doğum tarihsiz (WEB)
 *       misafir `birthDate` verir (yoksa 400 BIRTH_DATE_REQUIRED, 17 altı 403).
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
 *               birthDate: { type: string, description: 'YYYY-MM-DD; yalnız doğum tarihsiz (WEB) misafirde zorunlu' }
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
 *     summary: Uyanış ilerlemesi (13 beat sırası, ulaşılan en ileri beat, bitti mi) + ilk strike gold'u ödendi mi
 *     tags: [SK]
 *     responses:
 *       200: { description: "Kayıt yoksa lastBeat/startedAt null. firstStrikeRewarded (boolean) + firstStrikeGold (number|null): ekonomi defterindeki ilk strike gold satırı (Blok 166)" }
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
 *       409: { description: "PRICE_OFFLINE — strike açık kalır, süre dolunca sunucu kapatır" }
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

// ═══ M2 · S2-b — QUANTUM REFORGE, SK motoru (`SK_FORGE_ENABLED`, kapalı doğar) ═══
// Tek örs iki motor (h.29 B): CH motoru `/refinement/*` dokunulmaz; burası SK
// klavye ve Master'ı. Bağlanmamış hesapta (KARAR 36: Apple/Google kanıtı yok)
// her uç 409 ACCOUNT_REQUIRED (h.34).
export const SK_FORGE_BAYRAGI = 'SK_FORGE_ENABLED';
router.use('/forge', skModulKapisi(SK_FORGE_BAYRAGI));

/**
 * @openapi
 * /sk/forge/items:
 *   get:
 *     summary: Quantum Reforge (SK) — klavyeler, Master'lar, scroll kiti, açık tohumun taahhüdü
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ keyboards: [SkKeyboardDTO], masters: [SkKeyboardDTO], scrolls: {copy, boost}, seed: {hash, nonceCount, rotateAt}, clientSeed } — serverSeed YOK" }
 *       404: { description: SK_BOOTSTRAP_ENABLED ya da SK_FORGE_ENABLED kapalı }
 *       409: { description: ACCOUNT_REQUIRED — hesap Apple/Google ile bağlı değil }
 */
router.get('/forge/items', forgeEsyalarHandler);

/**
 * @openapi
 * /sk/forge/preview/{keyboardId}:
 *   get:
 *     summary: Sıradaki adım · bedel · şans · engel (saf kural, yazma yok)
 *     description: "S2-k: + balances {gold, usd (cent), keys (keyUnits)} · material {type copy|item, keyboardId} · copies [{id, tier, plus, serial, equipped, openPosition}] · failNote {en, tr}. KEYS adımı bakiye yetmezse NO_KEYS (KEYS_REQUIRED artık üretilmez)."
 *     tags: [SK]
 *     parameters:
 *       - { in: path, name: keyboardId, required: true, schema: { type: string } }
 *       - { in: query, name: boost, schema: { type: string, enum: ['1', '0', 'true', 'false'] } }
 *       - { in: query, name: copy, schema: { type: string, enum: ['1', '0', 'true', 'false'] } }
 *       - { in: query, name: material, schema: { type: string }, description: "S2-k: copy=0 iken harcanacak aynı-eşya kopyasının SkKeyboard.id'si" }
 *     responses:
 *       200: { description: "{ step: {type, from, to, index}, cost: {gold, usd (cent), keys}, chanceBps, blocker (kod|null), blockerText {en, tr}|null, masterOk }" }
 *       404: { description: KEYBOARD_NOT_FOUND · bayrak kapalı }
 *       409: { description: ACCOUNT_REQUIRED }
 */
router.get('/forge/preview/:keyboardId', validator(forgeOnizlemeSchema), forgeOnizlemeHandler);

/**
 * @openapi
 * /sk/forge/strike:
 *   post:
 *     summary: Tek vuruş — bedel → zar → sonuç tek transaction; aynı strikeId aynı cevap
 *     description: >
 *       Başarısızlıkta eşya YANMAZ; Copy Scroll (ve boost ise Boost Scroll), gold ve
 *       sanal $ düşer. Scroll'lar CH REFINEMENT_COPY_SCROLL / REFINEMENT_BOOST_SCROLL.
 *       Boost bu motorda şansı %100 yapar. Seri CH kapısından (recordActivity EXECUTE).
 *       S2-k: Paragon dönüşümünden itibaren KEYS de düşer (deltaKeyUnits; yetmezse 409 NO_KEYS).
 *       copy=false + materialId = aynı eşya (kopya CONSUMED; MATERIAL_NOT_IDENTICAL · MATERIAL_IN_USE).
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [strikeId, keyboardId, boost, copy]
 *             properties:
 *               strikeId: { type: string, example: 3f2b8c1e-0d7a-4c55-9e0b-7a1f2c3d4e5f }
 *               keyboardId: { type: string }
 *               boost: { type: boolean }
 *               copy: { type: boolean }
 *               materialId: { type: string, nullable: true, description: "S2-k: copy=false iken aynı-eşya kopyası" }
 *     responses:
 *       201: { description: "{ success, roll: {nonce, clientSeed, bps, seedHash, serverSeed|null}, item: SkKeyboardDTO, log: SkForgeLogDTO, seed: {hash, rotated}, streak: {currentStreak}|null }" }
 *       200: { description: "Aynı strikeId — ilk cevabın aynısı, ikinci bedel yok" }
 *       400: { description: Gövde geçersiz · INVALID_STRIKE_ID }
 *       402: { description: "NO_GOLD · NO_FUNDS — hiçbir şey yazılmadı; details {blocker, en, tr} (message = details.en; DERSLER KARAR 85)" }
 *       404: { description: KEYBOARD_NOT_FOUND · bayrak kapalı }
 *       409: { description: "Engel kodu (TRIAL · MAX · KEYS_REQUIRED · MASTER_MISSING · MASTER_LEVEL · MASTER_TIER · MATERIAL_REQUIRED · MATERIAL_IN_USE · NO_COPY_SCROLL · NO_BOOST_SCROLL · NO_KEYS) → details {blocker, en, tr} (message = details.en; DERSLER KARAR 85) — yalnız bakiye yarışının sayısız yedeğinde details yok · STRIKE_ID_REUSED · ACCOUNT_REQUIRED" }
 */
router.post('/forge/strike', validator(forgeVurusSchema), forgeVurusHandler);

/**
 * @openapi
 * /sk/forge/log:
 *   get:
 *     summary: Son vuruşlar (yeniden eskiye, keyset) — atış dahil; tohum açığa çıktıysa serverSeed dolu
 *     tags: [SK]
 *     parameters:
 *       - { in: query, name: cursor, schema: { type: string }, description: "Önceki sayfanın son strikeId'si (X-Next-Cursor)" }
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 60 } }
 *     responses:
 *       200: { description: "[SkForgeLogDTO]; devamı varsa X-Next-Cursor başlığı" }
 *       400: { description: INVALID_CURSOR }
 *       409: { description: ACCOUNT_REQUIRED }
 */
router.get('/forge/log', validator(forgeDefterSchema), forgeDefterHandler);

/**
 * @openapi
 * /sk/forge/seeds:
 *   get:
 *     summary: Açığa çıkmış tohumlar (serverSeed ile) + açık tohumun taahhüdü
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ revealed: [{id, serverSeed, hash, revealedAt, nonceCount}], active: {hash, nonceCount, rotateAt} }" }
 *       409: { description: ACCOUNT_REQUIRED }
 */
router.get('/forge/seeds', forgeTohumlarHandler);

/**
 * @openapi
 * /sk/forge/client-seed:
 *   post:
 *     summary: Oyuncu tohumunu değiştir — açık sunucu tohumu açığa çıkar, yenisi açılır
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [clientSeed]
 *             properties:
 *               clientSeed: { type: string, example: 0a1b2c3d4e5f6071 }
 *     responses:
 *       200: { description: "{ clientSeed, seed: {hash, nonceCount, rotateAt}, revealed: {id, serverSeed, hash, revealedAt, nonceCount}|null }" }
 *       400: { description: INVALID_CLIENT_SEED (8–64 hex) }
 *       409: { description: ACCOUNT_REQUIRED }
 */
router.post('/forge/client-seed', validator(forgeIstemciTohumuSchema), forgeIstemciTohumuHandler);

/**
 * @openapi
 * /sk/forge/kit:
 *   get:
 *     summary: Copy/Boost Scroll sayısı — CH yığınları, /refinement/scrolls ile aynı sayı
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ copy, boost }" }
 *       409: { description: ACCOUNT_REQUIRED }
 */
router.get('/forge/kit', forgeKitHandler);
// ═══ /M2 · S2-b ═══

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
 *       S2-k (2026-10-02): üstteki "KEYS yok" eskidi — `keys` sütunu döndü (keyUnits, 1 KEYS = 1e8);
 *       Cosmetic Pack `gift: {available, valueGold, buyback}`, Scroll Pack `gift: null`.
 *       KARAR 55 (2026-10-02): `keys` anahtarı YALNIZ KEYS kazanılabilirken var (`keysKazanilir()`
 *       = KEYS ödeyen bir kesim kulvarı açık; `/sk/wallet` `keysEarnable` ile aynı yüklem);
 *       yokken `price/chainFee/buyback` yalnız `{gold, h2o}` taşır. İstemci sabit para listesi
 *       tutmaz, kataloğun verdiği paraları çizer.
 *       KARAR 82 (Blok 113): `name`, `blurb`, `odds[].label` EN kod metni; oyuncuya
 *       giden metin i18n `paket:ad.<id>` · `paket:blurb.<id>` · `paket:oran.<id>.<odds.id>`.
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
 *     description: "S2-k: currency keys (ücret keyUnits'ten; yetmezse 409 INSUFFICIENT_KEYS; KARAR 55: KEYS kazanılamazken — katalogda keys yokken — 409 PACK_CURRENCY_CLOSED (message EN; TR istemci kataloğunda koddan), hiçbir şey yazılmaz) · gift true (Cosmetic Pack, ücretsiz, cüzdan başına bir kez; ikincisi 409 GIFT_PACK_USED; Scroll'da 400 GIFT_PACK_COSMETIC_ONLY). balances + keyUnits."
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
 *               currency: { type: string, enum: [gold, h2o, keys] }
 *               gift: { type: boolean, description: "S2-k: cüzdan başına bir kez ücretsiz Cosmetic Pack; currency gerekmez (gold kaydedilir); keys de geçerli para" }
 *     responses:
 *       201: { description: "{opening, balances} — açıldı" }
 *       200: { description: "Aynı openingId — aynı açılış, ikinci ücret yok" }
 *       400: { description: Gövde geçersiz }
 *       404: { description: Bayrak kapalı }
 *       409: { description: "INSUFFICIENT_GOLD · INSUFFICIENT_H2O · INSUFFICIENT_KEYS · PACK_CURRENCY_CLOSED (details {currency, en, tr}; message = details.en; DERSLER KARAR 85) · GIFT_PACK_USED · ACCOUNT_REQUIRED" }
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
 *       200: { description: "Çıplak dizi, 20'lik sayfa" }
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
// M2 · S2-d ilerleme: /streak · /trial · /path (bayrak kapıları kendi router'ında).
router.use(skIlerlemeRouter);

export default router;
