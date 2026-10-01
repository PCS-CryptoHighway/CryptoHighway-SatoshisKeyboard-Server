import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  createGuestUserHandler,
  linkGuestAccountHandler,
  createUserHandler,
  deleteUserHandler,
  deleteMyAccountHandler,
  exportMyDataHandler,
  getMyRecordsHandler,
  seedMyRecordsHandler,
  getUserHandler,
  getUserMemoryCoreHandler,
  getUserActiveSubscriptionHandler,
  getUserSubscriptionsHandler,
  listUsersHandler,
  updateUserHandler,
  getIdentityClaimHandler,
  claimIdentityHandler,
  getCosmeticCatalogHandler,
  purchaseShowcaseSlotHandler,
  purchaseNameColorHandler,
} from './user.controller';
import { AuthRequest } from '../../core/types/request';
import { validator } from '../../core/middlewares/validator';
import { createUserSchema, createGuestUserSchema, updateUserSchema } from './user.schema';
import storeRouter from './store/user.store.route';
import itemRouter from './item/user.item.route';
import notificationRouter from './notification/user.notification.route';
import { requirePermission } from '../../core/middlewares/permission';
import { requireSelfOrAdmin } from '../../core/middlewares/self-or-admin';

const router = Router();

/**
 * @openapi
 * /users:
 *   post:
 *     summary: Kullanıcı oluştur
 *     tags: [User]
 *     description: >-
 *       Kimlik (e-posta/uid) Firebase jetonundan okunur, gövdeden DEĞİL.
 *       Gövde sözleşmesi `createUserSchema` ile birebir aynıdır; dokümanı
 *       takip eden istemci 400 almamalıdır.
 *       SK KARAR 36 — SK_BOOTSTRAP_ENABLED + SK_WALLET_ENABLED açıksa Apple/Google
 *       kanıtlı token ile doğan hesap SK'de bağlı doğar + başlangıç paketini alır
 *       (hesap başına bir kez); e-posta/şifre kaydı almaz.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [username, platform, birthDate]
 *             properties:
 *               username:
 *                 type: string
 *                 minLength: 3
 *                 maxLength: 30
 *                 pattern: '^[a-zA-Z][a-zA-Z0-9_.]*$'
 *               platform:
 *                 type: string
 *                 enum: [IOS, ANDROID, WEB]
 *               birthDate:
 *                 type: string
 *                 format: date
 *                 example: '1990-01-01'
 *                 description: 17+ yaş kapısı bu alana dayanır (ZORUNLU).
 *               avatarUrl:
 *                 type: string
 *                 format: uri
 *               name:
 *                 type: string
 *     responses:
 *       201:
 *         description: Kullanıcı oluşturuldu
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *       200:
 *         description: >
 *           Kullanıcı ZATEN VARDI ve istek aynı jetonun sahibinden geldi —
 *           idempotent tekrar deneme. Mevcut kayıt 201 ile aynı gövde şeklinde
 *           döner. Düşen/zaman aşımına uğrayan ilk istekten sonra kayıt akışının
 *           tamamlanabilmesi için gereklidir.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *       400:
 *         description: Validation hatası
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       403:
 *         description: >-
 *           Yaş kapısı — gövdede `code: AGE_REQUIREMENT_NOT_MET` döner.
 *           İstemci bunu "yetkiniz yok" değil, yaş şartı olarak anlatmalıdır.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *   get:
 *     summary: Kullanıcıları listele (Admin)
 *     tags: [User]
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/SizeParam'
 *       - $ref: '#/components/parameters/CursorParam'
 *       - $ref: '#/components/parameters/LimitParam'
 *       - $ref: '#/components/parameters/SearchParam'
 *       - $ref: '#/components/parameters/SortParam'
 *     responses:
 *       200:
 *         description: Kullanıcı listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ListResponse'
 */
router.post('/', validator(createUserSchema), createUserHandler);
// MİSAFİR S3 (§2.1/§2.2) — /:id kalıplarından ÖNCE mount (yol yakalanmasın).
// requirePermission YOK: mevcut POST / de taşımıyor; authenticator arkasında.
// MİSAFİR B4 — IP başına doğum limiti: anonim kimlik scriptlenebilir;
// global 300/dk tek IP'nin misafir çiftliği kurmasını durdurmaz. Uç auth'lu
// olduğu için uid var ama uid her doğumda YENİ — anahtar IP olmak zorunda.
const guestBirthLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 10000 : 30,
  keyGenerator: req => req.ip ?? 'anon',
});
/**
 * @openapi
 * /users/guest:
 *   post:
 *     summary: Misafir kullanıcı doğumu (GUEST_ENABLED flag'i arkasında; idempotent)
 *     description: >
 *       Anonim Firebase oturumuna sahip istemci için misafir hesap yaratır.
 *       Aynı uid ile ikinci çağrı mevcut misafiri döner (idempotent — B7).
 *       Yetişkinlik kapısı birthDate ile doğrulanır. IP başına 30/saat limitli.
 *     tags: [User]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [birthDate]
 *             properties:
 *               birthDate:
 *                 type: string
 *                 format: date
 *     responses:
 *       201:
 *         description: Misafir doğdu (ya da idempotent tekrar — mevcut misafir)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *       403:
 *         description: GUEST_ENABLED kapalı ya da yaş kapısı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/guest', guestBirthLimiter, validator(createGuestUserSchema), createGuestUserHandler);
/**
 * @openapi
 * /users/me/link:
 *   post:
 *     summary: Misafir hesabı kalıcı kimliğe bağla (e-posta kanıtı ŞART — B2)
 *     description: >
 *       Misafirin Firebase hesabı e-posta kimliğiyle birleştikten sonra çağrılır.
 *       Sunucu kanıt ister: token'da email_verified ya da redis pre-verify
 *       işareti; yoksa EMAIL_PROOF_REQUIRED döner. Başarıda isVerified=true
 *       ve Firebase emailVerified sunucu tarafından işlenir (S7 güvenli sıra).
 *       SK KARAR 36 — SK_BOOTSTRAP_ENABLED + SK_WALLET_ENABLED açıksa ve token Apple ya da
 *       Google'ı kanıtlıyorsa hesap SK'de bağlı sayılır (connectedAt) ve başlangıç paketini
 *       (h.34 + G4 kiti) + trial'ı alır; hesap başına bir kez (`/sk/wallet/link` ile aynı tek
 *       fonksiyon). E-posta (OTP) bağlaması paket ALMAZ, SK'de bağlı sayılmaz.
 *     tags: [User]
 *     responses:
 *       200:
 *         description: Bağlandı — hesap artık kalıcı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *       409:
 *         description: EMAIL_PROOF_REQUIRED — posta kutusu kanıtı yok
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/me/link', linkGuestAccountHandler);

// MİSAFİR S4 — isim töreni. POST uid-anahtarlı limitlidir (tasarım §2.3
// madde 8): global 300/dk limiti tek kullanıcının kullanıcı-adı uzayını
// taramasını durdurmaz. "İlk bedava isim" tekliği limit'le değil
// identityNamedAt ile kilitlidir — limit yalnız tarama gürültüsünü keser.
const identityClaimLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 10000 : 10,
  keyGenerator: req => (req as AuthRequest).user?.uid ?? req.ip ?? 'anon',
});
/**
 * @openapi
 * /users/me/identity-claim:
 *   get:
 *     summary: İsim töreni durumu (tanıklar + rename merdiveni)
 *     description: >
 *       Misafirin isim töreni bağlamını döner: tören açık mı
 *       (IDENTITY_CLAIM_ENABLED), tanıklar (OMEGATSU/POSITION), ilk isim
 *       hakkı kullanıldı mı (identityNamedAt), sıradaki rename bedeli
 *       (100→250→500→1000 Gold merdiveni).
 *     tags: [User]
 *     responses:
 *       200:
 *         description: Tören bağlamı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   post:
 *     summary: İsim töreni — kod-adı bırakılır, isim kuşanılır
 *     description: >
 *       İlk isim ücretsizdir ve identityNamedAt ile TEK seferliktir; sonrası
 *       Gold merdiveniyle ücretlidir (IDENTITY_RENAME audit kaydıyla aynı
 *       transaksiyonda). uid başına 10/saat limitli (isim-uzayı taraması
 *       kesilir).
 *     tags: [User]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [username]
 *             properties:
 *               username:
 *                 type: string
 *     responses:
 *       200:
 *         description: İsim kuşanıldı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *       409:
 *         description: İsim alınmış ya da bedel karşılanamıyor
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/me/identity-claim', getIdentityClaimHandler);
router.post('/me/identity-claim', identityClaimLimiter, claimIdentityHandler);

// [52] — İKİ GOLD SINK (Reader kararı 2026-08-23).
// Aynı `identityClaimLimiter` kullanılır: bunlar da Gold harcayan, kullanıcı
// başına seri kilitli uçlar; ayrı bir limitleyici ikinci bir ayar yüzeyi
// açardı ve biri unutulurdu.
router.get('/me/cosmetics', getCosmeticCatalogHandler);
router.post('/me/cosmetics/showcase-slot', identityClaimLimiter, purchaseShowcaseSlotHandler);
router.post('/me/cosmetics/name-color', identityClaimLimiter, purchaseNameColorHandler);

/**
 * ⚠ SIRA ZORUNLU: bu iki uç `'/:id'` KAYITLARINDAN ÖNCE durmak zorunda.
 * Express ilk eşleşeni alır; `/:id` önce gelseydi `DELETE /users/me`
 * `id = "me"` olarak eşleşir ve 404 yerine SESSİZCE yanlış kullanıcıyı
 * arardı.
 */

// GDPR m.20 — verinin kopyası. Kullanıcı başına saatte 3: dışa aktarma
// ~40 tabloya `findMany` atar; bir hak talebi günde birden fazla gelmez,
// ama bir döngü saniyede yüzlerce gelebilir. Sayı `identityClaimLimiter`
// emsalinden türedi (aynı pencere, daha dar kova).
const exportLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 10000 : 3,
  keyGenerator: req => (req as AuthRequest).user?.uid ?? req.ip ?? 'anon',
});
router.get('/me/export', exportLimiter, exportMyDataHandler);

// 20.46 — tüm-zamanlar rekor defteri. `seed` yalnız YÜKSELTİR ve kapalı anahtar
// kümesiyle çalışır; hız sınırı `identityClaimLimiter` emsalinden (bir oyuncu
// rekorunu saniyede yüzlerce kez taşımaz, ama bir döngü dener).
router.get('/me/records', getMyRecordsHandler);
router.post('/me/records/seed', identityClaimLimiter, seedMyRecordsHandler);

// Apple 5.1.1(v) — uygulama içinden hesap silme. Kimlik JETONDAN gelir.
router.delete('/me', deleteMyAccountHandler);
/**
 * @openapi
 * /users/{id}:
 *   get:
 *     summary: Kullanıcı getir
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Kullanıcı bilgisi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *       404:
 *         description: Bulunamadı
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *   put:
 *     summary: Kullanıcı güncelle
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               avatarUrl:
 *                 type: string
 *                 format: uri
 *               name:
 *                 type: string
 *               roles:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       201:
 *         description: Güncellendi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 *   delete:
 *     summary: Kullanıcı sil
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: Silindi
 */
router.get('/:id', requirePermission('user/READ', ['USER']), getUserHandler);
router.put(
  '/:id',
  validator(updateUserSchema),
  requirePermission('user/UPDATE', ['USER']),
  updateUserHandler,
);
router.delete('/:id', requirePermission('user/DELETE', ['USER']), deleteUserHandler);

/**
 * @openapi
 * /users/{id}/memory-core:
 *   get:
 *     summary: Kullanıcı cüzdanı getir
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Cüzdan bilgisi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get(
  '/:id/memory-core',
  requirePermission('user/READ', ['USER']),
  requireSelfOrAdmin,
  getUserMemoryCoreHandler,
);

/**
 * @openapi
 * /users/{id}/subscriptions/active:
 *   get:
 *     summary: Kullanıcının aktif aboneliği
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Aktif abonelik
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get(
  '/:id/subscriptions/active',
  requirePermission('user/READ', ['USER']),
  requireSelfOrAdmin,
  getUserActiveSubscriptionHandler,
);

/**
 * @openapi
 * /users/{id}/subscriptions:
 *   get:
 *     summary: Kullanıcının tüm abonelikleri
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Abonelik listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get(
  '/:id/subscriptions',
  requirePermission('user/READ', ['USER']),
  requireSelfOrAdmin,
  getUserSubscriptionsHandler,
);
router.get('/', requirePermission('user/READ'), listUsersHandler);
router.use('/:id/store', requirePermission('user/READ', ['USER']), requireSelfOrAdmin, storeRouter);
router.use('/:id/items', requirePermission('user/READ', ['USER']), requireSelfOrAdmin, itemRouter);
router.use(
  '/:id/notifications',
  requirePermission('user/READ', ['USER']),
  requireSelfOrAdmin,
  notificationRouter,
);

//TODO: change-email, change-password için endpointler

export default router;
